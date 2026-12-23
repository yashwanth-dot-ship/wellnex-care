import type { ChecklistItem, InstructionCategory, UserProfile } from '../types';

export interface RecoveryRank {
  name: string;
  minXp: number;
  maxXp: number;
  stage: number; // 0..4 for RecoveryBloom SVG
  description: string;
}

export const RECOVERY_RANKS: RecoveryRank[] = [
  {
    name: 'Homeward Seed',
    minXp: 0,
    maxXp: 99,
    stage: 0,
    description: 'Settling safely at home and verifying your printed plan.',
  },
  {
    name: 'First Sprout',
    minXp: 100,
    maxXp: 249,
    stage: 1,
    description: 'Turning daily instructions into a calm, steady routine.',
  },
  {
    name: 'Steady Branch',
    minXp: 250,
    maxXp: 449,
    stage: 2,
    description: 'Keeping scheduled follow-ups and sharing progress.',
  },
  {
    name: 'Quiet Bloom',
    minXp: 450,
    maxXp: 699,
    stage: 3,
    description: 'Consistent care rhythm across medications and mobility.',
  },
  {
    name: 'Care Champion',
    minXp: 700,
    maxXp: 100000,
    stage: 4,
    description: 'Leading a dependable hospital-to-home recovery journey.',
  },
];

export interface BadgeDefinition {
  id: string;
  title: string;
  criteria: string;
  xpBonus: number;
}

export const BADGE_DEFINITIONS: BadgeDefinition[] = [
  {
    id: 'first_verified',
    title: 'Paper-to-Plan Verified',
    criteria: 'Checked and locked your first discharge summary.',
    xpBonus: 40,
  },
  {
    id: 'first_step',
    title: 'Day-One Ready',
    criteria: 'Completed your very first recovery checklist item.',
    xpBonus: 20,
  },
  {
    id: 'appointment_keeper',
    title: 'Appointment Keeper',
    criteria: 'Marked a follow-up doctor visit or lab check completed.',
    xpBonus: 50,
  },
  {
    id: 'three_day_steady',
    title: '3-Day Steady Rhythm',
    criteria: 'Kept a 3-day consecutive recovery streak.',
    xpBonus: 60,
  },
  {
    id: 'care_circle',
    title: 'CareCircle Connected',
    criteria: 'Shared a plan or sent a supportive CareCircle check-in.',
    xpBonus: 35,
  },
  {
    id: 'ten_tasks',
    title: 'Recovery Milestone',
    criteria: 'Completed 10 or more verified recovery tasks.',
    xpBonus: 80,
  },
];

export function getXpForCategory(category: InstructionCategory): number {
  switch (category) {
    case 'appointment':
      return 35;
    case 'medication':
      return 20;
    case 'wound_care':
      return 20;
    case 'activity':
      return 15;
    case 'diet':
      return 15;
    case 'warning_sign':
      return 10;
    default:
      return 15;
  }
}

export function getRankForXp(xp: number): { current: RecoveryRank; next: RecoveryRank | null; progressPct: number } {
  let idx = 0;
  for (let i = 0; i < RECOVERY_RANKS.length; i++) {
    if (xp >= RECOVERY_RANKS[i].minXp) {
      idx = i;
    }
  }
  const current = RECOVERY_RANKS[idx];
  const next = RECOVERY_RANKS[idx + 1] ?? null;
  if (!next) {
    return { current, next: null, progressPct: 100 };
  }
  const span = Math.max(1, next.minXp - current.minXp);
  const progressPct = Math.min(100, Math.max(0, Math.round(((xp - current.minXp) / span) * 100)));
  return { current, next, progressPct };
}

