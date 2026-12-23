import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellOff,
  CalendarPlus,
  CheckCircle2,
  Circle,
  Plus,
  Printer,
  Search,
  Trash2,
} from 'lucide-react';
import { downloadAppointmentIcs } from '../lib/gamification';
import {
  CATEGORY_LABELS,
  SLOT_LABELS,
  type ChecklistItem,
  type InstructionCategory,
  type RecoveryPlan,
  type ScheduleSlot,
} from '../types';

interface ChecklistViewProps {
  isAuthenticated: boolean;
  plans: RecoveryPlan[];
  activePlan: RecoveryPlan | null;
  isOwner: boolean;
  items: ChecklistItem[];
  onSelectPlan: (planId: string) => void;
  onToggleComplete: (item: ChecklistItem) => Promise<void>;
  onToggleReminder: (item: ChecklistItem) => Promise<void>;
  onSaveNotes: (item: ChecklistItem, notes: string) => Promise<void>;
  onAddManualItem: (params: {
    category: InstructionCategory;
    text: string;
    scheduleSlot: ScheduleSlot;
    dueDate: string;
    dueTime: string;
  }) => Promise<void>;
  onDeleteItem: (itemId: string) => Promise<void>;
  onNavigateScan: () => void;
  onSignIn: () => void;
}

const SLOT_ORDER: ScheduleSlot[] = [
  'morning',
  'afternoon',
  'evening',
  'bedtime',
  'appointment',
  'as_needed',
  'warning',
];

