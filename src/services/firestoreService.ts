import {
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  collection,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  Unsubscribe,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from '../firebase';
import {
  ALL_BRANCHES_SCOPE,
  AppNotification,
  AttendanceDayType,
  AttendanceLog,
  ComplaintDailyLog,
  ComplaintJurisdiction,
  JurisdictionType,
  NVC_DEPARTMENTS,
  SCHEMA_LIMITS,
  StandardBranchTask,
  UserProfile,
  UserRole,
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
    // Supervisor लाई notification — एउटा मात्र पठाउँछ (पहिलो draft को supervisorId)
    const first = drafts[0];
    if (first.supervisorId) {
      await createNotification({
        recipientId: first.supervisorId,
        senderId: first.userId,
        senderName: first.employeeName,
        type: 'log_submitted',
        title: 'नयाँ कार्य अभिलेख पेश भयो',
        body: `${first.employeeName} ले ${drafts.length} वटा कार्य अभिलेख समीक्षाका लागि पेश गरेका छन्।`,
        linkTab: 'sup-reviews',
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'work_logs');
  }
}

export async function approveWorkLogsBatch(
  logs: WorkLog[],
  supervisorUid: string,
  supervisorRemarks = '',
  supervisorName = 'सुपरीवेक्षक'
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
    // Group by employee — प्रत्येक employee लाई एउटा notification
    const byEmployee = new Map<string, WorkLog[]>();
    for (const l of submitted) {
      const existing = byEmployee.get(l.userId) ?? [];
      existing.push(l);
      byEmployee.set(l.userId, existing);
    }
    for (const [empId, empLogs] of byEmployee) {
      await createNotification({
        recipientId: empId,
        senderId: supervisorUid,
        senderName: supervisorName,
        type: 'log_reviewed',
        title: 'कार्य अभिलेख स्वीकृत भयो',
        body: `${supervisorName} ले तपाईंका ${empLogs.length} वटा कार्य अभिलेख स्वीकृत गरे।${cleanSupRemarks ? ` टिप्पणी: ${cleanSupRemarks}` : ''}`,
        linkTab: 'emp-dashboard',
      });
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

// --- Attendance / Day-Status Logs (बिदा / काज / सार्वजनिक बिदा) ---

export async function upsertAttendanceLog(
  profile: UserProfile,
  input: {
    bsDate: string;
    dayType: AttendanceDayType;
    note: string;
  }
): Promise<void> {
  const parsed = parseBsDate(input.bsDate);
  if (!parsed) {
    throw new Error('कृपया मान्य विक्रम संवत् मिति (YYYY-MM-DD) छान्नुहोस्।');
  }

  const bsDate = input.bsDate.trim();
  const bsYearMonth = bsDate.slice(0, 7);
  const cleanNote = sanitizeString(input.note, SCHEMA_LIMITS.ATTENDANCE_NOTE_MAX_LEN);
  const cleanName = sanitizeString(profile.name, SCHEMA_LIMITS.NAME_MAX_LEN);
  const id = `att_${profile.uid}_${bsDate}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, SCHEMA_LIMITS.ID_MAX_LEN);
  const ref = doc(db, 'attendance_logs', id);

  try {
    const snap = await getDoc(ref);
    if (input.dayType === 'working' && !cleanNote) {
      if (snap.exists()) {
        await deleteDoc(ref);
      }
      return;
    }

    if (snap.exists()) {
      await updateDoc(ref, {
        employeeName: cleanName,
        dayType: input.dayType,
        note: cleanNote,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id,
        userId: profile.uid,
        supervisorId: profile.supervisorId || '',
        employeeName: cleanName,
        bsDate,
        bsYearMonth,
        dayType: input.dayType,
        note: cleanNote,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `attendance_logs/${id}`);
  }
}

export async function deleteAttendanceLog(recordId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'attendance_logs', recordId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `attendance_logs/${recordId}`);
  }
}

// --- Standard Branch Tasks (केन्द्रीय तथा शाखा नमूना कार्य सूची) ---

export interface CreateStandardTaskInput {
  department: string;
  taskTitle: string;
  category: string;
  isMandatory: boolean;
  defaultMinutes: number;
  createdBy: string;
  createdByName: string;
  createdByRole: 'admin' | 'supervisor';
}

export async function createStandardBranchTask(
  input: CreateStandardTaskInput
): Promise<void> {
  const cleanDept = sanitizeString(input.department, SCHEMA_LIMITS.DEPARTMENT_MAX_LEN);
  const cleanTitle = sanitizeString(input.taskTitle, SCHEMA_LIMITS.TASK_TITLE_MAX_LEN);
  const cleanCategory = sanitizeString(input.category, SCHEMA_LIMITS.CATEGORY_MAX_LEN);
  const cleanCreatorName = sanitizeString(input.createdByName, SCHEMA_LIMITS.NAME_MAX_LEN);

  const isValidDept =
    cleanDept === ALL_BRANCHES_SCOPE ||
    (NVC_DEPARTMENTS as readonly string[]).includes(cleanDept);
  if (!isValidDept) {
    throw new Error('कृपया मान्य शाखा छान्नुहोस्।');
  }
  if (!cleanTitle || !cleanCategory) {
    throw new Error('नमूना कार्यको शीर्षक र वर्ग अनिवार्य छ।');
  }

  const defaultMinutes = Math.min(
    SCHEMA_LIMITS.DEFAULT_MINUTES_MAX,
    Math.max(SCHEMA_LIMITS.DEFAULT_MINUTES_MIN, Math.round(input.defaultMinutes || 0))
  );

  const id = generateSafeId('std');

  try {
    await setDoc(doc(db, 'standard_tasks', id), {
      id,
      department: cleanDept,
      taskTitle: cleanTitle,
      category: cleanCategory,
      isMandatory: Boolean(input.isMandatory),
      defaultMinutes,
      createdBy: input.createdBy,
      createdByName: cleanCreatorName || 'प्रशासन',
      createdByRole: input.createdByRole,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `standard_tasks/${id}`);
  }
}

export async function updateStandardBranchTask(
  task: StandardBranchTask,
  updates: {
    department?: string;
    taskTitle: string;
    category: string;
    isMandatory: boolean;
    defaultMinutes: number;
  },
  actorRole: 'admin' | 'supervisor'
): Promise<void> {
  const cleanTitle = sanitizeString(updates.taskTitle, SCHEMA_LIMITS.TASK_TITLE_MAX_LEN);
  const cleanCategory = sanitizeString(updates.category, SCHEMA_LIMITS.CATEGORY_MAX_LEN);
  if (!cleanTitle || !cleanCategory) {
    throw new Error('नमूना कार्यको शीर्षक र वर्ग अनिवार्य छ।');
  }

  const defaultMinutes = Math.min(
    SCHEMA_LIMITS.DEFAULT_MINUTES_MAX,
    Math.max(SCHEMA_LIMITS.DEFAULT_MINUTES_MIN, Math.round(updates.defaultMinutes || 0))
  );

  const payload: Record<string, unknown> = {
    taskTitle: cleanTitle,
    category: cleanCategory,
    isMandatory: Boolean(updates.isMandatory),
    defaultMinutes,
    updatedAt: serverTimestamp(),
  };

  if (actorRole === 'admin' && updates.department) {
    const cleanDept = sanitizeString(updates.department, SCHEMA_LIMITS.DEPARTMENT_MAX_LEN);
    const isValidDept =
      cleanDept === ALL_BRANCHES_SCOPE ||
      (NVC_DEPARTMENTS as readonly string[]).includes(cleanDept);
    if (!isValidDept) {
      throw new Error('कृपया मान्य शाखा छान्नुहोस्।');
    }
    payload.department = cleanDept;
  }

  try {
    await updateDoc(doc(db, 'standard_tasks', task.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `standard_tasks/${task.id}`);
  }
}

export async function deleteStandardBranchTask(taskId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'standard_tasks', taskId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `standard_tasks/${taskId}`);
  }
}

// --- Admin Governance: Branch Transfers, Role Changes & Branch Head Mapping ---

type BatchMutation = (batch: ReturnType<typeof writeBatch>) => void;

async function commitBatchMutations(mutations: BatchMutation[]): Promise<void> {
  for (let i = 0; i < mutations.length; i += 350) {
    const batch = writeBatch(db);
    for (const mutate of mutations.slice(i, i + 350)) {
      mutate(batch);
    }
    await batch.commit();
  }
}

function enqueueEmployeeSupervisorSync(
  mutations: BatchMutation[],
  employeeUid: string,
  newSupervisorId: string,
  workLogs: WorkLog[],
  jurisdictions: ComplaintJurisdiction[],
  complaintLogs: ComplaintDailyLog[],
  attendanceLogs: AttendanceLog[]
) {
  for (const log of workLogs) {
    if (
      log.userId === employeeUid &&
      log.status !== 'reviewed' &&
      log.supervisorId !== newSupervisorId
    ) {
      mutations.push((b) =>
        b.update(doc(db, 'work_logs', log.id), {
          supervisorId: newSupervisorId,
          updatedAt: serverTimestamp(),
        })
      );
    }
  }
  for (const jur of jurisdictions) {
    if (jur.userId === employeeUid && jur.supervisorId !== newSupervisorId) {
      mutations.push((b) =>
        b.update(doc(db, 'complaint_jurisdictions', jur.id), {
          supervisorId: newSupervisorId,
          updatedAt: serverTimestamp(),
        })
      );
    }
  }
  for (const rec of complaintLogs) {
    if (
      rec.userId === employeeUid &&
      rec.status !== 'reviewed' &&
      rec.supervisorId !== newSupervisorId
    ) {
      mutations.push((b) =>
        b.update(doc(db, 'complaint_daily_logs', rec.id), {
          supervisorId: newSupervisorId,
          updatedAt: serverTimestamp(),
        })
      );
    }
  }
  for (const att of attendanceLogs) {
    if (att.userId === employeeUid && att.supervisorId !== newSupervisorId) {
      mutations.push((b) =>
        b.update(doc(db, 'attendance_logs', att.id), {
          supervisorId: newSupervisorId,
          updatedAt: serverTimestamp(),
        })
      );
    }
  }
}

export interface AdminUpdateUserInput {
  targetUser: UserProfile;
  newDepartment: string;
  newRole: UserRole;
  newDesignation: string;
  assignAsBranchHead?: boolean;
  branchSupervisorIds: Record<string, string>;
  allUsers: UserProfile[];
  workLogs: WorkLog[];
  jurisdictions: ComplaintJurisdiction[];
  complaintLogs: ComplaintDailyLog[];
  attendanceLogs: AttendanceLog[];
}

export async function adminUpdateUserBranchAndRole(
  input: AdminUpdateUserInput
): Promise<void> {
  const {
    targetUser,
    newDepartment,
    newRole,
    newDesignation,
    assignAsBranchHead = false,
    branchSupervisorIds,
    allUsers,
    workLogs,
    jurisdictions,
    complaintLogs,
    attendanceLogs,
  } = input;

  if (!(NVC_DEPARTMENTS as readonly string[]).includes(newDepartment)) {
    throw new Error('कृपया मान्य शाखा छान्नुहोस्।');
  }
  const cleanDesignation =
    sanitizeString(newDesignation, SCHEMA_LIMITS.DESIGNATION_MAX_LEN) ||
    targetUser.designation;

  // Primary atomic batch for profile + directory + branch_supervisors
  const primaryBatch = writeBatch(db);
  const userRef = doc(db, 'users', targetUser.uid);
  const supDirRef = doc(db, 'supervisors_directory', targetUser.uid);

  const oldBranchHeadUid = branchSupervisorIds[targetUser.department];
  const wasHeadOfOldBranch = oldBranchHeadUid === targetUser.uid;
  const oldBranchChanged = targetUser.department !== newDepartment;

  let resolvedSupervisorId = '';

  if (newRole === 'supervisor') {
    resolvedSupervisorId = '';
    primaryBatch.update(userRef, {
      department: newDepartment,
      role: 'supervisor',
      designation: cleanDesignation,
      supervisorId: '',
      updatedAt: serverTimestamp(),
    });
    primaryBatch.set(supDirRef, {
      uid: targetUser.uid,
      name: targetUser.name,
      designation: cleanDesignation,
      department: newDepartment,
      updatedAt: serverTimestamp(),
    });

    if (wasHeadOfOldBranch && oldBranchChanged) {
      primaryBatch.delete(doc(db, 'branch_supervisors', targetUser.department));
    }
    if (assignAsBranchHead || !branchSupervisorIds[newDepartment]) {
      primaryBatch.set(doc(db, 'branch_supervisors', newDepartment), {
        department: newDepartment,
        supervisorId: targetUser.uid,
      });
    }
  } else {
    resolvedSupervisorId = branchSupervisorIds[newDepartment] || '';
    if (resolvedSupervisorId === targetUser.uid) {
      resolvedSupervisorId = '';
    }
    primaryBatch.update(userRef, {
      department: newDepartment,
      role: 'employee',
      designation: cleanDesignation,
      supervisorId: resolvedSupervisorId,
      updatedAt: serverTimestamp(),
    });
    if (targetUser.role === 'supervisor') {
      primaryBatch.delete(supDirRef);
    }
    if (wasHeadOfOldBranch) {
      primaryBatch.delete(doc(db, 'branch_supervisors', targetUser.department));
    }
  }

  try {
    await primaryBatch.commit();

    // Secondary batches: sync supervisorId on transferred employee's active records,
    // or on branch employees if user was promoted/assigned as head of newDepartment
    const followUpMutations: BatchMutation[] = [];
    if (newRole === 'employee') {
      enqueueEmployeeSupervisorSync(
        followUpMutations,
        targetUser.uid,
        resolvedSupervisorId,
        workLogs,
        jurisdictions,
        complaintLogs,
        attendanceLogs
      );
    } else if (assignAsBranchHead || !branchSupervisorIds[newDepartment]) {
      const branchEmployees = allUsers.filter(
        (u) =>
          u.uid !== targetUser.uid &&
          u.role === 'employee' &&
          u.department === newDepartment
      );
      for (const emp of branchEmployees) {
        if (emp.supervisorId !== targetUser.uid) {
          followUpMutations.push((b) =>
            b.update(doc(db, 'users', emp.uid), {
              supervisorId: targetUser.uid,
              updatedAt: serverTimestamp(),
            })
          );
        }
        enqueueEmployeeSupervisorSync(
          followUpMutations,
          emp.uid,
          targetUser.uid,
          workLogs,
          jurisdictions,
          complaintLogs,
          attendanceLogs
        );
      }
    }

    if (followUpMutations.length > 0) {
      await commitBatchMutations(followUpMutations);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${targetUser.uid}`);
  }
}

export async function adminAssignBranchHead(input: {
  department: string;
  supervisorUser: UserProfile;
  branchSupervisorIds: Record<string, string>;
  allUsers: UserProfile[];
  workLogs: WorkLog[];
  jurisdictions: ComplaintJurisdiction[];
  complaintLogs: ComplaintDailyLog[];
  attendanceLogs: AttendanceLog[];
}): Promise<void> {
  const {
    department,
    supervisorUser,
    branchSupervisorIds,
    allUsers,
    workLogs,
    jurisdictions,
    complaintLogs,
    attendanceLogs,
  } = input;

  if (!(NVC_DEPARTMENTS as readonly string[]).includes(department)) {
    throw new Error('कृपया मान्य शाखा छान्नुहोस्।');
  }

  const primaryBatch = writeBatch(db);
  primaryBatch.update(doc(db, 'users', supervisorUser.uid), {
    role: 'supervisor',
    department,
    supervisorId: '',
    updatedAt: serverTimestamp(),
  });
  primaryBatch.set(doc(db, 'supervisors_directory', supervisorUser.uid), {
    uid: supervisorUser.uid,
    name: supervisorUser.name,
    designation: supervisorUser.designation,
    department,
    updatedAt: serverTimestamp(),
  });
  if (
    supervisorUser.department !== department &&
    branchSupervisorIds[supervisorUser.department] === supervisorUser.uid
  ) {
    primaryBatch.delete(doc(db, 'branch_supervisors', supervisorUser.department));
  }
  primaryBatch.set(doc(db, 'branch_supervisors', department), {
    department,
    supervisorId: supervisorUser.uid,
  });

  try {
    await primaryBatch.commit();

    const followUpMutations: BatchMutation[] = [];
    const branchEmployees = allUsers.filter(
      (u) =>
        u.uid !== supervisorUser.uid &&
        u.role === 'employee' &&
        u.department === department
    );
    for (const emp of branchEmployees) {
      if (emp.supervisorId !== supervisorUser.uid) {
        followUpMutations.push((b) =>
          b.update(doc(db, 'users', emp.uid), {
            supervisorId: supervisorUser.uid,
            updatedAt: serverTimestamp(),
          })
        );
      }
      enqueueEmployeeSupervisorSync(
        followUpMutations,
        emp.uid,
        supervisorUser.uid,
        workLogs,
        jurisdictions,
        complaintLogs,
        attendanceLogs
      );
    }
    if (followUpMutations.length > 0) {
      await commitBatchMutations(followUpMutations);
    }
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `branch_supervisors/${department}`
    );
  }
}

// ─── In-app Notifications ───────────────────────────────────────────────────

/**
 * नयाँ notification सिर्जना गर्छ।
 * submitWorkLogsBatch र approveWorkLogsBatch ले यो call गर्छन्।
 */
export async function createNotification(
  input: Omit<AppNotification, 'id' | 'read' | 'createdAt'>
): Promise<void> {
  const id = generateSafeId('notif');
  try {
    await setDoc(doc(db, 'notifications', id), {
      ...input,
      id,
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch {
    // notifications optional — silent fail
  }
}

/** recipient को notifications real-time listen गर्छ (अधिकतम ५०) */
export function subscribeToNotifications(
  recipientId: string,
  onChange: (notifications: AppNotification[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'notifications'),
    where('recipientId', '==', recipientId),
    orderBy('createdAt', 'desc'),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => onChange(snap.docs.map((d) => d.data() as AppNotification)),
    () => onChange([])
  );
}

/** एउटा notification पढिएको चिन्ह */
export async function markNotificationRead(notifId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notifId), { read: true });
  } catch { /* silent */ }
}

/** सबै unread notifications पढिएको चिन्ह */
export async function markAllNotificationsRead(
  recipientId: string,
  notifications: AppNotification[]
): Promise<void> {
  const unread = notifications.filter((n) => n.recipientId === recipientId && !n.read);
  if (unread.length === 0) return;
  const chunks: AppNotification[][] = [];
  for (let i = 0; i < unread.length; i += 400) chunks.push(unread.slice(i, i + 400));
  for (const chunk of chunks) {
    const batch = writeBatch(db);
    for (const n of chunk) batch.update(doc(db, 'notifications', n.id), { read: true });
    try { await batch.commit(); } catch { /* silent */ }
  }
}
