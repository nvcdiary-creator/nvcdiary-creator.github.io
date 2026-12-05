import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Edit2,
  Lock,
  Plus,
  Send,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  createComplaintDailyLog,
  createComplaintJurisdiction,
  deleteComplaintJurisdiction,
  deleteDraftComplaintDailyLog,
  submitComplaintDailyLogsBatch,
  updateComplaintJurisdiction,
  updateDraftComplaintDailyLog,
} from '../services/firestoreService';
import {
  ComplaintDailyLog,
  ComplaintJurisdiction,
  JURISDICTION_TYPES,
  JurisdictionType,
  PRESET_JURISDICTIONS,
  SCHEMA_LIMITS,
  UserProfile,
  WorkLogStatus,
} from '../types';
import {
  computeComplaintMonthlyTrend,
  computeJurisdictionPeriodBreakdown,
  resolveTrendYearMonths,
} from '../utils/complaintAnalytics';
import {
  FISCAL_QUARTER_LABELS,
  FISCAL_TRIMESTER_LABELS,
  FiscalQuarter,
  FiscalTrimester,
  formatBsDisplay,
  formatBsYearMonth,
  formatFiscalYearLabel,
  getAvailableFiscalStartYears,
  getBsFiscalYearForDate,
  getBsMonthRange,
  getBsWeekRange,
  getFiscalQuarterRange,
  getFiscalTrimesterRange,
  getFiscalYearRange,
  getTodayBs,
  toNepaliDigits,
} from '../utils/nepaliCalendar';
import { NepaliDatePicker } from './NepaliDatePicker';
import { StatCardItem, StatGrid } from './StatGrid';

interface ComplaintsViewProps {
  profile: UserProfile;
  jurisdictions: ComplaintJurisdiction[];
  dailyLogs: ComplaintDailyLog[];
  loading: boolean;
  onGoToWorkLogs: () => void;
}

type RangeFilter =
  | 'today'
  | 'week'
  | 'month'
  | 'fiscal_year'
  | 'trimester'
  | 'quarter'
  | 'all';

const STATUS_LABELS: Record<WorkLogStatus, { text: string; colorClass: string }> = {
  draft: { text: 'मस्यौदा (Draft)', colorClass: 'text-amber-700' },
  submitted: { text: 'पेश गरिएको (Submitted)', colorClass: 'text-[#1e3a8a]' },
  reviewed: { text: 'स्वीकृत (Approved)', colorClass: 'text-emerald-700' },
};

