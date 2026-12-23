import { useState } from 'react';
import {
  Check,
  Copy,
  HeartHandshake,
  Send,
  ShieldCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  IMAGE_ASSETS,
  type CareConnection,
  type CareNudge,
  type RecoveryPlan,
  type UserRole,
} from '../types';

interface CareCircleViewProps {
  isAuthenticated: boolean;
  activePlan: RecoveryPlan | null;
  isOwner: boolean;
  userRole: UserRole;
  linkedCaregivers: CareConnection[];
  nudges: CareNudge[];
  onSignIn: () => void;
  onJoinByCode: (code: string) => Promise<void>;
  onSendNudge: (message: string) => Promise<void>;
  onToggleRole: (role: UserRole) => Promise<void>;
}

const QUICK_NUDGES = [
  'Thinking of you today — take your recovery one step at a time.',
  'I can give you a ride to your upcoming follow-up appointment.',
  'Morning routine checked off and feeling steady today!',
  'Let me know if you need help picking up refills or groceries.',
];

export function CareCircleView({
  isAuthenticated,
  activePlan,
  isOwner,
  userRole,
  linkedCaregivers,
  nudges,
  onSignIn,
  onJoinByCode,
  onSendNudge,
  onToggleRole,
}: CareCircleViewProps) {
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [nudgeText, setNudgeText] = useState('');
  const [copied, setCopied] = useState(false);
  const [joining, setJoining] = useState(false);
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const handleCopyCode = async () => {
    if (!activePlan?.joinCode) return;
    try {
      await navigator.clipboard.writeText(activePlan.joinCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard blocked
    }
  };

  const handleJoin = async () => {
    setFeedback(null);
    setJoining(true);
    try {
      await onJoinByCode(joinCodeInput);
      setJoinCodeInput('');
      setFeedback({ type: 'ok', text: 'Connected to CareCircle plan. You can now view progress and send check-ins.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not join that CareCircle code.',
      });
    } finally {
      setJoining(false);
    }
  };

  const handleSend = async (msg?: string) => {
    const text = (msg ?? nudgeText).trim();
    if (!text) return;
    setFeedback(null);
    setSending(true);
    try {
      await onSendNudge(text);
      if (!msg) setNudgeText('');
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not send check-in message.',
      });
    } finally {
      setSending(false);
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-6 bg-white border border-[#E2E8E5] rounded-2xl p-8 flex flex-col justify-center space-y-5">
          <p className="text-xs font-medium text-[#0F6A63]">CareCircle Family Relay</p>
          <h1 className="font-display text-3xl font-bold text-[#142321] leading-tight">
            Shared accountability without sharing passwords.
          </h1>
          <p className="text-sm text-[#526561] leading-relaxed">
            In real homes, elderly and post-surgery patients recover best when a trusted family
            member helps coordinate follow-ups. Sign in with Google to generate a private join code
            or join a loved one&apos;s recovery plan.
          </p>
          <div>
            <button
              type="button"
              onClick={onSignIn}
              className="px-5 py-3 rounded-lg bg-[#0F6A63] text-white text-sm font-medium hover:bg-[#0B534D] transition-colors cursor-pointer"
            >
              Sign in with Google
            </button>
          </div>
        </div>
        <div className="lg:col-span-6 rounded-2xl overflow-hidden border border-[#E2E8E5] min-h-[280px] bg-[#E8F3F1]">
          <img
            src={IMAGE_ASSETS.caregiverSupport}
            alt="Family caregiver supporting a recovering parent at home"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E2E8E5] pb-5">
        <div>
          <p className="text-xs font-medium text-[#0F6A63]">CareCircle Family Relay</p>
          <h1 className="font-display text-2xl font-bold text-[#142321] mt-1">
            Coordinate recovery together
          </h1>
          <p className="text-sm text-[#526561] mt-1">
            Patients keep full ownership of their discharge sheet; linked caregivers can track progress and send warm check-ins.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-[#F0F3F2] rounded-lg self-start">
          {(['patient', 'caregiver'] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => onToggleRole(r)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors capitalize whitespace-nowrap cursor-pointer ${
                userRole === r
                  ? 'bg-white text-[#142321] shadow-sm'
                  : 'text-[#526561] hover:text-[#142321]'
              }`}
            >
              {r} view
            </button>
          ))}
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-xl border p-4 text-sm ${
            feedback.type === 'ok'
              ? 'bg-[#ECFDF5] border-[#257A4B]/30 text-[#257A4B]'
              : 'bg-[#FEF2F2] border-[#B91C1C]/30 text-[#B91C1C]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 space-y-6">
          {activePlan && isOwner && (
            <div className="bg-white border border-[#E2E8E5] rounded-2xl p-6 space-y-4">
              <div className="flex items-center gap-2 text-[#0F6A63]">
                <ShieldCheck className="w-4 h-4" />
                <h2 className="font-display text-sm font-semibold text-[#142321]">
                  Share this recovery plan
                </h2>
              </div>
              <p className="text-xs text-[#526561] leading-relaxed">
                Give this code to a trusted family member. They can sign in on their own device to
                view your verified checklist and send encouragement.
              </p>
              <div className="flex items-center justify-between gap-3 rounded-xl bg-[#F6F8F7] border border-[#E2E8E5] px-4 py-3">
                <span className="font-mono text-xl font-semibold tracking-wider text-[#142321] tabular-nums">
                  {activePlan.joinCode}
                </span>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F6A63] text-white text-xs font-medium hover:bg-[#0B534D] transition-colors cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </div>

              <div className="pt-2 border-t border-[#E2E8E5] space-y-2">
                <p className="text-xs font-medium text-[#526561] flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5" />
                  Linked Caregivers ({linkedCaregivers.length})
                </p>
                {linkedCaregivers.length === 0 ? (
                  <p className="text-xs text-[#526561]">
                    No caregivers linked yet. Share your code above to invite someone.
                  </p>
                ) : (
                  <ul className="space-y-1.5">
                    {linkedCaregivers.map((conn) => (
                      <li
                        key={conn.id}
                        className="text-xs text-[#142321] flex items-center justify-between py-1"
                      >
                        <span>{conn.caregiverName}</span>
                        <span className="text-[#257A4B]">Connected</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          <div className="bg-white border border-[#E2E8E5] rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-2 text-[#0F6A63]">
              <UserPlus className="w-4 h-4" />
              <h2 className="font-display text-sm font-semibold text-[#142321]">
                Join a family member&apos;s plan
              </h2>
            </div>
            <p className="text-xs text-[#526561] leading-relaxed">
              Enter the CareCircle code shared by the patient (example format: WC-7K4M).
            </p>
            <div className="flex gap-2">
              <input
                type="text"
                maxLength={16}
                value={joinCodeInput}
                onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                placeholder="WC-XXXX"
                className="flex-1 rounded-lg border border-[#E2E8E5] px-3 py-2 font-mono text-sm uppercase tracking-wider text-[#142321] focus:outline-none focus:ring-2 focus:ring-[#0F6A63]/30"
              />
              <button
                type="button"
                disabled={joining || !joinCodeInput.trim()}
                onClick={handleJoin}
                className="px-4 py-2 rounded-lg bg-[#0F6A63] text-white text-xs font-medium hover:bg-[#0B534D] transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                {joining ? 'Joining…' : 'Connect'}
              </button>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 bg-white border border-[#E2E8E5] rounded-2xl p-6 space-y-5">
          <div className="flex items-center justify-between gap-2 pb-4 border-b border-[#E2E8E5]">
            <div className="flex items-center gap-2">
              <HeartHandshake className="w-4 h-4 text-[#0F6A63]" />
              <h2 className="font-display text-base font-semibold text-[#142321]">
                CareCircle Check-In Feed
              </h2>
            </div>
            <span className="text-xs text-[#526561]">+10 XP per check-in</span>
          </div>

          {!activePlan ? (
            <p className="text-sm text-[#526561] py-6 text-center">
              Activate a verified discharge plan or join a family code to start sending check-ins.
            </p>
          ) : (
            <>
              <div className="space-y-3 max-h-[300px] overflow-y-auto pr-1">
                {nudges.length === 0 ? (
                  <p className="text-xs text-[#526561] py-6 text-center">
                    No check-ins yet. Send a quick note below to brighten today&apos;s recovery.
                  </p>
                ) : (
                  nudges.map((nudge) => (
                    <div
                      key={nudge.id}
                      className="rounded-xl bg-[#F6F8F7] border border-[#E2E8E5] p-4 space-y-1"
                    >
                      <div className="flex items-center gap-2 text-xs text-[#526561]">
                        <span className="font-medium text-[#142321]">{nudge.senderName}</span>
                        <span aria-hidden="true">·</span>
                        <span className="capitalize">{nudge.senderRole}</span>
                      </div>
                      <p className="text-sm text-[#142321] leading-relaxed">{nudge.message}</p>
                    </div>
                  ))
                )}
              </div>

              <div className="space-y-3 pt-2 border-t border-[#E2E8E5]">
                <div className="flex flex-wrap gap-2">
                  {QUICK_NUDGES.map((msg) => (
                    <button
                      key={msg}
                      type="button"
                      disabled={sending}
                      onClick={() => handleSend(msg)}
                      className="text-left text-xs px-3 py-1.5 rounded-lg border border-[#E2E8E5] bg-[#F6F8F7] text-[#142321] hover:bg-[#E8F3F1] hover:border-[#0F6A63]/30 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {msg}
                    </button>
                  ))}
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={280}
                    value={nudgeText}
                    onChange={(e) => setNudgeText(e.target.value)}
                    placeholder="Write an encouraging check-in note..."
                    className="flex-1 rounded-lg border border-[#E2E8E5] px-3 py-2 text-sm text-[#142321] focus:outline-none focus:ring-2 focus:ring-[#0F6A63]/30"
                  />
                  <button
                    type="button"
                    disabled={sending || !nudgeText.trim()}
                    onClick={() => handleSend()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F6A63] text-white text-xs font-medium hover:bg-[#0B534D] transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Send
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