export function ChecklistView({
  isAuthenticated,
  plans,
  activePlan,
  isOwner,
  items,
  onSelectPlan,
  onToggleComplete,
  onToggleReminder,
  onSaveNotes,
  onAddManualItem,
  onDeleteItem,
  onNavigateScan,
  onSignIn,
}: ChecklistViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | InstructionCategory>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'completed'>('all');
  const [showAddForm, setShowAddForm] = useState(false);
  const [notifStatus, setNotifStatus] = useState<string>(
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');

  const [newText, setNewText] = useState('');
  const [newCategory, setNewCategory] = useState<InstructionCategory>('medication');
  const [newSlot, setNewSlot] = useState<ScheduleSlot>('morning');
  const [newDate, setNewDate] = useState('');
  const [newTime, setNewTime] = useState('');
  const [savingNew, setSavingNew] = useState(false);

  const requestBrowserNotifications = async () => {
    if (typeof Notification === 'undefined') {
      setNotifStatus('unsupported');
      return;
    }
    try {
      const permission = await Notification.requestPermission();
      setNotifStatus(permission);
    } catch {
      setNotifStatus('denied');
    }
  };

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (statusFilter === 'pending' && item.completed) return false;
      if (statusFilter === 'completed' && !item.completed) return false;
      if (q && !item.text.toLowerCase().includes(q) && !item.notes.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [items, searchQuery, categoryFilter, statusFilter]);

  const grouped = useMemo(() => {
    return SLOT_ORDER.map((slot) => ({
      slot,
      label: SLOT_LABELS[slot],
      items: filteredItems.filter((i) => i.scheduleSlot === slot),
    })).filter((g) => g.items.length > 0);
  }, [filteredItems]);

  const handleCreateManual = async () => {
    if (!newText.trim()) return;
    setSavingNew(true);
    try {
      await onAddManualItem({
        category: newCategory,
        text: newText.trim(),
        scheduleSlot: newSlot,
        dueDate: newDate.trim(),
        dueTime: newTime.trim(),
      });
      setNewText('');
      setNewDate('');
      setNewTime('');
      setShowAddForm(false);
    } finally {
      setSavingNew(false);
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="bg-white border border-[#E2E8E5] rounded-2xl p-10 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-[#142321]">
          Sign in to manage your recovery checklist
        </h1>
        <p className="text-sm text-[#526561] max-w-md mx-auto">
          Your verified discharge checklists, appointment reminders, and family check-ins sync
          securely to your account so you can access them on any device.
        </p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={onSignIn}
            className="px-5 py-2.5 rounded-lg bg-[#0F6A63] text-white text-sm font-medium hover:bg-[#0B534D] transition-colors cursor-pointer"
          >
            Sign in with Google
          </button>
          <button
            type="button"
            onClick={onNavigateScan}
            className="px-5 py-2.5 rounded-lg border border-[#E2E8E5] text-[#142321] text-sm font-medium hover:bg-[#F6F8F7] transition-colors cursor-pointer"
          >
            Try OCR scanner first
          </button>
        </div>
      </div>
    );
  }

  if (!activePlan) {
    return (
      <div className="bg-white border border-[#E2E8E5] rounded-2xl p-10 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-[#142321]">
          No verified recovery plan yet
        </h1>
        <p className="text-sm text-[#526561] max-w-md mx-auto">
          Upload a discharge summary photo, paste printed discharge text, or test our fictional
          sample sheet to build your organized follow-up checklist.
        </p>
        <button
          type="button"
          onClick={onNavigateScan}
          className="px-5 py-2.5 rounded-lg bg-[#0F6A63] text-white text-sm font-medium hover:bg-[#0B534D] transition-colors cursor-pointer"
        >
          Scan discharge summary
        </button>
      </div>
    );
  }

  const actionable = items.filter((i) => i.category !== 'warning_sign');
  const doneCount = actionable.filter((i) => i.completed).length;
  const pct = actionable.length ? Math.round((doneCount / actionable.length) * 100) : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-[#E2E8E5] pb-5">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#526561]">
            <span>{isOwner ? 'Owner plan' : 'CareCircle shared plan'}</span>
            <span aria-hidden="true">·</span>
            <span>{activePlan.facilityName || 'Hospital discharge summary'}</span>
            {activePlan.dischargeDate && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{activePlan.dischargeDate}</span>
              </>
            )}
          </div>
          <h1 className="font-display text-2xl font-bold text-[#142321]">
            {activePlan.title}
          </h1>
          <p className="text-xs text-[#257A4B]">
            Verified verbatim by {activePlan.verifiedByName || 'patient/caregiver'} · {pct}% complete ({doneCount}/{actionable.length})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          {plans.length > 1 && (
            <select
              value={activePlan.id}
              onChange={(e) => onSelectPlan(e.target.value)}
              className="rounded-lg border border-[#E2E8E5] bg-white px-3 py-2 text-xs font-medium text-[#142321]"
            >
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={requestBrowserNotifications}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E2E8E5] bg-white text-xs font-medium text-[#142321] hover:bg-[#F6F8F7] transition-colors whitespace-nowrap cursor-pointer"
          >
            <Bell className="w-3.5 h-3.5" />
            {notifStatus === 'granted' ? 'Alerts enabled' : 'Enable reminders'}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E2E8E5] bg-white text-xs font-medium text-[#142321] hover:bg-[#F6F8F7] transition-colors whitespace-nowrap cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            Print sheet
          </button>
          {isOwner && (
            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0F6A63] text-white text-xs font-medium hover:bg-[#0B534D] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add item
            </button>
          )}
        </div>
      </div>

      <div className="bg-white border border-[#E2E8E5] rounded-xl p-4 space-y-2 print-flat">
        <div className="flex items-center justify-between text-xs text-[#526561]">
          <span>Recovery Checklist Progress</span>
          <span className="font-mono tabular-nums text-[#142321] font-medium">{pct}%</span>
        </div>
        <div className="h-2 rounded-full bg-[#EDF2F0] overflow-hidden">
          <div
            className="h-full bg-[#0F6A63] rounded-full transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      {showAddForm && isOwner && (
        <div className="bg-white border border-[#E2E8E5] rounded-2xl p-5 space-y-4 no-print">
          <h2 className="font-display text-sm font-semibold text-[#142321]">
            Add a printed instruction line
          </h2>
          <textarea
            rows={2}
            maxLength={600}
            value={newText}
            onChange={(e) => setNewText(e.target.value)}
            placeholder="Copy the exact printed instruction or follow-up appointment..."
            className="w-full rounded-lg border border-[#E2E8E5] px-3 py-2 text-sm text-[#142321]"
          />
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <select
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value as InstructionCategory)}
              className="rounded-lg border border-[#E2E8E5] px-2.5 py-2 text-xs bg-white"
            >
              {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            <select
              value={newSlot}
              onChange={(e) => setNewSlot(e.target.value as ScheduleSlot)}
              className="rounded-lg border border-[#E2E8E5] px-2.5 py-2 text-xs bg-white"
            >
              {Object.entries(SLOT_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="Date (YYYY-MM-DD)"
              value={newDate}
              onChange={(e) => setNewDate(e.target.value)}
              className="rounded-lg border border-[#E2E8E5] px-2.5 py-2 text-xs font-mono"
            />
            <input
              type="text"
              placeholder="Time (e.g. 09:00 AM)"
              value={newTime}
              onChange={(e) => setNewTime(e.target.value)}
              className="rounded-lg border border-[#E2E8E5] px-2.5 py-2 text-xs font-mono"
            />
          </div>
          <div className="flex items-center gap-2 justify-end">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-4 py-2 rounded-lg border border-[#E2E8E5] text-xs font-medium text-[#526561] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={savingNew || !newText.trim()}
              onClick={handleCreateManual}
              className="px-4 py-2 rounded-lg bg-[#0F6A63] text-white text-xs font-medium disabled:opacity-50 cursor-pointer"
            >
              {savingNew ? 'Saving…' : 'Save to checklist'}
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 no-print">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F0F3F2] rounded-lg">
          {(['all', 'pending', 'completed'] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                statusFilter === status
                  ? 'bg-white text-[#142321] shadow-sm'
                  : 'text-[#526561] hover:text-[#142321]'
              }`}
            >
              {status === 'all' ? 'All items' : status === 'pending' ? 'Remaining' : 'Completed'}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'all' | InstructionCategory)}
            className="rounded-lg border border-[#E2E8E5] bg-white px-3 py-2 text-xs text-[#142321]"
          >
            <option value="all">All categories</option>
            {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#7A8F8A] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search instructions..."
              className="pl-8 pr-3 py-2 rounded-lg border border-[#E2E8E5] bg-white text-xs text-[#142321] w-48 focus:outline-none focus:ring-2 focus:ring-[#0F6A63]/30"
            />
          </div>
        </div>
      </div>

      {grouped.length === 0 ? (
        <div className="bg-white border border-[#E2E8E5] rounded-2xl p-8 text-center text-sm text-[#526561]">
          No checklist items match your current filter.
        </div>
      ) : (
        <div className="space-y-6">
          {grouped.map((group) => {
            const isWarning = group.slot === 'warning';
            return (
              <section
                key={group.slot}
                className={`rounded-2xl border overflow-hidden print-flat ${
                  isWarning ? 'bg-[#FEF7F7] border-[#B91C1C]/25' : 'bg-white border-[#E2E8E5]'
                }`}
              >
                <div
                  className={`px-5 py-3.5 border-b flex items-center justify-between gap-2 ${
                    isWarning ? 'border-[#B91C1C]/20' : 'border-[#E2E8E5]'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {isWarning && <AlertTriangle className="w-4 h-4 text-[#B91C1C]" />}
                    <h2
                      className={`font-display text-sm font-semibold ${
                        isWarning ? 'text-[#B91C1C]' : 'text-[#142321]'
                      }`}
                    >
                      {group.label}
                    </h2>
                  </div>
                  <span className="font-mono text-xs text-[#526561] tabular-nums">
                    {group.items.length} {group.items.length === 1 ? 'item' : 'items'}
                  </span>
                </div>

                <div className={`divide-y ${isWarning ? 'divide-[#B91C1C]/15' : 'divide-[#E2E8E5]'}`}>
                  {group.items.map((item) => (
                    <div key={item.id} className="p-5 flex items-start gap-3.5">
                      {!isWarning ? (
                        <button
                          type="button"
                          onClick={() => onToggleComplete(item)}
                          aria-label={item.completed ? 'Mark incomplete' : 'Mark completed'}
                          className="mt-0.5 min-w-[24px] min-h-[24px] flex items-center justify-center cursor-pointer shrink-0"
                        >
                          {item.completed ? (
                            <CheckCircle2 className="w-5 h-5 text-[#257A4B]" />
                          ) : (
                            <Circle className="w-5 h-5 text-[#9AAEA9] hover:text-[#0F6A63]" />
                          )}
                        </button>
                      ) : (
                        <AlertTriangle className="w-4 h-4 text-[#B91C1C] mt-1 shrink-0" />
                      )}

                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#526561]">
                          <span className={isWarning ? 'text-[#B91C1C] font-medium' : ''}>
                            {CATEGORY_LABELS[item.category]}
                          </span>
                          {(item.dueDate || item.dueTime) && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums text-[#142321]">
                                {[item.dueDate, item.dueTime].filter(Boolean).join(' ')}
                              </span>
                            </>
                          )}
                          {!isWarning && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">+{item.xpValue} XP</span>
                            </>
                          )}
                        </div>

                        <p
                          className={`text-sm leading-relaxed ${
                            item.completed ? 'text-[#526561] line-through' : 'text-[#142321]'
                          }`}
                        >
                          {item.text}
                        </p>

                        {editingNoteId === item.id ? (
                          <div className="flex flex-wrap items-center gap-2 pt-2 no-print">
                            <input
                              type="text"
                              maxLength={300}
                              value={noteDraft}
                              onChange={(e) => setNoteDraft(e.target.value)}
                              placeholder="Add a brief care log note..."
                              className="flex-1 min-w-[180px] rounded-lg border border-[#E2E8E5] px-3 py-1.5 text-xs"
                            />
                            <button
                              type="button"
                              onClick={async () => {
                                await onSaveNotes(item, noteDraft);
                                setEditingNoteId(null);
                              }}
                              className="px-3 py-1.5 rounded-lg bg-[#0F6A63] text-white text-xs font-medium cursor-pointer"
                            >
                              Save note
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingNoteId(null)}
                              className="px-3 py-1.5 rounded-lg border border-[#E2E8E5] text-xs text-[#526561] cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          item.notes && (
                            <p className="text-xs text-[#0F6A63] bg-[#E8F3F1]/60 rounded-lg px-3 py-1.5 inline-block">
                              Note: {item.notes}
                            </p>
                          )
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0 no-print">
                        {item.category === 'appointment' && (
                          <button
                            type="button"
                            onClick={() => downloadAppointmentIcs(item, activePlan.title)}
                            title="Download calendar reminder (.ics)"
                            className="p-2 rounded-lg text-[#0F6A63] hover:bg-[#E8F3F1] transition-colors cursor-pointer"
                          >
                            <CalendarPlus className="w-4 h-4" />
                          </button>
                        )}

                        {isOwner && !isWarning && (
                          <button
                            type="button"
                            onClick={() => onToggleReminder(item)}
                            title={item.reminderEnabled ? 'Reminder enabled' : 'Reminder paused'}
                            className={`p-2 rounded-lg transition-colors cursor-pointer ${
                              item.reminderEnabled
                                ? 'text-[#0F6A63] hover:bg-[#E8F3F1]'
                                : 'text-[#9AAEA9] hover:bg-[#F0F3F2]'
                            }`}
                          >
                            {item.reminderEnabled ? (
                              <Bell className="w-4 h-4" />
                            ) : (
                              <BellOff className="w-4 h-4" />
                            )}
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            setEditingNoteId(item.id);
                            setNoteDraft(item.notes || '');
                          }}
                          className="px-2 py-1 text-xs text-[#526561] hover:text-[#142321] cursor-pointer"
                        >
                          Note
                        </button>

                        {isOwner && (
                          <button
                            type="button"
                            onClick={() => onDeleteItem(item.id)}
                            title="Remove item"
                            className="p-2 rounded-lg text-[#9AAEA9] hover:text-[#B91C1C] hover:bg-[#FEF2F2] transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
