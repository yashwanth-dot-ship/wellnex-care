import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  CheckSquare,
  FileScan,
  Home,
  LogOut,
  Users,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OverviewView } from './components/OverviewView';
import { ScanVerifyView } from './components/ScanVerifyView';
import { ChecklistView } from './components/ChecklistView';
import { CareCircleView } from './components/CareCircleView';
import {
  auth,
  signInWithGoogle,
  signOutUser,
  testConnection,
} from './lib/firebase';
import {
  activateRestDayShield,
  addManualChecklistItem,
  createVerifiedPlan,
  deleteChecklistItem,
  ensureUserProfile,
  fetchCareConnections,
  fetchOwnedPlans,
  fetchOwnerConnections,
  fetchPlanById,
  fetchPlanItems,
  fetchPlanNudges,
  joinCareCircleByCode,
  sendCareNudge,
  toggleChecklistItem,
  toggleItemReminder,
  updateItemNotes,
  updateUserRole,
} from './lib/dataService';
import { getCurrentIsoWeek } from './lib/gamification';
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
} from './types';

type TabId = 'overview' | 'scan' | 'checklist' | 'carecircle';

const NAV_ITEMS: Array<{ id: TabId; label: string; shortLabel: string; icon: typeof Home }> = [
  { id: 'overview', label: 'Overview', shortLabel: 'Home', icon: Home },
  { id: 'scan', label: 'Scan Summary', shortLabel: 'Scan', icon: FileScan },
  { id: 'checklist', label: 'Checklist', shortLabel: 'Plan', icon: CheckSquare },
  { id: 'carecircle', label: 'CareCircle', shortLabel: 'Circle', icon: Users },
];

