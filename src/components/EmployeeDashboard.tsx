import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Clock3,
  Eye,
  Gauge,
  Printer,
  Scale,
  TrendingUp,
} from 'lucide-react';
import {
  submitComplaintDailyLogsBatch,
  submitWorkLogsBatch,
} from '../services/firestoreService';
import {
  AttendanceLog,
  ComplaintDailyLog,
  ComplaintJurisdiction,
  SupervisorDirectoryEntry,
  UserProfile,
  WorkLog,
  getEffectiveTaskType,
} from '../types';
import {
  JurisdictionPeriodRow,
  computeComplaintMonthlyTrend,
  computeJurisdictionPeriodBreakdown,
  resolveTrendYearMonths,
} from '../utils/complaintAnalytics';
import {
  FISCAL_QUARTER_LABELS,
  FISCAL_TRIMESTER_LABELS,
  FiscalQuarter,
  FiscalTrimester,
  NEPALI_MONTHS,
  NEPALI_WEEKDAYS,
  formatBsDisplay,
  formatBsIso,
  formatBsYearMonth,
  formatDurationNepali,
  formatFiscalYearLabel,
  getAvailableFiscalStartYears,
  getBsFiscalYearForDate,
  getBsMonthRange,
  getBsWeekDates,
  getDaysInBsMonth,
  getFiscalQuarterRange,
  getFiscalTrimesterRange,
  getFiscalYearRange,
  getTodayBs,
  parseBsDate,
  toNepaliDigits,
} from '../utils/nepaliCalendar';
import {
  DAY_TYPE_META,
  computeWorkloadCapacity,
  getStandardOfficeMinutesForBsDate,
} from '../utils/workloadCapacity';
import { DrillDownDrawer } from './DrillDownDrawer';
import { DrillPeriodScope, EmployeeDrillDownContent } from './EmployeeDrillDownContent';
import { JurisdictionDrillDownContent } from './JurisdictionDrillDownContent';
import { NepaliDatePicker } from './NepaliDatePicker';
import { OfficialReportData, OfficialReportModal } from './OfficialReportModal';
import { StatCardItem, StatGrid } from './StatGrid';

interface EmployeeDashboardProps {
  profile: UserProfile;
  supervisors: SupervisorDirectoryEntry[];
  logs: WorkLog[];
  attendanceLogs: AttendanceLog[];
  jurisdictions: ComplaintJurisdiction[];
  complaintLogs: ComplaintDailyLog[];
  loading: boolean;
  onGoToLogs: () => void;
  onGoToComplaints: () => void;
}

type EmployeePeriodScope =
  | 'daily'
  | 'week'
  | 'month'
  | 'quarter'
  | 'trimester'
  | 'fiscal_year';

type EmployeeViewTab = 'workload' | 'complaints';

type EmpDrillState =
  | { kind: 'period'; scope: DrillPeriodScope; anchorDate: string }
  | { kind: 'jurisdiction'; row: JurisdictionPeriodRow }
  | null;

interface BarClickPayload {
  bsDate?: string;
  payload?: { bsDate?: string };
}