export const ComplaintsView: React.FC<ComplaintsViewProps> = ({
  profile,
  jurisdictions,
  dailyLogs,
  loading,
  onGoToWorkLogs,
}) => {
  const todayBs = useMemo(() => getTodayBs(), []);

  // --- Jurisdiction Setup State ---
  const [jType, setJType] = useState<JurisdictionType>('मन्त्रालय');
  const [selectedPreset, setSelectedPreset] = useState<string>(
    PRESET_JURISDICTIONS['मन्त्रालय'][0]
  );
  const [customJurisdictionName, setCustomJurisdictionName] = useState('');
  const [useCustomName, setUseCustomName] = useState(false);
  const [initialPendingInput, setInitialPendingInput] = useState<number>(0);
  const [savingJurisdiction, setSavingJurisdiction] = useState(false);
  const [editingJurisdictionId, setEditingJurisdictionId] = useState<string | null>(null);
  const [editInitialPending, setEditInitialPending] = useState<number>(0);
  const [editJName, setEditJName] = useState('');
  const [editJType, setEditJType] = useState<JurisdictionType>('मन्त्रालय');
  const [jurisdictionError, setJurisdictionError] = useState<string | null>(null);
  const [jurisdictionSuccess, setJurisdictionSuccess] = useState<string | null>(null);

  // --- Daily Complaint Log Form State ---
  const [bsDate, setBsDate] = useState(todayBs);
  const [selectedJurisdictionId, setSelectedJurisdictionId] = useState<string>('');
  const [receivedCount, setReceivedCount] = useState<number>(0);
  const [settledCount, setSettledCount] = useState<number>(0);
  const [remarks, setRemarks] = useState('');
  const [editingRecordId, setEditingRecordId] = useState<string | null>(null);
  const [savingRecord, setSavingRecord] = useState(false);
  const [submittingBatch, setSubmittingBatch] = useState(false);
  const [recordError, setRecordError] = useState<string | null>(null);
  const [recordSuccess, setRecordSuccess] = useState<string | null>(null);

  // --- Filter State ---
  const [rangeFilter, setRangeFilter] = useState<RangeFilter>('month');
  const [fiscalYear, setFiscalYear] = useState<number>(() => getBsFiscalYearForDate(todayBs));
  const [trimester, setTrimester] = useState<FiscalTrimester>('t1');
  const [quarter, setQuarter] = useState<FiscalQuarter>('q1');
  const [jurisdictionFilter, setJurisdictionFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | WorkLogStatus>('all');
  const [searchText, setSearchText] = useState('');

  const availableFiscalYears = useMemo(() => getAvailableFiscalStartYears(), []);

  const periodBounds = useMemo<{
    startBs?: string;
    endBs?: string;
    yearMonths?: string[];
    label: string;
  }>(() => {
    if (rangeFilter === 'today') {
      return {
        startBs: todayBs,
        endBs: todayBs,
        label: `आज (${formatBsDisplay(todayBs)})`,
      };
    }
    if (rangeFilter === 'week') {
      const range = getBsWeekRange(todayBs);
      return {
        startBs: range.start,
        endBs: range.end,
        label: `${formatBsDisplay(range.start)} – ${formatBsDisplay(range.end)}`,
      };
    }
    if (rangeFilter === 'month') {
      const range = getBsMonthRange(todayBs);
      return {
        startBs: range.start,
        endBs: range.end,
        label: formatBsYearMonth(range.yearMonth),
      };
    }
    if (rangeFilter === 'fiscal_year') {
      const fy = getFiscalYearRange(fiscalYear);
      return {
        startBs: fy.start,
        endBs: fy.end,
        yearMonths: fy.yearMonths,
        label: fy.label,
      };
    }
    if (rangeFilter === 'trimester') {
      const tr = getFiscalTrimesterRange(fiscalYear, trimester);
      return {
        startBs: tr.start,
        endBs: tr.end,
        yearMonths: tr.yearMonths,
        label: tr.label,
      };
    }
    if (rangeFilter === 'quarter') {
      const qt = getFiscalQuarterRange(fiscalYear, quarter);
      return {
        startBs: qt.start,
        endBs: qt.end,
        yearMonths: qt.yearMonths,
        label: qt.label,
      };
    }
    return { label: 'सबै अवधि' };
  }, [rangeFilter, todayBs, fiscalYear, trimester, quarter]);

  // Compute live running balance + period Opening/Added/Settled/Closing/Rate per jurisdiction
  const periodBreakdownRows = useMemo(
    () =>
      computeJurisdictionPeriodBreakdown(
        jurisdictions,
        dailyLogs,
        periodBounds.startBs,
        periodBounds.endBs
      ),
    [jurisdictions, dailyLogs, periodBounds.startBs, periodBounds.endBs]
  );

  const periodRowById = useMemo(
    () => new Map(periodBreakdownRows.map((row) => [row.jurisdiction.id, row])),
    [periodBreakdownRows]
  );

  const monthlyTrendData = useMemo(() => {
    const targetMonths = resolveTrendYearMonths(
      periodBounds.startBs,
      periodBounds.endBs,
      periodBounds.yearMonths
    );
    return computeComplaintMonthlyTrend(jurisdictions, dailyLogs, targetMonths);
  }, [jurisdictions, dailyLogs, periodBounds]);

  const jurisdictionSummaries = useMemo(() => {
    return jurisdictions.map((jur) => {
      const logsForJur = dailyLogs.filter((l) => l.jurisdictionId === jur.id);
      const totalReceived = logsForJur.reduce((sum, l) => sum + l.receivedCount, 0);
      const totalSettled = logsForJur.reduce((sum, l) => sum + l.settledCount, 0);
      const currentPending = jur.initialPendingCount + totalReceived - totalSettled;
      return {
        ...jur,
        totalReceived,
        totalSettled,
        currentPending,
        recordCount: logsForJur.length,
      };
    });
  }, [jurisdictions, dailyLogs]);

  const activeJurisdictionId = useMemo(() => {
    if (
      selectedJurisdictionId &&
      jurisdictions.some((j) => j.id === selectedJurisdictionId)
    ) {
      return selectedJurisdictionId;
    }
    return jurisdictions[0]?.id || '';
  }, [selectedJurisdictionId, jurisdictions]);

  const activeJurisdictionSummary = useMemo(
    () => jurisdictionSummaries.find((j) => j.id === activeJurisdictionId) || null,
    [jurisdictionSummaries, activeJurisdictionId]
  );

  // If editing a record, calculate baseline pending excluding the edited record itself
  const effectiveAvailableBeforeEdit = useMemo(() => {
    if (!activeJurisdictionSummary) return 0;
    if (!editingRecordId) return activeJurisdictionSummary.currentPending;
    const target = dailyLogs.find((r) => r.id === editingRecordId);
    if (!target || target.jurisdictionId !== activeJurisdictionSummary.id) {
      return activeJurisdictionSummary.currentPending;
    }
    return (
      activeJurisdictionSummary.currentPending -
      target.receivedCount +
      target.settledCount
    );
  }, [activeJurisdictionSummary, editingRecordId, dailyLogs]);

  const projectedPending =
    effectiveAvailableBeforeEdit + (Number(receivedCount) || 0) - (Number(settledCount) || 0);

  const overallMetrics = useMemo(() => {
    const totalInitial = jurisdictionSummaries.reduce(
      (s, j) => s + j.initialPendingCount,
      0
    );
    const totalReceived = jurisdictionSummaries.reduce((s, j) => s + j.totalReceived, 0);
    const totalSettled = jurisdictionSummaries.reduce((s, j) => s + j.totalSettled, 0);
    const totalPending = totalInitial + totalReceived - totalSettled;
    const todayReceived = dailyLogs
      .filter((l) => l.bsDate === todayBs)
      .reduce((s, l) => s + l.receivedCount, 0);
    const todaySettled = dailyLogs
      .filter((l) => l.bsDate === todayBs)
      .reduce((s, l) => s + l.settledCount, 0);

    return {
      totalInitial,
      totalReceived,
      totalSettled,
      totalPending,
      todayReceived,
      todaySettled,
    };
  }, [jurisdictionSummaries, dailyLogs, todayBs]);

  const statItems: StatCardItem[] = useMemo(
    () => [
      {
        label: 'जिम्मेवारी तोकिएका निकाय',
        value: `${toNepaliDigits(jurisdictions.length)} निकाय`,
        detail: `सुरुको मौज्दात: ${toNepaliDigits(overallMetrics.totalInitial)} उजुरी`,
        emphasis: 'navy',
      },
      {
        label: 'कुल प्राप्त उजुरी (+)',
        value: `${toNepaliDigits(overallMetrics.totalReceived)} उजुरी`,
        detail: `आज प्राप्त: ${toNepaliDigits(overallMetrics.todayReceived)}`,
        emphasis: 'default',
      },
      {
        label: 'कुल फर्छ्यौट उजुरी (-)',
        value: `${toNepaliDigits(overallMetrics.totalSettled)} उजुरी`,
        detail: `आज फर्छ्यौट: ${toNepaliDigits(overallMetrics.todaySettled)}`,
        emphasis: 'emerald',
      },
      {
        label: 'हालको बाँकी उजुरी मौज्दात',
        value: `${toNepaliDigits(overallMetrics.totalPending)} उजुरी`,
        detail: 'सुरु मौज्दात + प्राप्त − फर्छ्यौट',
        emphasis: overallMetrics.totalPending > 0 ? 'crimson' : 'emerald',
      },
    ],
    [jurisdictions.length, overallMetrics]
  );

  // --- Handlers: Jurisdiction ---
  const handleJurisdictionTypeChange = (nextType: JurisdictionType) => {
    setJType(nextType);
    setSelectedPreset(PRESET_JURISDICTIONS[nextType][0] || '');
  };

  const handleAddJurisdiction = async (e: React.FormEvent) => {
    e.preventDefault();
    setJurisdictionError(null);
    setJurisdictionSuccess(null);

    const finalName = useCustomName ? customJurisdictionName.trim() : selectedPreset.trim();
    if (!finalName) {
      setJurisdictionError('कृपया मन्त्रालय, निकाय वा प्रदेशको नाम छान्नुहोस् वा लेख्नुहोस्।');
      return;
    }

    if (
      jurisdictions.some(
        (j) => j.jurisdictionName.toLowerCase() === finalName.toLowerCase()
      )
    ) {
      setJurisdictionError('यो मन्त्रालय/निकाय/प्रदेश पहिले नै तपाईंको जिम्मेवारी सूचीमा छ।');
      return;
    }

    setSavingJurisdiction(true);
    try {
      const createdId = await createComplaintJurisdiction({
        targetUser: {
          uid: profile.uid,
          supervisorId: profile.supervisorId || '',
          name: profile.name,
        },
        jurisdictionName: finalName,
        jurisdictionType: jType,
        initialPendingCount: initialPendingInput,
      });
      setSelectedJurisdictionId(createdId);
      setCustomJurisdictionName('');
      setInitialPendingInput(0);
      setJurisdictionSuccess(`"${finalName}" जिम्मेवारी सूचीमा थपियो।`);
    } catch (err) {
      setJurisdictionError(
        err instanceof Error ? err.message : 'जिम्मेवारी थप्न सकिएन।'
      );
    } finally {
      setSavingJurisdiction(false);
    }
  };

  const startEditJurisdiction = (jur: ComplaintJurisdiction) => {
    setEditingJurisdictionId(jur.id);
    setEditJName(jur.jurisdictionName);
    setEditJType(jur.jurisdictionType);
    setEditInitialPending(jur.initialPendingCount);
  };

  const handleSaveEditJurisdiction = async (jurisdictionId: string) => {
    setJurisdictionError(null);
    try {
      await updateComplaintJurisdiction(jurisdictionId, {
        jurisdictionName: editJName,
        jurisdictionType: editJType,
        initialPendingCount: editInitialPending,
      });
      setEditingJurisdictionId(null);
      setJurisdictionSuccess('निकाय तथा सुरु मौज्दात विवरण अद्यावधिक गरियो।');
    } catch (err) {
      setJurisdictionError(
        err instanceof Error ? err.message : 'अद्यावधिक गर्न सकिएन।'
      );
    }
  };

  const handleDeleteJurisdiction = async (jurId: string, recordCount: number) => {
    setJurisdictionError(null);
    if (recordCount > 0) {
      setJurisdictionError(
        'यस निकायसँग सम्बन्धित दैनिक उजुरी अभिलेखहरू रहेकाले हटाउन मिल्दैन।'
      );
      return;
    }
    try {
      await deleteComplaintJurisdiction(jurId);
    } catch (err) {
      setJurisdictionError(err instanceof Error ? err.message : 'हटाउन सकिएन।');
    }
  };

  // --- Handlers: Daily Complaint Record ---
  const resetRecordForm = () => {
    setEditingRecordId(null);
    setReceivedCount(0);
    setSettledCount(0);
    setRemarks('');
  };

  const handleSaveDailyRecord = async (submitImmediately: boolean) => {
    setRecordError(null);
    setRecordSuccess(null);

    if (!activeJurisdictionSummary) {
      setRecordError('कृपया पहिले कम्तिमा एक मन्त्रालय, निकाय वा प्रदेश थप्नुहोस्।');
      return;
    }

    const rCount = Math.max(0, Math.round(Number(receivedCount) || 0));
    const sCount = Math.max(0, Math.round(Number(settledCount) || 0));

    if (rCount + sCount < 1) {
      setRecordError('प्राप्त उजुरी वा फर्छ्यौट संख्या मध्ये कम्तिमा १ प्रविष्ट गर्नुहोस्।');
      return;
    }

    if (effectiveAvailableBeforeEdit + rCount - sCount < 0) {
      setRecordError(
        `फर्छ्यौट संख्या (${toNepaliDigits(sCount)}) हाल उपलब्ध कुल उजुरी (${toNepaliDigits(
          effectiveAvailableBeforeEdit + rCount
        )}) भन्दा बढी हुन सक्दैन।`
      );
      return;
    }

    setSavingRecord(true);
    try {
      if (editingRecordId) {
        await updateDraftComplaintDailyLog(editingRecordId, {
          bsDate,
          jurisdictionId: activeJurisdictionSummary.id,
          jurisdictionName: activeJurisdictionSummary.jurisdictionName,
          jurisdictionType: activeJurisdictionSummary.jurisdictionType,
          receivedCount: rCount,
          settledCount: sCount,
          remarks,
        });
        setRecordSuccess('मस्यौदा उजुरी विवरण अद्यावधिक गरियो।');
      } else {
        await createComplaintDailyLog(profile, {
          bsDate,
          jurisdictionId: activeJurisdictionSummary.id,
          jurisdictionName: activeJurisdictionSummary.jurisdictionName,
          jurisdictionType: activeJurisdictionSummary.jurisdictionType,
          receivedCount: rCount,
          settledCount: sCount,
          remarks,
          submitImmediately,
        });
        setRecordSuccess(
          submitImmediately
            ? 'दैनिक उजुरी विवरण सुरक्षित गरी सुपरीवेक्षक समक्ष पेश गरियो।'
            : 'दैनिक उजुरी विवरण मस्यौदाको रूपमा सुरक्षित गरियो।'
        );
      }
      resetRecordForm();
    } catch (err) {
      setRecordError(err instanceof Error ? err.message : 'विवरण सुरक्षित गर्न सकिएन।');
    } finally {
      setSavingRecord(false);
    }
  };

  const startEditingRecord = (record: ComplaintDailyLog) => {
    if (record.status !== 'draft') return;
    setEditingRecordId(record.id);
    setBsDate(record.bsDate);
    setSelectedJurisdictionId(record.jurisdictionId);
    setReceivedCount(record.receivedCount);
    setSettledCount(record.settledCount);
    setRemarks(record.remarks);
  };

  const handleDeleteRecord = async (recordId: string) => {
    setRecordError(null);
    try {
      await deleteDraftComplaintDailyLog(recordId);
    } catch (err) {
      setRecordError(err instanceof Error ? err.message : 'हटाउन सकिएन।');
    }
  };

  const filteredRecords = useMemo(() => {
    const q = searchText.trim().toLowerCase();

    return dailyLogs
      .filter((r) => {
        if (periodBounds.startBs && r.bsDate < periodBounds.startBs) return false;
        if (periodBounds.endBs && r.bsDate > periodBounds.endBs) return false;
        if (jurisdictionFilter !== 'all' && r.jurisdictionId !== jurisdictionFilter) return false;
        if (statusFilter !== 'all' && r.status !== statusFilter) return false;
        if (
          q &&
          !r.jurisdictionName.toLowerCase().includes(q) &&
          !r.remarks.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.bsDate.localeCompare(a.bsDate));
  }, [dailyLogs, periodBounds, jurisdictionFilter, statusFilter, searchText]);

  const draftRecordsInView = useMemo(
    () => filteredRecords.filter((r) => r.status === 'draft'),
    [filteredRecords]
  );

  const handleSubmitDraftsBatch = async () => {
    if (draftRecordsInView.length === 0) return;
    setRecordError(null);
    setRecordSuccess(null);
    setSubmittingBatch(true);
    try {
      await submitComplaintDailyLogsBatch(draftRecordsInView);
      setRecordSuccess(
        `${toNepaliDigits(draftRecordsInView.length)} वटा दैनिक उजुरी विवरण सुपरीवेक्षक समक्ष पेश गरियो।`
      );
    } catch (err) {
      setRecordError(err instanceof Error ? err.message : 'पेश गर्न सकिएन।');
    } finally {
      setSubmittingBatch(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            उजुरी व्यवस्थापन तथा मौज्दात अभिलेख
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            जिम्मेवारी तोकिएका मन्त्रालय, निकाय वा प्रदेश अनुसार दैनिक प्राप्त र फर्छ्यौट भएका उजुरीको
            सङ्ख्या ट्र्याक गर्नुहोस्।
          </p>
        </div>

        <button
          type="button"
          onClick={onGoToWorkLogs}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#1e3a8a] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          उजुरी छानविन कार्य समय भर्नुहोस्
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      <StatGrid items={statItems} />

      {/* Section 1: Daily Complaint Count Entry */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              {editingRecordId
                ? 'मस्यौदा उजुरी संख्या अभिलेख सम्पादन'
                : 'दैनिक उजुरी प्राप्त र फर्छ्यौट प्रविष्टि'}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              नयाँ उजुरी प्राप्त हुँदा संख्या थपिन्छ र छानविन पूरा भई फर्छ्यौट हुँदा बाँकी संख्या घट्छ।
            </p>
          </div>
          {editingRecordId && (
            <button
              type="button"
              onClick={resetRecordForm}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900"
            >
              <X className="w-3.5 h-3.5" />
              सम्पादन रद्द
            </button>
          )}
        </div>

        {recordError && (
          <div className="mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
            {recordError}
          </div>
        )}
        {recordSuccess && (
          <div className="mt-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{recordSuccess}</span>
          </div>
        )}

        {jurisdictions.length === 0 ? (
          <div className="mt-5 p-4 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600">
            दैनिक उजुरी संख्या प्रविष्ट गर्न पहिले तलको खण्डबाट तपाईंलाई जिम्मेवारी तोकिएको कम्तिमा एक
            मन्त्रालय, निकाय वा प्रदेश थप्नुहोस्।
          </div>
        ) : (
          <>
            <div className="mt-5 grid grid-cols-1 md:grid-cols-12 gap-4">
              <div className="md:col-span-4">
                <NepaliDatePicker
                  id="cmp-bs-date"
                  label="मिति (वि.सं.) *"
                  value={bsDate}
                  onChange={setBsDate}
                />
              </div>

              <div className="md:col-span-4">
                <label
                  htmlFor="cmp-jur-select"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  मन्त्रालय / निकाय / प्रदेश *
                </label>
                <select
                  id="cmp-jur-select"
                  value={activeJurisdictionId}
                  onChange={(e) => setSelectedJurisdictionId(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#1e3a8a]"
                >
                  {jurisdictionSummaries.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.jurisdictionName} ({j.jurisdictionType}) — बाँकी:{' '}
                      {toNepaliDigits(j.currentPending)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2">
                <label
                  htmlFor="cmp-received"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  प्राप्त उजुरी (+)
                </label>
                <input
                  id="cmp-received"
                  type="number"
                  min={SCHEMA_LIMITS.COMPLAINT_COUNT_MIN}
                  max={SCHEMA_LIMITS.COMPLAINT_COUNT_MAX}
                  value={receivedCount}
                  onChange={(e) =>
                    setReceivedCount(Math.max(0, Number(e.target.value) || 0))
                  }
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:border-[#1e3a8a]"
                />
              </div>

              <div className="md:col-span-2">
                <label
                  htmlFor="cmp-settled"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  फर्छ्यौट उजुरी (-)
                </label>
                <input
                  id="cmp-settled"
                  type="number"
                  min={SCHEMA_LIMITS.COMPLAINT_COUNT_MIN}
                  max={SCHEMA_LIMITS.COMPLAINT_COUNT_MAX}
                  value={settledCount}
                  onChange={(e) =>
                    setSettledCount(Math.max(0, Number(e.target.value) || 0))
                  }
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:border-[#1e3a8a]"
                />
              </div>

              <div className="md:col-span-12">
                <label
                  htmlFor="cmp-remarks"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  कैफियत / उजुरी दर्ता वा निर्णय सन्दर्भ
                </label>
                <input
                  id="cmp-remarks"
                  type="text"
                  maxLength={SCHEMA_LIMITS.REMARKS_MAX_LEN}
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="जस्तै: नयाँ दर्ता ५ थान र बैठक निर्णयबाट ३ थान फर्छ्यौट"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#1e3a8a]"
                />
              </div>
            </div>

            {activeJurisdictionSummary && (
              <div className="mt-4 px-4 py-2.5 rounded-lg bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
                <span className="text-slate-600">
                  निकाय:{' '}
                  <strong className="text-slate-900">
                    {activeJurisdictionSummary.jurisdictionName}
                  </strong>
                </span>
                <span className="tabular-nums text-slate-700">
                  हालको मौज्दात: <strong>{toNepaliDigits(effectiveAvailableBeforeEdit)}</strong> ·
                  प्रविष्टि पछि अनुमानित मौज्दात:{' '}
                  <strong
                    className={
                      projectedPending < 0 ? 'text-[#dc2626]' : 'text-[#1e3a8a]'
                    }
                  >
                    {toNepaliDigits(projectedPending)} उजुरी
                  </strong>
                </span>
              </div>
            )}

            <div className="mt-5 flex flex-wrap items-center justify-end gap-3">
              <button
                type="button"
                disabled={savingRecord}
                onClick={() => handleSaveDailyRecord(false)}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#1e3a8a] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                {editingRecordId ? 'मस्यौदा अद्यावधिक गर्नुहोस्' : 'मस्यौदा सुरक्षित गर्नुहोस्'}
              </button>

              {!editingRecordId && (
                <button
                  type="button"
                  disabled={savingRecord}
                  onClick={() => handleSaveDailyRecord(true)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#1e3a8a] hover:bg-blue-900 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  सुरक्षित गरी पेश गर्नुहोस्
                </button>
              )}
            </div>
          </>
        )}
      </section>

      {/* Period Analysis Filter (Fiscal Year / Trimester / Quarter / Month / Week) */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="inline-flex flex-wrap p-1 bg-slate-100 rounded-lg gap-1">
            {(
              [
                { id: 'today', label: 'आज' },
                { id: 'week', label: 'यो हप्ता' },
                { id: 'month', label: 'यो महिना' },
                { id: 'fiscal_year', label: 'आर्थिक वर्ष' },
                { id: 'trimester', label: 'चौमासिक' },
                { id: 'quarter', label: 'त्रैमासिक' },
                { id: 'all', label: 'सबै अवधि' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setRangeFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  rangeFilter === tab.id
                    ? 'bg-white text-[#1e3a8a] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(rangeFilter === 'fiscal_year' ||
              rangeFilter === 'trimester' ||
              rangeFilter === 'quarter') && (
              <select
                aria-label="आर्थिक वर्ष छान्नुहोस्"
                value={fiscalYear}
                onChange={(e) => setFiscalYear(Number(e.target.value))}
                className="px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-white text-slate-800"
              >
                {availableFiscalYears.map((fy) => (
                  <option key={fy} value={fy}>
                    {formatFiscalYearLabel(fy)}
                  </option>
                ))}
              </select>
            )}

            {rangeFilter === 'trimester' && (
              <select
                aria-label="चौमासिक छान्नुहोस्"
                value={trimester}
                onChange={(e) => setTrimester(e.target.value as FiscalTrimester)}
                className="px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-white text-slate-800"
              >
                {(Object.keys(FISCAL_TRIMESTER_LABELS) as FiscalTrimester[]).map((t) => (
                  <option key={t} value={t}>
                    {FISCAL_TRIMESTER_LABELS[t]}
                  </option>
                ))}
              </select>
            )}

            {rangeFilter === 'quarter' && (
              <select
                aria-label="त्रैमासिक छान्नुहोस्"
                value={quarter}
                onChange={(e) => setQuarter(e.target.value as FiscalQuarter)}
                className="px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-white text-slate-800"
              >
                {(Object.keys(FISCAL_QUARTER_LABELS) as FiscalQuarter[]).map((qKey) => (
                  <option key={qKey} value={qKey}>
                    {FISCAL_QUARTER_LABELS[qKey]}
                  </option>
                ))}
              </select>
            )}

            <span className="text-xs text-slate-500 tabular-nums">
              अवधि: <strong className="text-slate-800">{periodBounds.label}</strong>
            </span>
          </div>
        </div>
      </section>

      {/* Section 2: Assigned Jurisdictions Setup & Period Breakdown Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-slate-200">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                जिम्मेवारी तोकिएका मन्त्रालय, निकाय र प्रदेश ({toNepaliDigits(jurisdictions.length)})
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                छानिएको अवधि ({periodBounds.label}) का लागि अघिल्लो मौज्दात, थप प्राप्त, फर्छ्यौट, बाँकी मौज्दात र फर्छ्यौट दर (%)।
              </p>
            </div>
          </div>

          {jurisdictionError && (
            <div className="mt-3 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {jurisdictionError}
            </div>
          )}
          {jurisdictionSuccess && (
            <div className="mt-3 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{jurisdictionSuccess}</span>
            </div>
          )}

          <form
            onSubmit={handleAddJurisdiction}
            className="mt-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
          >
            <div className="md:col-span-2">
              <label
                htmlFor="jur-type"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                प्रकार *
              </label>
              <select
                id="jur-type"
                value={jType}
                onChange={(e) => handleJurisdictionTypeChange(e.target.value as JurisdictionType)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#1e3a8a]"
              >
                {JURISDICTION_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-5">
              <div className="flex items-center justify-between mb-1">
                <label
                  htmlFor="jur-name"
                  className="text-xs font-medium text-slate-700"
                >
                  मन्त्रालय / निकाय / प्रदेशको नाम *
                </label>
                <button
                  type="button"
                  onClick={() => setUseCustomName((prev) => !prev)}
                  className="text-[11px] font-semibold text-[#1e3a8a] hover:underline"
                >
                  {useCustomName ? 'सूचीबाट छान्नुहोस्' : 'अन्य नाम लेख्नुहोस्'}
                </button>
              </div>
              {useCustomName ? (
                <input
                  id="jur-name"
                  type="text"
                  maxLength={SCHEMA_LIMITS.JURISDICTION_NAME_MAX_LEN}
                  value={customJurisdictionName}
                  onChange={(e) => setCustomJurisdictionName(e.target.value)}
                  placeholder="जस्तै: काठमाडौँ महानगरपालिका वा विशेष निकाय"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#1e3a8a]"
                />
              ) : (
                <select
                  id="jur-name"
                  value={selectedPreset}
                  onChange={(e) => setSelectedPreset(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#1e3a8a]"
                >
                  {PRESET_JURISDICTIONS[jType].map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="md:col-span-3">
              <label
                htmlFor="jur-opening"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                सुरुको बाँकी उजुरी (Opening)
              </label>
              <input
                id="jur-opening"
                type="number"
                min={SCHEMA_LIMITS.INITIAL_PENDING_MIN}
                max={SCHEMA_LIMITS.INITIAL_PENDING_MAX}
                value={initialPendingInput}
                onChange={(e) =>
                  setInitialPendingInput(Math.max(0, Number(e.target.value) || 0))
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:border-[#1e3a8a]"
              />
            </div>

            <div className="md:col-span-2">
              <button
                type="submit"
                disabled={savingJurisdiction}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-[#1e3a8a] hover:bg-blue-900 disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                थप्नुहोस्
              </button>
            </div>
          </form>
        </div>

        {loading ? (
          <div className="p-6 space-y-3">
            <div className="h-10 bg-slate-100 rounded animate-pulse" />
            <div className="h-10 bg-slate-100 rounded animate-pulse" />
          </div>
        ) : jurisdictionSummaries.length === 0 ? (
          <div className="p-8 text-center">
            <Building2 className="w-9 h-9 text-slate-300 mx-auto" />
            <p className="mt-2 text-sm font-medium text-slate-700">
              हालसम्म कुनै मन्त्रालय, निकाय वा प्रदेश थपिएको छैन
            </p>
            <p className="mt-1 text-xs text-slate-500">
              माथिको फारमबाट तपाईंलाई तोकिएको मन्त्रालय वा प्रदेश थप्नुहोस्।
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[840px] text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-5 py-3 font-semibold">मन्त्रालय / निकाय / प्रदेश</th>
                  <th className="px-4 py-3 font-semibold">प्रकार</th>
                  <th className="px-4 py-3 font-semibold text-right">अघिल्लो मौज्दात</th>
                  <th className="px-4 py-3 font-semibold text-right">थप प्राप्त (+)</th>
                  <th className="px-4 py-3 font-semibold text-right">फर्छ्यौट (-)</th>
                  <th className="px-4 py-3 font-semibold text-right">बाँकी मौज्दात</th>
                  <th className="px-4 py-3 font-semibold text-right">फर्छ्यौट दर (%)</th>
                  <th className="px-5 py-3 font-semibold text-right">कार्य</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {jurisdictionSummaries.map((jur) => {
                  const isEditing = editingJurisdictionId === jur.id;
                  const periodRow = periodRowById.get(jur.id);
                  const openingCount = periodRow ? periodRow.opening : jur.initialPendingCount;
                  const periodReceived = periodRow ? periodRow.received : jur.totalReceived;
                  const periodSettled = periodRow ? periodRow.settled : jur.totalSettled;
                  const closingCount = periodRow ? periodRow.closing : jur.currentPending;
                  const ratePct = periodRow ? periodRow.settlementRatePct : 0;

                  return (
                    <tr key={jur.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3 font-medium text-slate-900">
                        {isEditing ? (
                          <input
                            type="text"
                            maxLength={SCHEMA_LIMITS.JURISDICTION_NAME_MAX_LEN}
                            value={editJName}
                            onChange={(e) => setEditJName(e.target.value)}
                            className="w-full px-2.5 py-1 text-xs border border-slate-300 rounded-md"
                          />
                        ) : (
                          jur.jurisdictionName
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {isEditing ? (
                          <select
                            value={editJType}
                            onChange={(e) => setEditJType(e.target.value as JurisdictionType)}
                            className="px-2 py-1 text-xs border border-slate-300 rounded-md bg-white"
                          >
                            {JURISDICTION_TYPES.map((t) => (
                              <option key={t} value={t}>
                                {t}
                              </option>
                            ))}
                          </select>
                        ) : (
                          jur.jurisdictionType
                        )}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-slate-700">
                        {isEditing ? (
                          <input
                            type="number"
                            min={0}
                            max={SCHEMA_LIMITS.INITIAL_PENDING_MAX}
                            value={editInitialPending}
                            onChange={(e) =>
                              setEditInitialPending(Math.max(0, Number(e.target.value) || 0))
                            }
                            className="w-24 px-2 py-1 text-xs text-right border border-slate-300 rounded-md tabular-nums"
                          />
                        ) : (
                          <div>
                            <span>{toNepaliDigits(openingCount)}</span>
                            {openingCount !== jur.initialPendingCount && (
                              <div className="text-[11px] text-slate-400">
                                सुरु: {toNepaliDigits(jur.initialPendingCount)}
                              </div>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-[#1e3a8a] font-medium">
                        +{toNepaliDigits(periodReceived)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-emerald-700 font-medium">
                        -{toNepaliDigits(periodSettled)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums font-bold text-[#dc2626]">
                        {toNepaliDigits(closingCount)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums font-semibold text-emerald-700">
                        {toNepaliDigits(ratePct)}%
                      </td>
                      <td className="px-5 py-3 text-right whitespace-nowrap">
                        {isEditing ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleSaveEditJurisdiction(jur.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-white bg-[#1e3a8a] rounded-md"
                            >
                              <Check className="w-3.5 h-3.5" />
                              सुरक्षित
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingJurisdictionId(null)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-600 bg-slate-100 rounded-md"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => startEditJurisdiction(jur)}
                              aria-label="सम्पादन"
                              className="p-1.5 text-slate-500 hover:text-[#1e3a8a] hover:bg-blue-50 rounded-md"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleDeleteJurisdiction(jur.id, jur.recordCount)
                              }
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
      </section>

      {/* Monthly Comparative Trend Line */}
      {jurisdictions.length > 0 && monthlyTrendData.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[#1e3a8a]" />
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  मासिक उजुरी प्राप्ति, फर्छ्यौट र मौज्दात प्रवृत्ति (Trend Line)
                </h3>
                <p className="text-xs text-slate-500">
                  महिनागत रूपमा प्राप्त (+), फर्छ्यौट (-) र बाँकी उजुरी मौज्दातको तुलनात्मक गतिविधि
                </p>
              </div>
            </div>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={monthlyTrendData}
                margin={{ top: 8, right: 16, left: -12, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="monthLabel" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip
                  formatter={(value: unknown, name: unknown) => {
                    if (name === 'received') return [`${toNepaliDigits(Number(value))} उजुरी`, 'थप प्राप्त (+)'];
                    if (name === 'settled') return [`${toNepaliDigits(Number(value))} उजुरी`, 'फर्छ्यौट (-)'];
                    if (name === 'closing') return [`${toNepaliDigits(Number(value))} उजुरी`, 'बाँकी मौज्दात (Closing)'];
                    return [String(value), String(name)];
                  }}
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #e2e8f0',
                    fontSize: '12px',
                  }}
                />
                <Legend
                  formatter={(val) =>
                    val === 'received'
                      ? 'थप प्राप्त (+)'
                      : val === 'settled'
                        ? 'फर्छ्यौट (-)'
                        : 'बाँकी मौज्दात (Closing)'
                  }
                  wrapperStyle={{ fontSize: '12px' }}
                />
                <Bar dataKey="received" fill="#1e3a8a" radius={[4, 4, 0, 0]} maxBarSize={24} />
                <Bar dataKey="settled" fill="#15803d" radius={[4, 4, 0, 0]} maxBarSize={24} />
                <Line
                  type="monotone"
                  dataKey="closing"
                  stroke="#dc2626"
                  strokeWidth={2.5}
                  dot={{ r: 3.5, fill: '#dc2626' }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}

      {/* Section 3: Daily Complaint Register Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-700 mr-1">
              दैनिक उजुरी दर्ता विवरण ({periodBounds.label})
            </span>

            <select
              aria-label="निकाय फिल्टर"
              value={jurisdictionFilter}
              onChange={(e) => setJurisdictionFilter(e.target.value)}
              className="px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg bg-white text-slate-700 max-w-52"
            >
              <option value="all">सबै मन्त्रालय/निकाय</option>
              {jurisdictions.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.jurisdictionName}
                </option>
              ))}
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
              placeholder="खोज्नुहोस्..."
              className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg w-40 focus:outline-none focus:border-[#1e3a8a]"
            />
          </div>

          <div className="flex items-center justify-between xl:justify-end gap-4">
            <span className="text-xs text-slate-600 tabular-nums">
              जम्मा अभिलेख: <strong className="text-slate-900">{toNepaliDigits(filteredRecords.length)}</strong>
            </span>

            {draftRecordsInView.length > 0 && (
              <button
                type="button"
                disabled={submittingBatch}
                onClick={handleSubmitDraftsBatch}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#dc2626] hover:bg-red-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ClipboardCheck className="w-4 h-4" />
                सुपरीवेक्षक समक्ष पेश गर्नुहोस् ({toNepaliDigits(draftRecordsInView.length)})
              </button>
            )}
          </div>
        </div>

        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-10 bg-slate-100 rounded animate-pulse" />
            ))}
          </div>
        ) : filteredRecords.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            छनोट गरिएको अवधिमा कुनै दैनिक उजुरी विवरण फेला परेन।
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4 whitespace-nowrap">मिति (वि.सं.)</th>
                  <th className="py-3 px-4">मन्त्रालय / निकाय / प्रदेश</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">प्राप्त (+)</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">फर्छ्यौट (-)</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">खुद अन्तर</th>
                  <th className="py-3 px-4 whitespace-nowrap">स्थिति</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">कार्य</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredRecords.map((rec) => {
                  const isLocked = rec.status !== 'draft';
                  const statusMeta = STATUS_LABELS[rec.status];
                  const netDelta = rec.receivedCount - rec.settledCount;
                  return (
                    <tr key={rec.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-medium text-slate-900">
                          {formatBsDisplay(rec.bsDate)}
                        </div>
                        <div className="font-mono-tabular text-[11px] text-slate-400">
                          {rec.bsDate}
                        </div>
                      </td>
                      <td className="py-3 px-4 max-w-md">
                        <div className="font-medium text-slate-900">
                          {rec.jurisdictionName}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500 flex items-center gap-1.5 flex-wrap">
                          <span>{rec.jurisdictionType}</span>
                          {rec.remarks && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-slate-600">{rec.remarks}</span>
                            </>
                          )}
                        </div>
                        {rec.supervisorRemarks && (
                          <p className="mt-1 text-xs text-emerald-700 font-medium">
                            सुपरीवेक्षक टिप्पणी: {rec.supervisorRemarks}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums text-[#1e3a8a] font-semibold whitespace-nowrap">
                        +{toNepaliDigits(rec.receivedCount)}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums text-emerald-700 font-semibold whitespace-nowrap">
                        -{toNepaliDigits(rec.settledCount)}
                      </td>
                      <td
                        className={`py-3 px-4 text-right tabular-nums font-semibold whitespace-nowrap ${
                          netDelta > 0
                            ? 'text-[#dc2626]'
                            : netDelta < 0
                              ? 'text-emerald-700'
                              : 'text-slate-600'
                        }`}
                      >
                        {netDelta > 0
                          ? `+${toNepaliDigits(netDelta)}`
                          : toNepaliDigits(netDelta)}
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
                              onClick={() => startEditingRecord(rec)}
                              aria-label="सम्पादन"
                              className="p-1.5 text-slate-500 hover:text-[#1e3a8a] hover:bg-blue-50 rounded-md"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteRecord(rec.id)}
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
      </section>
    </div>
  );
};
