import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  CalendarOff,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  CopyPlus,
  Edit2,
  Lock,
  Plus,
  Scale,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import {
  createComplaintDailyLog,
  createWorkLog,
  deleteAttendanceLog,
  deleteDraftWorkLog,
  submitWorkLogsBatch,
  updateDraftWorkLog,
  upsertAttendanceLog,
} from '../services/firestoreService';
import {
  AttendanceDayType,
  AttendanceLog,
  COMPLAINT_INVESTIGATION_STAGES,
  ComplaintDailyLog,
  ComplaintJurisdiction,
  DAY_TYPES,
  SCHEMA_LIMITS,
  StandardBranchTask,
  TASK_CATEGORIES,
  TaskTemplate,
  UserProfile,
  WorkLog,
  WorkLogStatus,
  WorkLogTaskType,
  getEffectiveTaskType,
} from '../types';
import {
  formatBsDisplay,
  formatDurationNepali,
  getBsMonthRange,
  getBsWeekRange,
  getTodayBs,
  toNepaliDigits,
} from '../utils/nepaliCalendar';
import {
  DAY_TYPE_META,
  getStandardOfficeMinutesForBsDate,
} from '../utils/workloadCapacity';
import { NepaliDatePicker } from './NepaliDatePicker';

interface WorkLogViewProps {
  profile: UserProfile;
  templates: TaskTemplate[];
  standardTasks: StandardBranchTask[];
  jurisdictions: ComplaintJurisdiction[];
  logs: WorkLog[];
  complaintLogs: ComplaintDailyLog[];
  attendanceLogs: AttendanceLog[];
  loading: boolean;
  onNavigateToTemplates: () => void;
  onNavigateToComplaints: () => void;
}

type RangeFilter = 'today' | 'week' | 'month' | 'all';

const STATUS_LABELS: Record<WorkLogStatus, { text: string; colorClass: string }> = {
  draft: { text: 'मस्यौदा (Draft)', colorClass: 'text-amber-700' },
  submitted: { text: 'पेश गरिएको (Submitted)', colorClass: 'text-[#1e3a8a]' },
  reviewed: { text: 'स्वीकृत (Approved)', colorClass: 'text-emerald-700' },
};

const TASK_TYPE_LABELS: Record<WorkLogTaskType, string> = {
  listed: 'सूचीकृत कार्य',
  complaint: 'उजुरी छानविन कार्य',
  other: 'अन्य काम',
};

const STANDARD_PREFIX = 'std:';
const PERSONAL_PREFIX = 'tpl:';

const QUICK_TIME_CHIPS: Array<{ label: string; minutes: number }> = [
  { label: '१५ मि.', minutes: 15 },
  { label: '३० मि.', minutes: 30 },
  { label: '४५ मि.', minutes: 45 },
  { label: '१ घण्टा', minutes: 60 },
  { label: '१.५ घण्टा', minutes: 90 },
  { label: '२ घण्टा', minutes: 120 },
  { label: '३ घण्टा', minutes: 180 },
];

