import { Timestamp } from 'firebase/firestore';

export type UserRole = 'employee' | 'supervisor';
export type WorkLogStatus = 'draft' | 'submitted' | 'reviewed';

export const TASK_CATEGORIES = [
  'नियमित प्रशासनिक',
  'छानविन तथा अन्वेषण',
  'अनुगमन तथा निगरानी',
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

/**
 * Validation constants synchronized verbatim with firebase-blueprint.json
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
  BS_DATE_PATTERN: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/,
  BS_YEAR_MONTH_PATTERN: /^[0-9]{4}-[0-9]{2}$/,
  QUANTITY_MIN: 1,
  QUANTITY_MAX: 1000,
  MINUTES_MIN: 1,
  MINUTES_MAX: 1440,
} as const;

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

export interface BranchSupervisorAssignment {
  department: string;
  supervisorId: string;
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

export function generateSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  const raw = `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
  return raw.slice(0, SCHEMA_LIMITS.ID_MAX_LEN);
}

export function sanitizeString(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}
