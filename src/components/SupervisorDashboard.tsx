import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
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
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  FileSpreadsheet,
  Gauge,
  Printer,
  Scale,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  approveComplaintDailyLogsBatch,
  approveWorkLogsBatch,
} from '../services/firestoreService';
import {
  AttendanceLog,
  ComplaintDailyLog,
  ComplaintJurisdiction,
  StandardBranchTask,
  TASK_CATEGORIES,
  UserProfile,
  WorkLog,
  WorkLogStatus,
  getEffectiveTaskType,
} from '../types';
import {
  computeComplaintMonthlyTrend,
  computeJurisdictionPeriodBreakdown,
  resolveTrendYearMonths,
} from '../utils/complaintAnalytics';
import {
  exportDetailedWorkLogsCsv,
  exportJurisdictionSummaryCsv,
  exportWorkloadSummaryCsv,
} from '../utils/exportCsv';
import {
  BS_MAX_YEAR,
  BS_MIN_YEAR,
  FISCAL_QUARTER_LABELS,
  FISCAL_TRIMESTER_LABELS,
  FiscalQuarter,
  FiscalTrimester,
  NEPALI_MONTHS,
  formatBsDisplay,
  formatBsYearMonth,
  formatDurationNepali,
  formatFiscalYearLabel,
  getAvailableFiscalStartYears,
  getBsFiscalYearForDate,
  getBsMonthRange,
  getBsWeekRange,
  getFiscalQuarterRange,
  getFiscalTrimesterRange,
  getFiscalYearRange,
  getTodayBs,
  pad2,
  toNepaliDigits,
} from '../utils/nepaliCalendar';
import {
  CapacitySummary,
  classifyCapacityLevel,
  computeWorkloadCapacity,
} from '../utils/workloadCapacity';
import { DrillDownDrawer } from './DrillDownDrawer';
import { DrillPeriodScope, EmployeeDrillDownContent } from './EmployeeDrillDownContent';
import { JurisdictionDrillDownContent } from './JurisdictionDrillDownContent';
import { NepaliDatePicker } from './NepaliDatePicker';
import { OfficialReportData, OfficialReportModal } from './OfficialReportModal';
import { StandardTasksManager } from './StandardTasksManager';
import { StatCardItem, StatGrid } from './StatGrid';
import { JurisdictionPeriodRow } from '../utils/complaintAnalytics';

interface SupervisorDashboardProps {
  supervisor: UserProfile;
  subordinates: UserProfile[];
  teamLogs: WorkLog[];
  teamAttendanceLogs: AttendanceLog[];
  teamJurisdictions: ComplaintJurisdiction[];
  teamComplaintLogs: ComplaintDailyLog[];
  standardTasks: StandardBranchTask[];
  loading: boolean;
  mode: 'overview' | 'reviews' | 'templates';
}

type DateScope =
  | 'today'
  | 'week'
  | 'month'
  | 'custom_month'
  | 'fiscal_year'
  | 'trimester'
  | 'quarter'
  | 'all';

type SupOverviewTab = 'workload' | 'complaints' | 'logs';

type SupDrillState =
  | { kind: 'employee'; employee: UserProfile }
  | { kind: 'jurisdiction'; row: JurisdictionPeriodRow }
  | null;

const STATUS_META: Record<WorkLogStatus, { text: string; colorClass: string }> = {
  draft: { text: 'मस्यौदा (Draft)', colorClass: 'text-amber-700' },
  submitted: { text: 'पेश गरिएको (Pending)', colorClass: 'text-[#1e3a8a]' },
  reviewed: { text: 'स्वीकृत (Approved)', colorClass: 'text-emerald-700' },
};

