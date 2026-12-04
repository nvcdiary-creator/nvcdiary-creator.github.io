import {
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from '../firebase';
import {
  ComplaintDailyLog,
  JurisdictionType,
  SCHEMA_LIMITS,
  UserProfile,
  WorkLog,
  WorkLogTaskType,
  generateSafeId,
  sanitizeString,
} from '../types';
import { parseBsDate } from '../utils/nepaliCalendar';

// --- Master Task Templates ---

export async function createTaskTemplate(
  userId: string,
  taskTitle: string,
  category: string
): Promise<void> {
  const id = generateSafeId('tpl');
  const cleanTitle = sanitizeString(taskTitle, SCHEMA_LIMITS.TASK_TITLE_MAX_LEN);
  const cleanCategory = sanitizeString(category, SCHEMA_LIMITS.CATEGORY_MAX_LEN);

  if (!cleanTitle || !cleanCategory) {
    throw new Error('कार्यको नाम र वर्ग अनिवार्य छ।');
  }

  try {
    await setDoc(doc(db, 'task_templates', id), {
      id,
      userId,
      taskTitle: cleanTitle,
      category: cleanCategory,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `task_templates/${id}`);
  }
}

export async function addStarterTaskTemplates(userId: string): Promise<void> {
  const starterTasks: Array<{ taskTitle: string; category: string }> = [
    {
      taskTitle: 'दर्ता तथा चलानी अभिलेख अद्यावधिक गर्ने',
      category: 'नियमित प्रशासनिक',
    },
    {
      taskTitle: 'प्राप्त उजुरी तथा निवेदनहरूको प्रारम्भिक छानबिन र फाइल व्यवस्थापन',
      category: 'छानविन तथा अन्वेषण',
    },
    {
      taskTitle: 'विकास निर्माण तथा सार्वजनिक सेवा अनुगमन प्रतिवेदन तयारी',
      category: 'अनुगमन तथा निगरानी',
    },
    {
      taskTitle: 'दैनिक कार्य प्रगति तथा मासिक विवरण संकलन',
      category: 'प्रतिवेदन तथा अभिलेख',
    },
    {
      taskTitle: 'शाखा/महाशाखा स्तरीय समन्वय बैठकमा सहभागिता र माइन्यूट लेखन',
      category: 'बैठक तथा समन्वय',
    },
  ];

  const batch = writeBatch(db);
  for (const item of starterTasks) {
    const id = generateSafeId('tpl');
    batch.set(doc(db, 'task_templates', id), {
      id,
      userId,
      taskTitle: sanitizeString(item.taskTitle, SCHEMA_LIMITS.TASK_TITLE_MAX_LEN),
      category: sanitizeString(item.category, SCHEMA_LIMITS.CATEGORY_MAX_LEN),
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'task_templates');
  }
}

export async function updateTaskTemplate(
  templateId: string,
  taskTitle: string,
  category: string
): Promise<void> {
  const cleanTitle = sanitizeString(taskTitle, SCHEMA_LIMITS.TASK_TITLE_MAX_LEN);
  const cleanCategory = sanitizeString(category, SCHEMA_LIMITS.CATEGORY_MAX_LEN);
  if (!cleanTitle || !cleanCategory) {
    throw new Error('कार्यको नाम र वर्ग अनिवार्य छ।');
  }

  try {
    await updateDoc(doc(db, 'task_templates', templateId), {
      taskTitle: cleanTitle,
      category: cleanCategory,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `task_templates/${templateId}`);
  }
}

export async function deleteTaskTemplate(templateId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'task_templates', templateId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `task_templates/${templateId}`);
  }
}

// --- Work Logs ---

export interface CreateWorkLogInput {
  bsDate: string;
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
  submitImmediately?: boolean;
}

export async function createWorkLog(
  profile: UserProfile,
  input: CreateWorkLogInput
): Promise<void> {
  const parsed = parseBsDate(input.bsDate);
  if (!parsed) {
    throw new Error('कृपया मान्य विक्रम संवत् मिति (YYYY-MM-DD) छान्नुहोस्।');
  }

  const id = generateSafeId('log');
  const bsDate = input.bsDate.trim();
  const bsYearMonth = bsDate.slice(0, 7);
  const cleanTitle = sanitizeString(input.taskTitle, SCHEMA_LIMITS.TASK_TITLE_MAX_LEN);
  const cleanCategory = sanitizeString(input.category, SCHEMA_LIMITS.CATEGORY_MAX_LEN);
  const cleanRemarks = sanitizeString(input.remarks, SCHEMA_LIMITS.REMARKS_MAX_LEN);
  const cleanName = sanitizeString(profile.name, SCHEMA_LIMITS.NAME_MAX_LEN);

  const quantity = Math.min(
    SCHEMA_LIMITS.QUANTITY_MAX,
    Math.max(SCHEMA_LIMITS.QUANTITY_MIN, Math.round(input.quantity))
  );
  const timeSpentMinutes = Math.min(
    SCHEMA_LIMITS.MINUTES_MAX,
    Math.max(SCHEMA_LIMITS.MINUTES_MIN, Math.round(input.timeSpentMinutes))
  );

  if (!cleanTitle) {
    throw new Error('कार्य विवरण खाली हुनुहुँदैन।');
  }

  const effectiveType: WorkLogTaskType =
    input.taskType ?? (input.isListedTask ? 'listed' : 'other');

  const payload: Record<string, unknown> = {
    id,
    userId: profile.uid,
    supervisorId: profile.supervisorId || '',
    employeeName: cleanName,
    bsDate,
    bsYearMonth,
    taskTitle: cleanTitle,
    category: cleanCategory,
    isListedTask: Boolean(input.isListedTask),
    taskType: effectiveType,
    quantity,
    timeSpentMinutes,
    remarks: cleanRemarks,
    status: input.submitImmediately ? 'submitted' : 'draft',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (effectiveType === 'complaint') {
    payload.jurisdictionId = sanitizeString(input.jurisdictionId || '', SCHEMA_LIMITS.ID_MAX_LEN);
    payload.jurisdictionName = sanitizeString(
      input.jurisdictionName || '',
      SCHEMA_LIMITS.JURISDICTION_NAME_MAX_LEN
    );
    payload.complaintStage = sanitizeString(
      input.complaintStage || '',
      SCHEMA_LIMITS.COMPLAINT_STAGE_MAX_LEN
    );
  } else {
    payload.jurisdictionId = '';
    payload.jurisdictionName = '';
    payload.complaintStage = '';
  }

  try {
    await setDoc(doc(db, 'work_logs', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `work_logs/${id}`);
  }
}

export async function updateDraftWorkLog(
  logId: string,
  input: Omit<CreateWorkLogInput, 'submitImmediately'>
): Promise<void> {
  const parsed = parseBsDate(input.bsDate);
  if (!parsed) {
    throw new Error('कृपया मान्य विक्रम संवत् मिति छान्नुहोस्।');
  }

  const bsDate = input.bsDate.trim();
  const bsYearMonth = bsDate.slice(0, 7);
  const cleanTitle = sanitizeString(input.taskTitle, SCHEMA_LIMITS.TASK_TITLE_MAX_LEN);
  const cleanCategory = sanitizeString(input.category, SCHEMA_LIMITS.CATEGORY_MAX_LEN);
  const cleanRemarks = sanitizeString(input.remarks, SCHEMA_LIMITS.REMARKS_MAX_LEN);
  const quantity = Math.min(
    SCHEMA_LIMITS.QUANTITY_MAX,
    Math.max(SCHEMA_LIMITS.QUANTITY_MIN, Math.round(input.quantity))
  );
  const timeSpentMinutes = Math.min(
    SCHEMA_LIMITS.MINUTES_MAX,
    Math.max(SCHEMA_LIMITS.MINUTES_MIN, Math.round(input.timeSpentMinutes))
  );
  const effectiveType: WorkLogTaskType =
    input.taskType ?? (input.isListedTask ? 'listed' : 'other');

  try {
    await updateDoc(doc(db, 'work_logs', logId), {
      bsDate,
      bsYearMonth,
      taskTitle: cleanTitle,
      category: cleanCategory,
      isListedTask: Boolean(input.isListedTask),
      taskType: effectiveType,
      jurisdictionId:
        effectiveType === 'complaint'
          ? sanitizeString(input.jurisdictionId || '', SCHEMA_LIMITS.ID_MAX_LEN)
          : '',
      jurisdictionName:
        effectiveType === 'complaint'
          ? sanitizeString(input.jurisdictionName || '', SCHEMA_LIMITS.JURISDICTION_NAME_MAX_LEN)
          : '',
      complaintStage:
        effectiveType === 'complaint'
          ? sanitizeString(input.complaintStage || '', SCHEMA_LIMITS.COMPLAINT_STAGE_MAX_LEN)
          : '',
      quantity,
      timeSpentMinutes,
      remarks: cleanRemarks,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `work_logs/${logId}`);
  }
}

export async function deleteDraftWorkLog(logId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'work_logs', logId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `work_logs/${logId}`);
  }
}

export async function submitWorkLogsBatch(logs: WorkLog[]): Promise<void> {
  const drafts = logs.filter((l) => l.status === 'draft');
  if (drafts.length === 0) return;

  const chunks: WorkLog[][] = [];
  for (let i = 0; i < drafts.length; i += 400) {
    chunks.push(drafts.slice(i, i + 400));
  }

  try {
    for (const chunk of chunks) {
      const batch = writeBatch(db);
      for (const item of chunk) {
        batch.update(doc(db, 'work_logs', item.id), {
          status: 'submitted',
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'work_logs');
  }
}

export async function approveWorkLogsBatch(
  logs: WorkLog[],
  supervisorUid: string,
  supervisorRemarks = ''
): Promise<void> {
  const submitted = logs.filter((l) => l.status === 'submitted');
  if (submitted.length === 0) return;

  const cleanSupRemarks = sanitizeString(supervisorRemarks, SCHEMA_LIMITS.REMARKS_MAX_LEN);

  const chunks: WorkLog[][] = [];
  for (let i = 0; i < submitted.length; i += 400) {
    chunks.push(submitted.slice(i, i + 400));
  }

  try {
    for (const chunk of chunks) {
      const batch = writeBatch(db);
      for (const item of chunk) {
        const updatePayload: Record<string, unknown> = {
          status: 'reviewed',
          reviewedBy: supervisorUid,
          reviewedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (cleanSupRemarks) {
          updatePayload.supervisorRemarks = cleanSupRemarks;
        }
        batch.update(doc(db, 'work_logs', item.id), updatePayload);
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'work_logs');
  }
}

// --- Complaint Jurisdictions (मन्त्रालय / निकाय / प्रदेश जिम्मेवारी) ---

export interface CreateJurisdictionInput {
  targetUser: {
    uid: string;
    supervisorId: string;
    name: string;
  };
  jurisdictionName: string;
  jurisdictionType: JurisdictionType;
  initialPendingCount: number;
}

export async function createComplaintJurisdiction(
  input: CreateJurisdictionInput
): Promise<string> {
  const id = generateSafeId('jur');
  const cleanJurisdictionName = sanitizeString(
    input.jurisdictionName,
    SCHEMA_LIMITS.JURISDICTION_NAME_MAX_LEN
  );
  const cleanEmployeeName = sanitizeString(
    input.targetUser.name,
    SCHEMA_LIMITS.NAME_MAX_LEN
  );
  const initialPendingCount = Math.min(
    SCHEMA_LIMITS.INITIAL_PENDING_MAX,
    Math.max(SCHEMA_LIMITS.INITIAL_PENDING_MIN, Math.round(input.initialPendingCount || 0))
  );

  if (!cleanJurisdictionName) {
    throw new Error('मन्त्रालय, निकाय वा प्रदेशको नाम अनिवार्य छ।');
  }

  try {
    await setDoc(doc(db, 'complaint_jurisdictions', id), {
      id,
      userId: input.targetUser.uid,
      supervisorId: input.targetUser.supervisorId || '',
      employeeName: cleanEmployeeName,
      jurisdictionName: cleanJurisdictionName,
      jurisdictionType: input.jurisdictionType,
      initialPendingCount,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `complaint_jurisdictions/${id}`);
  }
}

export async function updateComplaintJurisdiction(
  jurisdictionId: string,
  input: {
    jurisdictionName: string;
    jurisdictionType: JurisdictionType;
    initialPendingCount: number;
  }
): Promise<void> {
  const cleanJurisdictionName = sanitizeString(
    input.jurisdictionName,
    SCHEMA_LIMITS.JURISDICTION_NAME_MAX_LEN
  );
  const initialPendingCount = Math.min(
    SCHEMA_LIMITS.INITIAL_PENDING_MAX,
    Math.max(SCHEMA_LIMITS.INITIAL_PENDING_MIN, Math.round(input.initialPendingCount || 0))
  );

  if (!cleanJurisdictionName) {
    throw new Error('मन्त्रालय, निकाय वा प्रदेशको नाम अनिवार्य छ।');
  }

  try {
    await updateDoc(doc(db, 'complaint_jurisdictions', jurisdictionId), {
      jurisdictionName: cleanJurisdictionName,
      jurisdictionType: input.jurisdictionType,
      initialPendingCount,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `complaint_jurisdictions/${jurisdictionId}`
    );
  }
}

export async function deleteComplaintJurisdiction(jurisdictionId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'complaint_jurisdictions', jurisdictionId));
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `complaint_jurisdictions/${jurisdictionId}`
    );
  }
}

// --- Complaint Daily Logs (दैनिक उजुरी प्राप्त र फर्छ्यौट विवरण) ---

export interface CreateComplaintDailyLogInput {
  bsDate: string;
  jurisdictionId: string;
  jurisdictionName: string;
  jurisdictionType: JurisdictionType;
  receivedCount: number;
  settledCount: number;
  remarks: string;
  submitImmediately?: boolean;
}

export async function createComplaintDailyLog(
  profile: UserProfile,
  input: CreateComplaintDailyLogInput
): Promise<void> {
  const parsed = parseBsDate(input.bsDate);
  if (!parsed) {
    throw new Error('कृपया मान्य विक्रम संवत् मिति (YYYY-MM-DD) छान्नुहोस्।');
  }

  const receivedCount = Math.min(
    SCHEMA_LIMITS.COMPLAINT_COUNT_MAX,
    Math.max(SCHEMA_LIMITS.COMPLAINT_COUNT_MIN, Math.round(input.receivedCount || 0))
  );
  const settledCount = Math.min(
    SCHEMA_LIMITS.COMPLAINT_COUNT_MAX,
    Math.max(SCHEMA_LIMITS.COMPLAINT_COUNT_MIN, Math.round(input.settledCount || 0))
  );

  if (receivedCount + settledCount < 1) {
    throw new Error('प्राप्त उजुरी वा फर्छ्यौट संख्या मध्ये कम्तिमा १ हुनु आवश्यक छ।');
  }
  if (!input.jurisdictionId || !input.jurisdictionName.trim()) {
    throw new Error('कृपया तोकिएको मन्त्रालय, निकाय वा प्रदेश छान्नुहोस्।');
  }

  const id = generateSafeId('cmp');
  const bsDate = input.bsDate.trim();
  const bsYearMonth = bsDate.slice(0, 7);

  try {
    await setDoc(doc(db, 'complaint_daily_logs', id), {
      id,
      userId: profile.uid,
      supervisorId: profile.supervisorId || '',
      employeeName: sanitizeString(profile.name, SCHEMA_LIMITS.NAME_MAX_LEN),
      jurisdictionId: sanitizeString(input.jurisdictionId, SCHEMA_LIMITS.ID_MAX_LEN),
      jurisdictionName: sanitizeString(
        input.jurisdictionName,
        SCHEMA_LIMITS.JURISDICTION_NAME_MAX_LEN
      ),
      jurisdictionType: input.jurisdictionType,
      bsDate,
      bsYearMonth,
      receivedCount,
      settledCount,
      remarks: sanitizeString(input.remarks, SCHEMA_LIMITS.REMARKS_MAX_LEN),
      status: input.submitImmediately ? 'submitted' : 'draft',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `complaint_daily_logs/${id}`);
  }
}

export async function updateDraftComplaintDailyLog(
  recordId: string,
  input: Omit<CreateComplaintDailyLogInput, 'submitImmediately'>
): Promise<void> {
  const parsed = parseBsDate(input.bsDate);
  if (!parsed) {
    throw new Error('कृपया मान्य विक्रम संवत् मिति छान्नुहोस्।');
  }

  const receivedCount = Math.min(
    SCHEMA_LIMITS.COMPLAINT_COUNT_MAX,
    Math.max(SCHEMA_LIMITS.COMPLAINT_COUNT_MIN, Math.round(input.receivedCount || 0))
  );
  const settledCount = Math.min(
    SCHEMA_LIMITS.COMPLAINT_COUNT_MAX,
    Math.max(SCHEMA_LIMITS.COMPLAINT_COUNT_MIN, Math.round(input.settledCount || 0))
  );

  if (receivedCount + settledCount < 1) {
    throw new Error('प्राप्त उजुरी वा फर्छ्यौट संख्या मध्ये कम्तिमा १ हुनु आवश्यक छ।');
  }

  const bsDate = input.bsDate.trim();
  const bsYearMonth = bsDate.slice(0, 7);

  try {
    await updateDoc(doc(db, 'complaint_daily_logs', recordId), {
      jurisdictionId: sanitizeString(input.jurisdictionId, SCHEMA_LIMITS.ID_MAX_LEN),
      jurisdictionName: sanitizeString(
        input.jurisdictionName,
        SCHEMA_LIMITS.JURISDICTION_NAME_MAX_LEN
      ),
      jurisdictionType: input.jurisdictionType,
      bsDate,
      bsYearMonth,
      receivedCount,
      settledCount,
      remarks: sanitizeString(input.remarks, SCHEMA_LIMITS.REMARKS_MAX_LEN),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `complaint_daily_logs/${recordId}`);
  }
}

export async function deleteDraftComplaintDailyLog(recordId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'complaint_daily_logs', recordId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `complaint_daily_logs/${recordId}`);
  }
}

export async function submitComplaintDailyLogsBatch(
  records: ComplaintDailyLog[]
): Promise<void> {
  const drafts = records.filter((r) => r.status === 'draft');
  if (drafts.length === 0) return;

  const chunks: ComplaintDailyLog[][] = [];
  for (let i = 0; i < drafts.length; i += 400) {
    chunks.push(drafts.slice(i, i + 400));
  }

  try {
    for (const chunk of chunks) {
      const batch = writeBatch(db);
      for (const item of chunk) {
        batch.update(doc(db, 'complaint_daily_logs', item.id), {
          status: 'submitted',
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'complaint_daily_logs');
  }
}

export async function approveComplaintDailyLogsBatch(
  records: ComplaintDailyLog[],
  supervisorUid: string,
  supervisorRemarks = ''
): Promise<void> {
  const submitted = records.filter((r) => r.status === 'submitted');
  if (submitted.length === 0) return;

  const cleanSupRemarks = sanitizeString(supervisorRemarks, SCHEMA_LIMITS.REMARKS_MAX_LEN);

  const chunks: ComplaintDailyLog[][] = [];
  for (let i = 0; i < submitted.length; i += 400) {
    chunks.push(submitted.slice(i, i + 400));
  }

  try {
    for (const chunk of chunks) {
      const batch = writeBatch(db);
      for (const item of chunk) {
        const updatePayload: Record<string, unknown> = {
          status: 'reviewed',
          reviewedBy: supervisorUid,
          reviewedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (cleanSupRemarks) {
          updatePayload.supervisorRemarks = cleanSupRemarks;
        }
        batch.update(doc(db, 'complaint_daily_logs', item.id), updatePayload);
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'complaint_daily_logs');
  }
}
