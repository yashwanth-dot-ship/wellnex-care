import { useState, type ChangeEvent } from 'react';
import {
  AlertCircle,
  CheckSquare,
  FileText,
  Loader2,
  Plus,
  ShieldCheck,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  CATEGORY_LABELS,
  IMAGE_ASSETS,
  SAMPLE_DISCHARGE_TEXT,
  SLOT_LABELS,
  type ExtractedDraftItem,
  type ExtractionResult,
  type InstructionCategory,
  type ScheduleSlot,
} from '../types';

interface ScanVerifyViewProps {
  isAuthenticated: boolean;
  defaultVerifierName: string;
  onSignIn: () => void;
  onActivatePlan: (params: {
    title: string;
    patientLabel: string;
    facilityName: string;
    dischargeDate: string;
    rawTranscript: string;
    verifiedByName: string;
    draftItems: ExtractedDraftItem[];
  }) => Promise<void>;
}

const CATEGORIES: InstructionCategory[] = [
  'medication',
  'appointment',
  'activity',
  'diet',
  'wound_care',
  'warning_sign',
  'other',
];

const SLOTS: ScheduleSlot[] = [
  'morning',
  'afternoon',
  'evening',
  'bedtime',
  'appointment',
  'as_needed',
  'warning',
];

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      if (typeof result === 'string') {
        resolve(result);
      } else {
        reject(new Error('Could not read file contents.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(file);
  });
}