export function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getYesterdayIso(): string {
  const now = new Date();
  now.setDate(now.getDate() - 1);
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentIsoWeek(): string {
  const now = new Date();
  const target = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  const dayNr = (target.getUTCDay() + 6) % 7;
  target.setUTCDate(target.getUTCDate() - dayNr + 3);
  const firstThursday = new Date(Date.UTC(target.getUTCFullYear(), 0, 4));
  const diff = target.getTime() - firstThursday.getTime();
  const week = 1 + Math.round(diff / (7 * 24 * 3600 * 1000));
  return `${target.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

export function computeUpdatedGamification(
  profile: UserProfile,
  opts: {
    xpDelta: number;
    taskCompletedDelta: number;
    completedCategory?: InstructionCategory;
    justVerified?: boolean;
    justCareCircle?: boolean;
  }
) {
  const today = getTodayIso();
  const yesterday = getYesterdayIso();

  const nextCompleted = Math.max(0, (profile.totalCompletedTasks || 0) + opts.taskCompletedDelta);
  let nextStreak = profile.streakCount || 0;
  let nextLastDate = profile.lastCompletedDate || '';

  if (opts.taskCompletedDelta > 0) {
    if (nextLastDate === today) {
      // Already counted today
      nextStreak = Math.max(1, nextStreak);
    } else if (nextLastDate === yesterday) {
      nextStreak += 1;
      nextLastDate = today;
    } else {
      nextStreak = 1;
      nextLastDate = today;
    }
  }

  const nextBadges = new Set(profile.badges || []);
  let bonusXp = 0;
  const award = (id: string) => {
    if (!nextBadges.has(id)) {
      nextBadges.add(id);
      const def = BADGE_DEFINITIONS.find((b) => b.id === id);
      if (def) bonusXp += def.xpBonus;
    }
  };

  if (opts.justVerified) award('first_verified');
  if (nextCompleted >= 1) award('first_step');
  if (opts.completedCategory === 'appointment' && opts.taskCompletedDelta > 0) award('appointment_keeper');
  if (nextStreak >= 3) award('three_day_steady');
  if (opts.justCareCircle) award('care_circle');
  if (nextCompleted >= 10) award('ten_tasks');

  const nextXp = Math.max(0, (profile.xp || 0) + opts.xpDelta + bonusXp);

  return {
    xp: nextXp,
    streakCount: nextStreak,
    lastCompletedDate: nextLastDate,
    totalCompletedTasks: nextCompleted,
    badges: Array.from(nextBadges).slice(0, 20),
  };
}

export function generateJoinCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = 'WC-';
  for (let i = 0; i < 4; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export function downloadAppointmentIcs(item: ChecklistItem, planTitle: string): void {
  const cleanDate = item.dueDate.replace(/[^0-9]/g, '');
  let startDate = cleanDate.length === 8 ? cleanDate : getTodayIso().replace(/-/g, '');
  // Default 09:00 local if no specific HH:MM parsed
  let hour = '09';
  let minute = '00';
  const timeMatch = item.dueTime.match(/(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
  if (timeMatch) {
    let h = parseInt(timeMatch[1], 10);
    const m = timeMatch[2];
    const ampm = timeMatch[3]?.toUpperCase();
    if (ampm === 'PM' && h < 12) h += 12;
    if (ampm === 'AM' && h === 12) h = 0;
    hour = String(h).padStart(2, '0');
    minute = m;
  }
  const endHour = String((parseInt(hour, 10) + 1) % 24).padStart(2, '0');
  const dtStart = `${startDate}T${hour}${minute}00`;
  const dtEnd = `${startDate}T${endHour}${minute}00`;
  const escapeIcs = (str: string) => str.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');

  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//WELLNEX CARE//Recovery Reminder//EN',
    'BEGIN:VEVENT',
    `UID:${item.id}@wellnexcare.local`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
    `SUMMARY:${escapeIcs(`Follow-Up: ${planTitle}`)}`,
    `DESCRIPTION:${escapeIcs(`${item.text}\n\nVerified from printed discharge summary via WELLNEX CARE.`)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `wellnex-followup-${startDate}.ics`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
