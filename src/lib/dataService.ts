import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  computeUpdatedGamification,
  generateJoinCode,
  getCurrentIsoWeek,
  getTodayIso,
  getXpForCategory,
} from './gamification';
import type {
  CareConnection,
  CareNudge,
  ChecklistItem,
  ExtractedDraftItem,
  InstructionCategory,
  RecoveryPlan,
  ScheduleSlot,
  UserProfile,
  UserRole,
} from '../types';

function clampStr(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

export async function ensureUserProfile(user: User, preferredRole: UserRole = 'patient'): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  try {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    const newProfile: UserProfile = {
      uid: user.uid,
      displayName: clampStr(user.displayName || user.email?.split('@')[0] || 'Care Member', 100),
      email: clampStr(user.email || 'unknown@example.com', 160),
      role: preferredRole,
      xp: 0,
      streakCount: 0,
      lastCompletedDate: '',
      graceShieldWeek: '',
      totalCompletedTasks: 0,
      badges: [],
    };
    await setDoc(ref, {
      ...newProfile,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return newProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserRole(uid: string, role: UserRole): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      role,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchOwnedPlans(uid: string): Promise<RecoveryPlan[]> {
  const path = 'recoveryPlans';
  try {
    const q = query(
      collection(db, 'recoveryPlans'),
      where('ownerId', '==', uid),
      limit(25)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RecoveryPlan, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchCareConnections(uid: string): Promise<CareConnection[]> {
  const path = 'careConnections';
  try {
    const q = query(
      collection(db, 'careConnections'),
      where('caregiverUid', '==', uid),
      limit(25)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CareConnection, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchOwnerConnections(uid: string): Promise<CareConnection[]> {
  const path = 'careConnections';
  try {
    const q = query(
      collection(db, 'careConnections'),
      where('ownerId', '==', uid),
      limit(25)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CareConnection, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchPlanById(planId: string): Promise<RecoveryPlan | null> {
  const path = `recoveryPlans/${planId}`;
  try {
    const snap = await getDoc(doc(db, 'recoveryPlans', planId));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<RecoveryPlan, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchPlanItems(planId: string): Promise<ChecklistItem[]> {
  const path = `recoveryPlans/${planId}/items`;
  try {
    const q = query(collection(db, 'recoveryPlans', planId, 'items'), limit(80));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ChecklistItem, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchPlanNudges(planId: string): Promise<CareNudge[]> {
  const path = `recoveryPlans/${planId}/nudges`;
  try {
    const q = query(collection(db, 'recoveryPlans', planId, 'nudges'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CareNudge, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createVerifiedPlan(params: {
  user: User;
  profile: UserProfile;
  title: string;
  patientLabel: string;
  facilityName: string;
  dischargeDate: string;
  rawTranscript: string;
  verifiedByName: string;
  draftItems: ExtractedDraftItem[];
}): Promise<{ plan: RecoveryPlan; items: ChecklistItem[]; updatedProfile: UserProfile }> {
  const planRef = doc(collection(db, 'recoveryPlans'));
  const planId = planRef.id;
  const joinCode = generateJoinCode();
  const safeTitle = clampStr(params.title || 'Hospital Discharge Plan', 120);

  const planPayload = {
    ownerId: params.user.uid,
    title: safeTitle,
    patientLabel: clampStr(params.patientLabel || 'Self', 100),
    facilityName: clampStr(params.facilityName || '', 140),
    dischargeDate: clampStr(params.dischargeDate || getTodayIso(), 30),
    rawTranscript: clampStr(params.rawTranscript || '', 15000),
    verified: true,
    verifiedByName: clampStr(params.verifiedByName || params.profile.displayName, 100),
    joinCode,
    status: 'active' as const,
  };

  try {
    // 1. Create parent plan first (needed for subcollection Master Gate rules)
    await setDoc(planRef, {
      ...planPayload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // 2. Create CareInvite lookup + checklist items in a batch
    const batch = writeBatch(db);
    const inviteRef = doc(db, 'careInvites', joinCode);
    batch.set(inviteRef, {
      joinCode,
      planId,
      ownerId: params.user.uid,
      planTitle: safeTitle,
      active: true,
      createdAt: serverTimestamp(),
    });

    const createdItems: ChecklistItem[] = [];
    for (const item of params.draftItems.slice(0, 40)) {
      if (!item.text.trim()) continue;
      const itemRef = doc(collection(db, 'recoveryPlans', planId, 'items'));
      const payload = {
        planId,
        ownerId: params.user.uid,
        category: item.category,
        text: clampStr(item.text, 600),
        sourceExcerpt: clampStr(item.sourceExcerpt || item.text, 600),
        scheduleSlot: item.scheduleSlot,
        dueDate: clampStr(item.dueDate, 30),
        dueTime: clampStr(item.dueTime, 20),
        reminderEnabled: item.category !== 'warning_sign',
        verified: true,
        completed: false,
        completedAt: '',
        xpValue: getXpForCategory(item.category),
        notes: '',
      };
      batch.set(itemRef, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      createdItems.push({ id: itemRef.id, ...payload });
    }
    await batch.commit();

    // 3. Award verification XP + badge
    const gameUpdate = computeUpdatedGamification(params.profile, {
      xpDelta: 30,
      taskCompletedDelta: 0,
      justVerified: true,
    });
    await updateDoc(doc(db, 'users', params.user.uid), {
      ...gameUpdate,
      updatedAt: serverTimestamp(),
    });

    return {
      plan: { id: planId, ...planPayload },
      items: createdItems,
      updatedProfile: { ...params.profile, ...gameUpdate },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `recoveryPlans/${planId}`);
  }
}

export async function toggleChecklistItem(params: {
  planId: string;
  item: ChecklistItem;
  nextCompleted: boolean;
  profile: UserProfile;
  isOwner: boolean;
}): Promise<{ updatedItem: ChecklistItem; updatedProfile: UserProfile }> {
  const path = `recoveryPlans/${params.planId}/items/${params.item.id}`;
  const completedAt = params.nextCompleted ? new Date().toISOString() : '';

  try {
    await updateDoc(doc(db, 'recoveryPlans', params.planId, 'items', params.item.id), {
      completed: params.nextCompleted,
      completedAt,
      updatedAt: serverTimestamp(),
    });

    const xpDelta = params.nextCompleted ? params.item.xpValue : -params.item.xpValue;
    const taskDelta = params.nextCompleted ? 1 : -1;
    const gameUpdate = computeUpdatedGamification(params.profile, {
      xpDelta,
      taskCompletedDelta: taskDelta,
      completedCategory: params.item.category,
    });

    await updateDoc(doc(db, 'users', params.profile.uid), {
      ...gameUpdate,
      updatedAt: serverTimestamp(),
    });

    return {
      updatedItem: { ...params.item, completed: params.nextCompleted, completedAt },
      updatedProfile: { ...params.profile, ...gameUpdate },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleItemReminder(planId: string, item: ChecklistItem, enabled: boolean): Promise<ChecklistItem> {
  const path = `recoveryPlans/${planId}/items/${item.id}`;
  try {
    await updateDoc(doc(db, 'recoveryPlans', planId, 'items', item.id), {
      reminderEnabled: enabled,
      updatedAt: serverTimestamp(),
    });
    return { ...item, reminderEnabled: enabled };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateItemNotes(planId: string, item: ChecklistItem, notes: string): Promise<ChecklistItem> {
  const path = `recoveryPlans/${planId}/items/${item.id}`;
  const safeNotes = clampStr(notes, 300);
  try {
    await updateDoc(doc(db, 'recoveryPlans', planId, 'items', item.id), {
      notes: safeNotes,
      updatedAt: serverTimestamp(),
    });
    return { ...item, notes: safeNotes };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function addManualChecklistItem(params: {
  planId: string;
  ownerId: string;
  category: InstructionCategory;
  text: string;
  scheduleSlot: ScheduleSlot;
  dueDate: string;
  dueTime: string;
}): Promise<ChecklistItem> {
  const colPath = `recoveryPlans/${params.planId}/items`;
  try {
    const itemRef = doc(collection(db, 'recoveryPlans', params.planId, 'items'));
    const safeText = clampStr(params.text, 600);
    const payload = {
      planId: params.planId,
      ownerId: params.ownerId,
      category: params.category,
      text: safeText,
      sourceExcerpt: safeText,
      scheduleSlot: params.scheduleSlot,
      dueDate: clampStr(params.dueDate, 30),
      dueTime: clampStr(params.dueTime, 20),
      reminderEnabled: params.category !== 'warning_sign',
      verified: true,
      completed: false,
      completedAt: '',
      xpValue: getXpForCategory(params.category),
      notes: '',
    };
    await setDoc(itemRef, {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { id: itemRef.id, ...payload };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, colPath);
  }
}

export async function deleteChecklistItem(planId: string, itemId: string): Promise<void> {
  const path = `recoveryPlans/${planId}/items/${itemId}`;
  try {
    await deleteDoc(doc(db, 'recoveryPlans', planId, 'items', itemId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function joinCareCircleByCode(params: {
  joinCode: string;
  user: User;
  profile: UserProfile;
}): Promise<{ connection: CareConnection; updatedProfile: UserProfile }> {
  const normalized = params.joinCode.trim().toUpperCase();
  if (!/^WC-[A-Z0-9]{4,8}$/.test(normalized)) {
    throw new Error('Please enter a valid CareCircle code (for example, WC-7K4M).');
  }

  const invitePath = `careInvites/${normalized}`;
  try {
    const inviteSnap = await getDoc(doc(db, 'careInvites', normalized));
    if (!inviteSnap.exists()) {
      throw new Error('No active recovery plan matched that CareCircle code.');
    }
    const invite = inviteSnap.data() as {
      joinCode: string;
      planId: string;
      ownerId: string;
      planTitle: string;
      active: boolean;
    };
    if (!invite.active) {
      throw new Error('This CareCircle invite code is no longer active.');
    }

    const connectionId = `${invite.planId}_${params.user.uid}`;
    const connPayload: Omit<CareConnection, 'id'> = {
      planId: invite.planId,
      ownerId: invite.ownerId,
      caregiverUid: params.user.uid,
      caregiverName: clampStr(params.profile.displayName, 100),
      planTitle: clampStr(invite.planTitle, 120),
      joinCode: normalized,
    };

    await setDoc(doc(db, 'careConnections', connectionId), {
      ...connPayload,
      createdAt: serverTimestamp(),
    });

    const gameUpdate = computeUpdatedGamification(params.profile, {
      xpDelta: 25,
      taskCompletedDelta: 0,
      justCareCircle: true,
    });
    await updateDoc(doc(db, 'users', params.user.uid), {
      ...gameUpdate,
      updatedAt: serverTimestamp(),
    });

    return {
      connection: { id: connectionId, ...connPayload },
      updatedProfile: { ...params.profile, ...gameUpdate },
    };
  } catch (error) {
    if (error instanceof Error && (error.message.includes('valid CareCircle') || error.message.includes('No active recovery') || error.message.includes('no longer active'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, invitePath);
  }
}

export async function sendCareNudge(params: {
  planId: string;
  user: User;
  profile: UserProfile;
  role: UserRole;
  message: string;
}): Promise<{ nudge: CareNudge; updatedProfile: UserProfile }> {
  const safeMsg = clampStr(params.message, 280);
  if (!safeMsg) {
    throw new Error('Please write a short message before sending.');
  }
  const colPath = `recoveryPlans/${params.planId}/nudges`;
  try {
    const ref = doc(collection(db, 'recoveryPlans', params.planId, 'nudges'));
    const payload = {
      planId: params.planId,
      senderUid: params.user.uid,
      senderName: clampStr(params.profile.displayName, 100),
      senderRole: params.role,
      message: safeMsg,
    };
    await setDoc(ref, {
      ...payload,
      createdAt: serverTimestamp(),
    });

    const gameUpdate = computeUpdatedGamification(params.profile, {
      xpDelta: 10,
      taskCompletedDelta: 0,
      justCareCircle: true,
    });
    await updateDoc(doc(db, 'users', params.profile.uid), {
      ...gameUpdate,
      updatedAt: serverTimestamp(),
    });

    return {
      nudge: { id: ref.id, ...payload, createdAt: new Date().toISOString() },
      updatedProfile: { ...params.profile, ...gameUpdate },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, colPath);
  }
}

export async function activateRestDayShield(profile: UserProfile): Promise<UserProfile> {
  const thisWeek = getCurrentIsoWeek();
  if (profile.graceShieldWeek === thisWeek) {
    throw new Error('You already used your compassionate Rest Day Shield for this week.');
  }
  const path = `users/${profile.uid}`;
  const today = getTodayIso();
  try {
    await updateDoc(doc(db, 'users', profile.uid), {
      graceShieldWeek: thisWeek,
      lastCompletedDate: today,
      streakCount: Math.max(1, profile.streakCount || 0),
      updatedAt: serverTimestamp(),
    });
    return {
      ...profile,
      graceShieldWeek: thisWeek,
      lastCompletedDate: today,
      streakCount: Math.max(1, profile.streakCount || 0),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function archiveRecoveryPlan(planId: string, joinCode: string): Promise<void> {
  const path = `recoveryPlans/${planId}`;
  try {
    await updateDoc(doc(db, 'recoveryPlans', planId), {
      status: 'archived',
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'careInvites', joinCode), {
      active: false,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