function AppContent() {
  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);

  const [ownedPlans, setOwnedPlans] = useState<RecoveryPlan[]>([]);
  const [sharedPlans, setSharedPlans] = useState<RecoveryPlan[]>([]);
  const [ownerConnections, setOwnerConnections] = useState<CareConnection[]>([]);
  const [activePlanId, setActivePlanId] = useState<string | null>(null);
  const [items, setItems] = useState<ChecklistItem[]>([]);
  const [nudges, setNudges] = useState<CareNudge[]>([]);
  const [dataLoading, setDataLoading] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const allPlans = [...ownedPlans, ...sharedPlans.filter((sp) => !ownedPlans.some((op) => op.id === sp.id))];
  const activePlan = allPlans.find((p) => p.id === activePlanId) ?? allPlans[0] ?? null;
  const isOwner = Boolean(activePlan && user && activePlan.ownerId === user.uid);
  const shieldWeekUsed = Boolean(profile && profile.graceShieldWeek === getCurrentIsoWeek());

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 3600);
  }, []);

  useEffect(() => {
    testConnection();
  }, []);

  const loadPlanDetails = useCallback(async (planId: string) => {
    const [planItems, planNudges] = await Promise.all([
      fetchPlanItems(planId),
      fetchPlanNudges(planId),
    ]);
    setItems(planItems);
    setNudges(planNudges);
  }, []);

  const loadUserWorkspace = useCallback(
    async (firebaseUser: User) => {
      setDataLoading(true);
      try {
        const userProf = await ensureUserProfile(firebaseUser);
        setProfile(userProf);

        const [myPlans, myCaregiverConns, myOwnerConns] = await Promise.all([
          fetchOwnedPlans(firebaseUser.uid),
          fetchCareConnections(firebaseUser.uid),
          fetchOwnerConnections(firebaseUser.uid),
        ]);

        const fetchedShared: RecoveryPlan[] = [];
        for (const conn of myCaregiverConns) {
          const shared = await fetchPlanById(conn.planId);
          if (shared) fetchedShared.push(shared);
        }

        setOwnedPlans(myPlans);
        setSharedPlans(fetchedShared);
        setOwnerConnections(myOwnerConns);

        const combined = [
          ...myPlans,
          ...fetchedShared.filter((s) => !myPlans.some((m) => m.id === s.id)),
        ];
        if (combined.length > 0) {
          const firstId = combined[0].id;
          setActivePlanId(firstId);
          await loadPlanDetails(firstId);
        } else {
          setActivePlanId(null);
          setItems([]);
          setNudges([]);
        }
      } catch (err) {
        console.error('Failed loading workspace:', err);
        showToast('Could not load saved plans. Please try refreshing.');
      } finally {
        setDataLoading(false);
      }
    },
    [loadPlanDetails, showToast]
  );

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (firebaseUser) {
        loadUserWorkspace(firebaseUser);
      } else {
        setProfile(null);
        setOwnedPlans([]);
        setSharedPlans([]);
        setOwnerConnections([]);
        setActivePlanId(null);
        setItems([]);
        setNudges([]);
      }
    });
    return unsubscribe;
  }, [loadUserWorkspace]);

  const handleSelectPlan = async (planId: string) => {
    setActivePlanId(planId);
    if (user) {
      await loadPlanDetails(planId);
    }
  };

  const handleSignIn = async () => {
    if (authLoading) return;
    setAuthLoading(true);
    try {
      await signInWithGoogle();
      showToast('Signed in to WELLNEX CARE.');
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code: unknown }).code)
          : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        showToast('Sign-in window was closed. Click Sign in whenever you are ready.');
      } else if (code === 'auth/popup-blocked') {
        showToast('Pop-up was blocked by your browser. Allow pop-ups for this site and try again.');
      } else if (code === 'auth/unauthorized-domain') {
        showToast('This domain is not authorized for sign-in yet.');
        console.warn('Unauthorized auth domain:', code);
      } else {
        showToast('Could not complete Google sign-in. Please try again.');
        console.warn('Sign-in interrupted:', code || err);
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
    setActiveTab('overview');
    showToast('Signed out safely.');
  };

  const handleActivatePlan = async (params: {
    title: string;
    patientLabel: string;
    facilityName: string;
    dischargeDate: string;
    rawTranscript: string;
    verifiedByName: string;
    draftItems: ExtractedDraftItem[];
  }) => {
    if (!user || !profile) {
      throw new Error('Please sign in first to save your verified plan.');
    }
    const { plan, items: createdItems, updatedProfile } = await createVerifiedPlan({
      user,
      profile,
      ...params,
    });
    setOwnedPlans((prev) => [plan, ...prev]);
    setActivePlanId(plan.id);
    setItems(createdItems);
    setNudges([]);
    setProfile(updatedProfile);
    setActiveTab('checklist');
    showToast('Plan verified & activated (+30 XP). Share your CareCircle code anytime.');
  };

  const handleToggleComplete = async (item: ChecklistItem) => {
    if (!activePlan || !profile) return;
    const nextCompleted = !item.completed;
    const { updatedItem, updatedProfile } = await toggleChecklistItem({
      planId: activePlan.id,
      item,
      nextCompleted,
      profile,
      isOwner,
    });
    setItems((prev) => prev.map((it) => (it.id === item.id ? updatedItem : it)));
    setProfile(updatedProfile);
    if (nextCompleted) {
      showToast(`Completed · +${item.xpValue} Wellness XP`);
    }
  };

  const handleToggleReminder = async (item: ChecklistItem) => {
    if (!activePlan || !isOwner) return;
    const updated = await toggleItemReminder(activePlan.id, item, !item.reminderEnabled);
    setItems((prev) => prev.map((it) => (it.id === item.id ? updated : it)));
    showToast(updated.reminderEnabled ? 'Reminder enabled for this item.' : 'Reminder paused.');
  };

  const handleSaveNotes = async (item: ChecklistItem, notes: string) => {
    if (!activePlan) return;
    const updated = await updateItemNotes(activePlan.id, item, notes);
    setItems((prev) => prev.map((it) => (it.id === item.id ? updated : it)));
    showToast('Care note saved.');
  };

  const handleAddManualItem = async (params: {
    category: InstructionCategory;
    text: string;
    scheduleSlot: ScheduleSlot;
    dueDate: string;
    dueTime: string;
  }) => {
    if (!activePlan || !user || !isOwner) return;
    const created = await addManualChecklistItem({
      planId: activePlan.id,
      ownerId: user.uid,
      ...params,
    });
    setItems((prev) => [...prev, created]);
    showToast('Added item to checklist.');
  };

  const handleDeleteItem = async (itemId: string) => {
    if (!activePlan || !isOwner) return;
    await deleteChecklistItem(activePlan.id, itemId);
    setItems((prev) => prev.filter((it) => it.id !== itemId));
    showToast('Item removed from checklist.');
  };

  const handleJoinCareCircle = async (code: string) => {
    if (!user || !profile) throw new Error('Please sign in first.');
    const { connection, updatedProfile } = await joinCareCircleByCode({
      joinCode: code,
      user,
      profile,
    });
    setProfile(updatedProfile);
    const shared = await fetchPlanById(connection.planId);
    if (shared) {
      setSharedPlans((prev) => [shared, ...prev.filter((p) => p.id !== shared.id)]);
      setActivePlanId(shared.id);
      await loadPlanDetails(shared.id);
    }
    showToast('Connected to CareCircle (+25 XP).');
  };

  const handleSendNudge = async (message: string) => {
    if (!user || !profile || !activePlan) return;
    const { nudge, updatedProfile } = await sendCareNudge({
      planId: activePlan.id,
      user,
      profile,
      role: isOwner ? 'patient' : 'caregiver',
      message,
    });
    setNudges((prev) => [nudge, ...prev]);
    setProfile(updatedProfile);
    showToast('Check-in sent to CareCircle (+10 XP).');
  };

  const handleToggleRole = async (role: UserRole) => {
    if (!user || !profile) return;
    await updateUserRole(user.uid, role);
    setProfile({ ...profile, role });
    showToast(`Switched view to ${role}.`);
  };

  const handleUseRestShield = async () => {
    if (!profile) return;
    try {
      const updated = await activateRestDayShield(profile);
      setProfile(updated);
      showToast('Rest Day Shield activated — your recovery streak stays safe this week.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Shield unavailable this week.');
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F8F7] text-[#142321]">
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#E2E8E5] no-print">
        <div className="max-w-[1200px] mx-auto px-5 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className="font-display text-lg font-bold tracking-tight text-[#0F6A63] whitespace-nowrap shrink-0 cursor-pointer"
          >
            WELLNEX CARE
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#526561]">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                  activeTab === item.id
                    ? 'border-[#0F6A63] text-[#142321]'
                    : 'border-transparent hover:text-[#142321]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center shrink-0">
            {user ? (
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#E2E8E5] bg-white text-xs font-medium text-[#142321] hover:bg-[#F6F8F7] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign out
              </button>
            ) : (
              <button
                type="button"
                disabled={authLoading}
                onClick={handleSignIn}
                className="px-4 py-2 rounded-lg bg-[#0F6A63] text-white text-xs font-medium hover:bg-[#0B534D] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                Sign in
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-[1200px] mx-auto px-5 pt-8 pb-24 md:pb-16">
        {!authReady || dataLoading ? (
          <div className="space-y-6 animate-pulse">
            <div className="h-44 rounded-2xl bg-[#E9EFED]" />
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="h-24 rounded-xl bg-[#E9EFED]" />
              <div className="h-24 rounded-xl bg-[#E9EFED]" />
              <div className="h-24 rounded-xl bg-[#E9EFED]" />
              <div className="h-24 rounded-xl bg-[#E9EFED]" />
            </div>
          </div>
        ) : (
          <>
            {activeTab === 'overview' && (
              <OverviewView
                isAuthenticated={Boolean(user)}
                profile={profile}
                activePlan={activePlan}
                items={items}
                onSignIn={handleSignIn}
                onNavigate={setActiveTab}
                onUseRestShield={handleUseRestShield}
                shieldWeekUsed={shieldWeekUsed}
                authLoading={authLoading}
              />
            )}

            {activeTab === 'scan' && (
              <ScanVerifyView
                isAuthenticated={Boolean(user)}
                defaultVerifierName={profile?.displayName || user?.displayName || ''}
                onSignIn={handleSignIn}
                onActivatePlan={handleActivatePlan}
              />
            )}

            {activeTab === 'checklist' && (
              <ChecklistView
                isAuthenticated={Boolean(user)}
                plans={allPlans}
                activePlan={activePlan}
                isOwner={isOwner}
                items={items}
                onSelectPlan={handleSelectPlan}
                onToggleComplete={handleToggleComplete}
                onToggleReminder={handleToggleReminder}
                onSaveNotes={handleSaveNotes}
                onAddManualItem={handleAddManualItem}
                onDeleteItem={handleDeleteItem}
                onNavigateScan={() => setActiveTab('scan')}
                onSignIn={handleSignIn}
              />
            )}

            {activeTab === 'carecircle' && (
              <CareCircleView
                isAuthenticated={Boolean(user)}
                activePlan={activePlan}
                isOwner={isOwner}
                userRole={profile?.role || 'patient'}
                linkedCaregivers={ownerConnections.filter(
                  (c) => !activePlan || c.planId === activePlan.id
                )}
                nudges={nudges}
                onSignIn={handleSignIn}
                onJoinByCode={handleJoinCareCircle}
                onSendNudge={handleSendNudge}
                onToggleRole={handleToggleRole}
              />
            )}
          </>
        )}
      </main>

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-lg bg-[#142321] text-white text-xs font-medium shadow-lg whitespace-nowrap max-w-[92vw] truncate no-print"
        >
          {toast}
        </div>
      )}

      <footer className="border-t border-[#E2E8E5] bg-white no-print hidden md:block">
        <div className="max-w-[1200px] mx-auto px-5 py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#526561]">
          <span className="font-display font-semibold text-[#142321]">WELLNEX CARE</span>
          <span>
            Organizational recovery support only · Does not interpret instructions or recommend treatment
          </span>
        </div>
      </footer>

      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E2E8E5] grid grid-cols-4 h-16 no-print"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center justify-center gap-1 text-[10px] font-medium cursor-pointer ${
                active ? 'text-[#0F6A63]' : 'text-[#526561]'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="whitespace-nowrap">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}
