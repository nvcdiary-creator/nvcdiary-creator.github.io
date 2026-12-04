import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Edit2,
  Lock,
  Plus,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import {
  createWorkLog,
  deleteDraftWorkLog,
  submitWorkLogsBatch,
  updateDraftWorkLog,
} from '../services/firestoreService';
import {
  COMPLAINT_INVESTIGATION_STAGES,
  ComplaintJurisdiction,
  SCHEMA_LIMITS,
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
import { NepaliDatePicker } from './NepaliDatePicker';

interface WorkLogViewProps {
  profile: UserProfile;
  templates: TaskTemplate[];
  jurisdictions: ComplaintJurisdiction[];
  logs: WorkLog[];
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

export const WorkLogView: React.FC<WorkLogViewProps> = ({
  profile,
  templates,
  jurisdictions,
  logs,
  loading,
  onNavigateToTemplates,
  onNavigateToComplaints,
}) => {
  const todayBs = useMemo(() => getTodayBs(), []);

  // Form state
  const [bsDate, setBsDate] = useState(todayBs);
  const [taskMode, setTaskMode] = useState<WorkLogTaskType>(
    templates.length > 0 ? 'listed' : 'complaint'
  );
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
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
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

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

  const handleSelectTemplate = (tplId: string) => {
    setSelectedTemplateId(tplId);
    const tpl = templates.find((t) => t.id === tplId);
    if (tpl) {
      setCategory(tpl.category);
    }
  };

  const resetForm = () => {
    setEditingLogId(null);
    setSelectedTemplateId('');
    setCustomTitle('');
    setComplaintStage(COMPLAINT_INVESTIGATION_STAGES[0]);
    setQuantity(1);
    setHours(1);
    setMinutes(0);
    setRemarks('');
    setTaskMode(templates.length > 0 ? 'listed' : 'complaint');
  };

  const handleSaveEntry = async (submitImmediately: boolean) => {
    setError(null);
    setFeedback(null);

    const totalMinutes = Number(hours) * 60 + Number(minutes);
    if (totalMinutes < 1 || totalMinutes > 1440) {
      setError('लागेको समय कम्तिमा १ मिनेट र अधिकतम २४ घण्टा (१४४० मिनेट) भित्र हुनुपर्छ।');
      return;
    }

    let finalTitle = '';
    let finalCategory = category;
    let jId = '';
    let jName = '';
    let stage = '';

    if (taskMode === 'listed') {
      const tpl = templates.find((t) => t.id === selectedTemplateId);
      if (!tpl) {
        setError('कृपया सूचीकृत कार्यबाट एक कार्य छान्नुहोस् वा अन्य विकल्प प्रयोग गर्नुहोस्।');
        return;
      }
      finalTitle = tpl.taskTitle;
      finalCategory = tpl.category;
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
        setFeedback(
          submitImmediately
            ? 'कार्य विवरण सुपरीवेक्षक समक्ष पेश गरियो।'
            : 'कार्य विवरण मस्यौदाको रूपमा सुरक्षित गरियो।'
        );
      }
      resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'विवरण सुरक्षित गर्न सकिएन।');
    } finally {
      setSaving(false);
    }
  };

  const startEditing = (log: WorkLog) => {
    if (log.status !== 'draft') return;
    setEditingLogId(log.id);
    setBsDate(log.bsDate);
    const effectiveType = getEffectiveTaskType(log);

    if (effectiveType === 'listed') {
      const matched = templates.find((t) => t.taskTitle === log.taskTitle);
      if (matched) {
        setTaskMode('listed');
        setSelectedTemplateId(matched.id);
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

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            दैनिक कार्य सम्पादन विवरण (Daily Work Log)
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            वि.सं. मिति छनोट गरी सूचीकृत कार्य, उजुरी छानविन कार्य तथा अन्य कार्यको संख्या र समय
            अभिलेख गर्नुहोस्।
          </p>
        </div>
        {!profile.supervisorId && (
          <p className="text-xs font-medium text-[#dc2626] bg-red-50 border border-red-200 px-3 py-2 rounded-lg">
            सूचना: तपाईंको शाखाको सुपरीवेक्षक Admin बाट तोकिएको छैन। कृपया प्रशासनलाई सम्पर्क गर्नुहोस्।
          </p>
        )}
      </div>

      {/* Entry Form */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <h3 className="text-sm font-semibold text-slate-900">
            {editingLogId ? 'मस्यौदा कार्य विवरण सम्पादन' : 'नयाँ कार्य विवरण प्रविष्टि'}
          </h3>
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
              onChange={setBsDate}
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
                सूचीकृत कार्य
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

          {taskMode === 'listed' ? (
            <div className="md:col-span-8">
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="tpl-select" className="text-xs font-medium text-slate-700">
                  दैनिक कार्य सूचीबाट छान्नुहोस् *
                </label>
                {templates.length === 0 && (
                  <button
                    type="button"
                    onClick={onNavigateToTemplates}
                    className="text-xs font-semibold text-[#1e3a8a] hover:underline"
                  >
                    कार्य सूची थप्नुहोस् →
                  </button>
                )}
              </div>
              <select
                id="tpl-select"
                value={selectedTemplateId}
                onChange={(e) => handleSelectTemplate(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#1e3a8a]"
              >
                <option value="">
                  {templates.length > 0
                    ? '-- सूचीकृत कार्य छान्नुहोस् --'
                    : '-- पहिले दैनिक कार्य सूचीमा कार्य थप्नुहोस् --'}
                </option>
                {templates.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {tpl.taskTitle} ({tpl.category})
                  </option>
                ))}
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
                <label htmlFor="wl-stage-select" className="block text-xs font-medium text-slate-700 mb-1.5">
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
                <label htmlFor="other-title" className="block text-xs font-medium text-slate-700 mb-1.5">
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
                <label htmlFor="other-cat" className="block text-xs font-medium text-slate-700 mb-1.5">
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

        <div className="mt-5 flex flex-wrap items-center justify-end gap-3">
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSaveEntry(false)}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#1e3a8a] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {editingLogId ? 'मस्यौदा अद्यावधिक गर्नुहोस्' : 'मस्यौदा सुरक्षित गर्नुहोस्'}
          </button>

          {!editingLogId && (
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSaveEntry(true)}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#1e3a8a] hover:bg-blue-900 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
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
