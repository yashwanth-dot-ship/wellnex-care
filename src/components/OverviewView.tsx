import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  FileScan,
  ShieldCheck,
  Users,
} from 'lucide-react';
import {
  BADGE_DEFINITIONS,
  getRankForXp,
  getTodayIso,
} from '../lib/gamification';
import {
  IMAGE_ASSETS,
  type ChecklistItem,
  type RecoveryPlan,
  type UserProfile,
} from '../types';
import { RecoveryBloom } from './RecoveryBloom';

interface OverviewViewProps {
  isAuthenticated: boolean;
  profile: UserProfile | null;
  activePlan: RecoveryPlan | null;
  items: ChecklistItem[];
  onSignIn: () => void;
  onNavigate: (tab: 'overview' | 'scan' | 'checklist' | 'carecircle') => void;
  onUseRestShield: () => Promise<void>;
  shieldWeekUsed: boolean;
  authLoading: boolean;
}

export function OverviewView({
  isAuthenticated,
  profile,
  activePlan,
  items,
  onSignIn,
  onNavigate,
  onUseRestShield,
  shieldWeekUsed,
  authLoading,
}: OverviewViewProps) {
  const xp = profile?.xp ?? 0;
  const streak = profile?.streakCount ?? 0;
  const totalCompleted = profile?.totalCompletedTasks ?? 0;
  const badges = profile?.badges ?? [];
  const { current: rank, next: nextRank, progressPct } = getRankForXp(xp);

  const actionableItems = items.filter((i) => i.category !== 'warning_sign');
  const completedCount = actionableItems.filter((i) => i.completed).length;
  const upcomingAppointments = items.filter(
    (i) => i.category === 'appointment' && !i.completed
  );
  const nextAppointment = upcomingAppointments[0] ?? null;

  const today = getTodayIso();
  const completedToday = items.some((i) => i.completed && i.completedAt.startsWith(today));

  const dailyQuests = [
    {
      label: 'Verify one discharge summary into a live checklist',
      done: Boolean(activePlan?.verified),
      target: 'scan' as const,
      action: activePlan ? 'Scan another' : 'Scan now',
    },
    {
      label: 'Complete at least one scheduled task today',
      done: completedToday,
      target: 'checklist' as const,
      action: 'Open checklist',
    },
    {
      label: 'Check in with your CareCircle family relay',
      done: badges.includes('care_circle'),
      target: 'carecircle' as const,
      action: 'Open CareCircle',
    },
  ];

  return (
    <div className="space-y-10">
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-7 flex flex-col justify-center space-y-6">
          <div className="space-y-3">
            <p className="text-xs font-medium text-[#0F6A63] tracking-wide">
              Hospital-to-Home Recovery Companion · Organization Only
            </p>
            <h1 className="font-display text-[clamp(2rem,3.6vw,3.15rem)] font-bold tracking-tight leading-[1.12] text-[#142321] text-balance">
              Turn printed discharge papers into a calm daily routine.
            </h1>
            <p className="text-base text-[#526561] leading-relaxed max-w-[60ch]">
              WELLNEX CARE reads hospital discharge summaries with OCR, waits for patient or
              caregiver verification, and organizes follow-up visits, schedules, and family
              check-ins without ever interpreting medical advice.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => onNavigate('scan')}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#0F6A63] text-white text-sm font-medium hover:bg-[#0B534D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileScan className="w-4 h-4" />
              Scan discharge summary
            </button>
            {isAuthenticated ? (
              <button
                type="button"
                onClick={() => onNavigate('checklist')}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg border border-[#E2E8E5] bg-white text-[#142321] text-sm font-medium hover:bg-[#EDF2F0] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Open follow-up checklist
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={authLoading}
                onClick={onSignIn}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg border border-[#E2E8E5] bg-white text-[#142321] text-sm font-medium hover:bg-[#EDF2F0] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                Sign in with Google to sync
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex items-start gap-2.5 pt-2 text-xs text-[#526561] leading-relaxed max-w-[60ch]">
            <ShieldCheck className="w-4 h-4 text-[#0F6A63] shrink-0 mt-0.5" />
            <span>
              Non-diagnostic safeguard: This platform strictly organizes text printed on your
              hospital discharge sheet. It does not interpret instructions, change dosages, or
              recommend treatments.
            </span>
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="relative h-full min-h-[260px] rounded-2xl overflow-hidden border border-[#E2E8E5] bg-[#E8F3F1]">
            <img
              src={IMAGE_ASSETS.heroRecovery}
              alt="Calm modern home recovery space with organized discharge folder and morning sunlight"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#142321]/75 via-[#142321]/15 to-transparent" />
            <div className="absolute bottom-0 left-0 right-0 p-6 text-white">
              <p className="text-xs text-white/80">
                {activePlan ? `Active plan · ${activePlan.dischargeDate || 'Verified'}` : 'Two-Key Verification · CareCircle Sync'}
              </p>
              <p className="font-display text-lg font-semibold mt-1 leading-snug">
                {activePlan
                  ? activePlan.title
                  : 'Every extracted line is reviewed by a human before reminders begin.'}
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-2 lg:grid-cols-4 border border-[#E2E8E5] rounded-2xl bg-white divide-y lg:divide-y-0 lg:divide-x divide-[#E2E8E5]">
        <div className="p-6">
          <p className="text-xs text-[#526561]">Wellness XP</p>
          <p className="font-mono text-2xl font-semibold text-[#142321] tabular-nums mt-1.5">
            {xp}
          </p>
          <p className="text-xs text-[#526561] mt-1">
            {nextRank ? `${nextRank.minXp - xp} XP to ${nextRank.name}` : 'Highest bloom reached'}
          </p>
        </div>

        <div className="p-6 border-l border-[#E2E8E5] lg:border-l-0">
          <p className="text-xs text-[#526561]">Daily recovery streak</p>
          <p className="font-mono text-2xl font-semibold text-[#142321] tabular-nums mt-1.5">
            {streak} {streak === 1 ? 'day' : 'days'}
          </p>
          <p className="text-xs text-[#526561] mt-1">
            {shieldWeekUsed ? 'Grace shield used this week' : '1 Rest Day Shield ready'}
          </p>
        </div>

        <div className="p-6">
          <p className="text-xs text-[#526561]">Checklist completion</p>
          <p className="font-mono text-2xl font-semibold text-[#142321] tabular-nums mt-1.5">
            {actionableItems.length > 0 ? `${completedCount}/${actionableItems.length}` : totalCompleted}
          </p>
          <p className="text-xs text-[#526561] mt-1">
            {actionableItems.length > 0
              ? `${Math.round((completedCount / actionableItems.length) * 100)}% of active plan done`
              : 'Total verified tasks done'}
          </p>
        </div>

        <div className="p-6 border-l border-[#E2E8E5] lg:border-l-0">
          <p className="text-xs text-[#526561]">Next follow-up visit</p>
          <p className="font-mono text-lg font-semibold text-[#142321] tabular-nums mt-2 truncate">
            {nextAppointment?.dueDate || (activePlan ? 'All visits done' : 'None scheduled')}
          </p>
          <p className="text-xs text-[#526561] mt-1 truncate">
            {nextAppointment?.dueTime || (upcomingAppointments.length > 0 ? `${upcomingAppointments.length} pending` : 'Verify a sheet to schedule')}
          </p>
        </div>
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-4 bg-white border border-[#E2E8E5] rounded-2xl p-6 space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#142321]">
                Recovery Bloom
              </h2>
              <p className="text-xs text-[#526561] mt-0.5">
                Grows steadily as you complete verified follow-ups.
              </p>
            </div>
          </div>

          <RecoveryBloom stage={rank.stage} progressPct={progressPct} rankName={rank.name} />

          <p className="text-xs text-[#526561] leading-relaxed text-center border-t border-[#E2E8E5] pt-4">
            {rank.description}
          </p>

          {isAuthenticated && (
            <button
              type="button"
              disabled={shieldWeekUsed}
              onClick={onUseRestShield}
              className="w-full py-2.5 px-4 rounded-lg border border-[#E2E8E5] text-xs font-medium text-[#142321] hover:bg-[#F6F8F7] transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              {shieldWeekUsed
                ? 'Rest Day Shield used this week'
                : 'Use weekly Rest Day Shield (preserve streak)'}
            </button>
          )}
        </div>

        <div className="lg:col-span-8 space-y-6">
          <div className="bg-white border border-[#E2E8E5] rounded-2xl p-6">
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#E2E8E5]">
              <div>
                <h2 className="font-display text-lg font-semibold text-[#142321]">
                  Daily Recovery Rhythm
                </h2>
                <p className="text-xs text-[#526561] mt-0.5">
                  Three gentle milestones designed for consistent follow-through.
                </p>
              </div>
              <span className="font-mono text-xs text-[#0F6A63] tabular-nums shrink-0">
                {dailyQuests.filter((q) => q.done).length}/3 complete
              </span>
            </div>

            <div className="divide-y divide-[#E2E8E5]">
              {dailyQuests.map((quest) => (
                <div
                  key={quest.label}
                  className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <CheckCircle2
                      className={`w-5 h-5 shrink-0 ${
                        quest.done ? 'text-[#257A4B]' : 'text-[#A0B0AC]'
                      }`}
                    />
                    <span
                      className={`text-sm ${
                        quest.done ? 'text-[#526561] line-through' : 'text-[#142321]'
                      }`}
                    >
                      {quest.label}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate(quest.target)}
                    className="text-xs font-medium text-[#0F6A63] hover:underline whitespace-nowrap shrink-0 self-start sm:self-center cursor-pointer"
                  >
                    {quest.action}
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-[#E2E8E5] rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12 items-stretch">
            <div className="md:col-span-5 min-h-[200px] bg-[#E8F3F1]">
              <img
                src={IMAGE_ASSETS.caregiverSupport}
                alt="Daughter and elderly father reviewing a daily recovery routine together at home"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="md:col-span-7 p-6 flex flex-col justify-center space-y-3">
              <p className="text-xs text-[#0F6A63] font-medium">
                CareCircle Family Relay
              </p>
              <h3 className="font-display text-lg font-semibold text-[#142321] leading-snug">
                Never manage post-hospital recovery alone.
              </h3>
              <p className="text-sm text-[#526561] leading-relaxed">
                Share a private 7-character CareCircle code so a family member can track verified
                follow-up appointments and send encouraging check-in nudges from their own device.
              </p>
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => onNavigate('carecircle')}
                  className="inline-flex items-center gap-2 text-sm font-medium text-[#0F6A63] hover:underline cursor-pointer"
                >
                  <Users className="w-4 h-4" />
                  Open CareCircle
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#142321]">
              Recovery Milestones
            </h2>
            <p className="text-sm text-[#526561] mt-0.5">
              Dignified badges earned through steady organization and family follow-through.
            </p>
          </div>
          <span className="font-mono text-xs text-[#526561] tabular-nums">
            {badges.length} of {BADGE_DEFINITIONS.length} unlocked
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {BADGE_DEFINITIONS.map((badge) => {
            const unlocked = badges.includes(badge.id);
            return (
              <div
                key={badge.id}
                className={`rounded-xl p-5 border transition-colors ${
                  unlocked
                    ? 'bg-white border-[#0F6A63]/40'
                    : 'bg-[#F0F3F2] border-[#E2E8E5]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className={unlocked ? 'text-[#257A4B] font-medium' : 'text-[#526561]'}>
                    {unlocked ? 'Unlocked' : 'In progress'}
                  </span>
                  <span className="font-mono tabular-nums text-[#526561]">
                    +{badge.xpBonus} XP
                  </span>
                </div>
                <h3 className="font-display text-sm font-semibold text-[#142321] mt-2">
                  {badge.title}
                </h3>
                <p className="text-xs text-[#526561] mt-1 leading-relaxed">
                  {badge.criteria}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {nextAppointment && (
        <section className="bg-white border border-[#E2E8E5] rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <CalendarClock className="w-5 h-5 text-[#0F6A63] shrink-0 mt-0.5" />
            <div>
              <p className="text-xs text-[#526561]">
                Next printed appointment · {nextAppointment.dueDate || 'Date pending'}{' '}
                {nextAppointment.dueTime ? `· ${nextAppointment.dueTime}` : ''}
              </p>
              <p className="text-sm font-medium text-[#142321] mt-1">
                {nextAppointment.text}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('checklist')}
            className="px-4 py-2 rounded-lg bg-[#E8F3F1] text-[#0F6A63] text-xs font-medium hover:bg-[#D7EBE7] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            View &amp; export calendar
          </button>
        </section>
      )}
    </div>
  );
}
