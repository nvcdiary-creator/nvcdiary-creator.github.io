import { Timestamp } from 'firebase/firestore';

export type UserRole = 'employee' | 'supervisor';
export type WorkLogStatus = 'draft' | 'submitted' | 'reviewed';
export type WorkLogTaskType = 'listed' | 'other' | 'complaint';

export const TASK_CATEGORIES = [
  'नियमित प्रशासनिक',
  'अनुसन्धान तथा छानबिन',
  'उजुरी छानविन प्रक्रिया',
  'प्राविधिक परीक्षण',
  'प्रतिवेदन तथा अभिलेख',
  'बैठक तथा समन्वय',
  'अन्य आकस्मिक कार्य',
] as const;

export const NVC_DEPARTMENTS = [
  'प्रशासन योजना तथा अनुगमन शाखा',
  'सूचना सङ्कलन तथा उजुरी व्यवस्थापन शाखा',
  'उजुरी छानविन तथा अन्वेषण शाखा',
  'सम्पत्ति विवरण तथा अनुगमन शाखा',
  'निर्णय कार्यान्वयन तथा अभिलेख व्यवस्थापन शाखा',
  'कानूनी राय तथा परामर्श शाखा',
  'आर्थिक प्रशासन शाखा',
] as const;

export const JURISDICTION_TYPES = ['मन्त्रालय', 'निकाय', 'प्रदेश'] as const;
export type JurisdictionType = (typeof JURISDICTION_TYPES)[number];

export const PRESET_JURISDICTIONS: Record<JurisdictionType, readonly string[]> = {
  मन्त्रालय: [
    'प्रधानमन्त्री तथा मन्त्रिपरिषद्को कार्यालय',
    'अर्थ मन्त्रालय',
    'उद्योग, वाणिज्य तथा आपूर्ति मन्त्रालय',
    'ऊर्जा, जलस्रोत तथा सिंचाइ मन्त्रालय',
    'कानून, न्याय तथा संसदीय मामिला मन्त्रालय',
    'कृषि, वन तथा पर्यावरण मन्त्रालय',
    'खानेपानी मन्त्रालय',
    'गृह मन्त्रालय',
    'परराष्ट्र मन्त्रालय',
    'पूर्वाधार विकास मन्त्रालय',
    'भूमि व्यवस्था, सहकारी, सङ्घीय मामिला तथा सामान्य प्रशासन मन्त्रालय',
    'महिला, बालबालिका, लैङ्गिक तथा यौनिक अल्पसङ्ख्यक र सामाजिक सुरक्षा मन्त्रालय',
    'युवा, श्रम तथा रोजगार मन्त्रालय',
    'रक्षा मन्त्रालय',
    'विज्ञान प्रविधि तथा नवप्रवर्तन मन्त्रालय',
    'शिक्षा तथा खेलकुद मन्त्रालय',
    'सूचना तथा सञ्चार मन्त्रालय',
    'संस्कृति, पर्यटन तथा नागरिक उड्डयन मन्त्रालय',
    'स्वास्थ्य तथा खाद्य स्वच्छता मन्त्रालय',
    'संवैधानिक अङ्ग',
  ],
  प्रदेश: [
    'कोशी प्रदेश',
    'मधेश प्रदेश',
    'बागमती प्रदेश',
    'गण्डकी प्रदेश',
    'लुम्बिनी प्रदेश',
    'कर्णाली प्रदेश',
    'सुदूरपश्चिम प्रदेश',
  ],
  निकाय: [
    'स्थानीय तह (नगरपालिका / गाउँपालिका)',
    'सार्वजनिक संस्थान तथा प्राधिकरण',
    'विकास समिति तथा बोर्ड',
    'विश्वविद्यालय तथा शैक्षिक संस्था',
    'सुरक्षा तथा नियामक निकाय',
    'स्वास्थ्य विज्ञान प्रतिष्ठान तथा अस्पताल',
  ],
};

export const COMPLAINT_INVESTIGATION_STAGES = [
  'उजुरी इन्ट्री गर्ने',
  'बैठकमा पेश गर्ने',
  'बैठकको माइन्युट तयार गर्ने',
  'पत्राचार गर्ने',
  'जवाफ प्राप्त भएपछि निर्णयका लागि टीप्पणी पेश गर्ने',
  'निर्णय कार्यान्वयनका लागि लेखी पठाउने',
  'निर्णय कार्यान्वयनको जानकारी माग गर्ने',
  'मिसिल अध्ययन तथा अन्य छानविन कार्य',
] as const;

export const DAY_TYPES = ['working', 'leave', 'kaaj', 'holiday'] as const;
export type AttendanceDayType = (typeof DAY_TYPES)[number];

export const ALL_BRANCHES_SCOPE = 'सबै शाखा' as const;

/**
 * Validation constants synchronized verbatim with firebase-blueprint.json & firestore.rules
 */