export const EmployeeDashboard: React.FC<EmployeeDashboardProps> = ({
  profile,
  supervisors,
  logs,
  attendanceLogs,
  jurisdictions,
  complaintLogs,
  loading,
  onGoToLogs,
  onGoToComplaints,
}) => {
  const todayBs = useMemo(() => getTodayBs(), []);
  const [anchorBsDate, setAnchorBsDate] = useState(todayBs);
  const [periodScope, setPeriodScope] = useState<EmployeePeriodScope>('week');
  const [viewTab, setViewTab] = useState<EmployeeViewTab>('workload');
  const [fiscalYear, setFiscalYear] = useState<number>(() => getBsFiscalYearForDate(todayBs));
  const [trimester, setTrimester] = useState<FiscalTrimester>('t1');
  const [quarter, setQuarter] = useState<FiscalQuarter>('q1');
  const [showReportModal, setShowReportModal] = useState(false);
  const [drillState, setDrillState] = useState<EmpDrillState>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitMessage, setSubmitMessage] = useState<string | null>(null);

  const availableFiscalYears = useMemo(() => getAvailableFiscalStartYears(), []);

  const weekDates = useMemo(() => getBsWeekDates(anchorBsDate), [anchorBsDate]);
  const weekStart = weekDates[0];
  const weekEnd = weekDates[6];

  const periodBounds = useMemo<{
    startBs: string;
    endBs: string;
    yearMonths?: string[];
    label: string;
    shortScopeLabel: string;
    drillScope: DrillPeriodScope;
  }>(() => {
    if (periodScope === 'daily') {
      return {
        startBs: anchorBsDate,
        endBs: anchorBsDate,
        label: formatBsDisplay(anchorBsDate, { includeWeekday: true }),
        shortScopeLabel: 'दैनिक',
        drillScope: 'today',
      };
    }
    if (periodScope === 'month') {
      const mRange = getBsMonthRange(anchorBsDate);
      return {
        startBs: mRange.start,
        endBs: mRange.end,
        label: formatBsYearMonth(mRange.yearMonth),
        shortScopeLabel: 'मासिक',
        drillScope: 'month',
      };
    }
    if (periodScope === 'fiscal_year') {
      const fy = getFiscalYearRange(fiscalYear);
      return {
        startBs: fy.start,
        endBs: fy.end,
        yearMonths: fy.yearMonths,
        label: fy.label,
        shortScopeLabel: 'वार्षिक',
        drillScope: 'fiscal_year',
      };
    }
    if (periodScope === 'trimester') {
      const tr = getFiscalTrimesterRange(fiscalYear, trimester);
      return {
        startBs: tr.start,
        endBs: tr.end,
        yearMonths: tr.yearMonths,
        label: tr.label,
        shortScopeLabel: 'चौमासिक',
        drillScope: 'trimester',
      };
    }
    if (periodScope === 'quarter') {
      const qt = getFiscalQuarterRange(fiscalYear, quarter);
      return {
        startBs: qt.start,
        endBs: qt.end,
        yearMonths: qt.yearMonths,
        label: qt.label,
        shortScopeLabel: 'त्रैमासिक',
        drillScope: 'quarter',
      };
    }
    return {
      startBs: weekStart,
      endBs: weekEnd,
      label: `${formatBsDisplay(weekStart)} देखि ${formatBsDisplay(weekEnd)}`,
      shortScopeLabel: 'साप्ताहिक',
      drillScope: 'week',
    };
  }, [periodScope, anchorBsDate, fiscalYear, trimester, quarter, weekStart, weekEnd]);

  const todayLogs = useMemo(
    () => logs.filter((l) => l.bsDate === todayBs),
    [logs, todayBs]
  );

  const scopedLogs = useMemo(
    () =>
      logs
        .filter(
          (l) => l.bsDate >= periodBounds.startBs && l.bsDate <= periodBounds.endBs
        )
        .sort((a, b) => b.bsDate.localeCompare(a.bsDate)),
    [logs, periodBounds]
  );

  const scopedComplaintLogs = useMemo(
    () =>
      complaintLogs.filter(
        (c) => c.bsDate >= periodBounds.startBs && c.bsDate <= periodBounds.endBs
      ),
    [complaintLogs, periodBounds]
  );

  const scopedAttendanceLogs = useMemo(
    () =>
      attendanceLogs.filter(
        (a) => a.bsDate >= periodBounds.startBs && a.bsDate <= periodBounds.endBs
      ),
    [attendanceLogs, periodBounds]
  );

  const periodCapacity = useMemo(
    () =>
      computeWorkloadCapacity({
        logs: scopedLogs,
        attendanceLogs: scopedAttendanceLogs,
        startBs: periodBounds.startBs,
        endBs: periodBounds.endBs,
        clampEndToToday: true,
      }),
    [scopedLogs, scopedAttendanceLogs, periodBounds]
  );

  const overloadedDaysInScope = useMemo(() => {
    const activeDates =
      periodScope === 'daily'
        ? [anchorBsDate]
        : periodScope === 'week'
          ? weekDates
          : Array.from(new Set(scopedLogs.map((l) => l.bsDate)));

    return activeDates
      .map((dateIso) => {
        const mins = scopedLogs
          .filter((l) => l.bsDate === dateIso)
          .reduce((s, l) => s + l.timeSpentMinutes, 0);
        const std = getStandardOfficeMinutesForBsDate(dateIso);
        const att = scopedAttendanceLogs.find((a) => a.bsDate === dateIso);
        return {
          dateIso,
          mins,
          expected:
            att && (att.dayType === 'leave' || att.dayType === 'holiday')
              ? 0
              : std.minutes,
        };
      })
      .filter((d) => d.mins > 720 || (d.expected > 0 && d.mins > d.expected * 1.1));
  }, [periodScope, anchorBsDate, weekDates, scopedLogs, scopedAttendanceLogs]);

  const draftScopedLogs = useMemo(
    () => scopedLogs.filter((l) => l.status === 'draft'),
    [scopedLogs]
  );
  const draftScopedComplaints = useMemo(
    () => scopedComplaintLogs.filter((c) => c.status === 'draft'),
    [scopedComplaintLogs]
  );
  const totalDraftCount = draftScopedLogs.length + draftScopedComplaints.length;

  const openPeriodDrillDown = (
    scope: DrillPeriodScope = periodBounds.drillScope,
    anchorDate: string = anchorBsDate
  ) => {
    setDrillState({ kind: 'period', scope, anchorDate });
  };

  const statItems: StatCardItem[] = useMemo(() => {
    const todayMins = todayLogs.reduce((s, l) => s + l.timeSpentMinutes, 0);
    const scopeMins = scopedLogs.reduce((s, l) => s + l.timeSpentMinutes, 0);
    const listedCount = scopedLogs.filter((l) => getEffectiveTaskType(l) === 'listed').length;
    const complaintTaskCount = scopedLogs.filter(
      (l) => getEffectiveTaskType(l) === 'complaint'
    ).length;
    const otherCount = scopedLogs.length - listedCount - complaintTaskCount;
    const listedPct =
      scopedLogs.length > 0 ? Math.round((listedCount / scopedLogs.length) * 100) : 0;

    const draftCount = draftScopedLogs.length + draftScopedComplaints.length;
    const submittedCount =
      scopedLogs.filter((l) => l.status === 'submitted').length +
      scopedComplaintLogs.filter((c) => c.status === 'submitted').length;
    const reviewedCount =
      scopedLogs.filter((l) => l.status === 'reviewed').length +
      scopedComplaintLogs.filter((c) => c.status === 'reviewed').length;

    return [
      {
        label: 'आज सम्पन्न कार्य (वि.सं.)',
        value: `${toNepaliDigits(todayLogs.length)} कार्य`,
        detail: `${formatBsDisplay(todayBs)} · ${formatDurationNepali(todayMins)}`,
        emphasis: 'navy',
        onClick: () => openPeriodDrillDown('today', todayBs),
        actionHint: 'आजको विवरण',
      },
      {
        label: `${periodBounds.shortScopeLabel} कार्य समय`,
        value: `${toNepaliDigits((scopeMins / 60).toFixed(1))} घण्टा`,
        detail: `${toNepaliDigits(scopedLogs.length)} कार्य · ${formatDurationNepali(scopeMins)}`,
        emphasis: 'default',
        onClick: () => openPeriodDrillDown(periodBounds.drillScope, anchorBsDate),
        actionHint: 'विस्तृत हेर्नुहोस्',
      },
      {
        label: 'सूचीकृत · उजुरी · अन्य कार्य',
        value: `${toNepaliDigits(listedPct)}% सूचीकृत`,
        detail: `सूचीकृत: ${toNepaliDigits(listedCount)} · उजुरी: ${toNepaliDigits(
          complaintTaskCount
        )} · अन्य: ${toNepaliDigits(otherCount)}`,
        emphasis: 'crimson',
        onClick: () => openPeriodDrillDown(periodBounds.drillScope, anchorBsDate),
        actionHint: 'कार्य सूची',
      },
      {
        label: `प्रतिवेदन पेश स्थिति (${periodBounds.shortScopeLabel})`,
        value:
          draftCount > 0
            ? `${toNepaliDigits(draftCount)} मस्यौदा बाँकी`
            : scopedLogs.length + scopedComplaintLogs.length > 0
              ? 'सबै पेश गरियो'
              : 'विवरण खाली छ',
        detail: `पेश: ${toNepaliDigits(submittedCount)} · स्वीकृत: ${toNepaliDigits(
          reviewedCount
        )}`,
        emphasis: draftCount > 0 ? 'amber' : 'emerald',
        onClick: () => openPeriodDrillDown(periodBounds.drillScope, anchorBsDate),
        actionHint: 'स्थिति जाँच',
      },
    ];
  }, [
    todayLogs,
    scopedLogs,
    scopedComplaintLogs,
    draftScopedLogs.length,
    draftScopedComplaints.length,
    todayBs,
    periodBounds.shortScopeLabel,
    periodBounds.drillScope,
    anchorBsDate,
  ]);

  const complaintMetrics = useMemo(() => {
    const initialSum = jurisdictions.reduce((s, j) => s + j.initialPendingCount, 0);
    const totalReceivedAll = complaintLogs.reduce((s, c) => s + c.receivedCount, 0);
    const totalSettledAll = complaintLogs.reduce((s, c) => s + c.settledCount, 0);
    const currentPending = initialSum + totalReceivedAll - totalSettledAll;

    const periodReceived = scopedComplaintLogs.reduce((s, c) => s + c.receivedCount, 0);
    const periodSettled = scopedComplaintLogs.reduce((s, c) => s + c.settledCount, 0);
    const periodComplaintMins = scopedLogs
      .filter((l) => getEffectiveTaskType(l) === 'complaint')
      .reduce((s, l) => s + l.timeSpentMinutes, 0);

    return {
      currentPending,
      periodReceived,
      periodSettled,
      periodComplaintMins,
      totalReceivedAll,
      totalSettledAll,
    };
  }, [jurisdictions, complaintLogs, scopedComplaintLogs, scopedLogs]);

  const complaintStatItems: StatCardItem[] = useMemo(
    () => [
      {
        label: 'हालको बाँकी उजुरी मौज्दात',
        value: `${toNepaliDigits(complaintMetrics.currentPending)} उजुरी`,
        detail: `${toNepaliDigits(jurisdictions.length)} मन्त्रालय / निकाय / प्रदेश`,
        emphasis: complaintMetrics.currentPending > 0 ? 'crimson' : 'emerald',
      },
      {
        label: `${periodBounds.shortScopeLabel} प्राप्त उजुरी (+)`,
        value: `+${toNepaliDigits(complaintMetrics.periodReceived)}`,
        detail: `कुल प्राप्त: ${toNepaliDigits(complaintMetrics.totalReceivedAll)}`,
        emphasis: 'navy',
      },
      {
        label: `${periodBounds.shortScopeLabel} फर्छ्यौट उजुरी (-)`,
        value: `-${toNepaliDigits(complaintMetrics.periodSettled)}`,
        detail: `कुल फर्छ्यौट: ${toNepaliDigits(complaintMetrics.totalSettledAll)}`,
        emphasis: 'emerald',
      },
      {
        label: `उजुरी छानविन कार्य समय (${periodBounds.shortScopeLabel})`,
        value: `${toNepaliDigits((complaintMetrics.periodComplaintMins / 60).toFixed(1))} घण्टा`,
        detail: formatDurationNepali(complaintMetrics.periodComplaintMins),
        emphasis: 'default',
      },
    ],
    [complaintMetrics, jurisdictions.length, periodBounds.shortScopeLabel]
  );

  const periodBarData = useMemo(() => {
    if (periodBounds.yearMonths && periodBounds.yearMonths.length > 0) {
      return periodBounds.yearMonths.map((ym) => {
        const mLogs = scopedLogs.filter((l) => l.bsYearMonth === ym);
        const listedMinutes = mLogs
          .filter((l) => getEffectiveTaskType(l) === 'listed')
          .reduce((s, l) => s + l.timeSpentMinutes, 0);
        const complaintMinutes = mLogs
          .filter((l) => getEffectiveTaskType(l) === 'complaint')
          .reduce((s, l) => s + l.timeSpentMinutes, 0);
        const otherMinutes = mLogs
          .filter((l) => getEffectiveTaskType(l) === 'other')
          .reduce((s, l) => s + l.timeSpentMinutes, 0);
        const y = Number(ym.slice(0, 4));
        const m = Number(ym.slice(5, 7));
        const mName = NEPALI_MONTHS[m - 1] || ym;

        return {
          label: `${mName} ${toNepaliDigits(String(y).slice(2))}`,
          bsDate: `${ym}-01`,
          drillTargetScope: 'month' as DrillPeriodScope,
          listedHours: Number((listedMinutes / 60).toFixed(2)),
          complaintHours: Number((complaintMinutes / 60).toFixed(2)),
          otherHours: Number((otherMinutes / 60).toFixed(2)),
        };
      });
    }

    if (periodScope === 'month') {
      const parsed = parseBsDate(anchorBsDate);
      const year = parsed?.year ?? Number(todayBs.slice(0, 4));
      const month = parsed?.month ?? Number(todayBs.slice(5, 7));
      const totalDays = getDaysInBsMonth(year, month);
      return Array.from({ length: totalDays }, (_, idx) => {
        const day = idx + 1;
        const dateIso = formatBsIso(year, month, day);
        const dayLogs = scopedLogs.filter((l) => l.bsDate === dateIso);
        const listedMinutes = dayLogs
          .filter((l) => getEffectiveTaskType(l) === 'listed')
          .reduce((s, l) => s + l.timeSpentMinutes, 0);
        const complaintMinutes = dayLogs
          .filter((l) => getEffectiveTaskType(l) === 'complaint')
          .reduce((s, l) => s + l.timeSpentMinutes, 0);
        const otherMinutes = dayLogs
          .filter((l) => getEffectiveTaskType(l) === 'other')
          .reduce((s, l) => s + l.timeSpentMinutes, 0);

        return {
          label: toNepaliDigits(day),
          bsDate: dateIso,
          drillTargetScope: 'today' as DrillPeriodScope,
          listedHours: Number((listedMinutes / 60).toFixed(2)),
          complaintHours: Number((complaintMinutes / 60).toFixed(2)),
          otherHours: Number((otherMinutes / 60).toFixed(2)),
        };
      });
    }

    return weekDates.map((dateIso, idx) => {
      const dayLogs = logs.filter((l) => l.bsDate === dateIso);
      const listedMinutes = dayLogs
        .filter((l) => getEffectiveTaskType(l) === 'listed')
        .reduce((s, l) => s + l.timeSpentMinutes, 0);
      const complaintMinutes = dayLogs
        .filter((l) => getEffectiveTaskType(l) === 'complaint')
        .reduce((s, l) => s + l.timeSpentMinutes, 0);
      const otherMinutes = dayLogs
        .filter((l) => getEffectiveTaskType(l) === 'other')
        .reduce((s, l) => s + l.timeSpentMinutes, 0);

      return {
        label: NEPALI_WEEKDAYS[idx],
        bsDate: dateIso,
        drillTargetScope: 'today' as DrillPeriodScope,
        listedHours: Number((listedMinutes / 60).toFixed(2)),
        complaintHours: Number((complaintMinutes / 60).toFixed(2)),
        otherHours: Number((otherMinutes / 60).toFixed(2)),
      };
    });
  }, [periodBounds.yearMonths, periodScope, anchorBsDate, todayBs, weekDates, scopedLogs, logs]);

  const weeklyComplaintBarData = useMemo(() => {
    return weekDates.map((dateIso, idx) => {
      const dayCmp = complaintLogs.filter((c) => c.bsDate === dateIso);
      return {
        weekday: NEPALI_WEEKDAYS[idx],
        bsDate: dateIso,
        received: dayCmp.reduce((s, c) => s + c.receivedCount, 0),
        settled: dayCmp.reduce((s, c) => s + c.settledCount, 0),
      };
    });
  }, [weekDates, complaintLogs]);

  const monthlyComplaintTrend = useMemo(() => {
    const months = resolveTrendYearMonths(
      periodBounds.startBs,
      periodBounds.endBs,
      periodBounds.yearMonths
    );
    return computeComplaintMonthlyTrend(jurisdictions, complaintLogs, months);
  }, [jurisdictions, complaintLogs, periodBounds]);

  const ratioPieData = useMemo(() => {
    const listedMins = scopedLogs
      .filter((l) => getEffectiveTaskType(l) === 'listed')
      .reduce((s, l) => s + l.timeSpentMinutes, 0);
    const complaintMins = scopedLogs
      .filter((l) => getEffectiveTaskType(l) === 'complaint')
      .reduce((s, l) => s + l.timeSpentMinutes, 0);
    const otherMins = scopedLogs
      .filter((l) => getEffectiveTaskType(l) === 'other')
      .reduce((s, l) => s + l.timeSpentMinutes, 0);

    return [
      { name: 'सूचीकृत कार्य', value: listedMins, color: '#1e3a8a' },
      { name: 'उजुरी छानविन कार्य', value: complaintMins, color: '#0f766e' },
      { name: 'अन्य काम', value: otherMins, color: '#dc2626' },
    ].filter((d) => d.value > 0);
  }, [scopedLogs]);

  const stageBreakdown = useMemo(() => {
    const map = new Map<string, { stage: string; count: number; minutes: number }>();
    for (const log of scopedLogs) {
      if (getEffectiveTaskType(log) !== 'complaint') continue;
      const stage = log.complaintStage || log.taskTitle;
      const prev = map.get(stage) ?? { stage, count: 0, minutes: 0 };
      prev.count += log.quantity;
      prev.minutes += log.timeSpentMinutes;
      map.set(stage, prev);
    }
    return Array.from(map.values()).sort((a, b) => b.minutes - a.minutes);
  }, [scopedLogs]);

  const periodJurisdictionBreakdown = useMemo(
    () =>
      computeJurisdictionPeriodBreakdown(
        jurisdictions,
        complaintLogs,
        periodBounds.startBs,
        periodBounds.endBs
      ),
    [jurisdictions, complaintLogs, periodBounds.startBs, periodBounds.endBs]
  );

  const jurisdictionRows = useMemo(() => {
    return periodJurisdictionBreakdown.map((row) => {
      const periodMinutes = scopedLogs
        .filter((l) => l.jurisdictionId === row.jurisdiction.id)
        .reduce((s, l) => s + l.timeSpentMinutes, 0);
      return {
        ...row,
        periodMinutes,
      };
    });
  }, [periodJurisdictionBreakdown, scopedLogs]);

  const officialReportData = useMemo<OfficialReportData>(() => {
    const matchedSup = supervisors.find((s) => s.uid === profile.supervisorId);
    return {
      reportTitle: `${periodBounds.shortScopeLabel} कार्यबोझ तथा उजुरी प्रगति प्रतिवेदन`,
      periodLabel: periodBounds.label,
      subjectName: profile.name,
      subjectDesignation: profile.designation,
      subjectDepartment: profile.department,
      submittedByName: profile.name,
      submittedByDesignation: profile.designation,
      certifiedByName: matchedSup?.name || 'शाखा प्रमुख / सुपरीवेक्षक',
      certifiedByDesignation: matchedSup?.designation || 'शाखा प्रमुख / सुपरीवेक्षक',
      logs: scopedLogs,
      capacity: periodCapacity,
      jurisdictionRows: periodJurisdictionBreakdown,
    };
  }, [
    supervisors,
    profile,
    periodBounds,
    scopedLogs,
    periodCapacity,
    periodJurisdictionBreakdown,
  ]);

  const handleSubmitScope = async () => {
    if (totalDraftCount === 0) return;
    setSubmitting(true);
    setSubmitMessage(null);
    try {
      await submitWorkLogsBatch(draftScopedLogs);
      await submitComplaintDailyLogsBatch(draftScopedComplaints);
      setSubmitMessage(
        `${toNepaliDigits(totalDraftCount)} वटा विवरण सुपरीवेक्षक समक्ष पेश गरियो।`
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleBarDrillClick = (entry: BarClickPayload) => {
    const bsDate = entry?.payload?.bsDate ?? entry?.bsDate;
    if (!bsDate) return;
    const targetScope: DrillPeriodScope =
      periodBounds.yearMonths && periodBounds.yearMonths.length > 0 ? 'month' : 'today';
    openPeriodDrillDown(targetScope, bsDate);
  };

  const selectedDayAttendance = useMemo(() => {
    if (periodScope !== 'daily') return null;
    const att = scopedAttendanceLogs.find((a) => a.bsDate === anchorBsDate);
    const std = getStandardOfficeMinutesForBsDate(anchorBsDate);
    return {
      dayType: att?.dayType ?? 'working',
      note: att?.note ?? '',
      seasonLabel: std.seasonLabel,
    };
  }, [periodScope, scopedAttendanceLogs, anchorBsDate]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">कर्मचारी कार्यबोझ ड्यासबोर्ड</h2>
          <p className="mt-1 text-sm text-slate-600 tabular-nums">
            {periodBounds.shortScopeLabel} अवधि: {periodBounds.label}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => openPeriodDrillDown(periodBounds.drillScope, anchorBsDate)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Eye className="w-4 h-4 text-[#1e3a8a]" />
            विस्तृत विवरण (Drill-Down)
          </button>

          <button
            type="button"
            onClick={() => setShowReportModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-[#1e3a8a] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            प्रिन्ट / PDF
          </button>

          {totalDraftCount > 0 && (
            <button
              type="button"
              disabled={submitting}
              onClick={handleSubmitScope}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#dc2626] hover:bg-red-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ClipboardCheck className="w-4 h-4" />
              पेश गर्नुहोस् ({toNepaliDigits(totalDraftCount)})
            </button>
          )}

          <button
            type="button"
            onClick={onGoToLogs}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-[#1e3a8a] hover:bg-blue-900 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            दैनिक विवरण भर्नुहोस्
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Period Filter Bar (Daily / Week / Month / Quarter / Trimester / Fiscal Year) */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="inline-flex flex-wrap p-1 bg-slate-100 rounded-lg gap-1">
          {(
            [
              { id: 'daily', label: 'दैनिक' },
              { id: 'week', label: 'साप्ताहिक' },
              { id: 'month', label: 'मासिक' },
              { id: 'quarter', label: 'त्रैमासिक' },
              { id: 'trimester', label: 'चौमासिक' },
              { id: 'fiscal_year', label: 'आर्थिक वर्ष' },
            ] as const
          ).map((scope) => (
            <button
              key={scope.id}
              type="button"
              onClick={() => setPeriodScope(scope.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                periodScope === scope.id
                  ? 'bg-white text-[#1e3a8a] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {scope.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {(periodScope === 'daily' ||
            periodScope === 'week' ||
            periodScope === 'month') && (
            <div className="w-56">
              <NepaliDatePicker value={anchorBsDate} onChange={setAnchorBsDate} />
            </div>
          )}

          {(periodScope === 'fiscal_year' ||
            periodScope === 'trimester' ||
            periodScope === 'quarter') && (
            <select
              aria-label="आर्थिक वर्ष छान्नुहोस्"
              value={fiscalYear}
              onChange={(e) => setFiscalYear(Number(e.target.value))}
              className="px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg bg-white text-slate-800"
            >
              {availableFiscalYears.map((fy) => (
                <option key={fy} value={fy}>
                  {formatFiscalYearLabel(fy)}
                </option>
              ))}
            </select>
          )}

          {periodScope === 'trimester' && (
            <select
              aria-label="चौमासिक छान्नुहोस्"
              value={trimester}
              onChange={(e) => setTrimester(e.target.value as FiscalTrimester)}
              className="px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg bg-white text-slate-800"
            >
              {(Object.keys(FISCAL_TRIMESTER_LABELS) as FiscalTrimester[]).map((t) => (
                <option key={t} value={t}>
                  {FISCAL_TRIMESTER_LABELS[t]}
                </option>
              ))}
            </select>
          )}

          {periodScope === 'quarter' && (
            <select
              aria-label="त्रैमासिक छान्नुहोस्"
              value={quarter}
              onChange={(e) => setQuarter(e.target.value as FiscalQuarter)}
              className="px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg bg-white text-slate-800"
            >
              {(Object.keys(FISCAL_QUARTER_LABELS) as FiscalQuarter[]).map((qKey) => (
                <option key={qKey} value={qKey}>
                  {FISCAL_QUARTER_LABELS[qKey]}
                </option>
              ))}
            </select>
          )}
        </div>
      </section>

      {submitMessage && (
        <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{submitMessage}</span>
        </div>
      )}

      <StatGrid items={statItems} />

      {/* Workload Capacity & Overload Alert Panel */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Gauge className="w-4 h-4 text-[#1e3a8a]" />
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                {periodBounds.shortScopeLabel} कार्यबोझ क्षमता विश्लेषण
              </h3>
              <p className="text-xs text-slate-500 tabular-nums">
                सक्रिय कार्यदिन: {toNepaliDigits(periodCapacity.workingDaysCount)} दिन ·
                अपेक्षित समय: {formatDurationNepali(periodCapacity.expectedMinutes)} ·
                वास्तविक समय: {formatDurationNepali(periodCapacity.actualMinutes)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold border rounded-lg ${periodCapacity.badgeClass}`}
            >
              {periodCapacity.level === 'overloaded' && (
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              )}
              {toNepaliDigits(periodCapacity.utilizationPct)}% · {periodCapacity.label}
            </span>
          </div>
        </div>

        <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
          <div
            className={`h-full transition-all duration-300 ${periodCapacity.barClass}`}
            style={{ width: `${Math.min(100, periodCapacity.utilizationPct)}%` }}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
          <div className="flex flex-wrap items-center gap-4 tabular-nums">
            <span>
              {DAY_TYPE_META.leave.shortLabel}:{' '}
              <strong className="text-slate-900">
                {toNepaliDigits(periodCapacity.leaveDays)} दिन
              </strong>
            </span>
            <span>
              {DAY_TYPE_META.kaaj.shortLabel}:{' '}
              <strong className="text-slate-900">
                {toNepaliDigits(periodCapacity.kaajDays)} दिन
              </strong>
            </span>
            <span>
              {DAY_TYPE_META.holiday.shortLabel}:{' '}
              <strong className="text-slate-900">
                {toNepaliDigits(periodCapacity.holidayDays)} दिन
              </strong>
            </span>
          </div>
          <button
            type="button"
            onClick={() => openPeriodDrillDown(periodBounds.drillScope, anchorBsDate)}
            className="text-xs font-semibold text-[#1e3a8a] hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            <span>दैनिक तालिका र कार्य सूची खोल्नुहोस्</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {(periodCapacity.level === 'overloaded' || overloadedDaysInScope.length > 0) && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#dc2626]" />
            <span>
              अत्यधिक कार्यबोझ सूचक:{' '}
              {overloadedDaysInScope.length > 0
                ? `${overloadedDaysInScope
                    .slice(0, 4)
                    .map((d) => `${formatBsDisplay(d.dateIso)} (${formatDurationNepali(d.mins)})`)
                    .join(', ')}${
                    overloadedDaysInScope.length > 4
                      ? ` लगायत ${toNepaliDigits(overloadedDaysInScope.length)} दिन`
                      : ''
                  } मा नमूना कार्यालय समयभन्दा बढी कार्य समय दर्ता भएको छ।`
                : 'यस अवधिको कुल कार्य समय अपेक्षित नमूना समयको ११०% भन्दा बढी पुगेको छ।'}
            </span>
          </div>
        )}
      </section>

      {/* Progressive View Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="inline-flex p-1 bg-slate-100 rounded-lg gap-1">
          <button
            type="button"
            onClick={() => setViewTab('workload')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              viewTab === 'workload'
                ? 'bg-white text-[#1e3a8a] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Clock3 className="w-3.5 h-3.5" />
            <span>कार्य समय र विश्लेषण</span>
          </button>
          <button
            type="button"
            onClick={() => setViewTab('complaints')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              viewTab === 'complaints'
                ? 'bg-white text-[#1e3a8a] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Scale className="w-3.5 h-3.5" />
            <span>
              उजुरी छानविन र मौज्दात ({toNepaliDigits(complaintMetrics.currentPending)})
            </span>
          </button>
        </div>

        <p className="text-[11px] text-slate-500">
          चार्टको बार वा तालिकाको पङ्क्तिमा क्लिक गरी विस्तृत विवरण (Drill-Down) हेर्न सकिन्छ।
        </p>
      </div>

      {viewTab === 'workload' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5">
            {periodScope === 'daily' ? (
              <div>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      दैनिक कार्य सूची ({formatBsDisplay(anchorBsDate, { includeWeekday: true })})
                    </h3>
                    {selectedDayAttendance && (
                      <p className="text-xs text-slate-500">
                        स्थिति: {DAY_TYPE_META[selectedDayAttendance.dayType].label} ·{' '}
                        {selectedDayAttendance.seasonLabel}
                        {selectedDayAttendance.note && ` · ${selectedDayAttendance.note}`}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => openPeriodDrillDown('today', anchorBsDate)}
                    className="text-xs font-semibold text-[#1e3a8a] hover:underline self-start sm:self-auto cursor-pointer"
                  >
                    पूर्ण विवरण र उजुरी हेर्नुहोस् →
                  </button>
                </div>

                {loading ? (
                  <div className="h-64 bg-slate-100 rounded-lg animate-pulse" />
                ) : scopedLogs.length === 0 ? (
                  <div className="h-64 flex flex-col items-center justify-center text-center">
                    <p className="text-sm text-slate-500">
                      यस दिनमा कुनै कार्य अभिलेख दर्ता गरिएको छैन।
                    </p>
                    <button
                      type="button"
                      onClick={onGoToLogs}
                      className="mt-3 text-xs font-semibold text-[#1e3a8a] hover:underline cursor-pointer"
                    >
                      दैनिक कार्य विवरण थप्नुहोस् →
                    </button>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {scopedLogs.map((log) => (
                      <button
                        key={log.id}
                        type="button"
                        onClick={() => openPeriodDrillDown('today', anchorBsDate)}
                        className="w-full text-left py-3 px-2 hover:bg-slate-50 rounded-lg transition-colors flex items-center justify-between gap-3 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 truncate">
                            {log.taskTitle}
                          </p>
                          <p className="text-xs text-slate-500 truncate">
                            {log.category}
                            {log.jurisdictionName && ` · ${log.jurisdictionName}`}
                          </p>
                        </div>
                        <div className="text-right shrink-0 tabular-nums">
                          <p className="text-xs font-bold text-[#1e3a8a]">
                            {formatDurationNepali(log.timeSpentMinutes)}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            संख्या: {toNepaliDigits(log.quantity)}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      {periodBounds.yearMonths
                        ? `मासिक कार्य समय वितरण (${periodBounds.label})`
                        : periodScope === 'month'
                          ? `दैनिक कार्य समय वितरण (${periodBounds.label})`
                          : 'साप्ताहिक कार्य समय वितरण (आइत–शनि)'}
                    </h3>
                    <p className="text-xs text-slate-500">
                      कुनै पनि बारमा क्लिक गर्दा सो दिन वा महिनाको विस्तृत कार्यसूची खुल्छ
                    </p>
                  </div>
                </div>

                {loading ? (
                  <div className="h-72 bg-slate-100 rounded-lg animate-pulse" />
                ) : (
                  <div className="h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={periodBarData}
                        margin={{ top: 10, right: 16, left: -12, bottom: 0 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                        <XAxis
                          dataKey="label"
                          tick={{ fontSize: 11, fill: '#475569' }}
                          interval={periodScope === 'month' ? 2 : 0}
                        />
                        <YAxis tick={{ fontSize: 12, fill: '#475569' }} />
                        <Tooltip
                          formatter={(value: unknown, name: unknown) => {
                            const label =
                              name === 'listedHours'
                                ? 'सूचीकृत कार्य'
                                : name === 'complaintHours'
                                  ? 'उजुरी छानविन कार्य'
                                  : 'अन्य काम';
                            return [`${value} घण्टा`, label];
                          }}
                          labelFormatter={(label, payload) => {
                            const bs = payload?.[0]?.payload?.bsDate;
                            if (!bs) return String(label);
                            return periodBounds.yearMonths
                              ? formatBsYearMonth(bs.slice(0, 7))
                              : `${formatBsDisplay(bs)} (${label})`;
                          }}
                          contentStyle={{
                            borderRadius: '8px',
                            border: '1px solid #e2e8f0',
                            fontSize: '12px',
                          }}
                        />
                        <Legend
                          formatter={(val) =>
                            val === 'listedHours'
                              ? 'सूचीकृत कार्य'
                              : val === 'complaintHours'
                                ? 'उजुरी छानविन कार्य'
                                : 'अन्य काम'
                          }
                          wrapperStyle={{ fontSize: '12px' }}
                        />
                        <Bar
                          dataKey="listedHours"
                          stackId="hours"
                          fill="#1e3a8a"
                          maxBarSize={30}
                          className="cursor-pointer"
                          onClick={(data) => handleBarDrillClick(data as BarClickPayload)}
                        />
                        <Bar
                          dataKey="complaintHours"
                          stackId="hours"
                          fill="#0f766e"
                          maxBarSize={30}
                          className="cursor-pointer"
                          onClick={(data) => handleBarDrillClick(data as BarClickPayload)}
                        />
                        <Bar
                          dataKey="otherHours"
                          stackId="hours"
                          fill="#dc2626"
                          radius={[4, 4, 0, 0]}
                          maxBarSize={30}
                          className="cursor-pointer"
                          onClick={(data) => handleBarDrillClick(data as BarClickPayload)}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 flex flex-col">
            <h3 className="text-sm font-semibold text-slate-900">कार्य प्रकार समय अनुपात</h3>
            <p className="text-xs text-slate-500">छानिएको अवधिमा खर्च गरिएको समयका आधारमा</p>

            {loading ? (
              <div className="flex-1 mt-4 bg-slate-100 rounded-lg animate-pulse" />
            ) : ratioPieData.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-10">
                <p className="text-sm text-slate-500">
                  यस अवधिमा कार्य विवरण अभिलेख गरिएको छैन।
                </p>
                <button
                  type="button"
                  onClick={onGoToLogs}
                  className="mt-3 text-xs font-semibold text-[#1e3a8a] hover:underline cursor-pointer"
                >
                  पहिलो कार्य प्रविष्टि गर्नुहोस् →
                </button>
              </div>
            ) : (
              <div className="h-64 w-full mt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={ratioPieData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={82}
                      paddingAngle={3}
                    >
                      {ratioPieData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value: unknown) => [
                        formatDurationNepali(Number(value)),
                        'समय',
                      ]}
                      contentStyle={{
                        borderRadius: '8px',
                        border: '1px solid #e2e8f0',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="flex items-center justify-end">
            <button
              type="button"
              onClick={onGoToComplaints}
              className="text-xs font-semibold text-[#1e3a8a] hover:underline cursor-pointer"
            >
              दैनिक उजुरी प्रविष्टि र मौज्दात व्यवस्थापन →
            </button>
          </div>

          <StatGrid items={complaintStatItems} />

          {/* Jurisdiction Balance Table (Clickable Drill-Down) */}
          {jurisdictionRows.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
                <h4 className="text-sm font-semibold text-slate-900">
                  मन्त्रालय / निकाय / प्रदेश अनुसार उजुरी मौज्दात ({periodBounds.label})
                </h4>
                <span className="text-[11px] text-slate-500">
                  निकायमा क्लिक गरी विस्तृत हेर्नुहोस्
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[780px] text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500">
                    <tr>
                      <th className="px-5 py-2.5 font-semibold">निकाय / प्रदेश</th>
                      <th className="px-4 py-2.5 font-semibold text-right">अघिल्लो मौज्दात</th>
                      <th className="px-4 py-2.5 font-semibold text-right">थप प्राप्त (+)</th>
                      <th className="px-4 py-2.5 font-semibold text-right">फर्छ्यौट (-)</th>
                      <th className="px-4 py-2.5 font-semibold text-right">बाँकी मौज्दात</th>
                      <th className="px-4 py-2.5 font-semibold text-right">फर्छ्यौट दर (%)</th>
                      <th className="px-5 py-2.5 font-semibold text-right">छानविन समय</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {jurisdictionRows.map((row) => (
                      <tr
                        key={row.jurisdiction.id}
                        onClick={() => setDrillState({ kind: 'jurisdiction', row })}
                        className="hover:bg-blue-50/50 transition-colors cursor-pointer"
                      >
                        <td className="px-5 py-2.5">
                          <span className="font-medium text-[#1e3a8a] hover:underline">
                            {row.jurisdiction.jurisdictionName}
                          </span>
                          <span className="ml-2 text-xs text-slate-500">
                            · {row.jurisdiction.jurisdictionType}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-slate-600">
                          {toNepaliDigits(row.opening)}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-[#1e3a8a]">
                          +{toNepaliDigits(row.received)}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-emerald-700">
                          -{toNepaliDigits(row.settled)}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums font-bold text-[#dc2626]">
                          {toNepaliDigits(row.closing)}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums font-semibold text-emerald-700">
                          {toNepaliDigits(row.settlementRatePct)}%
                        </td>
                        <td className="px-5 py-2.5 text-right tabular-nums text-slate-700">
                          {formatDurationNepali(row.periodMinutes)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5">
              <h4 className="text-sm font-semibold text-slate-900">
                साप्ताहिक उजुरी प्राप्त Vs फर्छ्यौट (आइत–शनि)
              </h4>
              <p className="text-xs text-slate-500 mb-4">
                प्रत्येक दिन प्राप्त (+) र फर्छ्यौट (-) उजुरी संख्या (बारमा क्लिक गरी विस्तृत हेर्नुहोस्)
              </p>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={weeklyComplaintBarData}
                    margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="weekday" tick={{ fontSize: 12, fill: '#475569' }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#475569' }} />
                    <Tooltip
                      formatter={(value: unknown, name: unknown) => [
                        `${value} उजुरी`,
                        name === 'received' ? 'प्राप्त (+)' : 'फर्छ्यौट (-)',
                      ]}
                      labelFormatter={(label, payload) => {
                        const bs = payload?.[0]?.payload?.bsDate;
                        return bs ? `${label} (${formatBsDisplay(bs)})` : String(label);
                      }}
                      contentStyle={{
                        borderRadius: '8px',
                        border: '1px solid #e2e8f0',
                        fontSize: '12px',
                      }}
                    />
                    <Legend
                      formatter={(val) =>
                        val === 'received' ? 'प्राप्त उजुरी (+)' : 'फर्छ्यौट उजुरी (-)'
                      }
                      wrapperStyle={{ fontSize: '12px' }}
                    />
                    <Bar
                      dataKey="received"
                      fill="#1e3a8a"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={28}
                      className="cursor-pointer"
                      onClick={(data) => handleBarDrillClick(data as BarClickPayload)}
                    />
                    <Bar
                      dataKey="settled"
                      fill="#15803d"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={28}
                      className="cursor-pointer"
                      onClick={(data) => handleBarDrillClick(data as BarClickPayload)}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 flex flex-col">
              <h4 className="text-sm font-semibold text-slate-900">
                छानविन चरण अनुसार कार्यबोझ ({periodBounds.shortScopeLabel})
              </h4>
              <p className="text-xs text-slate-500 mb-4">
                उजुरी इन्ट्री, बैठक, माइन्युट, पत्राचार, टीप्पणी तथा कार्यान्वयन कार्य
              </p>
              {stageBreakdown.length === 0 ? (
                <div className="flex-1 flex items-center justify-center text-sm text-slate-500 py-10">
                  छनोट गरिएको अवधिमा उजुरी छानविन कार्य विवरण प्रविष्ट गरिएको छैन।
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500">
                      <tr>
                        <th className="px-3 py-2 font-semibold">छानविन कार्यको चरण</th>
                        <th className="px-3 py-2 font-semibold text-right">संख्या</th>
                        <th className="px-3 py-2 font-semibold text-right">खर्च समय</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {stageBreakdown.map((item) => (
                        <tr key={item.stage}>
                          <td className="px-3 py-2 font-medium text-slate-800">{item.stage}</td>
                          <td className="px-3 py-2 text-right tabular-nums text-slate-600">
                            {toNepaliDigits(item.count)}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums font-semibold text-[#1e3a8a]">
                            {formatDurationNepali(item.minutes)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Monthly Comparative Complaint Trend Line */}
          {jurisdictions.length > 0 && monthlyComplaintTrend.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="flex items-center gap-2 mb-4">
                <TrendingUp className="w-4 h-4 text-[#1e3a8a]" />
                <div>
                  <h4 className="text-sm font-semibold text-slate-900">
                    मासिक उजुरी प्राप्ति, फर्छ्यौट र मौज्दात प्रवृत्ति (Trend Line)
                  </h4>
                  <p className="text-xs text-slate-500">
                    अवधि अनुसार मासिक प्राप्त (+), फर्छ्यौट (-) र बाँकी मौज्दातको तुलनात्मक गतिविधि
                  </p>
                </div>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart
                    data={monthlyComplaintTrend}
                    margin={{ top: 8, right: 16, left: -12, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="monthLabel" tick={{ fontSize: 11, fill: '#475569' }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                    <Tooltip
                      formatter={(value: unknown, name: unknown) => {
                        if (name === 'received')
                          return [`${toNepaliDigits(Number(value))} उजुरी`, 'थप प्राप्त (+)'];
                        if (name === 'settled')
                          return [`${toNepaliDigits(Number(value))} उजुरी`, 'फर्छ्यौट (-)'];
                        if (name === 'closing')
                          return [`${toNepaliDigits(Number(value))} उजुरी`, 'बाँकी मौज्दात (Closing)'];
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
            </div>
          )}
        </div>
      )}

      {showReportModal && (
        <OfficialReportModal
          report={officialReportData}
          onClose={() => setShowReportModal(false)}
        />
      )}

      <DrillDownDrawer
        open={Boolean(drillState)}
        onClose={() => setDrillState(null)}
        kicker={
          drillState?.kind === 'jurisdiction'
            ? `${drillState.row.jurisdiction.jurisdictionType} · उजुरी छानविन विवरण`
            : `${profile.department} · ${profile.designation}`
        }
        title={
          drillState?.kind === 'jurisdiction'
            ? drillState.row.jurisdiction.jurisdictionName
            : profile.name
        }
        subtitle={
          drillState?.kind === 'jurisdiction'
            ? `अवधि: ${periodBounds.label}`
            : 'दैनिक · साप्ताहिक · मासिक · त्रैमासिक कार्य तथा उजुरी विवरण'
        }
      >
        {drillState?.kind === 'period' && (
          <EmployeeDrillDownContent
            employee={profile}
            workLogs={logs}
            attendanceLogs={attendanceLogs}
            jurisdictions={jurisdictions}
            complaintLogs={complaintLogs}
            initialScope={drillState.scope}
            initialAnchorDate={drillState.anchorDate}
            initialFiscalYear={fiscalYear}
            initialQuarter={quarter}
            initialTrimester={trimester}
          />
        )}
        {drillState?.kind === 'jurisdiction' && (
          <JurisdictionDrillDownContent
            row={drillState.row}
            workLogs={logs}
            complaintLogs={complaintLogs}
            startBs={periodBounds.startBs}
            endBs={periodBounds.endBs}
            periodLabel={periodBounds.label}
          />
        )}
      </DrillDownDrawer>
    </div>
  );
};
