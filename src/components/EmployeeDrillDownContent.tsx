import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock3,
  FileText,
  Scale,
} from 'lucide-react';
import {
  approveComplaintDailyLogsBatch,
  approveWorkLogsBatch,
} from '../services/firestoreService';
import {
  AttendanceLog,
  ComplaintDailyLog,
  ComplaintJurisdiction,
  UserProfile,
  WorkLog,
  WorkLogStatus,
  getEffectiveTaskType,
} from '../types';
import { computeJurisdictionPeriodBreakdown } from '../utils/complaintAnalytics';
import {
  FISCAL_QUARTER_LABELS,
  FISCAL_TRIMESTER_LABELS,
  FiscalQuarter,
  FiscalTrimester,
  NEPALI_WEEKDAYS,
  formatBsDisplay,
  formatBsYearMonth,
  formatDurationNepali,
  formatFiscalYearLabel,
  getAvailableFiscalStartYears,
  getBsFiscalYearForDate,
  getBsMonthRange,
  getBsWeekdayIndex,
  getBsWeekDates,
  getFiscalQuarterRange,
  getFiscalTrimesterRange,
  getFiscalYearRange,
  getTodayBs,
  toNepaliDigits,
} from '../utils/nepaliCalendar';
import {
  DAY_TYPE_META,
  computeWorkloadCapacity,
  getStandardOfficeMinutesForBsDate,
} from '../utils/workloadCapacity';
import { NepaliDatePicker } from './NepaliDatePicker';

export type DrillPeriodScope =
  | 'today'
  | 'week'
  | 'month'
  | 'quarter'
  | 'trimester'
  | 'fiscal_year'
  | 'all';

interface EmployeeDrillDownContentProps {
  employee: UserProfile;
  workLogs: WorkLog[];
  attendanceLogs: AttendanceLog[];
  jurisdictions: ComplaintJurisdiction[];
  complaintLogs: ComplaintDailyLog[];
  initialScope?: DrillPeriodScope;
  initialAnchorDate?: string;
  initialFiscalYear?: number;
  initialQuarter?: FiscalQuarter;
  initialTrimester?: FiscalTrimester;
  canApprove?: boolean;
  supervisorUid?: string;
  onActionFeedback?: (message: string) => void;
}

type DrawerInnerTab = 'logs' | 'daily' | 'complaints';

const STATUS_META: Record<WorkLogStatus, { label: string; textClass: string }> = {
  draft: { label: 'मस्यौदा', textClass: 'text-amber-700' },
  submitted: { label: 'पेश (समीक्षा बाँकी)', textClass: 'text-[#1e3a8a]' },
  reviewed: { label: 'स्वीकृत', textClass: 'text-emerald-700' },
};

const TASK_TYPE_LABEL: Record<'listed' | 'complaint' | 'other', string> = {
  listed: 'सूचीकृत कार्य',
  complaint: 'उजुरी छानविन',
  other: 'अन्य कार्य',
};

