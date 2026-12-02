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
  SCHEMA_LIMITS,
  UserProfile,
  WorkLog,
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
      category: 'अनुसन्धान तथा छानबिन',
    },
    {
      taskTitle: 'विकास निर्माण तथा सार्वजनिक सेवा अनुगमन प्रतिवेदन तयारी',
      category: 'प्राविधिक परीक्षण',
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

  try {
    await setDoc(doc(db, 'work_logs', id), {
      id,
      userId: profile.uid,
      supervisorId: profile.supervisorId || '',
      employeeName: cleanName,
      bsDate,
      bsYearMonth,
      taskTitle: cleanTitle,
      category: cleanCategory,
      isListedTask: Boolean(input.isListedTask),
      quantity,
      timeSpentMinutes,
      remarks: cleanRemarks,
      status: input.submitImmediately ? 'submitted' : 'draft',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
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

  try {
    await updateDoc(doc(db, 'work_logs', logId), {
      bsDate,
      bsYearMonth,
      taskTitle: cleanTitle,
      category: cleanCategory,
      isListedTask: Boolean(input.isListedTask),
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

  // Firestore writeBatch supports up to 500 ops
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