export function ScanVerifyView({
  isAuthenticated,
  defaultVerifierName,
  onSignIn,
  onActivatePlan,
}: ScanVerifyViewProps) {
  const [inputMode, setInputMode] = useState<'upload' | 'paste'>('upload');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [rawText, setRawText] = useState('');
  const [extracting, setExtracting] = useState(false);
  const [activating, setActivating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [extracted, setExtracted] = useState<ExtractionResult | null>(null);
  const [planTitle, setPlanTitle] = useState('');
  const [patientLabel, setPatientLabel] = useState('');
  const [facilityName, setFacilityName] = useState('');
  const [dischargeDate, setDischargeDate] = useState('');
  const [verifierName, setVerifierName] = useState(defaultVerifierName);
  const [draftItems, setDraftItems] = useState<ExtractedDraftItem[]>([]);
  const [humanAttestation, setHumanAttestation] = useState(false);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    setErrorMsg(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(file.type)) {
      setErrorMsg('Please select a JPG, PNG, WebP image, or PDF discharge summary.');
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      setErrorMsg('File exceeds 6 MB. Please upload a smaller scan or clear photo.');
      return;
    }
    setSelectedFile(file);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    if (file.type.startsWith('image/')) {
      setPreviewUrl(URL.createObjectURL(file));
    } else {
      setPreviewUrl(null);
    }
  };

  const runOcrExtraction = async (overrideText?: string) => {
    setErrorMsg(null);
    setExtracting(true);
    try {
      let body: Record<string, string> = {};
      const textToUse = overrideText ?? rawText;

      if (overrideText !== undefined || inputMode === 'paste') {
        if (!textToUse.trim()) {
          setErrorMsg('Please paste your discharge summary text first.');
          setExtracting(false);
          return;
        }
        body = { rawText: textToUse.trim() };
      } else {
        if (!selectedFile) {
          setErrorMsg('Please choose a discharge summary image or PDF file.');
          setExtracting(false);
          return;
        }
        const dataUrl = await fileToBase64(selectedFile);
        body = { base64Data: dataUrl, mimeType: selectedFile.type };
      }

      const response = await fetch('/api/extract-discharge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error || 'OCR extraction failed. Please try again.');
      }

      const result = data as ExtractionResult;
      setExtracted(result);
      setPlanTitle(result.suggestedTitle || 'Hospital Discharge Plan');
      setPatientLabel(result.patientLabel || 'Self');
      setFacilityName(result.facilityName || '');
      setDischargeDate(result.dischargeDate || '');
      setVerifierName(defaultVerifierName || 'Patient / Caregiver');
      setHumanAttestation(false);
      setDraftItems(
        result.items.map((item, idx) => ({
          ...item,
          tempId: `draft-${Date.now()}-${idx}`,
          checked: false,
        }))
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to extract document text.');
    } finally {
      setExtracting(false);
    }
  };

  const handleLoadSample = () => {
    setInputMode('paste');
    setRawText(SAMPLE_DISCHARGE_TEXT);
    setErrorMsg(null);
    runOcrExtraction(SAMPLE_DISCHARGE_TEXT);
  };

  const updateDraftItem = (tempId: string, patch: Partial<ExtractedDraftItem>) => {
    setDraftItems((prev) => prev.map((it) => (it.tempId === tempId ? { ...it, ...patch } : it)));
  };

  const removeDraftItem = (tempId: string) => {
    setDraftItems((prev) => prev.filter((it) => it.tempId !== tempId));
  };

  const addBlankItem = () => {
    setDraftItems((prev) => [
      ...prev,
      {
        tempId: `manual-${Date.now()}`,
        category: 'other',
        text: '',
        sourceExcerpt: 'Added manually during patient verification',
        scheduleSlot: 'as_needed',
        dueDate: '',
        dueTime: '',
        checked: false,
      },
    ]);
  };

  const verifyAllItems = () => {
    setDraftItems((prev) => prev.map((it) => ({ ...it, checked: true })));
  };

  const allChecked = draftItems.length > 0 && draftItems.every((it) => it.checked && it.text.trim().length > 0);
  const canActivate = allChecked && humanAttestation && planTitle.trim().length > 0;

  const handleActivate = async () => {
    if (!canActivate) return;
    setErrorMsg(null);
    setActivating(true);
    try {
      await onActivatePlan({
        title: planTitle.trim(),
        patientLabel: patientLabel.trim() || 'Self',
        facilityName: facilityName.trim(),
        dischargeDate: dischargeDate.trim(),
        rawTranscript: extracted?.rawTranscript || rawText,
        verifiedByName: verifierName.trim() || defaultVerifierName || 'Patient',
        draftItems: draftItems.filter((it) => it.text.trim().length > 0),
      });
      setExtracted(null);
      setDraftItems([]);
      setSelectedFile(null);
      setRawText('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save verified plan.');
    } finally {
      setActivating(false);
    }
  };

  if (extracted) {
    const checkedCount = draftItems.filter((i) => i.checked).length;

    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E2E8E5] pb-5">
          <div>
            <p className="text-xs font-medium text-[#B45309]">
              Step 2 of 2 · Paper-to-Plan Verification Gate
            </p>
            <h1 className="font-display text-2xl font-bold text-[#142321] mt-1">
              Verify every extracted line against your discharge sheet
            </h1>
            <p className="text-sm text-[#526561] mt-1">
              Fix any OCR typo before activating. Nothing enters your reminders until you check and confirm it.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setExtracted(null);
              setDraftItems([]);
              setHumanAttestation(false);
            }}
            className="px-4 py-2 rounded-lg border border-[#E2E8E5] bg-white text-xs font-medium text-[#142321] hover:bg-[#F6F8F7] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Start over
          </button>
        </div>

        {errorMsg && (
          <div className="rounded-xl border border-[#B91C1C]/30 bg-[#FEF2F2] p-4 flex items-start gap-2.5 text-sm text-[#B91C1C]">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="bg-white border border-[#E2E8E5] rounded-2xl p-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <label className="block">
            <span className="text-xs font-medium text-[#526561]">Plan title</span>
            <input
              type="text"
              maxLength={120}
              value={planTitle}
              onChange={(e) => setPlanTitle(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-[#E2E8E5] px-3 py-2 text-sm text-[#142321] focus:outline-none focus:ring-2 focus:ring-[#0F6A63]/30"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-[#526561]">Patient label</span>
            <input
              type="text"
              maxLength={100}
              value={patientLabel}
              onChange={(e) => setPatientLabel(e.target.value)}
              placeholder="e.g. Self or Dad"
              className="mt-1.5 w-full rounded-lg border border-[#E2E8E5] px-3 py-2 text-sm text-[#142321] focus:outline-none focus:ring-2 focus:ring-[#0F6A63]/30"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-[#526561]">Hospital / facility</span>
            <input
              type="text"
              maxLength={140}
              value={facilityName}
              onChange={(e) => setFacilityName(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-[#E2E8E5] px-3 py-2 text-sm text-[#142321] focus:outline-none focus:ring-2 focus:ring-[#0F6A63]/30"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-[#526561]">Verified by</span>
            <input
              type="text"
              maxLength={100}
              value={verifierName}
              onChange={(e) => setVerifierName(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-[#E2E8E5] px-3 py-2 text-sm text-[#142321] focus:outline-none focus:ring-2 focus:ring-[#0F6A63]/30"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 bg-white border border-[#E2E8E5] rounded-2xl p-5 space-y-4 lg:sticky lg:top-24">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E2E8E5]">
              <h2 className="font-display text-sm font-semibold text-[#142321]">
                Original Source Transcript
              </h2>
              <span className="text-xs text-[#526561]">Read-only audit</span>
            </div>

            {previewUrl && (
              <div className="rounded-xl overflow-hidden border border-[#E2E8E5] bg-[#F6F8F7]">
                <img
                  src={previewUrl}
                  alt="Uploaded discharge summary preview"
                  className="w-full h-auto max-h-[280px] object-contain"
                />
              </div>
            )}

            <pre className="whitespace-pre-wrap font-mono text-xs text-[#374845] leading-relaxed bg-[#F6F8F7] rounded-xl p-4 max-h-[420px] overflow-y-auto border border-[#E2E8E5]">
              {extracted.rawTranscript || rawText}
            </pre>
          </div>

          <div className="lg:col-span-7 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-[#526561] tabular-nums">
                {checkedCount} of {draftItems.length} items verified
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={verifyAllItems}
                  className="px-3 py-1.5 rounded-lg bg-[#E8F3F1] text-[#0F6A63] text-xs font-medium hover:bg-[#D7EBE7] transition-colors whitespace-nowrap cursor-pointer"
                >
                  Check all reviewed
                </button>
                <button
                  type="button"
                  onClick={addBlankItem}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2E8E5] bg-white text-[#142321] text-xs font-medium hover:bg-[#F6F8F7] transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add line
                </button>
              </div>
            </div>

            <div className="space-y-3">
              {draftItems.map((item) => (
                <div
                  key={item.tempId}
                  className={`bg-white rounded-xl border p-4 space-y-3 transition-colors ${
                    item.checked ? 'border-[#257A4B]/50' : 'border-[#E2E8E5]'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <button
                      type="button"
                      onClick={() => updateDraftItem(item.tempId, { checked: !item.checked })}
                      className="mt-0.5 text-[#0F6A63] min-w-[24px] min-h-[24px] flex items-center justify-center cursor-pointer"
                      aria-label={item.checked ? 'Mark line unverified' : 'Mark line verified'}
                    >
                      {item.checked ? (
                        <CheckSquare className="w-5 h-5 text-[#257A4B]" />
                      ) : (
                        <Square className="w-5 h-5 text-[#8A9D98]" />
                      )}
                    </button>

                    <div className="flex-1 space-y-2.5 min-w-0">
                      <textarea
                        rows={2}
                        maxLength={600}
                        value={item.text}
                        onChange={(e) => updateDraftItem(item.tempId, { text: e.target.value })}
                        placeholder="Exact printed instruction..."
                        className="w-full rounded-lg border border-[#E2E8E5] px-3 py-2 text-sm text-[#142321] focus:outline-none focus:ring-2 focus:ring-[#0F6A63]/30"
                      />

                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                        <select
                          value={item.category}
                          onChange={(e) =>
                            updateDraftItem(item.tempId, {
                              category: e.target.value as InstructionCategory,
                            })
                          }
                          className="rounded-lg border border-[#E2E8E5] px-2.5 py-1.5 text-xs text-[#142321] bg-white"
                        >
                          {CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {CATEGORY_LABELS[c]}
                            </option>
                          ))}
                        </select>

                        <select
                          value={item.scheduleSlot}
                          onChange={(e) =>
                            updateDraftItem(item.tempId, {
                              scheduleSlot: e.target.value as ScheduleSlot,
                            })
                          }
                          className="rounded-lg border border-[#E2E8E5] px-2.5 py-1.5 text-xs text-[#142321] bg-white"
                        >
                          {SLOTS.map((s) => (
                            <option key={s} value={s}>
                              {SLOT_LABELS[s]}
                            </option>
                          ))}
                        </select>

                        <input
                          type="text"
                          value={item.dueDate}
                          maxLength={30}
                          placeholder="Date (YYYY-MM-DD)"
                          onChange={(e) => updateDraftItem(item.tempId, { dueDate: e.target.value })}
                          className="rounded-lg border border-[#E2E8E5] px-2.5 py-1.5 text-xs font-mono text-[#142321]"
                        />

                        <input
                          type="text"
                          value={item.dueTime}
                          maxLength={20}
                          placeholder="Time (08:00 AM)"
                          onChange={(e) => updateDraftItem(item.tempId, { dueTime: e.target.value })}
                          className="rounded-lg border border-[#E2E8E5] px-2.5 py-1.5 text-xs font-mono text-[#142321]"
                        />
                      </div>

                      {item.sourceExcerpt && (
                        <p className="text-[11px] text-[#526561]">
                          OCR source line: “{item.sourceExcerpt}”
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => removeDraftItem(item.tempId)}
                      aria-label="Remove line"
                      className="text-[#8A9D98] hover:text-[#B91C1C] p-1 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="bg-white border border-[#E2E8E5] rounded-2xl p-5 space-y-4">
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={humanAttestation}
                  onChange={(e) => setHumanAttestation(e.target.checked)}
                  className="mt-1 h-4 w-4 accent-[#0F6A63]"
                />
                <span className="text-xs text-[#142321] leading-relaxed">
                  I have compared every item above against the printed hospital discharge summary.
                  I understand WELLNEX CARE only organizes this text and does not interpret
                  instructions or recommend treatment.
                </span>
              </label>

              {!isAuthenticated ? (
                <button
                  type="button"
                  onClick={onSignIn}
                  className="w-full py-3 px-5 rounded-lg bg-[#0F6A63] text-white text-sm font-medium hover:bg-[#0B534D] transition-colors cursor-pointer"
                >
                  Sign in with Google to save verified checklist
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!canActivate || activating}
                  onClick={handleActivate}
                  className="w-full inline-flex items-center justify-center gap-2 py-3 px-5 rounded-lg bg-[#0F6A63] text-white text-sm font-medium hover:bg-[#0B534D] transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {activating ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Activating checklist…
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="w-4 h-4" />
                      Confirm &amp; Activate Plan (+30 XP)
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="space-y-2 max-w-2xl">
        <p className="text-xs font-medium text-[#0F6A63]">
          Step 1 of 2 · OCR Extraction Only
        </p>
        <h1 className="font-display text-3xl font-bold tracking-tight text-[#142321]">
          Scan your hospital discharge summary
        </h1>
        <p className="text-sm text-[#526561] leading-relaxed">
          Upload a clear photo or PDF of your discharge paper, or paste the printed text. Every
          extracted instruction will stop at our human verification gate before becoming a reminder.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-7 bg-white border border-[#E2E8E5] rounded-2xl p-6 space-y-6">
          <div className="inline-flex items-center gap-1 p-1 bg-[#F0F3F2] rounded-lg">
            <button
              type="button"
              onClick={() => setInputMode('upload')}
              className={`px-4 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                inputMode === 'upload'
                  ? 'bg-white text-[#142321] shadow-sm'
                  : 'text-[#526561] hover:text-[#142321]'
              }`}
            >
              Upload photo or PDF
            </button>
            <button
              type="button"
              onClick={() => setInputMode('paste')}
              className={`px-4 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                inputMode === 'paste'
                  ? 'bg-white text-[#142321] shadow-sm'
                  : 'text-[#526561] hover:text-[#142321]'
              }`}
            >
              Paste discharge text
            </button>
          </div>

          {errorMsg && (
            <div className="rounded-xl border border-[#B91C1C]/30 bg-[#FEF2F2] p-4 flex items-start gap-2.5 text-sm text-[#B91C1C]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {inputMode === 'upload' ? (
            <div className="space-y-4">
              <label className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-[#CBD6D3] bg-[#F6F8F7] px-6 py-12 text-center hover:border-[#0F6A63]/60 transition-colors cursor-pointer">
                <Upload className="w-7 h-7 text-[#0F6A63] mb-3" />
                <span className="text-sm font-medium text-[#142321]">
                  {selectedFile ? selectedFile.name : 'Choose a discharge summary file'}
                </span>
                <span className="text-xs text-[#526561] mt-1">
                  JPG, PNG, WebP, or PDF · Maximum 6 MB
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  onChange={handleFileChange}
                  className="sr-only"
                />
              </label>

              {previewUrl && (
                <div className="rounded-xl border border-[#E2E8E5] overflow-hidden bg-[#F6F8F7] p-2">
                  <img
                    src={previewUrl}
                    alt="Selected discharge summary"
                    className="w-full max-h-[240px] object-contain mx-auto"
                  />
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              <label className="block text-xs font-medium text-[#526561]">
                Printed discharge instructions
              </label>
              <textarea
                rows={10}
                maxLength={15000}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder="Paste verbatim discharge notes, prescribed timings, and follow-up visit dates here..."
                className="w-full rounded-xl border border-[#E2E8E5] bg-[#F6F8F7] p-4 text-sm text-[#142321] leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#0F6A63]/30"
              />
              <p className="text-xs text-[#526561] text-right tabular-nums">
                {rawText.length} / 15,000 characters
              </p>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              disabled={extracting}
              onClick={() => runOcrExtraction()}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#0F6A63] text-white text-sm font-medium hover:bg-[#0B534D] transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer"
            >
              {extracting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Reading with OCR…
                </>
              ) : (
                <>
                  <FileText className="w-4 h-4" />
                  Extract text for review
                </>
              )}
            </button>

            <button
              type="button"
              disabled={extracting}
              onClick={handleLoadSample}
              className="px-4 py-3 rounded-lg border border-[#E2E8E5] bg-white text-xs font-medium text-[#142321] hover:bg-[#F6F8F7] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
            >
              Try sample discharge sheet
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 flex flex-col gap-5">
          <div className="rounded-2xl overflow-hidden border border-[#E2E8E5] bg-[#E8F3F1] h-56">
            <img
              src={IMAGE_ASSETS.scanDesk}
              alt="Clean organized discharge folder, pen, reading glasses, and daily pill organizer"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>

          <div className="bg-white border border-[#E2E8E5] rounded-2xl p-6 space-y-4 flex-1">
            <h2 className="font-display text-base font-semibold text-[#142321]">
              How our safety boundary works
            </h2>
            <ol className="space-y-3 text-sm text-[#526561]">
              <li className="flex gap-3">
                <span className="font-mono text-xs text-[#0F6A63] tabular-nums mt-0.5">01.</span>
                <span>Verbatim OCR reads printed words, dates, and dosages exactly as shown.</span>
              </li>
              <li className="flex gap-3">
                <span className="font-mono text-xs text-[#0F6A63] tabular-nums mt-0.5">02.</span>
                <span>No AI interpretation, diagnosis, substitution, or treatment advice is added.</span>
              </li>
              <li className="flex gap-3">
                <span className="font-mono text-xs text-[#0F6A63] tabular-nums mt-0.5">03.</span>
                <span>You compare every extracted line side-by-side before reminders activate.</span>
              </li>
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
}