export const EmployeeDrillDownContent: React.FC<EmployeeDrillDownContentProps> = ({
  employee,
  workLogs,
  attendanceLogs,
  jurisdictions,
  complaintLogs,
  initialScope = 'month',
  initialAnchorDate,
  initialFiscalYear,
  initialQuarter = 'q1',
  initialTrimester = 't1',
  canApprove = false,
  supervisorUid,
  onActionFeedback,
}) => {
  const todayBs = useMemo(() => getTodayBs(), []);
  const [scope, setScope] = useState<DrillPeriodScope>(initialScope);
  const [anchorDate, setAnchorDate] = useState<string>(initialAnchorDate || todayBs);
  const [fiscalYear, setFiscalYear] = useState<number>(
    initialFiscalYear ?? getBsFiscalYearForDate(initialAnchorDate || todayBs)
  );
  const [quarter, setQuarter] = useState<FiscalQuarter>(initialQuarter);
  const [trimester, setTrimester] = useState<FiscalTrimester>(initialTrimester);
  const [innerTab, setInnerTab] = useState<DrawerInnerTab>('logs');
  const [selectedDayFilter, setSelectedDayFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | WorkLogStatus>('all');
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [approvingBatch, setApprovingBatch] = useState(false);
  const [localMsg, setLocalMsg] = useState<string | null>(null);

  useEffect(() => {
    setScope(initialScope);
    if (initialAnchorDate) {
      setAnchorDate(initialAnchorDate);
    }
    setSelectedDayFilter(initialScope === 'today' && initialAnchorDate ? initialAnchorDate : 'all');
  }, [employee.uid, initialScope, initialAnchorDate]);

  const availableFiscalYears = useMemo(() => getAvailableFiscalStartYears(), []);

  const periodBounds = useMemo<{
    startBs?: string;
    endBs?: string;
    label: string;
  }>(() => {
    if (scope === 'today') {
      return {
        startBs: anchorDate,
        endBs: anchorDate,
        label: formatBsDisplay(anchorDate, { includeWeekday: true }),
      };
    }
    if (scope === 'week') {
      const dates = getBsWeekDates(anchorDate);
      return {
        startBs: dates[0],
        endBs: dates[6],
        label: `${formatBsDisplay(dates[0])} – ${formatBsDisplay(dates[6])}`,
      };
    }
    if (scope === 'month') {
      const mRange = getBsMonthRange(anchorDate);
      return {
        startBs: mRange.start,
        endBs: mRange.end,
        label: formatBsYearMonth(mRange.yearMonth),
      };
    }
    if (scope === 'quarter') {
      const qt = getFiscalQuarterRange(fiscalYear, quarter);
      return { startBs: qt.start, endBs: qt.end, label: qt.label };
    }
    if (scope === 'trimester') {
      const tr = getFiscalTrimesterRange(fiscalYear, trimester);
      return { startBs: tr.start, endBs: tr.end, label: tr.label };
    }
    if (scope === 'fiscal_year') {
      const fy = getFiscalYearRange(fiscalYear);
      return { startBs: fy.start, endBs: fy.end, label: fy.label };
    }
    return { label: 'सबै अवधि' };
  }, [scope, anchorDate, fiscalYear, quarter, trimester]);

  const empWorkLogs = useMemo(
    () =>
      workLogs
        .filter((l) => {
          if (l.userId !== employee.uid) return false;
          if (periodBounds.startBs && l.bsDate < periodBounds.startBs) return false;
          if (periodBounds.endBs && l.bsDate > periodBounds.endBs) return false;
          return true;
        })
        .sort((a, b) => b.bsDate.localeCompare(a.bsDate)),
    [workLogs, employee.uid, periodBounds]
  );

  const empAttendanceLogs = useMemo(
    () =>
      attendanceLogs.filter((a) => {
        if (a.userId !== employee.uid) return false;
        if (periodBounds.startBs && a.bsDate < periodBounds.startBs) return false;
        if (periodBounds.endBs && a.bsDate > periodBounds.endBs) return false;
        return true;
      }),
    [attendanceLogs, employee.uid, periodBounds]
  );

  const empJurisdictions = useMemo(
    () => jurisdictions.filter((j) => j.userId === employee.uid),
    [jurisdictions, employee.uid]
  );

  const empAllComplaints = useMemo(
    () => complaintLogs.filter((c) => c.userId === employee.uid),
    [complaintLogs, employee.uid]
  );

  const empPeriodComplaints = useMemo(
    () =>
      empAllComplaints
        .filter((c) => {
          if (periodBounds.startBs && c.bsDate < periodBounds.startBs) return false;
          if (periodBounds.endBs && c.bsDate > periodBounds.endBs) return false;
          return true;
        })
        .sort((a, b) => b.bsDate.localeCompare(a.bsDate)),
    [empAllComplaints, periodBounds]
  );

  const capacity = useMemo(
    () =>
      computeWorkloadCapacity({
        logs: empWorkLogs,
        attendanceLogs: empAttendanceLogs,
        startBs: periodBounds.startBs,
        endBs: periodBounds.endBs,
        clampEndToToday: true,
      }),
    [empWorkLogs, empAttendanceLogs, periodBounds]
  );

  const jurisdictionBreakdown = useMemo(
    () =>
      computeJurisdictionPeriodBreakdown(
        empJurisdictions,
        empAllComplaints,
        periodBounds.startBs,
        periodBounds.endBs
      ),
    [empJurisdictions, empAllComplaints, periodBounds]
  );

  const periodReceived = useMemo(
    () => empPeriodComplaints.reduce((s, c) => s + c.receivedCount, 0),
    [empPeriodComplaints]
  );
  const periodSettled = useMemo(
    () => empPeriodComplaints.reduce((s, c) => s + c.settledCount, 0),
    [empPeriodComplaints]
  );
  const currentClosingComplaints = useMemo(() => {
    const init = empJurisdictions.reduce((s, j) => s + j.initialPendingCount, 0);
    const rec = empAllComplaints.reduce((s, c) => s + c.receivedCount, 0);
    const set = empAllComplaints.reduce((s, c) => s + c.settledCount, 0);
    return init + rec - set;
  }, [empJurisdictions, empAllComplaints]);

  const pendingWorkLogs = useMemo(
    () => empWorkLogs.filter((l) => l.status === 'submitted'),
    [empWorkLogs]
  );
  const pendingComplaintLogs = useMemo(
    () => empPeriodComplaints.filter((c) => c.status === 'submitted'),
    [empPeriodComplaints]
  );
  const totalPendingApprovals = pendingWorkLogs.length + pendingComplaintLogs.length;

  const visibleWorkLogs = useMemo(() => {
    return empWorkLogs.filter((l) => {
      if (selectedDayFilter !== 'all' && l.bsDate !== selectedDayFilter) return false;
      if (statusFilter !== 'all' && l.status !== statusFilter) return false;
      return true;
    });
  }, [empWorkLogs, selectedDayFilter, statusFilter]);

  const dailySummaryRows = useMemo(() => {
    const dateSet = new Set<string>();
    if (scope === 'today') {
      dateSet.add(anchorDate);
    } else if (scope === 'week') {
      for (const d of getBsWeekDates(anchorDate)) {
        dateSet.add(d);
      }
    }
    for (const l of empWorkLogs) dateSet.add(l.bsDate);
    for (const a of empAttendanceLogs) dateSet.add(a.bsDate);
    for (const c of empPeriodComplaints) dateSet.add(c.bsDate);

    return Array.from(dateSet)
      .sort((a, b) => b.localeCompare(a))
      .map((bsDate) => {
        const dayLogs = empWorkLogs.filter((l) => l.bsDate === bsDate);
        const dayCmp = empPeriodComplaints.filter((c) => c.bsDate === bsDate);
        const att = empAttendanceLogs.find((a) => a.bsDate === bsDate);
        const std = getStandardOfficeMinutesForBsDate(bsDate);
        const dayType = att?.dayType ?? 'working';
        const expectedMinutes =
          dayType === 'leave' || dayType === 'holiday' ? 0 : std.minutes;
        const actualMinutes = dayLogs.reduce((s, l) => s + l.timeSpentMinutes, 0);
        const isOverloaded =
          actualMinutes > 720 ||
          (expectedMinutes > 0 && actualMinutes > expectedMinutes * 1.1);
        const weekdayLabel = NEPALI_WEEKDAYS[getBsWeekdayIndex(bsDate)] ?? '';

        return {
          bsDate,
          weekdayLabel,
          dayType,
          taskCount: dayLogs.length,
          actualMinutes,
          expectedMinutes,
          isOverloaded,
          receivedCount: dayCmp.reduce((s, c) => s + c.receivedCount, 0),
          settledCount: dayCmp.reduce((s, c) => s + c.settledCount, 0),
        };
      });
  }, [scope, anchorDate, empWorkLogs, empAttendanceLogs, empPeriodComplaints]);

  const handleApproveWorkLog = async (log: WorkLog) => {
    if (!supervisorUid) return;
    setApprovingId(log.id);
    setLocalMsg(null);
    try {
      await approveWorkLogsBatch([log], supervisorUid);
      const msg = `"${log.taskTitle}" कार्य विवरण स्वीकृत गरियो।`;
      setLocalMsg(msg);
      onActionFeedback?.(msg);
    } finally {
      setApprovingId(null);
    }
  };

  const handleApproveComplaint = async (rec: ComplaintDailyLog) => {
    if (!supervisorUid) return;
    setApprovingId(rec.id);
    setLocalMsg(null);
    try {
      await approveComplaintDailyLogsBatch([rec], supervisorUid);
      const msg = `"${rec.jurisdictionName}" को उजुरी विवरण स्वीकृत गरियो।`;
      setLocalMsg(msg);
      onActionFeedback?.(msg);
    } finally {
      setApprovingId(null);
    }
  };

  const handleApproveAllForEmployee = async () => {
    if (!supervisorUid || totalPendingApprovals === 0) return;
    setApprovingBatch(true);
    setLocalMsg(null);
    try {
      await approveWorkLogsBatch(pendingWorkLogs, supervisorUid);
      await approveComplaintDailyLogsBatch(pendingComplaintLogs, supervisorUid);
      const msg = `${employee.name} को ${toNepaliDigits(totalPendingApprovals)} वटा पेश विवरण स्वीकृत गरियो।`;
      setLocalMsg(msg);
      onActionFeedback?.(msg);
    } finally {
      setApprovingBatch(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Scope Switcher inside Drill-Down */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex flex-wrap p-1 bg-slate-100 rounded-lg gap-1">
            {(
              [
                { id: 'today', label: 'दैनिक' },
                { id: 'week', label: 'साप्ताहिक' },
                { id: 'month', label: 'मासिक' },
                { id: 'quarter', label: 'त्रैमासिक' },
                { id: 'trimester', label: 'चौमासिक' },
                { id: 'fiscal_year', label: 'आर्थिक वर्ष' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setScope(item.id);
                  setSelectedDayFilter('all');
                }}
                className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  scope === item.id
                    ? 'bg-white text-[#1e3a8a] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <span className="text-xs text-slate-500 tabular-nums">{periodBounds.label}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(scope === 'today' || scope === 'week' || scope === 'month') && (
            <div className="w-52">
              <NepaliDatePicker
                value={anchorDate}
                onChange={(next) => {
                  setAnchorDate(next);
                  setSelectedDayFilter('all');
                }}
              />
            </div>
          )}

          {(scope === 'quarter' || scope === 'trimester' || scope === 'fiscal_year') && (
            <select
              aria-label="आर्थिक वर्ष"
              value={fiscalYear}
              onChange={(e) => setFiscalYear(Number(e.target.value))}
              className="px-2.5 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-white text-slate-800"
            >
              {availableFiscalYears.map((fy) => (
                <option key={fy} value={fy}>
                  {formatFiscalYearLabel(fy)}
                </option>
              ))}
            </select>
          )}

          {scope === 'quarter' && (
            <select
              aria-label="त्रैमासिक"
              value={quarter}
              onChange={(e) => setQuarter(e.target.value as FiscalQuarter)}
              className="px-2.5 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-white text-slate-800"
            >
              {(Object.keys(FISCAL_QUARTER_LABELS) as FiscalQuarter[]).map((q) => (
                <option key={q} value={q}>
                  {FISCAL_QUARTER_LABELS[q]}
                </option>
              ))}
            </select>
          )}

          {scope === 'trimester' && (
            <select
              aria-label="चौमासिक"
              value={trimester}
              onChange={(e) => setTrimester(e.target.value as FiscalTrimester)}
              className="px-2.5 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-white text-slate-800"
            >
              {(Object.keys(FISCAL_TRIMESTER_LABELS) as FiscalTrimester[]).map((t) => (
                <option key={t} value={t}>
                  {FISCAL_TRIMESTER_LABELS[t]}
                </option>
              ))}
            </select>
          )}
        </div>
      </section>

      {localMsg && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{localMsg}</span>
        </div>
      )}

      {/* 4 Compact Summary Strip */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-100">
          <div className="pt-1 sm:pt-0">
            <p className="text-[11px] font-medium text-slate-500">वास्तविक / नमूना समय</p>
            <p className="mt-1 text-base font-bold text-slate-900 tabular-nums">
              {formatDurationNepali(capacity.actualMinutes)}
            </p>
            <p className="text-[11px] text-slate-500 tabular-nums">
              नमूना: {formatDurationNepali(capacity.expectedMinutes)}
            </p>
          </div>

          <div className="pt-2 sm:pt-0 sm:pl-4">
            <p className="text-[11px] font-medium text-slate-500">कार्यबोझ क्षमता</p>
            <p className="mt-1 text-base font-bold text-[#1e3a8a] tabular-nums">
              {toNepaliDigits(capacity.utilizationPct)}%
            </p>
            <p className="text-[11px] font-medium text-slate-600 flex items-center gap-1">
              {capacity.level === 'overloaded' && (
                <AlertTriangle className="w-3 h-3 text-[#dc2626] shrink-0" />
              )}
              <span>{capacity.label}</span>
            </p>
          </div>

          <div className="pt-2 sm:pt-0 sm:pl-4">
            <p className="text-[11px] font-medium text-slate-500">उजुरी (+ / - / बाँकी)</p>
            <p className="mt-1 text-base font-bold tabular-nums">
              <span className="text-[#1e3a8a]">+{toNepaliDigits(periodReceived)}</span>
              <span className="mx-1 text-slate-300">/</span>
              <span className="text-emerald-700">-{toNepaliDigits(periodSettled)}</span>
            </p>
            <p className="text-[11px] font-semibold text-[#dc2626] tabular-nums">
              हाल बाँकी: {toNepaliDigits(currentClosingComplaints)} उजुरी
            </p>
          </div>

          <div className="pt-2 sm:pt-0 sm:pl-4">
            <p className="text-[11px] font-medium text-slate-500">कार्यदिन · अभिलेख</p>
            <p className="mt-1 text-base font-bold text-slate-900 tabular-nums">
              {toNepaliDigits(empWorkLogs.length)} कार्य
            </p>
            <p className="text-[11px] text-slate-500 tabular-nums">
              {toNepaliDigits(capacity.workingDaysCount)} कार्यदिन
              {capacity.leaveDays > 0 && ` · बिदा ${toNepaliDigits(capacity.leaveDays)}`}
              {capacity.kaajDays > 0 && ` · काज ${toNepaliDigits(capacity.kaajDays)}`}
            </p>
          </div>
        </div>

        <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
          <div
            className={`h-full transition-all duration-200 ${capacity.barClass}`}
            style={{ width: `${Math.min(100, capacity.utilizationPct)}%` }}
          />
        </div>

        {canApprove && supervisorUid && totalPendingApprovals > 0 && (
          <div className="pt-1 flex items-center justify-between gap-2 border-t border-slate-100">
            <span className="text-xs text-slate-600">
              स्वीकृति बाँकी विवरण: <strong className="text-[#1e3a8a]">{toNepaliDigits(totalPendingApprovals)}</strong>
            </span>
            <button
              type="button"
              disabled={approvingBatch}
              onClick={handleApproveAllForEmployee}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              सबै स्वीकृत गर्नुहोस्
            </button>
          </div>
        )}
      </section>

      {/* Inner Drill-Down Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex p-1 bg-slate-200/70 rounded-lg gap-1">
          <button
            type="button"
            onClick={() => setInnerTab('logs')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              innerTab === 'logs'
                ? 'bg-white text-[#1e3a8a] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>कार्य विवरण ({toNepaliDigits(visibleWorkLogs.length)})</span>
          </button>
          <button
            type="button"
            onClick={() => setInnerTab('daily')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              innerTab === 'daily'
                ? 'bg-white text-[#1e3a8a] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <CalendarDays className="w-3.5 h-3.5" />
            <span>दैनिक तालिका ({toNepaliDigits(dailySummaryRows.length)})</span>
          </button>
          <button
            type="button"
            onClick={() => setInnerTab('complaints')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              innerTab === 'complaints'
                ? 'bg-white text-[#1e3a8a] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Scale className="w-3.5 h-3.5" />
            <span>उजुरी प्रगति ({toNepaliDigits(jurisdictionBreakdown.length)})</span>
          </button>
        </div>

        {innerTab === 'logs' && (
          <div className="flex flex-wrap items-center gap-2">
            {selectedDayFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setSelectedDayFilter('all')}
                className="px-2.5 py-1 text-xs font-semibold text-[#1e3a8a] bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100 cursor-pointer"
              >
                {formatBsDisplay(selectedDayFilter)} ×
              </button>
            )}
            <select
              aria-label="स्थिति फिल्टर"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | WorkLogStatus)}
              className="px-2.5 py-1.5 text-xs font-medium border border-slate-300 rounded-lg bg-white"
            >
              <option value="all">सबै स्थिति</option>
              <option value="submitted">समीक्षा बाँकी</option>
              <option value="reviewed">स्वीकृत</option>
              <option value="draft">मस्यौदा</option>
            </select>
          </div>
        )}
      </div>

      {/* Tab Content */}
      {innerTab === 'logs' && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {visibleWorkLogs.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              छनोट गरिएको अवधि र फिल्टरमा कुनै कार्य अभिलेख फेला परेन।
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {visibleWorkLogs.map((log) => {
                const tType = getEffectiveTaskType(log);
                const statusInfo = STATUS_META[log.status];
                return (
                  <div
                    key={log.id}
                    className="p-4 hover:bg-slate-50/70 transition-colors flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 tabular-nums">
                        <span className="font-semibold text-slate-800">
                          {formatBsDisplay(log.bsDate)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{TASK_TYPE_LABEL[tType]}</span>
                        <span aria-hidden="true">·</span>
                        <span>{log.category}</span>
                        <span aria-hidden="true">·</span>
                        <span className={`font-semibold ${statusInfo.textClass}`}>
                          {statusInfo.label}
                        </span>
                      </div>
                      <p className="mt-1 text-sm font-semibold text-slate-900">
                        {log.taskTitle}
                      </p>
                      {(log.jurisdictionName || log.complaintStage) && (
                        <p className="mt-0.5 text-xs text-slate-600">
                          {log.jurisdictionName}
                          {log.jurisdictionName && log.complaintStage && ' · '}
                          {log.complaintStage}
                        </p>
                      )}
                      {log.remarks && (
                        <p className="mt-1 text-xs text-slate-500">{log.remarks}</p>
                      )}
                      {log.supervisorRemarks && (
                        <p className="mt-1 text-xs font-medium text-emerald-700">
                          सुपरीवेक्षक टिप्पणी: {log.supervisorRemarks}
                        </p>
                      )}
                    </div>

                    <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                      <div className="text-right tabular-nums">
                        <div className="inline-flex items-center gap-1 text-xs font-bold text-[#1e3a8a]">
                          <Clock3 className="w-3.5 h-3.5" />
                          <span>{formatDurationNepali(log.timeSpentMinutes)}</span>
                        </div>
                        <div className="text-[11px] text-slate-500">
                          संख्या: {toNepaliDigits(log.quantity)}
                        </div>
                      </div>

                      {canApprove && supervisorUid && log.status === 'submitted' && (
                        <button
                          type="button"
                          disabled={approvingId === log.id}
                          onClick={() => handleApproveWorkLog(log)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-md cursor-pointer"
                        >
                          <Check className="w-3 h-3" />
                          स्वीकृत
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {innerTab === 'daily' && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {dailySummaryRows.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              छनोट गरिएको अवधिमा दैनिक विवरण उपलब्ध छैन।
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">मिति (वि.सं.)</th>
                    <th className="px-3 py-2.5 font-semibold">दिनको स्थिति</th>
                    <th className="px-3 py-2.5 font-semibold text-right">कार्य</th>
                    <th className="px-3 py-2.5 font-semibold text-right">दर्ता / नमूना समय</th>
                    <th className="px-4 py-2.5 font-semibold text-right">उजुरी (+ / -)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {dailySummaryRows.map((row) => (
                    <tr
                      key={row.bsDate}
                      onClick={() => {
                        setSelectedDayFilter(row.bsDate);
                        setInnerTab('logs');
                      }}
                      className="hover:bg-blue-50/50 transition-colors cursor-pointer"
                    >
                      <td className="px-4 py-2.5 font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                        {formatBsDisplay(row.bsDate)} · {row.weekdayLabel}
                      </td>
                      <td className="px-3 py-2.5 text-slate-600">
                        {DAY_TYPE_META[row.dayType].shortLabel}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-slate-700">
                        {toNepaliDigits(row.taskCount)}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums whitespace-nowrap">
                        <span
                          className={`font-semibold ${
                            row.isOverloaded ? 'text-[#dc2626]' : 'text-[#1e3a8a]'
                          }`}
                        >
                          {formatDurationNepali(row.actualMinutes)}
                        </span>
                        <span className="text-slate-400">
                          {' '}
                          / {formatDurationNepali(row.expectedMinutes)}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums whitespace-nowrap">
                        <span className="text-[#1e3a8a]">+{toNepaliDigits(row.receivedCount)}</span>
                        <span className="mx-1 text-slate-300">/</span>
                        <span className="text-emerald-700">-{toNepaliDigits(row.settledCount)}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-100 text-[11px] text-slate-500">
            कुनै पनि दिनको पङ्क्तिमा क्लिक गर्दा सो दिनका सबै कार्य विवरण खुल्नेछन्।
          </div>
        </section>
      )}

      {innerTab === 'complaints' && (
        <div className="space-y-4">
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200">
              <h4 className="text-xs font-semibold text-slate-900">
                जिम्मेवारी निकाय अनुसार मौज्दात र फर्छ्यौट
              </h4>
            </div>
            {jurisdictionBreakdown.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                यो कर्मचारीलाई कुनै मन्त्रालय, निकाय वा प्रदेश तोकिएको छैन।
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5 font-semibold">निकाय / प्रदेश</th>
                      <th className="px-3 py-2.5 font-semibold text-right">अघिल्लो</th>
                      <th className="px-3 py-2.5 font-semibold text-right">प्राप्त</th>
                      <th className="px-3 py-2.5 font-semibold text-right">फर्छ्यौट</th>
                      <th className="px-3 py-2.5 font-semibold text-right">बाँकी</th>
                      <th className="px-4 py-2.5 font-semibold text-right">दर (%)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {jurisdictionBreakdown.map((row) => (
                      <tr key={row.jurisdiction.id}>
                        <td className="px-4 py-2.5">
                          <div className="font-semibold text-slate-900">
                            {row.jurisdiction.jurisdictionName}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {row.jurisdiction.jurisdictionType}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-slate-600">
                          {toNepaliDigits(row.opening)}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-[#1e3a8a]">
                          +{toNepaliDigits(row.received)}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-emerald-700">
                          -{toNepaliDigits(row.settled)}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums font-bold text-[#dc2626]">
                          {toNepaliDigits(row.closing)}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums font-semibold text-emerald-700">
                          {toNepaliDigits(row.settlementRatePct)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200">
              <h4 className="text-xs font-semibold text-slate-900">
                दैनिक उजुरी प्रविष्टि अभिलेख ({toNepaliDigits(empPeriodComplaints.length)})
              </h4>
            </div>
            {empPeriodComplaints.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                छनोट गरिएको अवधिमा उजुरी प्रविष्टि अभिलेख छैन।
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {empPeriodComplaints.map((rec) => {
                  const statusInfo = STATUS_META[rec.status];
                  return (
                    <div
                      key={rec.id}
                      className="p-3.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900">
                          {rec.jurisdictionName}
                        </div>
                        <div className="mt-0.5 text-slate-500 tabular-nums">
                          {formatBsDisplay(rec.bsDate)} · {rec.jurisdictionType} ·{' '}
                          <span className={`font-semibold ${statusInfo.textClass}`}>
                            {statusInfo.label}
                          </span>
                        </div>
                        {rec.remarks && (
                          <p className="mt-0.5 text-slate-600">{rec.remarks}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-3 shrink-0 tabular-nums">
                        <div>
                          <span className="font-semibold text-[#1e3a8a]">
                            +{toNepaliDigits(rec.receivedCount)}
                          </span>
                          <span className="mx-1 text-slate-300">/</span>
                          <span className="font-semibold text-emerald-700">
                            -{toNepaliDigits(rec.settledCount)}
                          </span>
                        </div>
                        {canApprove && supervisorUid && rec.status === 'submitted' && (
                          <button
                            type="button"
                            disabled={approvingId === rec.id}
                            onClick={() => handleApproveComplaint(rec)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-md cursor-pointer"
                          >
                            <Check className="w-3 h-3" />
                            स्वीकृत
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