export const SupervisorDashboard: React.FC<SupervisorDashboardProps> = ({
  supervisor,
  subordinates,
  teamLogs,
  teamAttendanceLogs,
  teamJurisdictions,
  teamComplaintLogs,
  standardTasks,
  loading,
  mode,
}) => {
  const todayBs = useMemo(() => getTodayBs(), []);
  const [overviewTab, setOverviewTab] = useState<SupOverviewTab>('workload');
  const [dateScope, setDateScope] = useState<DateScope>('month');
  const [anchorBsDate, setAnchorBsDate] = useState(todayBs);
  const [customYear, setCustomYear] = useState<number>(Number(todayBs.slice(0, 4)));
  const [customMonth, setCustomMonth] = useState<number>(Number(todayBs.slice(5, 7)));
  const [fiscalYear, setFiscalYear] = useState<number>(() => getBsFiscalYearForDate(todayBs));
  const [trimester, setTrimester] = useState<FiscalTrimester>('t1');
  const [quarter, setQuarter] = useState<FiscalQuarter>('q1');
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | WorkLogStatus>(
    mode === 'reviews' ? 'submitted' : 'all'
  );
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [remarksByLogId, setRemarksByLogId] = useState<Record<string, string>>({});
  const [approvingCmpId, setApprovingCmpId] = useState<string | null>(null);
  const [remarksByCmpId, setRemarksByCmpId] = useState<Record<string, string>>({});
  const [batchApproving, setBatchApproving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [copiedUid, setCopiedUid] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [showCsvMenu, setShowCsvMenu] = useState(false);
  const [drillState, setDrillState] = useState<SupDrillState>(null);

  const availableFiscalYears = useMemo(() => getAvailableFiscalStartYears(), []);

  const periodBounds = useMemo<{
    startBs?: string;
    endBs?: string;
    yearMonths?: string[];
    label: string;
  }>(() => {
    if (dateScope === 'today') {
      return {
        startBs: anchorBsDate,
        endBs: anchorBsDate,
        label: formatBsDisplay(anchorBsDate),
      };
    }
    if (dateScope === 'week') {
      const range = getBsWeekRange(anchorBsDate);
      return {
        startBs: range.start,
        endBs: range.end,
        label: `${formatBsDisplay(range.start)} देखि ${formatBsDisplay(range.end)}`,
      };
    }
    if (dateScope === 'month') {
      const range = getBsMonthRange(anchorBsDate);
      return {
        startBs: range.start,
        endBs: range.end,
        label: formatBsYearMonth(range.yearMonth),
      };
    }
    if (dateScope === 'custom_month') {
      const ym = `${customYear}-${pad2(customMonth)}`;
      const range = getBsMonthRange(`${ym}-01`);
      return {
        startBs: range.start,
        endBs: range.end,
        label: formatBsYearMonth(ym),
      };
    }
    if (dateScope === 'fiscal_year') {
      const fy = getFiscalYearRange(fiscalYear);
      return {
        startBs: fy.start,
        endBs: fy.end,
        yearMonths: fy.yearMonths,
        label: fy.label,
      };
    }
    if (dateScope === 'trimester') {
      const tr = getFiscalTrimesterRange(fiscalYear, trimester);
      return {
        startBs: tr.start,
        endBs: tr.end,
        yearMonths: tr.yearMonths,
        label: tr.label,
      };
    }
    if (dateScope === 'quarter') {
      const qt = getFiscalQuarterRange(fiscalYear, quarter);
      return {
        startBs: qt.start,
        endBs: qt.end,
        yearMonths: qt.yearMonths,
        label: qt.label,
      };
    }
    return { label: 'सबै अवधि' };
  }, [dateScope, anchorBsDate, customYear, customMonth, fiscalYear, trimester, quarter]);

  const filteredLogs = useMemo(() => {
    return teamLogs
      .filter((log) => {
        if (selectedEmployeeId !== 'all' && log.userId !== selectedEmployeeId) {
          return false;
        }
        if (selectedCategory !== 'all' && log.category !== selectedCategory) {
          return false;
        }
        if (statusFilter !== 'all' && log.status !== statusFilter) {
          return false;
        }
        if (periodBounds.startBs && log.bsDate < periodBounds.startBs) {
          return false;
        }
        if (periodBounds.endBs && log.bsDate > periodBounds.endBs) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.bsDate.localeCompare(a.bsDate));
  }, [teamLogs, selectedEmployeeId, selectedCategory, statusFilter, periodBounds]);

  const filteredComplaintLogs = useMemo(() => {
    return teamComplaintLogs
      .filter((rec) => {
        if (selectedEmployeeId !== 'all' && rec.userId !== selectedEmployeeId) {
          return false;
        }
        if (statusFilter !== 'all' && rec.status !== statusFilter) {
          return false;
        }
        if (periodBounds.startBs && rec.bsDate < periodBounds.startBs) {
          return false;
        }
        if (periodBounds.endBs && rec.bsDate > periodBounds.endBs) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.bsDate.localeCompare(a.bsDate));
  }, [teamComplaintLogs, selectedEmployeeId, statusFilter, periodBounds]);

  const pendingWorkApprovals = useMemo(
    () => filteredLogs.filter((l) => l.status === 'submitted'),
    [filteredLogs]
  );
  const pendingComplaintApprovals = useMemo(
    () => filteredComplaintLogs.filter((c) => c.status === 'submitted'),
    [filteredComplaintLogs]
  );
  const totalPendingCount = pendingWorkApprovals.length + pendingComplaintApprovals.length;

  const statItems: StatCardItem[] = useMemo(() => {
    const totalMins = filteredLogs.reduce((s, l) => s + l.timeSpentMinutes, 0);
    const listedCount = filteredLogs.filter(
      (l) => getEffectiveTaskType(l) === 'listed'
    ).length;
    const complaintTaskCount = filteredLogs.filter(
      (l) => getEffectiveTaskType(l) === 'complaint'
    ).length;
    const otherCount = filteredLogs.length - listedCount - complaintTaskCount;
    const listedPct =
      filteredLogs.length > 0 ? Math.round((listedCount / filteredLogs.length) * 100) : 0;
    const approvedCount =
      filteredLogs.filter((l) => l.status === 'reviewed').length +
      filteredComplaintLogs.filter((c) => c.status === 'reviewed').length;

    return [
      {
        label: 'मातहत कर्मचारी संख्या',
        value: `${toNepaliDigits(subordinates.length)} जना`,
        detail: `${supervisor.department}`,
        emphasis: 'navy',
      },
      {
        label: 'कुल अभिलेखित कार्य समय',
        value: `${toNepaliDigits((totalMins / 60).toFixed(1))} घण्टा`,
        detail: `${toNepaliDigits(filteredLogs.length)} कार्य · ${formatDurationNepali(totalMins)}`,
        emphasis: 'default',
      },
      {
        label: 'कार्य प्रकार विभाजन',
        value: `${toNepaliDigits(listedPct)}% सूचीकृत`,
        detail: `सूचीकृत: ${toNepaliDigits(listedCount)} · उजुरी: ${toNepaliDigits(
          complaintTaskCount
        )} · अन्य: ${toNepaliDigits(otherCount)}`,
        emphasis: 'crimson',
      },
      {
        label: 'स्वीकृति स्थिति',
        value: `${toNepaliDigits(totalPendingCount)} बाँकी`,
        detail: `स्वीकृत भइसकेका: ${toNepaliDigits(approvedCount)} अभिलेख`,
        emphasis: totalPendingCount > 0 ? 'amber' : 'emerald',
        onClick:
          mode === 'overview'
            ? () => {
                setStatusFilter('submitted');
                setOverviewTab('logs');
              }
            : undefined,
        actionHint: mode === 'overview' ? 'स्वीकृति सूची' : undefined,
      },
    ];
  }, [
    subordinates.length,
    supervisor.department,
    filteredLogs,
    filteredComplaintLogs,
    totalPendingCount,
    mode,
  ]);

  const complaintSummary = useMemo(() => {
    const scopedJurisdictions =
      selectedEmployeeId === 'all'
        ? teamJurisdictions
        : teamJurisdictions.filter((j) => j.userId === selectedEmployeeId);
    const allLogsForEmp =
      selectedEmployeeId === 'all'
        ? teamComplaintLogs
        : teamComplaintLogs.filter((c) => c.userId === selectedEmployeeId);

    const initialBalance = scopedJurisdictions.reduce(
      (s, j) => s + j.initialPendingCount,
      0
    );
    const allReceived = allLogsForEmp.reduce((s, c) => s + c.receivedCount, 0);
    const allSettled = allLogsForEmp.reduce((s, c) => s + c.settledCount, 0);
    const currentPending = initialBalance + allReceived - allSettled;

    const periodReceived = filteredComplaintLogs.reduce((s, c) => s + c.receivedCount, 0);
    const periodSettled = filteredComplaintLogs.reduce((s, c) => s + c.settledCount, 0);
    const periodComplaintMins = filteredLogs
      .filter((l) => getEffectiveTaskType(l) === 'complaint')
      .reduce((s, l) => s + l.timeSpentMinutes, 0);

    return {
      jurisdictionCount: scopedJurisdictions.length,
      currentPending,
      periodReceived,
      periodSettled,
      periodComplaintMins,
      scopedJurisdictions,
      allLogsForEmp,
    };
  }, [
    teamJurisdictions,
    teamComplaintLogs,
    filteredComplaintLogs,
    filteredLogs,
    selectedEmployeeId,
  ]);

  const jurisdictionPeriodRows = useMemo(
    () =>
      computeJurisdictionPeriodBreakdown(
        complaintSummary.scopedJurisdictions,
        complaintSummary.allLogsForEmp,
        periodBounds.startBs,
        periodBounds.endBs
      ),
    [
      complaintSummary.scopedJurisdictions,
      complaintSummary.allLogsForEmp,
      periodBounds.startBs,
      periodBounds.endBs,
    ]
  );

  const monthlyComplaintTrend = useMemo(() => {
    const months = resolveTrendYearMonths(
      periodBounds.startBs,
      periodBounds.endBs,
      periodBounds.yearMonths
    );
    return computeComplaintMonthlyTrend(
      complaintSummary.scopedJurisdictions,
      complaintSummary.allLogsForEmp,
      months
    );
  }, [
    complaintSummary.scopedJurisdictions,
    complaintSummary.allLogsForEmp,
    periodBounds,
  ]);

  const complaintStatItems: StatCardItem[] = useMemo(
    () => [
      {
        label: 'टोलीका जिम्मेवारी निकाय',
        value: `${toNepaliDigits(complaintSummary.jurisdictionCount)} निकाय`,
        detail: 'मन्त्रालय, निकाय र प्रदेश',
        emphasis: 'navy',
      },
      {
        label: 'अवधिमा प्राप्त उजुरी (+)',
        value: `+${toNepaliDigits(complaintSummary.periodReceived)}`,
        detail: 'छानविनका लागि दर्ता/प्राप्त',
        emphasis: 'default',
      },
      {
        label: 'अवधिमा फर्छ्यौट उजुरी (-)',
        value: `-${toNepaliDigits(complaintSummary.periodSettled)}`,
        detail: `उजुरी छानविन समय: ${formatDurationNepali(
          complaintSummary.periodComplaintMins
        )}`,
        emphasis: 'emerald',
      },
      {
        label: 'हालको कुल बाँकी उजुरी',
        value: `${toNepaliDigits(complaintSummary.currentPending)} उजुरी`,
        detail: 'सुरु मौज्दात + कुल प्राप्त − कुल फर्छ्यौट',
        emphasis: complaintSummary.currentPending > 0 ? 'crimson' : 'emerald',
      },
    ],
    [complaintSummary]
  );

  const employeeChartData = useMemo(() => {
    const map = new Map<
      string,
      {
        name: string;
        listedMinutes: number;
        complaintMinutes: number;
        otherMinutes: number;
        taskCount: number;
      }
    >();

    for (const emp of subordinates) {
      map.set(emp.uid, {
        name: emp.name,
        listedMinutes: 0,
        complaintMinutes: 0,
        otherMinutes: 0,
        taskCount: 0,
      });
    }

    for (const log of filteredLogs) {
      const existing = map.get(log.userId) ?? {
        name: log.employeeName,
        listedMinutes: 0,
        complaintMinutes: 0,
        otherMinutes: 0,
        taskCount: 0,
      };
      const tType = getEffectiveTaskType(log);
      if (tType === 'listed') {
        existing.listedMinutes += log.timeSpentMinutes;
      } else if (tType === 'complaint') {
        existing.complaintMinutes += log.timeSpentMinutes;
      } else {
        existing.otherMinutes += log.timeSpentMinutes;
      }
      existing.taskCount += 1;
      map.set(log.userId, existing);
    }

    return Array.from(map.entries()).map(([uid, stats]) => ({
      uid,
      name: stats.name.split(' ').slice(0, 2).join(' '),
      fullName: stats.name,
      listedHours: Number((stats.listedMinutes / 60).toFixed(2)),
      complaintHours: Number((stats.complaintMinutes / 60).toFixed(2)),
      otherHours: Number((stats.otherMinutes / 60).toFixed(2)),
      taskCount: stats.taskCount,
    }));
  }, [subordinates, filteredLogs]);

  const handleApproveSingle = async (log: WorkLog) => {
    setApprovingId(log.id);
    setFeedback(null);
    try {
      const note = remarksByLogId[log.id] || '';
      await approveWorkLogsBatch([log], supervisor.uid, note);
      setFeedback(`"${log.taskTitle}" कार्य विवरण स्वीकृत गरियो।`);
    } finally {
      setApprovingId(null);
    }
  };

  const handleApproveSingleComplaint = async (rec: ComplaintDailyLog) => {
    setApprovingCmpId(rec.id);
    setFeedback(null);
    try {
      const note = remarksByCmpId[rec.id] || '';
      await approveComplaintDailyLogsBatch([rec], supervisor.uid, note);
      setFeedback(`"${rec.jurisdictionName}" को दैनिक उजुरी विवरण स्वीकृत गरियो।`);
    } finally {
      setApprovingCmpId(null);
    }
  };

  const handleApproveAll = async () => {
    if (totalPendingCount === 0) return;
    setBatchApproving(true);
    setFeedback(null);
    try {
      await approveWorkLogsBatch(pendingWorkApprovals, supervisor.uid);
      await approveComplaintDailyLogsBatch(pendingComplaintApprovals, supervisor.uid);
      setFeedback(
        `${toNepaliDigits(totalPendingCount)} वटा पेश गरिएका विवरण स्वीकृत गरियो।`
      );
    } finally {
      setBatchApproving(false);
    }
  };

  const handleCopyUid = async () => {
    try {
      await navigator.clipboard.writeText(supervisor.uid);
      setCopiedUid(true);
      setTimeout(() => setCopiedUid(false), 2000);
    } catch {
      // Clipboard fallback not critical
    }
  };

  const subordinateCapacities = useMemo<
    Array<{ employee: UserProfile; capacity: CapacitySummary }>
  >(() => {
    const scopedSubs =
      selectedEmployeeId === 'all'
        ? subordinates
        : subordinates.filter((emp) => emp.uid === selectedEmployeeId);

    const matchesScope = (bsDate: string) => {
      if (periodBounds.startBs && bsDate < periodBounds.startBs) return false;
      if (periodBounds.endBs && bsDate > periodBounds.endBs) return false;
      return true;
    };

    return scopedSubs.map((employee) => {
      const empLogs = teamLogs.filter(
        (l) => l.userId === employee.uid && matchesScope(l.bsDate)
      );
      const empAttendance = teamAttendanceLogs.filter(
        (a) => a.userId === employee.uid && matchesScope(a.bsDate)
      );
      return {
        employee,
        capacity: computeWorkloadCapacity({
          logs: empLogs,
          attendanceLogs: empAttendance,
          startBs: periodBounds.startBs,
          endBs: periodBounds.endBs,
          clampEndToToday: true,
        }),
      };
    });
  }, [
    subordinates,
    selectedEmployeeId,
    teamLogs,
    teamAttendanceLogs,
    periodBounds,
  ]);

  const overloadedCount = useMemo(
    () => subordinateCapacities.filter((item) => item.capacity.level === 'overloaded').length,
    [subordinateCapacities]
  );

  const years = useMemo(
    () => Array.from({ length: BS_MAX_YEAR - BS_MIN_YEAR + 1 }, (_, i) => BS_MIN_YEAR + i),
    []
  );

  const teamCapacityAggregate = useMemo<CapacitySummary>(() => {
    if (subordinateCapacities.length === 0) {
      return computeWorkloadCapacity({
        logs: filteredLogs,
        attendanceLogs: [],
        startBs: periodBounds.startBs,
        endBs: periodBounds.endBs,
        clampEndToToday: true,
      });
    }
    const actualMinutes = subordinateCapacities.reduce(
      (s, i) => s + i.capacity.actualMinutes,
      0
    );
    const expectedMinutes = subordinateCapacities.reduce(
      (s, i) => s + i.capacity.expectedMinutes,
      0
    );
    const workingDaysCount = subordinateCapacities.reduce(
      (s, i) => s + i.capacity.workingDaysCount,
      0
    );
    const leaveDays = subordinateCapacities.reduce((s, i) => s + i.capacity.leaveDays, 0);
    const kaajDays = subordinateCapacities.reduce((s, i) => s + i.capacity.kaajDays, 0);
    const holidayDays = subordinateCapacities.reduce((s, i) => s + i.capacity.holidayDays, 0);
    const utilizationPct =
      expectedMinutes > 0
        ? Math.round((actualMinutes / expectedMinutes) * 100)
        : actualMinutes > 0
          ? 100
          : 0;
    return {
      actualMinutes,
      expectedMinutes,
      workingDaysCount,
      leaveDays,
      kaajDays,
      holidayDays,
      utilizationPct,
      ...classifyCapacityLevel(utilizationPct, expectedMinutes, actualMinutes),
    };
  }, [subordinateCapacities, filteredLogs, periodBounds.startBs, periodBounds.endBs]);

  const officialReportData = useMemo<OfficialReportData>(() => {
    const selectedEmp =
      selectedEmployeeId === 'all'
        ? null
        : subordinates.find((e) => e.uid === selectedEmployeeId) ?? null;

    const workloadSummaryRows =
      selectedEmp === null
        ? subordinateCapacities.map(({ employee, capacity }) => {
            const empLogs = filteredLogs.filter((l) => l.userId === employee.uid);
            const empJurisdictions = teamJurisdictions.filter(
              (j) => j.userId === employee.uid
            );
            const empAllCmp = teamComplaintLogs.filter((c) => c.userId === employee.uid);
            const pending =
              empJurisdictions.reduce((s, j) => s + j.initialPendingCount, 0) +
              empAllCmp.reduce((s, c) => s + c.receivedCount, 0) -
              empAllCmp.reduce((s, c) => s + c.settledCount, 0);

            return {
              name: employee.name,
              designation: employee.designation,
              department: employee.department,
              taskCount: empLogs.length,
              totalMinutes: capacity.actualMinutes,
              utilizationPct: capacity.utilizationPct,
              capacityLabel: capacity.label,
              complaintsPending: pending,
            };
          })
        : undefined;

    return {
      reportTitle: selectedEmp
        ? 'कर्मचारी कार्यबोझ तथा उजुरी प्रगति प्रतिवेदन'
        : 'शाखा / टोली कार्यबोझ तथा उजुरी फर्छ्यौट प्रतिवेदन',
      periodLabel: periodBounds.label,
      subjectName: selectedEmp
        ? selectedEmp.name
        : `${supervisor.department} (${toNepaliDigits(subordinates.length)} कर्मचारी)`,
      subjectDesignation: selectedEmp
        ? selectedEmp.designation
        : `${supervisor.designation} (शाखा प्रमुख)`,
      subjectDepartment: supervisor.department,
      submittedByName: selectedEmp ? selectedEmp.name : supervisor.name,
      submittedByDesignation: selectedEmp ? selectedEmp.designation : supervisor.designation,
      certifiedByName: selectedEmp ? supervisor.name : 'प्रमुख / सम्बन्धित महाशाखा प्रमुख',
      certifiedByDesignation: selectedEmp
        ? supervisor.designation
        : 'राष्ट्रिय सतर्कता केन्द्र',
      logs: filteredLogs,
      capacity: teamCapacityAggregate,
      jurisdictionRows: jurisdictionPeriodRows,
      workloadSummaryRows,
    };
  }, [
    selectedEmployeeId,
    subordinates,
    subordinateCapacities,
    filteredLogs,
    teamJurisdictions,
    teamComplaintLogs,
    periodBounds.label,
    supervisor,
    teamCapacityAggregate,
    jurisdictionPeriodRows,
  ]);

  const handleExportTeamWorkloadCsv = () => {
    const rows = subordinateCapacities.map(({ employee, capacity }) => {
      const empLogs = filteredLogs.filter((l) => l.userId === employee.uid);
      const empPeriodCmp = filteredComplaintLogs.filter((c) => c.userId === employee.uid);
      const empAllCmp = teamComplaintLogs.filter((c) => c.userId === employee.uid);
      const empJurs = teamJurisdictions.filter((j) => j.userId === employee.uid);

      const pending =
        empJurs.reduce((s, j) => s + j.initialPendingCount, 0) +
        empAllCmp.reduce((s, c) => s + c.receivedCount, 0) -
        empAllCmp.reduce((s, c) => s + c.settledCount, 0);

      return {
        name: employee.name,
        designation: employee.designation,
        department: employee.department,
        roleLabel: 'कर्मचारी',
        taskCount: empLogs.length,
        actualMinutes: capacity.actualMinutes,
        capacity,
        complaintsReceived: empPeriodCmp.reduce((s, c) => s + c.receivedCount, 0),
        complaintsSettled: empPeriodCmp.reduce((s, c) => s + c.settledCount, 0),
        complaintsPending: pending,
        pendingApprovalCount:
          empLogs.filter((l) => l.status === 'submitted').length +
          empPeriodCmp.filter((c) => c.status === 'submitted').length,
      };
    });
    exportWorkloadSummaryCsv(
      `nvc_branch_workload_${todayBs}`,
      periodBounds.label,
      rows
    );
    setShowCsvMenu(false);
  };

  const handleExportJurisdictionCsv = () => {
    exportJurisdictionSummaryCsv(
      `nvc_branch_complaints_${todayBs}`,
      periodBounds.label,
      jurisdictionPeriodRows
    );
    setShowCsvMenu(false);
  };

  const handleExportDetailedLogsCsv = () => {
    exportDetailedWorkLogsCsv(`nvc_branch_worklogs_${todayBs}`, filteredLogs);
    setShowCsvMenu(false);
  };

  if (mode === 'templates') {
    return (
      <StandardTasksManager
        actorUid={supervisor.uid}
        actorName={supervisor.name}
        actorRole="supervisor"
        fixedDepartment={supervisor.department}
        standardTasks={standardTasks}
        loading={loading}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            {mode === 'reviews'
              ? 'कार्य तथा उजुरी विवरण समीक्षा र स्वीकृति'
              : 'सुपरीवेक्षक टोली कार्यबोझ विश्लेषण'}
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            तपाईंको मातहतका कर्मचारीहरूको दैनिक/साप्ताहिक कार्यबोझ, उजुरी छानविन प्रगति र
            प्रतिवेदन स्वीकृति।
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowReportModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-[#1e3a8a] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            प्रिन्ट / PDF प्रतिवेदन
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setShowCsvMenu((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" />
              Excel (CSV) डाउनलोड
              <ChevronDown className="w-3.5 h-3.5" />
            </button>

            {showCsvMenu && (
              <div className="absolute right-0 mt-1.5 w-60 bg-white border border-slate-200 rounded-xl shadow-lg py-1.5 z-30">
                <button
                  type="button"
                  onClick={handleExportTeamWorkloadCsv}
                  className="w-full text-left px-3.5 py-2 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  कर्मचारी कार्यबोझ र क्षमता (CSV)
                </button>
                <button
                  type="button"
                  onClick={handleExportJurisdictionCsv}
                  className="w-full text-left px-3.5 py-2 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  निकाय अनुसार उजुरी प्रगति (CSV)
                </button>
                <button
                  type="button"
                  onClick={handleExportDetailedLogsCsv}
                  className="w-full text-left px-3.5 py-2 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  विस्तृत कार्य अभिलेख तालिका (CSV)
                </button>
              </div>
            )}
          </div>

          {totalPendingCount > 0 && (
            <button
              type="button"
              disabled={batchApproving}
              onClick={handleApproveAll}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              सबै पेश गरिएका स्वीकृत गर्नुहोस् ({toNepaliDigits(totalPendingCount)})
            </button>
          )}
        </div>
      </div>

      {subordinates.length === 0 && !loading && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-blue-50 text-[#1e3a8a] flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900">
                हाल तपाईंको मातहतमा कुनै कर्मचारी तोकिएको छैन
              </p>
              <p className="mt-0.5 text-xs text-slate-600">
                कर्मचारीहरूले आफ्नो शाखा छनोट गरी दर्ता गरेपछि उनीहरूको कार्य र उजुरी विवरण यहाँ
                स्वतः देखिनेछ।
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleCopyUid}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap shrink-0"
          >
            <Copy className="w-3.5 h-3.5" />
            {copiedUid ? 'UID कपी भयो' : 'सुपरीवेक्षक ID कपी'}
          </button>
        </div>
      )}

      {feedback && (
        <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      <StatGrid items={statItems} />

      {/* Filters Panel */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex flex-wrap p-1 bg-slate-100 rounded-lg gap-1">
            {(
              [
                { id: 'today', label: 'दैनिक' },
                { id: 'week', label: 'साप्ताहिक' },
                { id: 'month', label: 'मासिक' },
                { id: 'quarter', label: 'त्रैमासिक' },
                { id: 'trimester', label: 'चौमासिक' },
                { id: 'fiscal_year', label: 'आर्थिक वर्ष' },
                { id: 'custom_month', label: 'नेपाली महिना' },
                { id: 'all', label: 'सबै अवधि' },
              ] as const
            ).map((scope) => (
              <button
                key={scope.id}
                type="button"
                onClick={() => setDateScope(scope.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  dateScope === scope.id
                    ? 'bg-white text-[#1e3a8a] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {scope.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {(dateScope === 'today' || dateScope === 'week' || dateScope === 'month') && (
              <div className="w-56">
                <NepaliDatePicker value={anchorBsDate} onChange={setAnchorBsDate} />
              </div>
            )}

            {dateScope === 'custom_month' && (
              <div className="flex items-center gap-2">
                <select
                  aria-label="नेपाली वर्ष"
                  value={customYear}
                  onChange={(e) => setCustomYear(Number(e.target.value))}
                  className="px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg bg-white tabular-nums"
                >
                  {years.map((y) => (
                    <option key={y} value={y}>
                      {toNepaliDigits(y)}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="नेपाली महिना"
                  value={customMonth}
                  onChange={(e) => setCustomMonth(Number(e.target.value))}
                  className="px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg bg-white"
                >
                  {NEPALI_MONTHS.map((m, idx) => (
                    <option key={m} value={idx + 1}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {(dateScope === 'fiscal_year' ||
              dateScope === 'trimester' ||
              dateScope === 'quarter') && (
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

            {dateScope === 'trimester' && (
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

            {dateScope === 'quarter' && (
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
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-slate-100">
          <div>
            <label htmlFor="sup-emp-filter" className="block text-[11px] font-medium text-slate-500 mb-1">
              कर्मचारी छान्नुहोस्
            </label>
            <select
              id="sup-emp-filter"
              value={selectedEmployeeId}
              onChange={(e) => setSelectedEmployeeId(e.target.value)}
              className="w-full px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#1e3a8a]"
            >
              <option value="all">सबै मातहत कर्मचारी ({toNepaliDigits(subordinates.length)})</option>
              {subordinates.map((emp) => (
                <option key={emp.uid} value={emp.uid}>
                  {emp.name} ({emp.designation})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="sup-cat-filter" className="block text-[11px] font-medium text-slate-500 mb-1">
              कार्य वर्ग
            </label>
            <select
              id="sup-cat-filter"
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="w-full px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#1e3a8a]"
            >
              <option value="all">सबै कार्य वर्ग</option>
              {TASK_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="sup-status-filter" className="block text-[11px] font-medium text-slate-500 mb-1">
              स्थिति
            </label>
            <select
              id="sup-status-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | WorkLogStatus)}
              className="w-full px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#1e3a8a]"
            >
              <option value="all">सबै स्थिति</option>
              <option value="submitted">स्वीकृति बाँकी (Submitted)</option>
              <option value="reviewed">स्वीकृत (Approved)</option>
              <option value="draft">मस्यौदा (Draft)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Progressive Overview Navigation Tabs */}
      {mode === 'overview' && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div className="inline-flex flex-wrap p-1 bg-slate-100 rounded-lg gap-1">
            <button
              type="button"
              onClick={() => setOverviewTab('workload')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                overviewTab === 'workload'
                  ? 'bg-white text-[#1e3a8a] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Gauge className="w-3.5 h-3.5" />
              <span>कर्मचारी कार्यबोझ सारांश</span>
            </button>
            <button
              type="button"
              onClick={() => setOverviewTab('complaints')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                overviewTab === 'complaints'
                  ? 'bg-white text-[#1e3a8a] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Scale className="w-3.5 h-3.5" />
              <span>
                उजुरी र निकाय प्रगति ({toNepaliDigits(complaintSummary.currentPending)})
              </span>
            </button>
            <button
              type="button"
              onClick={() => setOverviewTab('logs')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                overviewTab === 'logs'
                  ? 'bg-white text-[#1e3a8a] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>
                दैनिक अभिलेख र स्वीकृति ({toNepaliDigits(totalPendingCount)})
              </span>
            </button>
          </div>

          <p className="text-[11px] text-slate-500">
            कर्मचारी वा निकायमा क्लिक गर्दा विस्तृत Drill-Down विवरण खुल्नेछ।
          </p>
        </div>
      )}

      {/* Team Complaint Summary & Jurisdiction Balance (Overview -> complaints tab) */}
      {mode === 'overview' && overviewTab === 'complaints' && (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <Scale className="w-4 h-4 text-[#1e3a8a]" />
            <h3 className="text-base font-bold text-slate-900">
              टोली उजुरी छानविन तथा फर्छ्यौट विश्लेषण
            </h3>
          </div>

          <StatGrid items={complaintStatItems} />

          {jurisdictionPeriodRows.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                <h4 className="text-sm font-semibold text-slate-900">
                  कर्मचारी र मन्त्रालय / निकाय / प्रदेश अनुसार उजुरी मौज्दात ({periodBounds.label})
                </h4>
                <span className="text-[11px] text-slate-500">
                  निकायमा क्लिक गरी विस्तृत विवरण हेर्नुहोस्
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[820px] text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500">
                    <tr>
                      <th className="px-5 py-2.5 font-semibold">कर्मचारी</th>
                      <th className="px-4 py-2.5 font-semibold">मन्त्रालय / निकाय / प्रदेश</th>
                      <th className="px-4 py-2.5 font-semibold text-right">अघिल्लो मौज्दात</th>
                      <th className="px-4 py-2.5 font-semibold text-right">थप प्राप्त (+)</th>
                      <th className="px-4 py-2.5 font-semibold text-right">फर्छ्यौट (-)</th>
                      <th className="px-4 py-2.5 font-semibold text-right">बाँकी मौज्दात</th>
                      <th className="px-5 py-2.5 font-semibold text-right">फर्छ्यौट दर (%)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {jurisdictionPeriodRows.map((row) => (
                      <tr
                        key={row.jurisdiction.id}
                        onClick={() => setDrillState({ kind: 'jurisdiction', row })}
                        className="hover:bg-blue-50/50 transition-colors cursor-pointer"
                      >
                        <td className="px-5 py-2.5 font-medium text-slate-900">
                          {row.jurisdiction.employeeName}
                        </td>
                        <td className="px-4 py-2.5">
                          <span className="font-medium text-[#1e3a8a] hover:underline">
                            {row.jurisdiction.jurisdictionName}
                          </span>
                          <span className="ml-1.5 text-xs text-slate-500">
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
                        <td className="px-5 py-2.5 text-right tabular-nums font-semibold text-emerald-700">
                          {toNepaliDigits(row.settlementRatePct)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Monthly Comparative Trend Line */}
          {complaintSummary.scopedJurisdictions.length > 0 && monthlyComplaintTrend.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="flex items-center gap-2 mb-4">
                <TrendingUp className="w-4 h-4 text-[#1e3a8a]" />
                <div>
                  <h4 className="text-sm font-semibold text-slate-900">
                    टोली मासिक उजुरी प्राप्ति, फर्छ्यौट र मौज्दात प्रवृत्ति (Trend Line)
                  </h4>
                  <p className="text-xs text-slate-500">
                    महिनागत रूपमा प्राप्त (+), फर्छ्यौट (-) र बाँकी उजुरी मौज्दातको तुलनात्मक गतिविधि
                  </p>
                </div>
              </div>
              <div className="h-72 w-full">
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
            </div>
          )}
        </div>
      )}

      {mode === 'overview' && overviewTab === 'workload' && (
        <div className="space-y-6">
          {/* Subordinate Workload Capacity & Leave/Kaaj Panel (Clickable Drill-Down) */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Gauge className="w-4 h-4 text-[#1e3a8a]" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    कर्मचारी कार्यबोझ क्षमता र बिदा / काज विश्लेषण
                  </h3>
                  <p className="text-xs text-slate-500">
                    कुनै पनि कर्मचारीमा क्लिक गर्दा निजको दैनिक, साप्ताहिक, मासिक, त्रैमासिक कार्य तथा उजुरी विवरण खुल्नेछ
                  </p>
                </div>
              </div>
              {overloadedCount > 0 && (
                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-50 border border-red-200 text-xs font-semibold text-[#dc2626] shrink-0">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>{toNepaliDigits(overloadedCount)} जना अत्यधिक कार्यबोझमा</span>
                </div>
              )}
            </div>

            {loading ? (
              <div className="p-5 space-y-2.5">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="h-10 bg-slate-100 rounded animate-pulse" />
                ))}
              </div>
            ) : subordinateCapacities.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                क्षमता विश्लेषण देखाउन मातहत कर्मचारी आवश्यक छ।
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[820px] text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500">
                    <tr>
                      <th className="px-5 py-2.5 font-semibold">कर्मचारी</th>
                      <th className="px-4 py-2.5 font-semibold text-right">वास्तविक / नमूना समय</th>
                      <th className="px-4 py-2.5 font-semibold">कार्यबोझ क्षमता (%)</th>
                      <th className="px-4 py-2.5 font-semibold">क्षमता स्तर</th>
                      <th className="px-4 py-2.5 font-semibold text-right">उजुरी (+ / - / बाँकी)</th>
                      <th className="px-5 py-2.5 font-semibold text-right">कार्यदिन · समीक्षा</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {subordinateCapacities.map(({ employee, capacity }) => {
                      const empPeriodCmp = filteredComplaintLogs.filter(
                        (c) => c.userId === employee.uid
                      );
                      const empAllCmp = teamComplaintLogs.filter(
                        (c) => c.userId === employee.uid
                      );
                      const empJurs = teamJurisdictions.filter(
                        (j) => j.userId === employee.uid
                      );
                      const empPendingComplaints =
                        empJurs.reduce((s, j) => s + j.initialPendingCount, 0) +
                        empAllCmp.reduce((s, c) => s + c.receivedCount, 0) -
                        empAllCmp.reduce((s, c) => s + c.settledCount, 0);
                      const empRec = empPeriodCmp.reduce((s, c) => s + c.receivedCount, 0);
                      const empSet = empPeriodCmp.reduce((s, c) => s + c.settledCount, 0);
                      const empPendingReviews =
                        filteredLogs.filter(
                          (l) => l.userId === employee.uid && l.status === 'submitted'
                        ).length +
                        empPeriodCmp.filter((c) => c.status === 'submitted').length;

                      return (
                        <tr
                          key={employee.uid}
                          onClick={() => setDrillState({ kind: 'employee', employee })}
                          className="hover:bg-blue-50/50 transition-colors cursor-pointer"
                        >
                          <td className="px-5 py-3">
                            <div className="font-semibold text-[#1e3a8a] hover:underline">
                              {employee.name}
                            </div>
                            <div className="text-xs text-slate-500">{employee.designation}</div>
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums">
                            <div className="font-semibold text-slate-900">
                              {formatDurationNepali(capacity.actualMinutes)}
                            </div>
                            <div className="text-xs text-slate-500">
                              नमूना: {formatDurationNepali(capacity.expectedMinutes)}
                            </div>
                          </td>
                          <td className="px-4 py-3 w-48">
                            <div className="flex items-center gap-2.5">
                              <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${capacity.barClass}`}
                                  style={{ width: `${Math.min(100, capacity.utilizationPct)}%` }}
                                />
                              </div>
                              <span className="text-xs font-bold tabular-nums text-slate-900 w-11 text-right">
                                {toNepaliDigits(capacity.utilizationPct)}%
                              </span>
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex items-center px-2.5 py-1 rounded-md border text-[11px] font-semibold ${capacity.badgeClass}`}
                            >
                              {capacity.label}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right text-xs tabular-nums whitespace-nowrap">
                            <span className="text-[#1e3a8a]">+{toNepaliDigits(empRec)}</span>
                            <span className="mx-1 text-slate-300">/</span>
                            <span className="text-emerald-700">-{toNepaliDigits(empSet)}</span>
                            <span className="mx-1 text-slate-300">/</span>
                            <span className="font-bold text-[#dc2626]">
                              {toNepaliDigits(empPendingComplaints)}
                            </span>
                          </td>
                          <td className="px-5 py-3 text-right text-xs text-slate-600 tabular-nums">
                            <div>
                              कार्यदिन: {toNepaliDigits(capacity.workingDaysCount)}
                              {empPendingReviews > 0 && (
                                <span className="ml-1.5 font-semibold text-amber-700">
                                  · {toNepaliDigits(empPendingReviews)} समीक्षा बाँकी
                                </span>
                              )}
                            </div>
                            {(capacity.leaveDays > 0 ||
                              capacity.kaajDays > 0 ||
                              capacity.holidayDays > 0) && (
                              <div className="text-[11px] text-slate-500 mt-0.5">
                                {capacity.leaveDays > 0 && `बिदा: ${toNepaliDigits(capacity.leaveDays)} `}
                                {capacity.kaajDays > 0 && `काज: ${toNepaliDigits(capacity.kaajDays)} `}
                                {capacity.holidayDays > 0 &&
                                  `सा.बिदा: ${toNepaliDigits(capacity.holidayDays)}`}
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

          {/* Stacked Bar Chart (Clickable Bar Drill-Down) */}
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  कर्मचारी अनुसार कार्यबोझ तुलना (सूचीकृत · उजुरी छानविन · अन्य कार्य)
                </h3>
                <p className="text-xs text-slate-500">
                  अवधि: {periodBounds.label} · बारमा क्लिक गरी कर्मचारी विवरण हेर्नुहोस्
                </p>
              </div>
            </div>

            {loading ? (
              <div className="h-72 bg-slate-100 rounded-lg animate-pulse" />
            ) : employeeChartData.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500">
                तुलनात्मक चार्ट प्रदर्शन गर्न मातहत कर्मचारी र कार्य विवरण आवश्यक छ।
              </div>
            ) : (
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={employeeChartData}
                    margin={{ top: 10, right: 16, left: -10, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} />
                    <YAxis tick={{ fontSize: 12, fill: '#475569' }} />
                    <Tooltip
                      formatter={(value: unknown, name: unknown) => [
                        `${value} घण्टा`,
                        name === 'listedHours'
                          ? 'सूचीकृत कार्य'
                          : name === 'complaintHours'
                            ? 'उजुरी छानविन कार्य'
                            : 'अन्य काम',
                      ]}
                      labelFormatter={(_, payload) => {
                        const row = payload?.[0]?.payload;
                        if (!row) return '';
                        return `${row.fullName} · ${toNepaliDigits(row.taskCount)} कार्य`;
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
                          ? 'सूचीकृत कार्य (घण्टा)'
                          : val === 'complaintHours'
                            ? 'उजुरी छानविन कार्य (घण्टा)'
                            : 'अन्य काम (घण्टा)'
                      }
                      wrapperStyle={{ fontSize: '12px' }}
                    />
                    <Bar
                      dataKey="listedHours"
                      stackId="workload"
                      fill="#1e3a8a"
                      maxBarSize={42}
                      className="cursor-pointer"
                      onClick={(data) => {
                        const uid = (data as { uid?: string; payload?: { uid?: string } })?.payload?.uid ?? (data as { uid?: string })?.uid;
                        const emp = subordinates.find((e) => e.uid === uid);
                        if (emp) setDrillState({ kind: 'employee', employee: emp });
                      }}
                    />
                    <Bar
                      dataKey="complaintHours"
                      stackId="workload"
                      fill="#0f766e"
                      maxBarSize={42}
                      className="cursor-pointer"
                      onClick={(data) => {
                        const uid = (data as { uid?: string; payload?: { uid?: string } })?.payload?.uid ?? (data as { uid?: string })?.uid;
                        const emp = subordinates.find((e) => e.uid === uid);
                        if (emp) setDrillState({ kind: 'employee', employee: emp });
                      }}
                    />
                    <Bar
                      dataKey="otherHours"
                      stackId="workload"
                      fill="#dc2626"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={42}
                      className="cursor-pointer"
                      onClick={(data) => {
                        const uid = (data as { uid?: string; payload?: { uid?: string } })?.payload?.uid ?? (data as { uid?: string })?.uid;
                        const emp = subordinates.find((e) => e.uid === uid);
                        if (emp) setDrillState({ kind: 'employee', employee: emp });
                      }}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Daily Complaint & Detailed Work Logs Approval Tables (shown in 'reviews' mode OR 'logs' overview tab) */}
      {(mode === 'reviews' || overviewTab === 'logs') && (
        <div className="space-y-6">
          {/* Daily Complaint Logs Approval Table */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-slate-900">
                दैनिक उजुरी प्राप्त र फर्छ्यौट विवरण ({toNepaliDigits(filteredComplaintLogs.length)})
              </h3>
            </div>

            {loading ? (
              <div className="p-6 space-y-3">
                {[1, 2].map((n) => (
                  <div key={n} className="h-10 bg-slate-100 rounded animate-pulse" />
                ))}
              </div>
            ) : filteredComplaintLogs.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                छनोट गरिएको फिल्टर भित्र कुनै दैनिक उजुरी विवरण फेला परेन।
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                      <th className="py-3 px-4 whitespace-nowrap">कर्मचारी</th>
                      <th className="py-3 px-4 whitespace-nowrap">मिति (वि.सं.)</th>
                      <th className="py-3 px-4">मन्त्रालय / निकाय / प्रदेश</th>
                      <th className="py-3 px-4 whitespace-nowrap text-right">प्राप्त (+)</th>
                      <th className="py-3 px-4 whitespace-nowrap text-right">फर्छ्यौट (-)</th>
                      <th className="py-3 px-4 whitespace-nowrap">स्थिति</th>
                      <th className="py-3 px-4 whitespace-nowrap text-right">समीक्षा</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {filteredComplaintLogs.map((rec) => {
                      const statusMeta = STATUS_META[rec.status];
                      const matchedEmp = subordinates.find((e) => e.uid === rec.userId);
                      return (
                        <tr key={rec.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3 px-4 whitespace-nowrap font-medium text-slate-900">
                            {matchedEmp ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setDrillState({ kind: 'employee', employee: matchedEmp })
                                }
                                className="text-[#1e3a8a] hover:underline font-semibold cursor-pointer"
                              >
                                {rec.employeeName}
                              </button>
                            ) : (
                              rec.employeeName
                            )}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <div className="text-slate-900">{formatBsDisplay(rec.bsDate)}</div>
                            <div className="font-mono-tabular text-[11px] text-slate-400">
                              {rec.bsDate}
                            </div>
                          </td>
                      <td className="py-3 px-4 max-w-md">
                        <div className="font-medium text-slate-900">{rec.jurisdictionName}</div>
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
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className={`text-xs font-semibold ${statusMeta.colorClass}`}>
                          {statusMeta.text}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {rec.status === 'submitted' ? (
                          <div className="inline-flex items-center gap-2">
                            <input
                              type="text"
                              maxLength={200}
                              value={remarksByCmpId[rec.id] ?? ''}
                              onChange={(e) =>
                                setRemarksByCmpId((prev) => ({
                                  ...prev,
                                  [rec.id]: e.target.value,
                                }))
                              }
                              placeholder="टिप्पणी (ऐच्छिक)"
                              aria-label="सुपरीवेक्षक टिप्पणी"
                              className="w-36 px-2.5 py-1 text-xs border border-slate-300 rounded-md focus:outline-none focus:border-[#1e3a8a]"
                            />
                            <button
                              type="button"
                              disabled={approvingCmpId === rec.id}
                              onClick={() => handleApproveSingleComplaint(rec)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              स्वीकृत
                            </button>
                          </div>
                        ) : rec.status === 'reviewed' ? (
                          <span className="text-xs font-medium text-emerald-700">
                            स्वीकृत भयो
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">पेश हुन बाँकी</span>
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

      {/* Detailed Team Logs & Approval Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-slate-900">
            कर्मचारी कार्य सम्पादन विवरण ({toNepaliDigits(filteredLogs.length)})
          </h3>
        </div>

        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-10 bg-slate-100 rounded animate-pulse" />
            ))}
          </div>
        ) : filteredLogs.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            छनोट गरिएको फिल्टर भित्र कुनै कार्य विवरण फेला परेन।
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4 whitespace-nowrap">कर्मचारी</th>
                  <th className="py-3 px-4 whitespace-nowrap">मिति (वि.सं.)</th>
                  <th className="py-3 px-4">कार्य विवरण</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">संख्या</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">समय</th>
                  <th className="py-3 px-4 whitespace-nowrap">स्थिति</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">समीक्षा</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredLogs.map((log) => {
                  const statusMeta = STATUS_META[log.status];
                  const tType = getEffectiveTaskType(log);
                  const matchedEmp = subordinates.find((e) => e.uid === log.userId);
                  return (
                    <tr key={log.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 whitespace-nowrap font-medium text-slate-900">
                        {matchedEmp ? (
                          <button
                            type="button"
                            onClick={() =>
                              setDrillState({ kind: 'employee', employee: matchedEmp })
                            }
                            className="text-[#1e3a8a] hover:underline font-semibold cursor-pointer"
                          >
                            {log.employeeName}
                          </button>
                        ) : (
                          log.employeeName
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="text-slate-900">{formatBsDisplay(log.bsDate)}</div>
                        <div className="font-mono-tabular text-[11px] text-slate-400">
                          {log.bsDate}
                        </div>
                      </td>
                      <td className="py-3 px-4 max-w-md">
                        <div className="font-medium text-slate-900">{log.taskTitle}</div>
                        <div className="mt-0.5 text-xs text-slate-500 flex items-center gap-1.5 flex-wrap">
                          <span>
                            {tType === 'listed'
                              ? 'सूचीकृत कार्य'
                              : tType === 'complaint'
                                ? 'उजुरी छानविन कार्य'
                                : 'अन्य काम'}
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
                        {log.status === 'submitted' ? (
                          <div className="inline-flex items-center gap-2">
                            <input
                              type="text"
                              maxLength={200}
                              value={remarksByLogId[log.id] ?? ''}
                              onChange={(e) =>
                                setRemarksByLogId((prev) => ({
                                  ...prev,
                                  [log.id]: e.target.value,
                                }))
                              }
                              placeholder="टिप्पणी (ऐच्छिक)"
                              aria-label="सुपरीवेक्षक टिप्पणी"
                              className="w-36 px-2.5 py-1 text-xs border border-slate-300 rounded-md focus:outline-none focus:border-[#1e3a8a]"
                            />
                            <button
                              type="button"
                              disabled={approvingId === log.id}
                              onClick={() => handleApproveSingle(log)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              स्वीकृत (Approve)
                            </button>
                          </div>
                        ) : log.status === 'reviewed' ? (
                          <span className="text-xs font-medium text-emerald-700">
                            स्वीकृत भयो
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">पेश हुन बाँकी</span>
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
          drillState?.kind === 'employee'
            ? `${drillState.employee.department} · ${drillState.employee.designation}`
            : drillState?.kind === 'jurisdiction'
              ? `${drillState.row.jurisdiction.jurisdictionType} · उजुरी छानविन विवरण`
              : undefined
        }
        title={
          drillState?.kind === 'employee'
            ? drillState.employee.name
            : drillState?.kind === 'jurisdiction'
              ? drillState.row.jurisdiction.jurisdictionName
              : ''
        }
        subtitle={
          drillState?.kind === 'employee'
            ? 'दैनिक · साप्ताहिक · मासिक · त्रैमासिक कार्यबोझ तथा स्वीकृति'
            : drillState?.kind === 'jurisdiction'
              ? `अवधि: ${periodBounds.label}`
              : undefined
        }
      >
        {drillState?.kind === 'employee' && (
          <EmployeeDrillDownContent
            employee={drillState.employee}
            workLogs={teamLogs}
            attendanceLogs={teamAttendanceLogs}
            jurisdictions={teamJurisdictions}
            complaintLogs={teamComplaintLogs}
            initialScope={
              dateScope === 'custom_month'
                ? 'month'
                : (dateScope as DrillPeriodScope)
            }
            initialAnchorDate={
              dateScope === 'custom_month'
                ? `${customYear}-${pad2(customMonth)}-01`
                : anchorBsDate
            }
            initialFiscalYear={fiscalYear}
            initialQuarter={quarter}
            initialTrimester={trimester}
            canApprove={true}
            supervisorUid={supervisor.uid}
            onActionFeedback={(msg) => setFeedback(msg)}
          />
        )}
        {drillState?.kind === 'jurisdiction' && (
          <JurisdictionDrillDownContent
            row={drillState.row}
            workLogs={teamLogs}
            complaintLogs={teamComplaintLogs}
            startBs={periodBounds.startBs}
            endBs={periodBounds.endBs}
            periodLabel={periodBounds.label}
          />
        )}
      </DrillDownDrawer>
    </div>
  );
};