export const WorkLogView: React.FC<WorkLogViewProps> = ({
  profile,
  templates,
  standardTasks,
  jurisdictions,
  logs,
  complaintLogs,
  attendanceLogs,
  loading,
  onNavigateToTemplates,
  onNavigateToComplaints,
}) => {
  const todayBs = useMemo(() => getTodayBs(), []);

  // Form state
  const [bsDate, setBsDate] = useState(todayBs);
  const [taskMode, setTaskMode] = useState<WorkLogTaskType>(
    templates.length > 0 || standardTasks.length > 0 ? 'listed' : 'complaint'
  );
  const [selectedTaskOption, setSelectedTaskOption] = useState<string>('');
  const [selectedJurisdictionId, setSelectedJurisdictionId] = useState<string>('');
  const [complaintStage, setComplaintStage] = useState<string>(
    COMPLAINT_INVESTIGATION_STAGES[0]
  );
  const [customTitle, setCustomTitle] = useState('');
  const [category, setCategory] = useState<string>(TASK_CATEGORIES[0]);
  const [quantity, setQuantity] = useState<number>(1);
  const [hours, setHours] = useState<number>(1);
  const [minutes, setMinutes] = useState<number>(0);
  const [remarks, setRemarks] = useState('');
  const [editingLogId, setEditingLogId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [submittingBatch, setSubmittingBatch] = useState(false);
  const [submittingTodayDrafts, setSubmittingTodayDrafts] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Complaint settlement coordination state (when logging a complaint task)
  const [syncComplaintCount, setSyncComplaintCount] = useState(false);
  const [syncSettledCount, setSyncSettledCount] = useState<number>(0);
  const [syncReceivedCount, setSyncReceivedCount] = useState<number>(0);

  // Copy previous day tasks drawer state
  const [copyPanelOpen, setCopyPanelOpen] = useState(false);
  const [selectedCopySourceDate, setSelectedCopySourceDate] = useState<string>('');
  const [selectedCopyLogIds, setSelectedCopyLogIds] = useState<Record<string, boolean>>({});
  const [copyingBatch, setCopyingBatch] = useState(false);

  // Day status (Leave / Kaaj / Holiday) state for selected bsDate
  const existingAttendanceForDate = useMemo(
    () => attendanceLogs.find((a) => a.bsDate === bsDate) || null,
    [attendanceLogs, bsDate]
  );
  const [dayTypeInput, setDayTypeInput] = useState<AttendanceDayType | null>(null);
  const [dayNoteInput, setDayNoteInput] = useState<string | null>(null);
  const [savingAttendance, setSavingAttendance] = useState(false);
  const [attendanceFeedback, setAttendanceFeedback] = useState<string | null>(null);

  const effectiveDayType: AttendanceDayType =
    dayTypeInput ?? existingAttendanceForDate?.dayType ?? 'working';
  const effectiveDayNote: string =
    dayNoteInput ?? existingAttendanceForDate?.note ?? '';

  // Filter state
  const [rangeFilter, setRangeFilter] = useState<RangeFilter>('week');
  const [taskTypeFilter, setTaskTypeFilter] = useState<'all' | WorkLogTaskType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | WorkLogStatus>('all');
  const [searchText, setSearchText] = useState('');

  const effectiveJurisdictionId = useMemo(() => {
    if (
      selectedJurisdictionId &&
      jurisdictions.some((j) => j.id === selectedJurisdictionId)
    ) {
      return selectedJurisdictionId;
    }
    return jurisdictions[0]?.id || '';
  }, [selectedJurisdictionId, jurisdictions]);

  // Daily time limit & seasonal office hours check for selected bsDate
  const dayOfficeMeta = useMemo(
    () => getStandardOfficeMinutesForBsDate(bsDate),
    [bsDate]
  );

  const existingDayMinutes = useMemo(
    () =>
      logs
        .filter((l) => l.bsDate === bsDate && l.id !== editingLogId)
        .reduce((sum, l) => sum + l.timeSpentMinutes, 0),
    [logs, bsDate, editingLogId]
  );

  const entryMinutes = Number(hours) * 60 + Number(minutes);
  const projectedDayMinutes = existingDayMinutes + entryMinutes;
  const exceeds24Hours = projectedDayMinutes > 1440;
  const isUnusualOvertime = projectedDayMinutes > 720 && !exceeds24Hours;
  const isAboveOfficeHours =
    dayOfficeMeta.minutes > 0 &&
    projectedDayMinutes > dayOfficeMeta.minutes &&
    !isUnusualOvertime &&
    !exceeds24Hours;

  const handleBsDateChange = (nextDate: string) => {
    setBsDate(nextDate);
    setDayTypeInput(null);
    setDayNoteInput(null);
    setAttendanceFeedback(null);
  };

  const handleSelectTaskOption = (val: string) => {
    setSelectedTaskOption(val);
    if (val.startsWith(STANDARD_PREFIX)) {
      const id = val.slice(STANDARD_PREFIX.length);
      const std = standardTasks.find((t) => t.id === id);
      if (std) {
        setCategory(std.category);
        if (!editingLogId && std.defaultMinutes > 0) {
          setHours(Math.floor(std.defaultMinutes / 60));
          setMinutes(std.defaultMinutes % 60);
        }
      }
    } else if (val.startsWith(PERSONAL_PREFIX)) {
      const id = val.slice(PERSONAL_PREFIX.length);
      const tpl = templates.find((t) => t.id === id);
      if (tpl) {
        setCategory(tpl.category);
      }
    }
  };

  const jurisdictionPendingMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const j of jurisdictions) {
      const forJ = complaintLogs.filter((c) => c.jurisdictionId === j.id);
      const rec = forJ.reduce((s, c) => s + c.receivedCount, 0);
      const set = forJ.reduce((s, c) => s + c.settledCount, 0);
      map.set(j.id, j.initialPendingCount + rec - set);
    }
    return map;
  }, [jurisdictions, complaintLogs]);

  const activeJurisdictionObj = useMemo(
    () => jurisdictions.find((j) => j.id === effectiveJurisdictionId) || null,
    [jurisdictions, effectiveJurisdictionId]
  );
  const activeJurisdictionPending = activeJurisdictionObj
    ? (jurisdictionPendingMap.get(activeJurisdictionObj.id) ?? 0)
    : 0;

  const todayDraftLogs = useMemo(
    () => logs.filter((l) => l.bsDate === todayBs && l.status === 'draft'),
    [logs, todayBs]
  );
  const olderDraftLogsCount = useMemo(
    () => logs.filter((l) => l.bsDate !== todayBs && l.status === 'draft').length,
    [logs, todayBs]
  );

  const previousDatesWithLogs = useMemo(() => {
    const unique = new Set<string>();
    for (const l of logs) {
      if (l.bsDate !== bsDate) unique.add(l.bsDate);
    }
    return Array.from(unique)
      .sort((a, b) => b.localeCompare(a))
      .slice(0, 12);
  }, [logs, bsDate]);

  const effectiveCopySourceDate = useMemo(() => {
    if (
      selectedCopySourceDate &&
      previousDatesWithLogs.includes(selectedCopySourceDate)
    ) {
      return selectedCopySourceDate;
    }
    const strictlyEarlier = previousDatesWithLogs.find((d) => d < bsDate);
    return strictlyEarlier || previousDatesWithLogs[0] || '';
  }, [selectedCopySourceDate, previousDatesWithLogs, bsDate]);

  const logsOnCopySourceDate = useMemo(
    () =>
      effectiveCopySourceDate
        ? logs.filter((l) => l.bsDate === effectiveCopySourceDate)
        : [],
    [logs, effectiveCopySourceDate]
  );

  const resetForm = () => {
    setEditingLogId(null);
    setSelectedTaskOption('');
    setCustomTitle('');
    setComplaintStage(COMPLAINT_INVESTIGATION_STAGES[0]);
    setQuantity(1);
    setHours(1);
    setMinutes(0);
    setRemarks('');
    setSyncComplaintCount(false);
    setSyncSettledCount(0);
    setSyncReceivedCount(0);
    setTaskMode(templates.length > 0 || standardTasks.length > 0 ? 'listed' : 'complaint');
  };

  const handleSaveAttendance = async () => {
    setError(null);
    setAttendanceFeedback(null);
    setSavingAttendance(true);
    try {
      await upsertAttendanceLog(profile, {
        bsDate,
        dayType: effectiveDayType,
        note: effectiveDayNote,
      });
      setDayTypeInput(null);
      setDayNoteInput(null);
      setAttendanceFeedback(
        `${formatBsDisplay(bsDate)} को स्थिति "${DAY_TYPE_META[effectiveDayType].label}" सुरक्षित गरियो।`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'दिनको स्थिति सुरक्षित गर्न सकिएन।');
    } finally {
      setSavingAttendance(false);
    }
  };

  const handleSaveEntry = async (submitImmediately: boolean) => {
    setError(null);
    setFeedback(null);

    const totalMinutes = Number(hours) * 60 + Number(minutes);
    if (totalMinutes < 1 || totalMinutes > 1440) {
      setError('लागेको समय कम्तिमा १ मिनेट र अधिकतम २४ घण्टा (१४४० मिनेट) भित्र हुनुपर्छ।');
      return;
    }

    if (existingDayMinutes + totalMinutes > 1440) {
      setError(
        `एकै दिन (${formatBsDisplay(bsDate)}) मा जम्मा कार्य समय २४ घण्टा (१४४० मिनेट) भन्दा बढी हुन सक्दैन। हालसम्म ${formatDurationNepali(
          existingDayMinutes
        )} दर्ता भइसकेको छ।`
      );
      return;
    }

    let finalTitle = '';
    let finalCategory = category;
    let jId = '';
    let jName = '';
    let stage = '';

    if (taskMode === 'listed') {
      if (selectedTaskOption.startsWith(STANDARD_PREFIX)) {
        const std = standardTasks.find(
          (t) => t.id === selectedTaskOption.slice(STANDARD_PREFIX.length)
        );
        if (!std) {
          setError('कृपया नमूना वा सूचीकृत कार्य छान्नुहोस्।');
          return;
        }
        finalTitle = std.taskTitle;
        finalCategory = std.category;
      } else if (selectedTaskOption.startsWith(PERSONAL_PREFIX)) {
        const tpl = templates.find(
          (t) => t.id === selectedTaskOption.slice(PERSONAL_PREFIX.length)
        );
        if (!tpl) {
          setError('कृपया सूचीकृत कार्यबाट एक कार्य छान्नुहोस्।');
          return;
        }
        finalTitle = tpl.taskTitle;
        finalCategory = tpl.category;
      } else {
        setError('कृपया नमूना वा व्यक्तिगत सूचीकृत कार्यबाट एक कार्य छान्नुहोस्।');
        return;
      }
    } else if (taskMode === 'complaint') {
      const jur = jurisdictions.find((j) => j.id === effectiveJurisdictionId);
      if (!jur) {
        setError(
          'कृपया पहिले उजुरी व्यवस्थापनबाट जिम्मेवारी तोकिएको मन्त्रालय, निकाय वा प्रदेश थप्नुहोस्।'
        );
        return;
      }
      jId = jur.id;
      jName = jur.jurisdictionName;
      stage = complaintStage;
      finalTitle = `${jur.jurisdictionName} — ${complaintStage}`.slice(
        0,
        SCHEMA_LIMITS.TASK_TITLE_MAX_LEN
      );
      finalCategory = 'उजुरी छानविन प्रक्रिया';
    } else {
      if (!customTitle.trim()) {
        setError('कृपया अन्य कार्यको विवरण लेख्नुहोस्।');
        return;
      }
      finalTitle = customTitle.trim();
    }

    let syncJurType = jurisdictions[0]?.jurisdictionType ?? 'मन्त्रालय';
    if (taskMode === 'complaint' && !editingLogId && syncComplaintCount) {
      const jur = jurisdictions.find((j) => j.id === jId);
      if (!jur) {
        setError('कृपया मान्य मन्त्रालय वा निकाय छान्नुहोस्।');
        return;
      }
      syncJurType = jur.jurisdictionType;
      const rCnt = Math.max(0, Math.round(Number(syncReceivedCount) || 0));
      const sCnt = Math.max(0, Math.round(Number(syncSettledCount) || 0));
      if (rCnt + sCnt < 1) {
        setError(
          'उजुरी संख्या समन्वय चयन गरिएको छ — कृपया प्राप्त (+) वा फर्छ्यौट (-) संख्या कम्तिमा १ लेख्नुहोस्।'
        );
        return;
      }
      if (activeJurisdictionPending + rCnt - sCnt < 0) {
        setError(
          `फर्छ्यौट संख्या (${toNepaliDigits(sCnt)}) हाल उपलब्ध उजुरी (${toNepaliDigits(
            activeJurisdictionPending + rCnt
          )}) भन्दा बढी हुन सक्दैन।`
        );
        return;
      }
    }

    setSaving(true);
    try {
      if (editingLogId) {
        await updateDraftWorkLog(editingLogId, {
          bsDate,
          taskTitle: finalTitle,
          category: finalCategory,
          isListedTask: taskMode === 'listed',
          taskType: taskMode,
          jurisdictionId: jId,
          jurisdictionName: jName,
          complaintStage: stage,
          quantity,
          timeSpentMinutes: totalMinutes,
          remarks,
        });
        setFeedback('कार्य विवरण अद्यावधिक गरियो।');
      } else {
        await createWorkLog(profile, {
          bsDate,
          taskTitle: finalTitle,
          category: finalCategory,
          isListedTask: taskMode === 'listed',
          taskType: taskMode,
          jurisdictionId: jId,
          jurisdictionName: jName,
          complaintStage: stage,
          quantity,
          timeSpentMinutes: totalMinutes,
          remarks,
          submitImmediately,
        });

        let syncedMsg = '';
        if (taskMode === 'complaint' && syncComplaintCount) {
          const rCnt = Math.max(0, Math.round(Number(syncReceivedCount) || 0));
          const sCnt = Math.max(0, Math.round(Number(syncSettledCount) || 0));
          if (rCnt + sCnt >= 1) {
            await createComplaintDailyLog(profile, {
              bsDate,
              jurisdictionId: jId,
              jurisdictionName: jName,
              jurisdictionType: syncJurType,
              receivedCount: rCnt,
              settledCount: sCnt,
              remarks: `${stage}${remarks ? ` · ${remarks}` : ''}`,
              submitImmediately,
            });
            syncedMsg = ` र उजुरी मौज्दात (+${toNepaliDigits(rCnt)} / -${toNepaliDigits(
              sCnt
            )}) अद्यावधिक गरियो।`;
          }
        }

        setFeedback(
          (submitImmediately
            ? 'कार्य विवरण सुपरीवेक्षक समक्ष पेश गरियो।'
            : 'कार्य विवरण मस्यौदाको रूपमा सुरक्षित गरियो।') + syncedMsg
        );
      }
      resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'विवरण सुरक्षित गर्न सकिएन।');
    } finally {
      setSaving(false);
    }
  };

  const handleLoadSingleIntoForm = (src: WorkLog) => {
    const effectiveType = getEffectiveTaskType(src);
    if (effectiveType === 'listed') {
      const matchedPersonal = templates.find((t) => t.taskTitle === src.taskTitle);
      const matchedStd = standardTasks.find((t) => t.taskTitle === src.taskTitle);
      if (matchedPersonal) {
        setTaskMode('listed');
        setSelectedTaskOption(`${PERSONAL_PREFIX}${matchedPersonal.id}`);
      } else if (matchedStd) {
        setTaskMode('listed');
        setSelectedTaskOption(`${STANDARD_PREFIX}${matchedStd.id}`);
      } else {
        setTaskMode('other');
        setCustomTitle(src.taskTitle);
      }
    } else if (effectiveType === 'complaint') {
      setTaskMode('complaint');
      if (src.jurisdictionId) setSelectedJurisdictionId(src.jurisdictionId);
      if (src.complaintStage) setComplaintStage(src.complaintStage);
    } else {
      setTaskMode('other');
      setCustomTitle(src.taskTitle);
    }
    setCategory(src.category);
    setQuantity(src.quantity);
    setHours(Math.floor(src.timeSpentMinutes / 60));
    setMinutes(src.timeSpentMinutes % 60);
    setRemarks(src.remarks);
    setCopyPanelOpen(false);
    setFeedback(`"${src.taskTitle}" को विवरण फर्ममा भरियो — समय/संख्या समायोजन गरी सेभ गर्नुहोस्।`);
  };

  const handleBatchCopyFromPreviousDay = async () => {
    setError(null);
    setFeedback(null);
    const chosen = logsOnCopySourceDate.filter(
      (l) => selectedCopyLogIds[l.id] ?? true
    );
    if (chosen.length === 0) {
      setError('कृपया सार्नको लागि कम्तिमा एक कार्य छान्नुहोस्।');
      return;
    }
    const addedMinutes = chosen.reduce((s, l) => s + l.timeSpentMinutes, 0);
    if (existingDayMinutes + addedMinutes > 1440) {
      setError(
        `चयन गरिएका कार्यहरू (${formatDurationNepali(addedMinutes)}) र यस दिनको पहिलेको समय जोड्दा २४ घण्टा (१४४० मिनेट) नाघ्ने भएकाले सार्न सकिएन।`
      );
      return;
    }

    setCopyingBatch(true);
    try {
      for (const src of chosen) {
        const effectiveType = getEffectiveTaskType(src);
        await createWorkLog(profile, {
          bsDate,
          taskTitle: src.taskTitle,
          category: src.category,
          isListedTask: effectiveType === 'listed',
          taskType: effectiveType,
          jurisdictionId: src.jurisdictionId,
          jurisdictionName: src.jurisdictionName,
          complaintStage: src.complaintStage,
          quantity: src.quantity,
          timeSpentMinutes: src.timeSpentMinutes,
          remarks: src.remarks,
          submitImmediately: false,
        });
      }
      setCopyPanelOpen(false);
      setFeedback(
        `${formatBsDisplay(effectiveCopySourceDate)} बाट ${toNepaliDigits(
          chosen.length
        )} वटा कार्य ${formatBsDisplay(bsDate)} को मस्यौदामा सारियो।`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'अघिल्लो दिनका कार्य सार्न सकिएन।');
    } finally {
      setCopyingBatch(false);
    }
  };

  const handleSubmitTodayDrafts = async () => {
    if (todayDraftLogs.length === 0) return;
    setError(null);
    setFeedback(null);
    setSubmittingTodayDrafts(true);
    try {
      await submitWorkLogsBatch(todayDraftLogs);
      setFeedback(
        `आज (${formatBsDisplay(todayBs)}) का ${toNepaliDigits(
          todayDraftLogs.length
        )} वटा कार्य विवरण सुपरीवेक्षक समक्ष पेश गरियो।`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'पेश गर्न सकिएन।');
    } finally {
      setSubmittingTodayDrafts(false);
    }
  };

  const startEditing = (log: WorkLog) => {
    if (log.status !== 'draft') return;
    setEditingLogId(log.id);
    handleBsDateChange(log.bsDate);
    const effectiveType = getEffectiveTaskType(log);

    if (effectiveType === 'listed') {
      const matchedPersonal = templates.find((t) => t.taskTitle === log.taskTitle);
      const matchedStd = standardTasks.find((t) => t.taskTitle === log.taskTitle);
      if (matchedPersonal) {
        setTaskMode('listed');
        setSelectedTaskOption(`${PERSONAL_PREFIX}${matchedPersonal.id}`);
      } else if (matchedStd) {
        setTaskMode('listed');
        setSelectedTaskOption(`${STANDARD_PREFIX}${matchedStd.id}`);
      } else {
        setTaskMode('other');
        setCustomTitle(log.taskTitle);
      }
    } else if (effectiveType === 'complaint') {
      setTaskMode('complaint');
      if (log.jurisdictionId) {
        setSelectedJurisdictionId(log.jurisdictionId);
      }
      if (log.complaintStage) {
        setComplaintStage(log.complaintStage);
      }
    } else {
      setTaskMode('other');
      setCustomTitle(log.taskTitle);
    }

    setCategory(log.category);
    setQuantity(log.quantity);
    setHours(Math.floor(log.timeSpentMinutes / 60));
    setMinutes(log.timeSpentMinutes % 60);
    setRemarks(log.remarks);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDelete = async (logId: string) => {
    setError(null);
    try {
      await deleteDraftWorkLog(logId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'हटाउन सकिएन।');
    }
  };

  const filteredLogs = useMemo(() => {
    const weekRange = getBsWeekRange(todayBs);
    const monthRange = getBsMonthRange(todayBs);
    const q = searchText.trim().toLowerCase();

    return logs
      .filter((l) => {
        if (rangeFilter === 'today' && l.bsDate !== todayBs) return false;
        if (rangeFilter === 'week' && (l.bsDate < weekRange.start || l.bsDate > weekRange.end)) {
          return false;
        }
        if (rangeFilter === 'month' && l.bsYearMonth !== monthRange.yearMonth) {
          return false;
        }
        if (taskTypeFilter !== 'all' && getEffectiveTaskType(l) !== taskTypeFilter) {
          return false;
        }
        if (statusFilter !== 'all' && l.status !== statusFilter) return false;
        if (
          q &&
          !l.taskTitle.toLowerCase().includes(q) &&
          !l.category.toLowerCase().includes(q) &&
          !l.remarks.toLowerCase().includes(q) &&
          !(l.jurisdictionName || '').toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.bsDate.localeCompare(a.bsDate));
  }, [logs, rangeFilter, taskTypeFilter, statusFilter, searchText, todayBs]);

  const recentMarkedAttendance = useMemo(() => {
    const weekRange = getBsWeekRange(todayBs);
    const monthRange = getBsMonthRange(todayBs);
    return attendanceLogs
      .filter((a) => {
        if (a.dayType === 'working' && !a.note) return false;
        if (rangeFilter === 'today' && a.bsDate !== todayBs) return false;
        if (rangeFilter === 'week' && (a.bsDate < weekRange.start || a.bsDate > weekRange.end)) {
          return false;
        }
        if (rangeFilter === 'month' && a.bsYearMonth !== monthRange.yearMonth) return false;
        return true;
      })
      .sort((a, b) => b.bsDate.localeCompare(a.bsDate));
  }, [attendanceLogs, rangeFilter, todayBs]);

  const draftLogsInView = useMemo(
    () => filteredLogs.filter((l) => l.status === 'draft'),
    [filteredLogs]
  );

  const handleSubmitAllDrafts = async () => {
    if (draftLogsInView.length === 0) return;
    setError(null);
    setFeedback(null);
    setSubmittingBatch(true);
    try {
      await submitWorkLogsBatch(draftLogsInView);
      setFeedback(
        `${toNepaliDigits(draftLogsInView.length)} वटा कार्य विवरण सुपरीवेक्षक समक्ष पेश गरियो।`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'पेश गर्न सकिएन।');
    } finally {
      setSubmittingBatch(false);
    }
  };

  const totalFilteredMinutes = useMemo(
    () => filteredLogs.reduce((acc, item) => acc + item.timeSpentMinutes, 0),
    [filteredLogs]
  );

  const capacityBarPct =
    dayOfficeMeta.minutes > 0
      ? Math.min(100, Math.round((projectedDayMinutes / dayOfficeMeta.minutes) * 100))
      : projectedDayMinutes > 0
        ? 100
        : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            दैनिक कार्य सम्पादन विवरण (Daily Work Log)
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            वि.सं. मिति छनोट गरी सूचीकृत कार्य, उजुरी छानविन कार्य तथा अन्य कार्यको संख्या, समय र
            बिदा/काज स्थिति अभिलेख गर्नुहोस्।
          </p>
        </div>
        {!profile.supervisorId && (
          <p className="text-xs font-medium text-[#dc2626] bg-red-50 border border-red-200 px-3 py-2 rounded-lg">
            सूचना: तपाईंको शाखाको सुपरीवेक्षक Admin बाट तोकिएको छैन। कृपया प्रशासनलाई सम्पर्क गर्नुहोस्।
          </p>
        )}
      </div>

      {(todayDraftLogs.length > 0 || olderDraftLogsCount > 0) && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-amber-900">
            <BellRing className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
            <div>
              <p className="font-semibold">
                {todayDraftLogs.length > 0
                  ? `स्मरण: आज (${formatBsDisplay(todayBs)}) का ${toNepaliDigits(
                      todayDraftLogs.length
                    )} वटा कार्य विवरण मस्यौदा (Draft) अवस्थामा पेश गर्न बाँकी छन्।`
                  : `स्मरण: अघिल्ला दिनका ${toNepaliDigits(
                      olderDraftLogsCount
                    )} वटा मस्यौदा कार्य विवरण पेश गर्न बाँकी छन्।`}
              </p>
              {todayDraftLogs.length > 0 && olderDraftLogsCount > 0 && (
                <p className="mt-0.5 text-amber-800">
                  साथै अघिल्ला दिनका थप {toNepaliDigits(olderDraftLogsCount)} वटा मस्यौदा पनि
                  बाँकी छन्।
                </p>
              )}
            </div>
          </div>

          {todayDraftLogs.length > 0 && (
            <button
              type="button"
              disabled={submittingTodayDrafts}
              onClick={handleSubmitTodayDrafts}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-amber-700 hover:bg-amber-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              {submittingTodayDrafts
                ? 'पेश हुँदैछ...'
                : `आजका मस्यौदा पेश गर्नुहोस् (${toNepaliDigits(todayDraftLogs.length)})`}
            </button>
          )}
        </div>
      )}

      {/* Entry Form */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <h3 className="text-sm font-semibold text-slate-900">
            {editingLogId ? 'मस्यौदा कार्य विवरण सम्पादन' : 'नयाँ कार्य विवरण प्रविष्टि'}
          </h3>
          <div className="flex items-center gap-2">
            {!editingLogId && previousDatesWithLogs.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setCopyPanelOpen((prev) => !prev);
                  setSelectedCopyLogIds({});
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#1e3a8a] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors cursor-pointer"
              >
                <CopyPlus className="w-3.5 h-3.5" />
                {copyPanelOpen ? 'बन्द गर्नुहोस्' : 'अघिल्लो दिनबाट कार्य तान्नुहोस्'}
              </button>
            )}
            {editingLogId && (
              <button
                type="button"
                onClick={resetForm}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900"
              >
                <X className="w-3.5 h-3.5" />
                सम्पादन रद्द
              </button>
            )}
          </div>
        </div>

        {/* Copy Previous Day Tasks Drawer */}
        {copyPanelOpen && !editingLogId && previousDatesWithLogs.length > 0 && (
          <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50/60 p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-[#1e3a8a]">
                  अघिल्लो दिनका कार्यहरू एक क्लिकमा तान्नुहोस् ({formatBsDisplay(bsDate)} का लागि)
                </p>
                <p className="text-[11px] text-slate-600">
                  सम्पूर्ण कार्य मस्यौदामा सार्न वा कुनै एक कार्य मात्र फर्ममा भरेर समय सच्याउन सक्नुहुन्छ।
                </p>
              </div>
              <select
                aria-label="स्रोत मिति छान्नुहोस्"
                value={effectiveCopySourceDate}
                onChange={(e) => {
                  setSelectedCopySourceDate(e.target.value);
                  setSelectedCopyLogIds({});
                }}
                className="px-3 py-1.5 text-xs font-semibold border border-blue-200 rounded-lg bg-white text-slate-800"
              >
                {previousDatesWithLogs.map((d) => (
                  <option key={d} value={d}>
                    {formatBsDisplay(d)} ({d})
                  </option>
                ))}
              </select>
            </div>

            <div className="divide-y divide-blue-100 bg-white border border-blue-100 rounded-lg">
              {logsOnCopySourceDate.map((src) => {
                const checked = selectedCopyLogIds[src.id] ?? true;
                return (
                  <div
                    key={src.id}
                    className="px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <label className="flex items-start gap-2.5 cursor-pointer min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) =>
                          setSelectedCopyLogIds((prev) => ({
                            ...prev,
                            [src.id]: e.target.checked,
                          }))
                        }
                        className="mt-0.5 w-4 h-4 accent-[#1e3a8a]"
                      />
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 truncate">{src.taskTitle}</p>
                        <p className="text-[11px] text-slate-500">
                          {src.category} · {toNepaliDigits(src.quantity)} पटक ·{' '}
                          {formatDurationNepali(src.timeSpentMinutes)}
                        </p>
                      </div>
                    </label>

                    <button
                      type="button"
                      onClick={() => handleLoadSingleIntoForm(src)}
                      className="text-[11px] font-semibold text-[#1e3a8a] hover:underline whitespace-nowrap shrink-0 self-end sm:self-center cursor-pointer"
                    >
                      फर्ममा भर्नुहोस् →
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={copyingBatch || logsOnCopySourceDate.length === 0}
                onClick={handleBatchCopyFromPreviousDay}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1e3a8a] hover:bg-blue-900 disabled:opacity-60 rounded-lg cursor-pointer"
              >
                <CopyPlus className="w-3.5 h-3.5" />
                {copyingBatch
                  ? 'सारिँदैछ...'
                  : 'चयन गरिएका कार्यहरू आजको मस्यौदामा सार्नुहोस्'}
              </button>
            </div>
          </div>
        )}

        {error && (
          <div className="mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
            {error}
          </div>
        )}
        {feedback && (
          <div className="mt-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{feedback}</span>
          </div>
        )}

        <div className="mt-5 grid grid-cols-1 md:grid-cols-12 gap-4">
          <div className="md:col-span-4">
            <NepaliDatePicker
              id="worklog-bs-date"
              label="कार्य मिति (वि.सं.) *"
              value={bsDate}
              onChange={handleBsDateChange}
            />
          </div>

          <div className="md:col-span-8">
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              कार्यको प्रकार *
            </label>
            <div className="inline-flex flex-wrap p-1 bg-slate-100 rounded-lg gap-1">
              <button
                type="button"
                onClick={() => setTaskMode('listed')}
                className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  taskMode === 'listed'
                    ? 'bg-white text-[#1e3a8a] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                सूचीकृत / नमूना कार्य
              </button>
              <button
                type="button"
                onClick={() => setTaskMode('complaint')}
                className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  taskMode === 'complaint'
                    ? 'bg-white text-[#0f766e] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                उजुरी छानविन कार्य
              </button>
              <button
                type="button"
                onClick={() => setTaskMode('other')}
                className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  taskMode === 'other'
                    ? 'bg-white text-[#dc2626] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                अन्य काम
              </button>
            </div>
          </div>

          {/* Day Status (Leave / Kaaj / Holiday) Strip for Selected BS Date */}
          <div className="md:col-span-12 rounded-lg border border-slate-200 bg-slate-50/80 p-3.5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-slate-700">
                <CalendarOff className="w-4 h-4 text-[#1e3a8a] shrink-0" />
                <span>
                  <strong>{formatBsDisplay(bsDate)}</strong> को दिनको स्थिति (बिदा / काज / सार्वजनिक
                  बिदा):
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="दिनको स्थिति"
                  value={effectiveDayType}
                  onChange={(e) => setDayTypeInput(e.target.value as AttendanceDayType)}
                  className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#1e3a8a]"
                >
                  {DAY_TYPES.map((dt) => (
                    <option key={dt} value={dt}>
                      {DAY_TYPE_META[dt].label}
                    </option>
                  ))}
                </select>

                <input
                  type="text"
                  maxLength={SCHEMA_LIMITS.ATTENDANCE_NOTE_MAX_LEN}
                  value={effectiveDayNote}
                  onChange={(e) => setDayNoteInput(e.target.value)}
                  placeholder="बिदा / काज / सार्वजनिक बिदा विवरण (ऐच्छिक)"
                  className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white w-64 max-w-full focus:outline-none focus:border-[#1e3a8a]"
                />

                <button
                  type="button"
                  disabled={savingAttendance}
                  onClick={handleSaveAttendance}
                  className="px-3 py-1.5 text-xs font-semibold text-white bg-[#1e3a8a] hover:bg-blue-900 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  {savingAttendance ? 'सुरक्षित हुँदैछ...' : 'दिन स्थिति सुरक्षित'}
                </button>
              </div>
            </div>
            {attendanceFeedback && (
              <p className="mt-2 text-xs font-medium text-emerald-700">{attendanceFeedback}</p>
            )}
          </div>

          {taskMode === 'listed' ? (
            <div className="md:col-span-8">
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="tpl-select" className="text-xs font-medium text-slate-700">
                  नमूना तथा व्यक्तिगत कार्य सूचीबाट छान्नुहोस् *
                </label>
                <button
                  type="button"
                  onClick={onNavigateToTemplates}
                  className="text-xs font-semibold text-[#1e3a8a] hover:underline"
                >
                  कार्य सूची व्यवस्थापन →
                </button>
              </div>
              <select
                id="tpl-select"
                value={selectedTaskOption}
                onChange={(e) => handleSelectTaskOption(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#1e3a8a]"
              >
                <option value="">
                  {standardTasks.length + templates.length > 0
                    ? '-- नमूना वा सूचीकृत कार्य छान्नुहोस् --'
                    : '-- पहिले दैनिक कार्य सूचीमा कार्य थप्नुहोस् --'}
                </option>
                {standardTasks.length > 0 && (
                  <optgroup label="शाखा / केन्द्रीय नमूना कार्य सूची">
                    {standardTasks.map((std) => (
                      <option key={std.id} value={`${STANDARD_PREFIX}${std.id}`}>
                        {std.isMandatory ? '[अनिवार्य] ' : '[नमूना] '}
                        {std.taskTitle} ({std.category})
                      </option>
                    ))}
                  </optgroup>
                )}
                {templates.length > 0 && (
                  <optgroup label="व्यक्तिगत सूचीकृत कार्य">
                    {templates.map((tpl) => (
                      <option key={tpl.id} value={`${PERSONAL_PREFIX}${tpl.id}`}>
                        {tpl.taskTitle} ({tpl.category})
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </div>
          ) : taskMode === 'complaint' ? (
            <>
              <div className="md:col-span-4">
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="wl-jur-select" className="text-xs font-medium text-slate-700">
                    मन्त्रालय / निकाय / प्रदेश *
                  </label>
                  <button
                    type="button"
                    onClick={onNavigateToComplaints}
                    className="text-xs font-semibold text-[#1e3a8a] hover:underline"
                  >
                    निकाय व्यवस्थापन →
                  </button>
                </div>
                <select
                  id="wl-jur-select"
                  value={effectiveJurisdictionId}
                  onChange={(e) => setSelectedJurisdictionId(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#1e3a8a]"
                >
                  {jurisdictions.length === 0 ? (
                    <option value="">-- पहिले मन्त्रालय/निकाय थप्नुहोस् --</option>
                  ) : (
                    jurisdictions.map((j) => (
                      <option key={j.id} value={j.id}>
                        {j.jurisdictionName} ({j.jurisdictionType})
                      </option>
                    ))
                  )}
                </select>
              </div>
              <div className="md:col-span-4">
                <label
                  htmlFor="wl-stage-select"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  उजुरी छानविन कार्यको चरण *
                </label>
                <select
                  id="wl-stage-select"
                  value={complaintStage}
                  onChange={(e) => setComplaintStage(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#1e3a8a]"
                >
                  {COMPLAINT_INVESTIGATION_STAGES.map((stage) => (
                    <option key={stage} value={stage}>
                      {stage}
                    </option>
                  ))}
                </select>
              </div>
            </>
          ) : (
            <>
              <div className="md:col-span-5">
                <label
                  htmlFor="other-title"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  अन्य कार्यको विवरण *
                </label>
                <input
                  id="other-title"
                  type="text"
                  maxLength={SCHEMA_LIMITS.TASK_TITLE_MAX_LEN}
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  placeholder="जस्तै: आकस्मिक अनुगमन टोली समन्वय"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#1e3a8a]"
                />
              </div>
              <div className="md:col-span-3">
                <label
                  htmlFor="other-cat"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  वर्ग *
                </label>
                <select
                  id="other-cat"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#1e3a8a]"
                >
                  {TASK_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}

          <div className="md:col-span-4 grid grid-cols-3 gap-2">
            <div>
              <label htmlFor="log-qty" className="block text-xs font-medium text-slate-700 mb-1.5">
                {taskMode === 'complaint' ? 'उजुरी/पटक' : 'संख्या / पटक'}
              </label>
              <input
                id="log-qty"
                type="number"
                min={SCHEMA_LIMITS.QUANTITY_MIN}
                max={SCHEMA_LIMITS.QUANTITY_MAX}
                value={quantity}
                onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))}
                className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:border-[#1e3a8a]"
              />
            </div>
            <div>
              <label htmlFor="log-hrs" className="block text-xs font-medium text-slate-700 mb-1.5">
                घण्टा
              </label>
              <input
                id="log-hrs"
                type="number"
                min={0}
                max={24}
                value={hours}
                onChange={(e) => setHours(Math.min(24, Math.max(0, Number(e.target.value) || 0)))}
                className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:border-[#1e3a8a]"
              />
            </div>
            <div>
              <label htmlFor="log-mins" className="block text-xs font-medium text-slate-700 mb-1.5">
                मिनेट
              </label>
              <input
                id="log-mins"
                type="number"
                min={0}
                max={59}
                value={minutes}
                onChange={(e) =>
                  setMinutes(Math.min(59, Math.max(0, Number(e.target.value) || 0)))
                }
                className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:border-[#1e3a8a]"
              />
            </div>
          </div>

          {/* Quick Time Chips */}
          <div className="md:col-span-12 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 mr-1">
              <Clock className="w-3.5 h-3.5 text-[#1e3a8a]" />
              छिटो समय छनोट:
            </span>
            {QUICK_TIME_CHIPS.map((chip) => {
              const isSelected = entryMinutes === chip.minutes;
              return (
                <button
                  key={chip.minutes}
                  type="button"
                  onClick={() => {
                    setHours(Math.floor(chip.minutes / 60));
                    setMinutes(chip.minutes % 60);
                  }}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#1e3a8a] text-white border-[#1e3a8a]'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>

          {/* Inline Complaint Count Coordination */}
          {taskMode === 'complaint' && !editingLogId && activeJurisdictionObj && (
            <div className="md:col-span-12 rounded-lg border border-teal-200 bg-teal-50/60 p-3.5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-teal-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={syncComplaintCount}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setSyncComplaintCount(next);
                      if (
                        next &&
                        syncSettledCount === 0 &&
                        (complaintStage.includes('कार्यान्वयन') ||
                          complaintStage.includes('निर्णय'))
                      ) {
                        setSyncSettledCount(1);
                      }
                    }}
                    className="w-4 h-4 accent-teal-700"
                  />
                  <Scale className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                  <span>
                    यसै कार्यसँगै उजुरी संख्या (फर्छ्यौट / प्राप्त) पनि अद्यावधिक गर्नुहोस्
                  </span>
                </label>

                <div className="flex items-center gap-3 text-xs">
                  <span className="text-slate-700 tabular-nums">
                    {activeJurisdictionObj.jurisdictionName} को हाल बाँकी:{' '}
                    <strong className="text-[#dc2626]">
                      {toNepaliDigits(activeJurisdictionPending)} उजुरी
                    </strong>
                  </span>
                  <button
                    type="button"
                    onClick={onNavigateToComplaints}
                    className="text-xs font-semibold text-[#1e3a8a] hover:underline whitespace-nowrap cursor-pointer"
                  >
                    उजुरी पृष्ठ →
                  </button>
                </div>
              </div>

              {syncComplaintCount && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-teal-200/70">
                  <div>
                    <label
                      htmlFor="sync-settled"
                      className="block text-[11px] font-medium text-slate-700 mb-1"
                    >
                      फर्छ्यौट भई घटेको उजुरी (-)
                    </label>
                    <input
                      id="sync-settled"
                      type="number"
                      min={0}
                      max={SCHEMA_LIMITS.COMPLAINT_COUNT_MAX}
                      value={syncSettledCount}
                      onChange={(e) =>
                        setSyncSettledCount(Math.max(0, Number(e.target.value) || 0))
                      }
                      className="w-full px-3 py-1.5 text-sm border border-teal-300 rounded-lg bg-white tabular-nums focus:outline-none focus:border-teal-700"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="sync-received"
                      className="block text-[11px] font-medium text-slate-700 mb-1"
                    >
                      नयाँ प्राप्त उजुरी (+)
                    </label>
                    <input
                      id="sync-received"
                      type="number"
                      min={0}
                      max={SCHEMA_LIMITS.COMPLAINT_COUNT_MAX}
                      value={syncReceivedCount}
                      onChange={(e) =>
                        setSyncReceivedCount(Math.max(0, Number(e.target.value) || 0))
                      }
                      className="w-full px-3 py-1.5 text-sm border border-teal-300 rounded-lg bg-white tabular-nums focus:outline-none focus:border-teal-700"
                    />
                  </div>
                  <div className="flex items-end">
                    <div className="w-full px-3 py-1.5 rounded-lg bg-white border border-teal-200 text-xs text-slate-700 tabular-nums">
                      अद्यावधिक पछि बाँकी:{' '}
                      <strong
                        className={
                          activeJurisdictionPending + syncReceivedCount - syncSettledCount < 0
                            ? 'text-[#dc2626]'
                            : 'text-emerald-700'
                        }
                      >
                        {toNepaliDigits(
                          activeJurisdictionPending + syncReceivedCount - syncSettledCount
                        )}{' '}
                        उजुरी
                      </strong>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="md:col-span-12">
            <label htmlFor="log-remarks" className="block text-xs font-medium text-slate-700 mb-1.5">
              कैफियत (Remarks)
            </label>
            <input
              id="log-remarks"
              type="text"
              maxLength={SCHEMA_LIMITS.REMARKS_MAX_LEN}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder={
                taskMode === 'complaint'
                  ? 'जस्तै: उजुरी दर्ता नं., चलानी नं. वा निर्णय सन्दर्भ (ऐच्छिक)'
                  : 'आवश्यक टिप्पणी वा सन्दर्भ नम्बर लेख्नुहोस् (ऐच्छिक)'
              }
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#1e3a8a]"
            />
          </div>
        </div>

        {/* Daily Time Limit Meter & Unusual Hours Warning */}
        <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-600">
              {dayOfficeMeta.seasonLabel} · यस दिन पहिले दर्ता:{' '}
              <strong className="text-slate-900 tabular-nums">
                {formatDurationNepali(existingDayMinutes)}
              </strong>
            </span>
            <span className="tabular-nums text-slate-700">
              प्रविष्टि पछि जम्मा:{' '}
              <strong
                className={
                  exceeds24Hours || isUnusualOvertime
                    ? 'text-[#dc2626]'
                    : isAboveOfficeHours
                      ? 'text-amber-700'
                      : 'text-[#1e3a8a]'
                }
              >
                {formatDurationNepali(projectedDayMinutes)}
              </strong>
              {dayOfficeMeta.minutes > 0 &&
                ` / नमूना ${formatDurationNepali(dayOfficeMeta.minutes)}`}
            </span>
          </div>

          <div className="h-2 w-full bg-slate-200 rounded-full overflow-hidden">
            <div
              className={`h-full transition-all duration-200 ${
                exceeds24Hours || isUnusualOvertime
                  ? 'bg-[#dc2626]'
                  : isAboveOfficeHours
                    ? 'bg-amber-500'
                    : 'bg-[#1e3a8a]'
              }`}
              style={{ width: `${capacityBarPct}%` }}
            />
          </div>

          {exceeds24Hours && (
            <div className="flex items-start gap-2 text-xs text-[#dc2626] font-medium pt-1">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                चेतावनी: एकै दिनमा जम्मा कार्य समय २४ घण्टा (१४४० मिनेट) भन्दा बढी हुन सक्दैन।
                कृपया समय सच्याउनुहोस्।
              </span>
            </div>
          )}
          {isUnusualOvertime && (
            <div className="flex items-start gap-2 text-xs text-[#dc2626] font-medium pt-1">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                अस्वाभाविक कार्य समय चेतावनी: यस दिनको कुल समय १२ घण्टाभन्दा बढी पुग्न लागेको छ।
                समय दोब्बर दर्ता नभएको यकिन गरी कारण कैफियतमा खुलाउनुहोस्।
              </span>
            </div>
          )}
          {isAboveOfficeHours && (
            <div className="flex items-start gap-2 text-xs text-amber-800 font-medium pt-1">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                सूचना: यस दिनको नमूना कार्यालय समय ({formatDurationNepali(dayOfficeMeta.minutes)})
                भन्दा बढी कार्य समय (Overload) पुग्न लागेको छ।
              </span>
            </div>
          )}
          {(effectiveDayType === 'leave' || effectiveDayType === 'holiday') &&
            entryMinutes > 0 && (
              <p className="text-xs text-purple-800 font-medium">
                नोट: यो मिति "{DAY_TYPE_META[effectiveDayType].label}" को रूपमा चिह्नित छ; बिदाका
                दिनमा गरिएको अतिरिक्त कार्यका रूपमा गणना हुनेछ।
              </p>
            )}
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-end gap-3">
          <button
            type="button"
            disabled={saving || exceeds24Hours}
            onClick={() => handleSaveEntry(false)}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#1e3a8a] bg-blue-50 hover:bg-blue-100 disabled:opacity-50 border border-blue-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {editingLogId ? 'मस्यौदा अद्यावधिक गर्नुहोस्' : 'मस्यौदा सुरक्षित गर्नुहोस्'}
          </button>

          {!editingLogId && (
            <button
              type="button"
              disabled={saving || exceeds24Hours}
              onClick={() => handleSaveEntry(true)}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#1e3a8a] hover:bg-blue-900 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Send className="w-4 h-4" />
              सुरक्षित गरी पेश गर्नुहोस्
            </button>
          )}
        </div>
      </div>

      {/* Filters & Batch Submit Bar */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex p-1 bg-slate-100 rounded-lg gap-1">
              {(
                [
                  { id: 'today', label: 'आज' },
                  { id: 'week', label: 'यो हप्ता' },
                  { id: 'month', label: 'यो महिना' },
                  { id: 'all', label: 'सबै' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setRangeFilter(tab.id)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    rangeFilter === tab.id
                      ? 'bg-white text-[#1e3a8a] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <select
              aria-label="कार्य प्रकार छान्नुहोस्"
              value={taskTypeFilter}
              onChange={(e) => setTaskTypeFilter(e.target.value as 'all' | WorkLogTaskType)}
              className="px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg bg-white text-slate-700"
            >
              <option value="all">सबै कार्य प्रकार</option>
              <option value="listed">सूचीकृत कार्य</option>
              <option value="complaint">उजुरी छानविन कार्य</option>
              <option value="other">अन्य काम</option>
            </select>

            <select
              aria-label="स्थिति छान्नुहोस्"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | WorkLogStatus)}
              className="px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg bg-white text-slate-700"
            >
              <option value="all">सबै स्थिति</option>
              <option value="draft">मस्यौदा (Draft)</option>
              <option value="submitted">पेश गरिएको (Submitted)</option>
              <option value="reviewed">स्वीकृत (Approved)</option>
            </select>

            <input
              type="search"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="कार्य वा निकाय खोज्नुहोस्..."
              className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg w-44 focus:outline-none focus:border-[#1e3a8a]"
            />
          </div>

          <div className="flex items-center justify-between xl:justify-end gap-4">
            <span className="text-xs text-slate-600 tabular-nums">
              जम्मा: <strong className="text-slate-900">{toNepaliDigits(filteredLogs.length)}</strong>{' '}
              कार्य · <strong className="text-[#1e3a8a]">{formatDurationNepali(totalFilteredMinutes)}</strong>
            </span>

            {draftLogsInView.length > 0 && (
              <button
                type="button"
                disabled={submittingBatch}
                onClick={handleSubmitAllDrafts}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#dc2626] hover:bg-red-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ClipboardCheck className="w-4 h-4" />
                सुपरीवेक्षक समक्ष पेश गर्नुहोस् ({toNepaliDigits(draftLogsInView.length)})
              </button>
            )}
          </div>
        </div>

        {/* Marked Leave / Kaaj / Public Holiday days in view */}
        {recentMarkedAttendance.length > 0 && (
          <div className="px-4 sm:px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center gap-3 text-xs">
            <span className="font-semibold text-slate-700">अवधिभित्र चिह्नित बिदा / काज:</span>
            {recentMarkedAttendance.map((att) => (
              <span
                key={att.id}
                className="inline-flex items-center gap-1.5 text-slate-700"
              >
                <span className="font-medium">{formatBsDisplay(att.bsDate)}</span>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-[#1e3a8a]">
                  {DAY_TYPE_META[att.dayType].shortLabel}
                </span>
                {att.note && <span className="text-slate-500">({att.note})</span>}
                <button
                  type="button"
                  onClick={() => deleteAttendanceLog(att.id)}
                  aria-label="हटाउनुहोस्"
                  className="text-slate-400 hover:text-[#dc2626] ml-0.5"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </span>
            ))}
          </div>
        )}

        {/* Table */}
        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-10 bg-slate-100 rounded animate-pulse" />
            ))}
          </div>
        ) : filteredLogs.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            छनोट गरिएको अवधिमा कुनै कार्य विवरण फेला परेन।
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4 whitespace-nowrap">मिति (वि.सं.)</th>
                  <th className="py-3 px-4">कार्य विवरण</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">संख्या</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">लागेको समय</th>
                  <th className="py-3 px-4 whitespace-nowrap">स्थिति</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">कार्य</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredLogs.map((log) => {
                  const isLocked = log.status !== 'draft';
                  const statusMeta = STATUS_LABELS[log.status];
                  const tType = getEffectiveTaskType(log);
                  return (
                    <tr key={log.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-medium text-slate-900">
                          {formatBsDisplay(log.bsDate)}
                        </div>
                        <div className="font-mono-tabular text-[11px] text-slate-400">
                          {log.bsDate}
                        </div>
                      </td>
                      <td className="py-3 px-4 max-w-md">
                        <div className="font-medium text-slate-900">{log.taskTitle}</div>
                        <div className="mt-0.5 text-xs text-slate-500 flex items-center gap-1.5 flex-wrap">
                          <span className="font-medium text-slate-700">
                            {TASK_TYPE_LABELS[tType]}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{log.category}</span>
                          {log.remarks && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-slate-600">{log.remarks}</span>
                            </>
                          )}
                        </div>
                        {log.supervisorRemarks && (
                          <p className="mt-1 text-xs text-emerald-700 font-medium">
                            सुपरीवेक्षक टिप्पणी: {log.supervisorRemarks}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums text-slate-700 whitespace-nowrap">
                        {toNepaliDigits(log.quantity)} पटक
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums font-medium text-slate-900 whitespace-nowrap">
                        {formatDurationNepali(log.timeSpentMinutes)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className={`text-xs font-semibold ${statusMeta.colorClass}`}>
                          {statusMeta.text}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {isLocked ? (
                          <span
                            title="पेश गरिसकिएको विवरण सम्पादन गर्न मिल्दैन"
                            className="inline-flex items-center gap-1 text-xs text-slate-400"
                          >
                            <Lock className="w-3.5 h-3.5" />
                            तालाबन्दी
                          </span>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => startEditing(log)}
                              aria-label="सम्पादन"
                              className="p-1.5 text-slate-500 hover:text-[#1e3a8a] hover:bg-blue-50 rounded-md"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(log.id)}
                              aria-label="हटाउनुहोस्"
                              className="p-1.5 text-slate-500 hover:text-[#dc2626] hover:bg-red-50 rounded-md"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
