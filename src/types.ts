export type InstructionCategory =
  | 'medication'
  | 'appointment'
  | 'activity'
  | 'diet'
  | 'wound_care'
  | 'warning_sign'
  | 'other';

export type ScheduleSlot =
  | 'morning'
  | 'afternoon'
  | 'evening'
  | 'bedtime'
  | 'appointment'
  | 'as_needed'
  | 'warning';

export type UserRole = 'patient' | 'caregiver';
export type PlanStatus = 'draft' | 'active' | 'archived';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  role: UserRole;
  xp: number;
  streakCount: number;
  lastCompletedDate: string;
  graceShieldWeek: string;
  totalCompletedTasks: number;
  badges: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RecoveryPlan {
  id: string;
  ownerId: string;
  title: string;
  patientLabel: string;
  facilityName: string;
  dischargeDate: string;
  rawTranscript: string;
  verified: boolean;
  verifiedByName: string;
  joinCode: string;
  status: PlanStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ChecklistItem {
  id: string;
  planId: string;
  ownerId: string;
  category: InstructionCategory;
  text: string;
  sourceExcerpt: string;
  scheduleSlot: ScheduleSlot;
  dueDate: string;
  dueTime: string;
  reminderEnabled: boolean;
  verified: boolean;
  completed: boolean;
  completedAt: string;
  xpValue: number;
  notes: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CareNudge {
  id: string;
  planId: string;
  senderUid: string;
  senderName: string;
  senderRole: UserRole;
  message: string;
  createdAt?: unknown;
}

export interface CareConnection {
  id: string;
  planId: string;
  ownerId: string;
  caregiverUid: string;
  caregiverName: string;
  planTitle: string;
  joinCode: string;
  createdAt?: unknown;
}

export interface ExtractedDraftItem {
  tempId: string;
  category: InstructionCategory;
  text: string;
  sourceExcerpt: string;
  scheduleSlot: ScheduleSlot;
  dueDate: string;
  dueTime: string;
  checked: boolean;
}

export interface ExtractionResult {
  suggestedTitle: string;
  patientLabel: string;
  facilityName: string;
  dischargeDate: string;
  rawTranscript: string;
  items: Omit<ExtractedDraftItem, 'tempId' | 'checked'>[];
}

export const CATEGORY_LABELS: Record<InstructionCategory, string> = {
  medication: 'Medication Schedule',
  appointment: 'Follow-Up Appointment',
  activity: 'Activity & Rest',
  diet: 'Diet & Fluids',
  wound_care: 'Wound & Incision Care',
  warning_sign: 'Printed Warning Signs',
  other: 'Other Instruction',
};

export const SLOT_LABELS: Record<ScheduleSlot, string> = {
  morning: 'Morning',
  afternoon: 'Afternoon',
  evening: 'Evening',
  bedtime: 'Bedtime',
  appointment: 'Follow-Up Visit',
  as_needed: 'Anytime / As Printed',
  warning: 'Watch & Call Triggers',
};

export const SAMPLE_DISCHARGE_TEXT = `MERCY GENERAL HOSPITAL — ORTHOPEDIC UNIT
DISCHARGE SUMMARY (FICTIONAL DEMO SHEET)

Patient Label: R. K. (Demo Patient)
Facility: Mercy General Hospital, Department of Orthopedics
Discharge Date: 2026-12-23
Attending Team: Dr. Anita Verma, MS Ortho

PRESCRIBED SCHEDULE (Take strictly as printed on hospital label):
- Tab. Cefuroxime 500 mg — 1 tablet twice daily after breakfast and dinner for 5 days (Morning 08:00 AM, Evening 08:00 PM).
- Tab. Pantoprazole 40 mg — 1 tablet before breakfast daily for 5 days (Morning 07:30 AM).
- Tab. Paracetamol 650 mg — 1 tablet every 8 hours only if needed for discomfort, as directed by clinician.

FOLLOW-UP APPOINTMENTS:
- Wound inspection & suture check: 2026-12-29 at 10:30 AM, Orthopedic OPD Room 204, Dr. Anita Verma.
- Physiotherapy mobility review: 2027-01-04 at 03:00 PM, Rehab Wing Floor 1.
- Routine blood count lab check: 2026-12-28 at 08:30 AM, Ground Floor Lab Desk B.

ACTIVITY & MOBILITY INSTRUCTIONS (As written):
- Keep right leg elevated on two pillows while resting during the afternoon.
- Perform gentle ankle-pump movements 10 times every 2 waking hours.
- Use walking frame for all bathroom and hallway trips; avoid climbing stairs unaccompanied.

WOUND CARE INSTRUCTIONS:
- Keep surgical dressing clean and dry; cover securely before bathing.
- Do not apply unprescribed creams or ointments over the bandage.

DIET & HYDRATION:
- Maintain regular balanced meals with adequate daily water intake.

PRINTED WARNING SIGNS — CONTACT HOSPITAL HELPLINE (+91-80-5550-0192) OR EMERGENCY:
- Fever above 100.4°F (38°C) or chills.
- Increasing redness, warmth, swelling, or fluid leaking through the dressing.
- Sudden calf pain, shortness of breath, or persistent severe discomfort.`;

export const IMAGE_ASSETS = {
  heroRecovery: '/src/assets/images/hero_home_recovery_1798032589831.jpg',
  caregiverSupport: '/src/assets/images/caregiver_support_1798032590544.jpg',
  scanDesk: '/src/assets/images/scan_desk_preview_1798032589886.jpg',
  communityImpact: '/src/assets/images/community_impact_banner_1798032590003.jpg',
};