export const SCHEMA_LIMITS = {
  ID_MAX_LEN: 128,
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  NAME_MAX_LEN: 100,
  DESIGNATION_MAX_LEN: 100,
  DEPARTMENT_MAX_LEN: 120,
  TASK_TITLE_MAX_LEN: 200,
  CATEGORY_MAX_LEN: 80,
  REMARKS_MAX_LEN: 500,
  ATTENDANCE_NOTE_MAX_LEN: 300,
  JURISDICTION_NAME_MAX_LEN: 160,
  COMPLAINT_STAGE_MAX_LEN: 120,
  BS_DATE_PATTERN: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/,
  BS_YEAR_MONTH_PATTERN: /^[0-9]{4}-[0-9]{2}$/,
  QUANTITY_MIN: 1,
  QUANTITY_MAX: 1000,
  MINUTES_MIN: 1,
  MINUTES_MAX: 1440,
  DEFAULT_MINUTES_MIN: 0,
  DEFAULT_MINUTES_MAX: 1440,
  INITIAL_PENDING_MIN: 0,
  INITIAL_PENDING_MAX: 100000,
  COMPLAINT_COUNT_MIN: 0,
  COMPLAINT_COUNT_MAX: 10000,
} as const;

export interface AttendanceLog {
  id: string;
  userId: string;
  supervisorId: string;
  employeeName: string;
  bsDate: string; // YYYY-MM-DD
  bsYearMonth: string; // YYYY-MM
  dayType: AttendanceDayType;
  note: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface StandardBranchTask {
  id: string;
  department: string; // One of NVC_DEPARTMENTS or ALL_BRANCHES_SCOPE
  taskTitle: string;
  category: string;
  isMandatory: boolean;
  defaultMinutes: number;
  createdBy: string;
  createdByName: string;
  createdByRole: 'admin' | 'supervisor';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface UserProfile {
  uid: string;
  name: string;
  designation: string;
  role: UserRole;
  supervisorId: string;
  department: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface SupervisorDirectoryEntry {
  uid: string;
  name: string;
  designation: string;
  department: string;
  updatedAt?: Timestamp;
}

export interface TaskTemplate {
  id: string;
  userId: string;
  taskTitle: string;
  category: string;
  createdAt?: Timestamp;
}

export interface WorkLog {
  id: string;
  userId: string;
  supervisorId: string;
  employeeName: string;
  bsDate: string; // YYYY-MM-DD
  bsYearMonth: string; // YYYY-MM
  taskTitle: string;
  category: string;
  isListedTask: boolean;
  taskType?: WorkLogTaskType;
  jurisdictionId?: string;
  jurisdictionName?: string;
  complaintStage?: string;
  quantity: number;
  timeSpentMinutes: number;
  remarks: string;
  status: WorkLogStatus;
  reviewedBy?: string;
  reviewedAt?: Timestamp;
  supervisorRemarks?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ComplaintJurisdiction {
  id: string;
  userId: string;
  supervisorId: string;
  employeeName: string;
  jurisdictionName: string;
  jurisdictionType: JurisdictionType;
  initialPendingCount: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ComplaintDailyLog {
  id: string;
  userId: string;
  supervisorId: string;
  employeeName: string;
  jurisdictionId: string;
  jurisdictionName: string;
  jurisdictionType: JurisdictionType;
  bsDate: string; // YYYY-MM-DD
  bsYearMonth: string; // YYYY-MM
  receivedCount: number;
  settledCount: number;
  remarks: string;
  status: WorkLogStatus;
  reviewedBy?: string;
  reviewedAt?: Timestamp;
  supervisorRemarks?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export function getEffectiveTaskType(log: WorkLog): WorkLogTaskType {
  if (log.taskType) return log.taskType;
  return log.isListedTask ? 'listed' : 'other';
}

export function generateSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  const raw = `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
  return raw.slice(0, SCHEMA_LIMITS.ID_MAX_LEN);
}

export function sanitizeString(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

// ─── In-app Notifications ───────────────────────────────────────────────────

export type NotificationType =
  | 'log_submitted'      // employee ले submit गर्यो → supervisor लाई
  | 'log_reviewed'       // supervisor ले review गर्यो → employee लाई
  | 'complaint_submitted'
  | 'complaint_reviewed'
  | 'general';

export interface AppNotification {
  id: string;
  recipientId: string;    // जसलाई notification जान्छ
  senderId: string;       // जसले trigger गर्यो
  senderName: string;
  type: NotificationType;
  title: string;          // छोटो शीर्षक (नेपालीमा)
  body: string;           // विवरण
  linkTab?: NavTab;       // क्लिक गर्दा जाने tab
  read: boolean;
  createdAt?: Timestamp;
}

export type NavTab =
  | 'emp-dashboard'
  | 'emp-logs'
  | 'emp-complaints'
  | 'emp-templates'
  | 'sup-overview'
  | 'sup-reviews'
  | 'sup-templates'
  | 'admin-overview'
  | 'profile';
