import React, { useEffect, useMemo, useState } from 'react';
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
  ArrowRightLeft,
  Building2,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  ClipboardList,
  Clock3,
  FileSpreadsheet,
  Gauge,
  Printer,
  Scale,
  Search,
  ShieldCheck,
  TrendingUp,
  UserCog,
  Users,
} from 'lucide-react';
import {
  adminAssignBranchHead,
  adminUpdateUserBranchAndRole,
} from '../services/firestoreService';
import {
  AttendanceLog,
  ComplaintDailyLog,
  ComplaintJurisdiction,
  NVC_DEPARTMENTS,
  SCHEMA_LIMITS,
  StandardBranchTask,
  UserProfile,
  UserRole,
  WorkLog,
  getEffectiveTaskType,
} from '../types';
import {
  computeComplaintMonthlyTrend,
  computeJurisdictionPeriodBreakdown,
  resolveTrendYearMonths,
} from '../utils/complaintAnalytics';
import {
  BranchCsvRow,
  exportBranchSummaryCsv,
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

interface AdminDashboardProps {
  users: UserProfile[];
  logs: WorkLog[];
  attendanceLogs: AttendanceLog[];
  jurisdictions: ComplaintJurisdiction[];
  complaintLogs: ComplaintDailyLog[];
  standardTasks: StandardBranchTask[];
  branchSupervisorIds: Record<string, string>;
  loading: boolean;
  adminUid: string;
  /** App.tsx बाट आउने active BS year-month filter (e.g. "२०८२-०३") */
  filterMonth?: string;
  /** filter बदल्दा App.tsx को state update गर्छ → Firestore re-query */
  onFilterMonthChange?: (ym: string) => void;
}

interface WorkloadRow {
  user: UserProfile;
  taskCount: number;
  totalMinutes: number;
  complaintMinutes: number;
  pendingCount: number;
  reviewedCount: number;
  teamSize: number;
  complaintsPending: number;
  complaintsReceived: number;
  complaintsSettled: number;
  capacity: CapacitySummary;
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
type AdminTab = 'analytics' | 'governance' | 'templates';
type AdminAnalyticsTab = 'summary' | 'workload' | 'complaints';

type AdminDrillState =
  | { kind: 'branch'; department: string }
  | { kind: 'employee'; employee: UserProfile; fromBranch?: string }
  | { kind: 'jurisdiction'; row: JurisdictionPeriodRow }
  | null;

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  users,
  logs,
  attendanceLogs,
  jurisdictions,
  complaintLogs,
  standardTasks,
  branchSupervisorIds,
  loading,
  adminUid,
  filterMonth,
  onFilterMonthChange,
}) => {
  const todayBs = useMemo(() => getTodayBs(), []);
  const [adminTab, setAdminTab] = useState<AdminTab>('analytics');
  const [analyticsTab, setAnalyticsTab] = useState<AdminAnalyticsTab>('summary');
  const [workloadSearch, setWorkloadSearch] = useState('');
  const [dateScope, setDateScope] = useState<DateScope>('month');
  const [anchorBsDate, setAnchorBsDate] = useState(todayBs);
  const [customYear, setCustomYear] = useState(Number(todayBs.slice(0, 4)));
  const [customMonth, setCustomMonth] = useState(Number(todayBs.slice(5, 7)));
  const [fiscalYear, setFiscalYear] = useState<number>(() => getBsFiscalYearForDate(todayBs));
  const [trimester, setTrimester] = useState<FiscalTrimester>('t1');
  const [quarter, setQuarter] = useState<FiscalQuarter>('q1');
  const [selectedSupervisorId, setSelectedSupervisorId] = useState('all');
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('all');
  const [showReportModal, setShowReportModal] = useState(false);
  const [showCsvMenu, setShowCsvMenu] = useState(false);
  const [drillState, setDrillState] = useState<AdminDrillState>(null);

  // filterMonth prop बाट customYear/customMonth sync
  useEffect(() => {
    if (!filterMonth) return;
    const parts = filterMonth.split('-');
    if (parts.length === 2) {
      const yr = Number(parts[0]);
      const mo = Number(parts[1]);
      if (!Number.isNaN(yr) && !Number.isNaN(mo)) {
        setCustomYear(yr);
        setCustomMonth(mo);
        setDateScope('custom_month');
      }
    }
  }, [filterMonth]);

  // Governance state: branch head assignments & user transfer/role editing
  const [branchCandidateByDept, setBranchCandidateByDept] = useState<Record<string, string>>({});
  const [assigningDept, setAssigningDept] = useState<string | null>(null);
  const [govSearch, setGovSearch] = useState('');
  const [govDeptFilter, setGovDeptFilter] = useState('all');
  const [govRoleFilter, setGovRoleFilter] = useState<'all' | UserRole>('all');
  const [editingUserUid, setEditingUserUid] = useState<string | null>(null);
  const [editDept, setEditDept] = useState<string>(NVC_DEPARTMENTS[0]);
  const [editRole, setEditRole] = useState<UserRole>('employee');
  const [editDesignation, setEditDesignation] = useState('');
  const [editAssignHead, setEditAssignHead] = useState(false);
  const [savingUserEdit, setSavingUserEdit] = useState(false);
  const [govFeedback, setGovFeedback] = useState<string | null>(null);
  const [govError, setGovError] = useState<string | null>(null);

  const organizationUsers = useMemo(
    () => users.filter((user) => user.uid !== adminUid),
    [users, adminUid]
  );
  const employees = useMemo(
    () => organizationUsers.filter((user) => user.role === 'employee'),
    [organizationUsers]
  );
  const supervisors = useMemo(
    () => organizationUsers.filter((user) => user.role === 'supervisor'),
    [organizationUsers]
  );
  const employeesForSupervisor = useMemo(
    () =>
      selectedSupervisorId === 'all'
        ? employees
        : employees.filter((employee) => employee.supervisorId === selectedSupervisorId),
    [employees, selectedSupervisorId]
  );
  const years = useMemo(
    () => Array.from({ length: BS_MAX_YEAR - BS_MIN_YEAR + 1 }, (_, index) => BS_MIN_YEAR + index),
    []
  );
  const availableFiscalYears = useMemo(() => getAvailableFiscalStartYears(), []);

  useEffect(() => {
    if (
      selectedEmployeeId !== 'all' &&
      !employeesForSupervisor.some((employee) => employee.uid === selectedEmployeeId)
    ) {
      setSelectedEmployeeId('all');
    }
  }, [employeesForSupervisor, selectedEmployeeId]);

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

  const scopedLogs = useMemo(() => {
    return logs.filter((log) => {
      if (periodBounds.startBs && log.bsDate < periodBounds.startBs) return false;
      if (periodBounds.endBs && log.bsDate > periodBounds.endBs) return false;
      if (selectedSupervisorId !== 'all' && log.supervisorId !== selectedSupervisorId) {
        return false;
      }
      if (selectedEmployeeId !== 'all' && log.userId !== selectedEmployeeId) return false;
      return true;
    });
  }, [logs, periodBounds, selectedSupervisorId, selectedEmployeeId]);

  const scopedComplaintLogs = useMemo(() => {
    return complaintLogs.filter((rec) => {
      if (periodBounds.startBs && rec.bsDate < periodBounds.startBs) return false;
      if (periodBounds.endBs && rec.bsDate > periodBounds.endBs) return false;
      if (selectedSupervisorId !== 'all' && rec.supervisorId !== selectedSupervisorId) {
        return false;
      }
      if (selectedEmployeeId !== 'all' && rec.userId !== selectedEmployeeId) return false;
      return true;
    });
  }, [complaintLogs, periodBounds, selectedSupervisorId, selectedEmployeeId]);

  const scopedAttendanceLogs = useMemo(() => {
    return attendanceLogs.filter((rec) => {
      if (periodBounds.startBs && rec.bsDate < periodBounds.startBs) return false;
      if (periodBounds.endBs && rec.bsDate > periodBounds.endBs) return false;
      if (selectedSupervisorId !== 'all' && rec.supervisorId !== selectedSupervisorId) {
        return false;
      }
      if (selectedEmployeeId !== 'all' && rec.userId !== selectedEmployeeId) return false;
      return true;
    });
  }, [attendanceLogs, periodBounds, selectedSupervisorId, selectedEmployeeId]);

  const scopedJurisdictions = useMemo(() => {
    return jurisdictions.filter((jur) => {
      if (selectedSupervisorId !== 'all' && jur.supervisorId !== selectedSupervisorId) {
        return false;
      }
      if (selectedEmployeeId !== 'all' && jur.userId !== selectedEmployeeId) return false;
      return true;
    });
  }, [jurisdictions, selectedSupervisorId, selectedEmployeeId]);

  const visibleUsers = useMemo(() => {
    if (selectedEmployeeId !== 'all') {
      const employee = employees.find((user) => user.uid === selectedEmployeeId);
      const assignedSupervisor = supervisors.find(
        (user) => user.uid === employee?.supervisorId
      );
      return [assignedSupervisor, employee].filter(
        (user): user is UserProfile => Boolean(user)
      );
    }
    if (selectedSupervisorId !== 'all') {
      const supervisor = supervisors.find((user) => user.uid === selectedSupervisorId);
      return [
        supervisor,
        ...employeesForSupervisor,
      ].filter((user): user is UserProfile => Boolean(user));
    }
    return organizationUsers;
  }, [
    selectedEmployeeId,
    selectedSupervisorId,
    employees,
    employeesForSupervisor,
    supervisors,
    organizationUsers,
  ]);

  const workloadRows = useMemo<WorkloadRow[]>(() => {
    return visibleUsers
      .map((user) => {
        const userLogs =
          user.role === 'supervisor'
            ? scopedLogs.filter((log) => log.supervisorId === user.uid)
            : scopedLogs.filter((log) => log.userId === user.uid);
        const userPeriodComplaints =
          user.role === 'supervisor'
            ? scopedComplaintLogs.filter((c) => c.supervisorId === user.uid)
            : scopedComplaintLogs.filter((c) => c.userId === user.uid);
        const userAllComplaints =
          user.role === 'supervisor'
            ? complaintLogs.filter((c) => c.supervisorId === user.uid)
            : complaintLogs.filter((c) => c.userId === user.uid);
        const userJurisdictions =
          user.role === 'supervisor'
            ? jurisdictions.filter((j) => j.supervisorId === user.uid)
            : jurisdictions.filter((j) => j.userId === user.uid);

        let capacity: CapacitySummary;
        if (user.role === 'supervisor') {
          const teamMembers = employees.filter((e) => e.supervisorId === user.uid);
          if (teamMembers.length === 0) {
            capacity = computeWorkloadCapacity({
              logs: userLogs,
              attendanceLogs: scopedAttendanceLogs.filter((a) => a.supervisorId === user.uid),
              startBs: periodBounds.startBs,
              endBs: periodBounds.endBs,
              clampEndToToday: true,
            });
          } else {
            let actualMinutes = 0;
            let expectedMinutes = 0;
            let workingDaysCount = 0;
            let leaveDays = 0;
            let kaajDays = 0;
            let holidayDays = 0;

            for (const member of teamMembers) {
              const mCap = computeWorkloadCapacity({
                logs: scopedLogs.filter((l) => l.userId === member.uid),
                attendanceLogs: scopedAttendanceLogs.filter((a) => a.userId === member.uid),
                startBs: periodBounds.startBs,
                endBs: periodBounds.endBs,
                clampEndToToday: true,
              });
              actualMinutes += mCap.actualMinutes;
              expectedMinutes += mCap.expectedMinutes;
              workingDaysCount += mCap.workingDaysCount;
              leaveDays += mCap.leaveDays;
              kaajDays += mCap.kaajDays;
              holidayDays += mCap.holidayDays;
            }
            const utilizationPct =
              expectedMinutes > 0
                ? Math.round((actualMinutes / expectedMinutes) * 100)
                : actualMinutes > 0
                  ? 100
                  : 0;
            capacity = {
              actualMinutes,
              expectedMinutes,
              workingDaysCount,
              leaveDays,
              kaajDays,
              holidayDays,
              utilizationPct,
              ...classifyCapacityLevel(utilizationPct, expectedMinutes, actualMinutes),
            };
          }
        } else {
          capacity = computeWorkloadCapacity({
            logs: userLogs,
            attendanceLogs: scopedAttendanceLogs.filter((a) => a.userId === user.uid),
            startBs: periodBounds.startBs,
            endBs: periodBounds.endBs,
            clampEndToToday: true,
          });
        }

        const initialBalance = userJurisdictions.reduce(
          (s, j) => s + j.initialPendingCount,
          0
        );
        const allRec = userAllComplaints.reduce((s, c) => s + c.receivedCount, 0);
        const allSet = userAllComplaints.reduce((s, c) => s + c.settledCount, 0);

        return {
          user,
          taskCount: userLogs.length,
          totalMinutes: userLogs.reduce((sum, log) => sum + log.timeSpentMinutes, 0),
          complaintMinutes: userLogs
            .filter((log) => getEffectiveTaskType(log) === 'complaint')
            .reduce((sum, log) => sum + log.timeSpentMinutes, 0),
          pendingCount:
            userLogs.filter((log) => log.status === 'submitted').length +
            userPeriodComplaints.filter((c) => c.status === 'submitted').length,
          reviewedCount:
            userLogs.filter((log) => log.status === 'reviewed').length +
            userPeriodComplaints.filter((c) => c.status === 'reviewed').length,
          teamSize:
            user.role === 'supervisor'
              ? employees.filter((employee) => employee.supervisorId === user.uid).length
              : 0,
          complaintsPending: initialBalance + allRec - allSet,
          complaintsReceived: userPeriodComplaints.reduce(
            (s, c) => s + c.receivedCount,
            0
          ),
          complaintsSettled: userPeriodComplaints.reduce(
            (s, c) => s + c.settledCount,
            0
          ),
          capacity,
        };
      })
      .sort((a, b) => b.totalMinutes - a.totalMinutes || a.user.name.localeCompare(b.user.name));
  }, [
    visibleUsers,
    scopedLogs,
    scopedAttendanceLogs,
    scopedComplaintLogs,
    complaintLogs,
    jurisdictions,
    employees,
    periodBounds,
  ]);

  const overloadedEmployeesCount = useMemo(
    () =>
      workloadRows.filter(
        (r) => r.user.role === 'employee' && r.capacity.level === 'overloaded'
      ).length,
    [workloadRows]
  );

  const filteredGovUsers = useMemo(() => {
    const q = govSearch.trim().toLowerCase();
    return organizationUsers.filter((u) => {
      if (govDeptFilter !== 'all' && u.department !== govDeptFilter) return false;
      if (govRoleFilter !== 'all' && u.role !== govRoleFilter) return false;
      if (
        q &&
        !u.name.toLowerCase().includes(q) &&
        !u.designation.toLowerCase().includes(q) &&
        !u.department.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [organizationUsers, govSearch, govDeptFilter, govRoleFilter]);

  const userByUid = useMemo(() => {
    const map = new Map<string, UserProfile>();
    for (const u of organizationUsers) {
      map.set(u.uid, u);
    }
    return map;
  }, [organizationUsers]);

  const handleAssignBranchHead = async (department: string) => {
    const chosenUid =
      branchCandidateByDept[department] ?? branchSupervisorIds[department] ?? '';
    const candidate = userByUid.get(chosenUid);
    if (!candidate) {
      setGovError('कृपया शाखा प्रमुखका लागि मान्य कर्मचारी वा सुपरीवेक्षक छान्नुहोस्।');
      return;
    }

    setGovError(null);
    setGovFeedback(null);
    setAssigningDept(department);
    try {
      await adminAssignBranchHead({
        department,
        supervisorUser: candidate,
        branchSupervisorIds,
        allUsers: users,
        workLogs: logs,
        jurisdictions,
        complaintLogs,
        attendanceLogs,
      });
      setGovFeedback(
        `"${department}" को शाखा प्रमुखमा ${candidate.name} लाई सफलतापूर्वक तोकियो।`
      );
    } catch (err) {
      setGovError(
        err instanceof Error ? err.message : 'शाखा प्रमुख तोक्न समस्या देखियो।'
      );
    } finally {
      setAssigningDept(null);
    }
  };

  const startEditUser = (u: UserProfile) => {
    setEditingUserUid(u.uid);
    setEditDept(
      (NVC_DEPARTMENTS as readonly string[]).includes(u.department)
        ? u.department
        : NVC_DEPARTMENTS[0]
    );
    setEditRole(u.role);
    setEditDesignation(u.designation);
    setEditAssignHead(branchSupervisorIds[u.department] === u.uid);
    setGovError(null);
    setGovFeedback(null);
  };

  const handleSaveUserEdit = async (targetUser: UserProfile) => {
    setGovError(null);
    setGovFeedback(null);
    if (!editDesignation.trim()) {
      setGovError('कर्मचारीको पद खाली हुनुहुँदैन।');
      return;
    }
    setSavingUserEdit(true);
    try {
      await adminUpdateUserBranchAndRole({
        targetUser,
        newDepartment: editDept,
        newRole: editRole,
        newDesignation: editDesignation,
        assignAsBranchHead: editRole === 'supervisor' ? editAssignHead : false,
        branchSupervisorIds,
        allUsers: users,
        workLogs: logs,
        jurisdictions,
        complaintLogs,
        attendanceLogs,
      });
      setEditingUserUid(null);
      setGovFeedback(
        `${targetUser.name} को शाखा/भूमिका विवरण सफलतापूर्वक अद्यावधिक गरियो।`
      );
    } catch (err) {
      setGovError(
        err instanceof Error ? err.message : 'कर्मचारी सरुवा/भूमिका अद्यावधिक गर्न सकिएन।'
      );
    } finally {
      setSavingUserEdit(false);
    }
  };

  const statItems: StatCardItem[] = useMemo(() => {
    const totalMinutes = scopedLogs.reduce((sum, log) => sum + log.timeSpentMinutes, 0);
    const pendingCount =
      scopedLogs.filter((log) => log.status === 'submitted').length +
      scopedComplaintLogs.filter((c) => c.status === 'submitted').length;
    return [
      {
        label: 'कर्मचारी',
        value: `${toNepaliDigits(visibleUsers.filter((user) => user.role === 'employee').length)} जना`,
        detail: 'छनोटमा रहेका कर्मचारी',
        emphasis: 'navy',
        onClick: () => setAnalyticsTab('workload'),
        actionHint: 'सूची हेर्नुहोस्',
      },
      {
        label: 'सुपरीवेक्षक / शाखा',
        value: `${toNepaliDigits(NVC_DEPARTMENTS.length)} शाखा`,
        detail: `${toNepaliDigits(visibleUsers.filter((user) => user.role === 'supervisor').length)} सुपरीवेक्षक`,
        emphasis: 'default',
        onClick: () => setAnalyticsTab('summary'),
        actionHint: 'शाखा सारांश',
      },
      {
        label: 'छनोट अवधिको कार्यभार',
        value: `${toNepaliDigits((totalMinutes / 60).toFixed(1))} घण्टा`,
        detail: `${toNepaliDigits(scopedLogs.length)} अभिलेख · ${formatDurationNepali(totalMinutes)}`,
        emphasis: 'crimson',
        onClick: () => setAnalyticsTab('workload'),
        actionHint: 'क्षमता विवरण',
      },
      {
        label: 'समीक्षा र उजुरी स्थिति',
        value: `${toNepaliDigits(pendingCount)} बाँकी`,
        detail: 'सुपरीवेक्षकबाट समीक्षा हुन बाँकी',
        emphasis: pendingCount ? 'amber' : 'emerald',
        onClick: () => setAnalyticsTab('complaints'),
        actionHint: 'उजुरी विश्लेषण',
      },
    ];
  }, [visibleUsers, scopedLogs, scopedComplaintLogs]);

  const allMatchingComplaintLogs = useMemo(
    () =>
      complaintLogs.filter((c) => {
        if (selectedSupervisorId !== 'all' && c.supervisorId !== selectedSupervisorId) {
          return false;
        }
        if (selectedEmployeeId !== 'all' && c.userId !== selectedEmployeeId) return false;
        return true;
      }),
    [complaintLogs, selectedSupervisorId, selectedEmployeeId]
  );

  const complaintSummary = useMemo(() => {
    const initialSum = scopedJurisdictions.reduce(
      (s, j) => s + j.initialPendingCount,
      0
    );
    const allRec = allMatchingComplaintLogs.reduce((s, c) => s + c.receivedCount, 0);
    const allSet = allMatchingComplaintLogs.reduce((s, c) => s + c.settledCount, 0);
    const currentPending = initialSum + allRec - allSet;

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
    };
  }, [
    scopedJurisdictions,
    allMatchingComplaintLogs,
    scopedComplaintLogs,
    scopedLogs,
  ]);

  const jurisdictionPeriodRows = useMemo(
    () =>
      computeJurisdictionPeriodBreakdown(
        scopedJurisdictions,
        allMatchingComplaintLogs,
        periodBounds.startBs,
        periodBounds.endBs
      ),
    [
      scopedJurisdictions,
      allMatchingComplaintLogs,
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
      scopedJurisdictions,
      allMatchingComplaintLogs,
      months
    );
  }, [scopedJurisdictions, allMatchingComplaintLogs, periodBounds]);

  const complaintStatItems: StatCardItem[] = useMemo(
    () => [
      {
        label: 'तोकिएका मन्त्रालय / निकाय / प्रदेश',
        value: `${toNepaliDigits(scopedJurisdictions.length)} निकाय`,
        detail: 'छनोट क्षेत्र भित्रको जिम्मेवारी',
        emphasis: 'navy',
      },
      {
        label: 'अवधिमा प्राप्त उजुरी (+)',
        value: `+${toNepaliDigits(complaintSummary.periodReceived)}`,
        detail: 'नयाँ दर्ता / प्राप्त उजुरी',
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
        label: 'हालको कुल बाँकी उजुरी मौज्दात',
        value: `${toNepaliDigits(complaintSummary.currentPending)} उजुरी`,
        detail: 'सुरु मौज्दात + कुल प्राप्त − कुल फर्छ्यौट',
        emphasis: complaintSummary.currentPending > 0 ? 'crimson' : 'emerald',
      },
    ],
    [scopedJurisdictions.length, complaintSummary]
  );

  const stageWorkloadData = useMemo(() => {
    const map = new Map<string, { stage: string; minutes: number; quantity: number }>();
    for (const log of scopedLogs) {
      if (getEffectiveTaskType(log) !== 'complaint') continue;
      const stage = log.complaintStage || log.taskTitle;
      const prev = map.get(stage) ?? { stage, minutes: 0, quantity: 0 };
      prev.minutes += log.timeSpentMinutes;
      prev.quantity += log.quantity;
      map.set(stage, prev);
    }
    return Array.from(map.values())
      .map((item) => ({
        ...item,
        hours: Number((item.minutes / 60).toFixed(1)),
      }))
      .sort((a, b) => b.minutes - a.minutes);
  }, [scopedLogs]);

  const chartData = useMemo(
    () =>
      workloadRows
        .filter((row) => row.totalMinutes > 0)
        .slice(0, 10)
        .map((row) => ({
          uid: row.user.uid,
          name: row.user.name,
          hours: Number((row.totalMinutes / 60).toFixed(1)),
          complaintHours: Number((row.complaintMinutes / 60).toFixed(1)),
          regularHours: Number(((row.totalMinutes - row.complaintMinutes) / 60).toFixed(1)),
          role: row.user.role === 'supervisor' ? 'सुपरीवेक्षक टोली' : 'कर्मचारी',
        })),
    [workloadRows]
  );

  const branchSummaryRows = useMemo<BranchCsvRow[]>(() => {
    return NVC_DEPARTMENTS.map((dept) => {
      const deptUsers = organizationUsers.filter((u) => u.department === dept);
      const deptUserIds = new Set(deptUsers.map((u) => u.uid));
      const headUid = branchSupervisorIds[dept] || '';
      const headUser = userByUid.get(headUid);

      const branchLogs = logs.filter((l) => {
        if (!deptUserIds.has(l.userId)) return false;
        if (periodBounds.startBs && l.bsDate < periodBounds.startBs) return false;
        if (periodBounds.endBs && l.bsDate > periodBounds.endBs) return false;
        return true;
      });
      const branchEmpRows = workloadRows.filter(
        (r) => r.user.role === 'employee' && r.user.department === dept
      );
      const totalMinutes = branchLogs.reduce((s, l) => s + l.timeSpentMinutes, 0);
      const expectedMinutes = branchEmpRows.reduce(
        (s, r) => s + r.capacity.expectedMinutes,
        0
      );
      const utilizationPct =
        expectedMinutes > 0
          ? Math.round((totalMinutes / expectedMinutes) * 100)
          : totalMinutes > 0
            ? 100
            : 0;

      const deptJurs = jurisdictions.filter((j) => deptUserIds.has(j.userId));
      const deptCmpLogs = complaintLogs.filter((c) => deptUserIds.has(c.userId));
      const breakdown = computeJurisdictionPeriodBreakdown(
        deptJurs,
        deptCmpLogs,
        periodBounds.startBs,
        periodBounds.endBs
      );
      const opening = breakdown.reduce((s, b) => s + b.opening, 0);
      const receivedComplaints = breakdown.reduce((s, b) => s + b.received, 0);
      const settledComplaints = breakdown.reduce((s, b) => s + b.settled, 0);
      const pendingComplaints = breakdown.reduce((s, b) => s + b.closing, 0);
      const pool = opening + receivedComplaints;
      const settlementRatePct =
        pool > 0
          ? Math.round((settledComplaints / pool) * 100)
          : settledComplaints > 0
            ? 100
            : 0;

      return {
        department: dept,
        branchHeadName: headUser?.name || 'तोकिएको छैन',
        staffCount: deptUsers.length,
        taskCount: branchLogs.length,
        totalMinutes,
        expectedMinutes,
        utilizationPct,
        receivedComplaints,
        settledComplaints,
        pendingComplaints,
        settlementRatePct,
      };
    });
  }, [
    organizationUsers,
    branchSupervisorIds,
    userByUid,
    logs,
    periodBounds.startBs,
    periodBounds.endBs,
    workloadRows,
    jurisdictions,
    complaintLogs,
  ]);

  const filteredWorkloadRows = useMemo(() => {
    const q = workloadSearch.trim().toLowerCase();
    if (!q) return workloadRows;
    return workloadRows.filter(
      (r) =>
        r.user.name.toLowerCase().includes(q) ||
        r.user.designation.toLowerCase().includes(q) ||
        r.user.department.toLowerCase().includes(q)
    );
  }, [workloadRows, workloadSearch]);

  const periodLabel = periodBounds.label;

  const aggregateOrganizationCapacity = useMemo<CapacitySummary>(() => {
    const empRows = workloadRows.filter((r) => r.user.role === 'employee');
    if (empRows.length === 0) {
      return computeWorkloadCapacity({
        logs: scopedLogs,
        attendanceLogs: scopedAttendanceLogs,
        startBs: periodBounds.startBs,
        endBs: periodBounds.endBs,
        clampEndToToday: true,
      });
    }
    const actualMinutes = empRows.reduce((s, r) => s + r.capacity.actualMinutes, 0);
    const expectedMinutes = empRows.reduce((s, r) => s + r.capacity.expectedMinutes, 0);
    const workingDaysCount = empRows.reduce((s, r) => s + r.capacity.workingDaysCount, 0);
    const leaveDays = empRows.reduce((s, r) => s + r.capacity.leaveDays, 0);
    const kaajDays = empRows.reduce((s, r) => s + r.capacity.kaajDays, 0);
    const holidayDays = empRows.reduce((s, r) => s + r.capacity.holidayDays, 0);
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
  }, [workloadRows, scopedLogs, scopedAttendanceLogs, periodBounds.startBs, periodBounds.endBs]);

  const officialReportData = useMemo<OfficialReportData>(() => {
    const selectedEmp =
      selectedEmployeeId === 'all'
        ? null
        : employees.find((e) => e.uid === selectedEmployeeId) ?? null;
    const selectedSup =
      selectedSupervisorId === 'all'
        ? null
        : supervisors.find((s) => s.uid === selectedSupervisorId) ?? null;

    const subjectName = selectedEmp
      ? selectedEmp.name
      : selectedSup
        ? `${selectedSup.department} (सुपरीवेक्षक: ${selectedSup.name})`
        : 'राष्ट्रिय सतर्कता केन्द्र (केन्द्रीय सारांश)';
    const subjectDesignation = selectedEmp
      ? selectedEmp.designation
      : selectedSup
        ? selectedSup.designation
        : 'सबै शाखा र जनशक्ति';
    const subjectDepartment = selectedEmp
      ? selectedEmp.department
      : selectedSup
        ? selectedSup.department
        : 'केन्द्रीय कार्यालय';

    return {
      reportTitle: selectedEmp
        ? 'कर्मचारी कार्यबोझ तथा उजुरी प्रगति प्रतिवेदन'
        : selectedSup
          ? 'शाखास्तरीय कार्यबोझ तथा उजुरी प्रगति प्रतिवेदन'
          : 'केन्द्रीय कार्यबोझ तथा उजुरी फर्छ्यौट प्रतिवेदन',
      periodLabel,
      subjectName,
      subjectDesignation,
      subjectDepartment,
      submittedByName: selectedEmp
        ? selectedEmp.name
        : selectedSup
          ? selectedSup.name
          : 'प्रशासन / अनुगमन शाखा',
      submittedByDesignation: selectedEmp
        ? selectedEmp.designation
        : selectedSup
          ? selectedSup.designation
          : 'केन्द्रीय प्रणाली प्रतिवेदन',
      certifiedByName: selectedEmp
        ? supervisors.find((s) => s.uid === selectedEmp.supervisorId)?.name ||
          'शाखा प्रमुख / सुपरीवेक्षक'
        : 'केन्द्रीय प्रशासक / सचिवज्यू',
      certifiedByDesignation: selectedEmp ? 'शाखा प्रमुख' : 'राष्ट्रिय सतर्कता केन्द्र',
      logs: scopedLogs,
      capacity: aggregateOrganizationCapacity,
      jurisdictionRows: jurisdictionPeriodRows,
      workloadSummaryRows: workloadRows.map((r) => ({
        name: r.user.name,
        designation: r.user.designation,
        department: r.user.department,
        taskCount: r.taskCount,
        totalMinutes: r.totalMinutes,
        utilizationPct: r.capacity.utilizationPct,
        capacityLabel: r.capacity.label,
        complaintsPending: r.complaintsPending,
      })),
    };
  }, [
    selectedEmployeeId,
    selectedSupervisorId,
    employees,
    supervisors,
    periodLabel,
    scopedLogs,
    aggregateOrganizationCapacity,
    jurisdictionPeriodRows,
    workloadRows,
  ]);

  const handleExportWorkloadCsv = () => {
    exportWorkloadSummaryCsv(
      `nvc_workload_summary_${todayBs}`,
      periodLabel,
      workloadRows.map((r) => ({
        name: r.user.name,
        designation: r.user.designation,
        department: r.user.department,
        roleLabel: r.user.role === 'supervisor' ? 'सुपरीवेक्षक' : 'कर्मचारी',
        taskCount: r.taskCount,
        actualMinutes: r.totalMinutes,
        capacity: r.capacity,
        complaintsReceived: r.complaintsReceived,
        complaintsSettled: r.complaintsSettled,
        complaintsPending: r.complaintsPending,
        pendingApprovalCount: r.pendingCount,
      }))
    );
    setShowCsvMenu(false);
  };

  const handleExportBranchSummaryCsv = () => {
    exportBranchSummaryCsv(
      `nvc_branch_summary_${todayBs}`,
      periodLabel,
      branchSummaryRows
    );
    setShowCsvMenu(false);
  };

  const handleExportJurisdictionCsv = () => {
    exportJurisdictionSummaryCsv(
      `nvc_jurisdiction_complaints_${todayBs}`,
      periodLabel,
      jurisdictionPeriodRows
    );
    setShowCsvMenu(false);
  };

  const handleExportDetailedLogsCsv = () => {
    exportDetailedWorkLogsCsv(`nvc_detailed_worklogs_${todayBs}`, scopedLogs);
    setShowCsvMenu(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">केन्द्रीय प्रशासक ड्यासबोर्ड</h2>
          <p className="mt-1 text-sm text-slate-600">
            समग्र कार्यबोझ क्षमता, उजुरी छानविन प्रगति, कर्मचारी शाखा सरुवा/भूमिका र नमूना कार्य टेम्प्लेट व्यवस्थापन।
          </p>
        </div>

        <div className="inline-flex flex-wrap p-1 bg-slate-100 border border-slate-200 rounded-xl gap-1">
          <button
            type="button"
            onClick={() => setAdminTab('analytics')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
              adminTab === 'analytics'
                ? 'bg-[#1e3a8a] text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Gauge className="w-3.5 h-3.5" />
            <span>समग्र विश्लेषण</span>
          </button>
          <button
            type="button"
            onClick={() => setAdminTab('governance')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
              adminTab === 'governance'
                ? 'bg-[#1e3a8a] text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ArrowRightLeft className="w-3.5 h-3.5" />
            <span>कर्मचारी सरुवा र शाखा प्रमुख</span>
          </button>
          <button
            type="button"
            onClick={() => setAdminTab('templates')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
              adminTab === 'templates'
                ? 'bg-[#1e3a8a] text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ClipboardList className="w-3.5 h-3.5" />
            <span>नमूना कार्य टेम्प्लेट</span>
          </button>
        </div>
      </div>

      {adminTab === 'templates' ? (
        <StandardTasksManager
          actorUid={adminUid}
          actorName="प्रशासक (Admin)"
          actorRole="admin"
          standardTasks={standardTasks}
          loading={loading}
        />
      ) : adminTab === 'governance' ? (
        <div className="space-y-6">
          {govError && (
            <div
              role="alert"
              className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-[#dc2626]"
            >
              {govError}
            </div>
          )}
          {govFeedback && (
            <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{govFeedback}</span>
            </div>
          )}

          {/* Section A: Branch Head Management (NVC Departments) */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="p-5 border-b border-slate-200 flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#1e3a8a]" />
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  शाखा प्रमुख (Branch Supervisor) व्यवस्थापन — {toNepaliDigits(NVC_DEPARTMENTS.length)} शाखा
                </h3>
                <p className="text-xs text-slate-500">
                  प्रत्येक शाखाको प्रमुख तोक्दा सम्बन्धित व्यक्ति स्वतः सुपरीवेक्षक भूमिकामा अद्यावधिक हुन्छ र उक्त शाखाका कर्मचारीको प्रतिवेदन स्वीकृति अधिकार प्राप्त गर्दछ।
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-xs">
                <thead className="bg-slate-50 text-slate-500">
                  <tr>
                    <th className="px-5 py-3 font-semibold">शाखा</th>
                    <th className="px-4 py-3 font-semibold text-right">जनशक्ति</th>
                    <th className="px-4 py-3 font-semibold">हालको शाखा प्रमुख</th>
                    <th className="px-5 py-3 font-semibold text-right">शाखा प्रमुख तोक्नुहोस् / बदल्नुहोस्</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {NVC_DEPARTMENTS.map((dept) => {
                    const currentHeadUid = branchSupervisorIds[dept] || '';
                    const currentHead = userByUid.get(currentHeadUid);
                    const branchCount = organizationUsers.filter(
                      (u) => u.department === dept
                    ).length;
                    const selectedCandidate =
                      branchCandidateByDept[dept] ?? currentHeadUid;

                    return (
                      <tr key={dept} className="hover:bg-slate-50/70">
                        <td className="px-5 py-3 font-semibold text-slate-900">{dept}</td>
                        <td className="px-4 py-3 text-right tabular-nums text-slate-600">
                          {toNepaliDigits(branchCount)} जना
                        </td>
                        <td className="px-4 py-3">
                          {currentHead ? (
                            <div>
                              <span className="font-semibold text-emerald-800">
                                {currentHead.name}
                              </span>
                              <span className="ml-1.5 text-xs text-slate-500">
                                · {currentHead.designation}
                              </span>
                            </div>
                          ) : (
                            <span className="text-xs font-semibold text-amber-700">
                              शाखा प्रमुख तोकिएको छैन
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-3 text-right">
                          <div className="inline-flex items-center gap-2">
                            <select
                              aria-label={`${dept} को शाखा प्रमुख छनोट`}
                              value={selectedCandidate}
                              onChange={(e) =>
                                setBranchCandidateByDept((prev) => ({
                                  ...prev,
                                  [dept]: e.target.value,
                                }))
                              }
                              className="w-56 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#1e3a8a]"
                            >
                              <option value="">-- कर्मचारी / सुपरीवेक्षक छान्नुहोस् --</option>
                              {organizationUsers.map((u) => (
                                <option key={u.uid} value={u.uid}>
                                  {u.name} ({u.role === 'supervisor' ? 'सुपरीवेक्षक' : 'कर्मचारी'} · {u.department})
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              disabled={assigningDept === dept || !selectedCandidate}
                              onClick={() => handleAssignBranchHead(dept)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#1e3a8a] hover:bg-[#172e6e] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                            >
                              <ShieldCheck className="w-3.5 h-3.5" />
                              {assigningDept === dept ? 'तोकिँदैछ...' : 'प्रमुख तोक्नुहोस्'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Section B: Employee Branch Transfer & Role Management */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="p-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <UserCog className="w-4 h-4 text-[#1e3a8a]" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    कर्मचारी शाखा सरुवा, पद र भूमिका व्यवस्थापन ({toNepaliDigits(filteredGovUsers.length)})
                  </h3>
                  <p className="text-xs text-slate-500">
                    कर्मचारीलाई अर्को शाखामा सरुवा गर्दा सक्रिय कार्य अभिलेख, उजुरी र बिदा विवरण स्वतः नयाँ शाखा प्रमुख अन्तर्गत सारिनेछ।
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={govSearch}
                    onChange={(e) => setGovSearch(e.target.value)}
                    placeholder="नाम वा पद खोज्नुहोस्..."
                    className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-[#1e3a8a]"
                  />
                </div>
                <select
                  aria-label="शाखा फिल्टर"
                  value={govDeptFilter}
                  onChange={(e) => setGovDeptFilter(e.target.value)}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="all">सबै शाखा</option>
                  {NVC_DEPARTMENTS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="भूमिका फिल्टर"
                  value={govRoleFilter}
                  onChange={(e) => setGovRoleFilter(e.target.value as 'all' | UserRole)}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="all">सबै भूमिका</option>
                  <option value="employee">कर्मचारी</option>
                  <option value="supervisor">सुपरीवेक्षक</option>
                </select>
              </div>
            </div>

            {loading ? (
              <div className="p-5 space-y-2.5">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="h-10 bg-slate-100 rounded animate-pulse" />
                ))}
              </div>
            ) : filteredGovUsers.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                फिल्टर अनुसार कुनै कर्मचारी फेला परेन।
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[840px] text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500">
                    <tr>
                      <th className="px-5 py-3 font-semibold">नाम र पद</th>
                      <th className="px-4 py-3 font-semibold">हालको शाखा</th>
                      <th className="px-4 py-3 font-semibold">भूमिका</th>
                      <th className="px-4 py-3 font-semibold">रिपोर्टिङ सुपरीवेक्षक</th>
                      <th className="px-5 py-3 font-semibold text-right">व्यवस्थापन</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {filteredGovUsers.map((u) => {
                      const isEditing = editingUserUid === u.uid;
                      const sup = u.supervisorId ? userByUid.get(u.supervisorId) : undefined;
                      const isBranchHead = branchSupervisorIds[u.department] === u.uid;

                      return (
                        <React.Fragment key={u.uid}>
                          <tr className="hover:bg-slate-50/70">
                            <td className="px-5 py-3">
                              <div className="font-semibold text-slate-900">{u.name}</div>
                              <div className="text-xs text-slate-500">{u.designation}</div>
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-800">{u.department}</td>
                            <td className="px-4 py-3 text-xs">
                              <span
                                className={`font-semibold ${
                                  u.role === 'supervisor' ? 'text-[#1e3a8a]' : 'text-slate-700'
                                }`}
                              >
                                {u.role === 'supervisor' ? 'सुपरीवेक्षक' : 'कर्मचारी'}
                              </span>
                              {isBranchHead && (
                                <span className="ml-1.5 text-[11px] font-semibold text-emerald-700">
                                  · शाखा प्रमुख
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-600">
                              {u.role === 'supervisor'
                                ? 'प्रमुख / स्वतन्त्र'
                                : sup
                                  ? sup.name
                                  : 'तोकिएको छैन'}
                            </td>
                            <td className="px-5 py-3 text-right">
                              <button
                                type="button"
                                onClick={() =>
                                  isEditing ? setEditingUserUid(null) : startEditUser(u)
                                }
                                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#1e3a8a] bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors cursor-pointer"
                              >
                                <ArrowRightLeft className="w-3.5 h-3.5" />
                                {isEditing ? 'बन्द गर्नुहोस्' : 'सरुवा / भूमिका परिवर्तन'}
                              </button>
                            </td>
                          </tr>
                          {isEditing && (
                            <tr className="bg-slate-50">
                              <td colSpan={5} className="px-5 py-4">
                                <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                                  <div className="md:col-span-4">
                                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                                      नयाँ शाखा (सरुवा)
                                    </label>
                                    <select
                                      value={editDept}
                                      onChange={(e) => setEditDept(e.target.value)}
                                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                                    >
                                      {NVC_DEPARTMENTS.map((dept) => (
                                        <option key={dept} value={dept}>
                                          {dept}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                  <div className="md:col-span-2">
                                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                                      भूमिका
                                    </label>
                                    <select
                                      value={editRole}
                                      onChange={(e) => setEditRole(e.target.value as UserRole)}
                                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                                    >
                                      <option value="employee">कर्मचारी</option>
                                      <option value="supervisor">सुपरीवेक्षक</option>
                                    </select>
                                  </div>
                                  <div className="md:col-span-3">
                                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                                      पद (Designation)
                                    </label>
                                    <input
                                      type="text"
                                      maxLength={SCHEMA_LIMITS.DESIGNATION_MAX_LEN}
                                      value={editDesignation}
                                      onChange={(e) => setEditDesignation(e.target.value)}
                                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                                    />
                                  </div>
                                  <div className="md:col-span-3 flex items-center justify-end gap-2">
                                    <button
                                      type="button"
                                      disabled={savingUserEdit}
                                      onClick={() => handleSaveUserEdit(u)}
                                      className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg cursor-pointer"
                                    >
                                      {savingUserEdit ? 'अद्यावधिक हुँदैछ...' : 'सरुवा / परिवर्तन सेभ'}
                                    </button>
                                  </div>
                                </div>
                                {editRole === 'supervisor' && (
                                  <label className="mt-3 inline-flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={editAssignHead}
                                      onChange={(e) => setEditAssignHead(e.target.checked)}
                                      className="w-4 h-4 accent-[#1e3a8a]"
                                    />
                                    <span>
                                      उक्त शाखा ({editDept}) को शाखा प्रमुख (Branch Head) पनि तोक्नुहोस्
                                    </span>
                                  </label>
                                )}
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      ) : (
        <>

      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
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
                  onChange={(event) => {
                    const yr = Number(event.target.value);
                    setCustomYear(yr);
                    onFilterMonthChange?.(`${yr}-${String(customMonth).padStart(2, '0')}`);
                  }}
                  className="px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg bg-white tabular-nums"
                >
                  {years.map((year) => (
                    <option key={year} value={year}>
                      {toNepaliDigits(year)}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="नेपाली महिना"
                  value={customMonth}
                  onChange={(event) => {
                    const mo = Number(event.target.value);
                    setCustomMonth(mo);
                    onFilterMonthChange?.(`${customYear}-${String(mo).padStart(2, '0')}`);
                  }}
                  className="px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg bg-white"
                >
                  {NEPALI_MONTHS.map((month, index) => (
                    <option key={month} value={index + 1}>
                      {month}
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
                onChange={(event) => setFiscalYear(Number(event.target.value))}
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
                onChange={(event) => setTrimester(event.target.value as FiscalTrimester)}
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
                onChange={(event) => setQuarter(event.target.value as FiscalQuarter)}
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

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-slate-100">
          <div>
            <label
              htmlFor="admin-supervisor-filter"
              className="block text-[11px] font-medium text-slate-500 mb-1"
            >
              सुपरीवेक्षक छान्नुहोस्
            </label>
            <select
              id="admin-supervisor-filter"
              value={selectedSupervisorId}
              onChange={(event) => {
                setSelectedSupervisorId(event.target.value);
                setSelectedEmployeeId('all');
              }}
              className="w-full px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#1e3a8a]"
            >
              <option value="all">
                सबै सुपरीवेक्षक ({toNepaliDigits(supervisors.length)})
              </option>
              {supervisors.map((supervisor) => (
                <option key={supervisor.uid} value={supervisor.uid}>
                  {supervisor.name} ({supervisor.department})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="admin-employee-filter"
              className="block text-[11px] font-medium text-slate-500 mb-1"
            >
              कर्मचारी / User छान्नुहोस्
            </label>
            <select
              id="admin-employee-filter"
              value={selectedEmployeeId}
              onChange={(event) => setSelectedEmployeeId(event.target.value)}
              className="w-full px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#1e3a8a]"
            >
              <option value="all">
                सबै मातहत कर्मचारी ({toNepaliDigits(employeesForSupervisor.length)})
              </option>
              {employeesForSupervisor.map((employee) => (
                <option key={employee.uid} value={employee.uid}>
                  {employee.name} ({employee.designation})
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="text-xs text-slate-500 tabular-nums">
          छनोट गरिएको अवधि: <strong className="text-slate-800">{periodLabel}</strong>
        </p>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowReportModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#1e3a8a] bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            प्रिन्ट / PDF प्रतिवेदन
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setShowCsvMenu((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" />
              Excel (CSV) डाउनलोड
              <ChevronDown className="w-3.5 h-3.5" />
            </button>

            {showCsvMenu && (
              <div className="absolute right-0 mt-1.5 w-64 bg-white border border-slate-200 rounded-xl shadow-lg py-1.5 z-30">
                <button
                  type="button"
                  onClick={handleExportWorkloadCsv}
                  className="w-full text-left px-3.5 py-2 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  कर्मचारी र सुपरीवेक्षक कार्यबोझ (CSV)
                </button>
                <button
                  type="button"
                  onClick={handleExportBranchSummaryCsv}
                  className="w-full text-left px-3.5 py-2 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  {toNepaliDigits(NVC_DEPARTMENTS.length)} शाखागत तुलनात्मक सारांश (CSV)
                </button>
                <button
                  type="button"
                  onClick={handleExportJurisdictionCsv}
                  className="w-full text-left px-3.5 py-2 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  मन्त्रालय / निकाय उजुरी प्रगति (CSV)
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
        </div>
      </div>

      <StatGrid items={statItems} />

      {/* Progressive Analytics Sub-Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="inline-flex flex-wrap p-1 bg-slate-100 rounded-lg gap-1">
          <button
            type="button"
            onClick={() => setAnalyticsTab('summary')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              analyticsTab === 'summary'
                ? 'bg-white text-[#1e3a8a] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>शाखागत सारांश ({toNepaliDigits(NVC_DEPARTMENTS.length)})</span>
          </button>
          <button
            type="button"
            onClick={() => setAnalyticsTab('workload')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              analyticsTab === 'workload'
                ? 'bg-white text-[#1e3a8a] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>कर्मचारी कार्यबोझ र क्षमता ({toNepaliDigits(workloadRows.length)})</span>
          </button>
          <button
            type="button"
            onClick={() => setAnalyticsTab('complaints')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              analyticsTab === 'complaints'
                ? 'bg-white text-[#1e3a8a] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Scale className="w-3.5 h-3.5" />
            <span>उजुरी र निकाय विश्लेषण ({toNepaliDigits(complaintSummary.currentPending)})</span>
          </button>
        </div>

        <p className="text-[11px] text-slate-500">
          शाखा, कर्मचारी, चार्ट बार वा निकायमा क्लिक गरी Drill-Down विवरण हेर्नुहोस्।
        </p>
      </div>

      {analyticsTab === 'summary' && (
        <div className="space-y-6">
          {/* 7-Branch Clickable Summary Table */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-[#1e3a8a]" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    {toNepaliDigits(NVC_DEPARTMENTS.length)} शाखागत कार्यबोझ र उजुरी सारांश
                  </h3>
                  <p className="text-xs text-slate-500">
                    शाखामा क्लिक गर्दा उक्त शाखाका सबै कर्मचारी, कार्यसमय र उजुरी प्रगति खुल्नेछ
                  </p>
                </div>
              </div>
              {overloadedEmployeesCount > 0 && (
                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-50 border border-red-200 text-xs font-semibold text-[#dc2626] shrink-0">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>{toNepaliDigits(overloadedEmployeesCount)} कर्मचारी अत्यधिक कार्यबोझमा</span>
                </div>
              )}
            </div>

            {loading ? (
              <div className="p-5 space-y-2.5">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="h-10 bg-slate-100 rounded animate-pulse" />
                ))}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[920px] text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500">
                    <tr>
                      <th className="px-5 py-3 font-semibold">शाखा / शाखा प्रमुख</th>
                      <th className="px-4 py-3 font-semibold text-right">जनशक्ति · कार्य</th>
                      <th className="px-4 py-3 font-semibold text-right">समय / नमूना</th>
                      <th className="px-4 py-3 font-semibold">क्षमता (%)</th>
                      <th className="px-4 py-3 font-semibold text-right">उजुरी (+ / - / बाँकी)</th>
                      <th className="px-5 py-3 font-semibold text-right">फर्छ्यौट दर</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {branchSummaryRows.map((row) => {
                      const levelMeta = classifyCapacityLevel(
                        row.utilizationPct,
                        row.expectedMinutes,
                        row.totalMinutes
                      );
                      return (
                        <tr
                          key={row.department}
                          onClick={() =>
                            setDrillState({ kind: 'branch', department: row.department })
                          }
                          className="hover:bg-blue-50/50 transition-colors cursor-pointer"
                        >
                          <td className="px-5 py-3">
                            <div className="font-semibold text-[#1e3a8a] hover:underline">
                              {row.department}
                            </div>
                            <div className="text-xs text-slate-500">
                              प्रमुख: {row.branchHeadName}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums text-xs text-slate-700">
                            <div className="font-semibold">{toNepaliDigits(row.staffCount)} जना</div>
                            <div className="text-slate-500">{toNepaliDigits(row.taskCount)} कार्य</div>
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums text-xs">
                            <div className="font-semibold text-slate-900">
                              {formatDurationNepali(row.totalMinutes)}
                            </div>
                            <div className="text-slate-500">
                              नमूना: {formatDurationNepali(row.expectedMinutes)}
                            </div>
                          </td>
                          <td className="px-4 py-3 w-44">
                            <div className="flex items-center gap-2">
                              <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${levelMeta.barClass}`}
                                  style={{
                                    width: `${Math.min(100, row.utilizationPct)}%`,
                                  }}
                                />
                              </div>
                              <span className="text-xs font-bold tabular-nums text-slate-900 w-10 text-right">
                                {toNepaliDigits(row.utilizationPct)}%
                              </span>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums text-xs whitespace-nowrap">
                            <span className="text-[#1e3a8a]">+{toNepaliDigits(row.receivedComplaints)}</span>
                            <span className="mx-1 text-slate-300">/</span>
                            <span className="text-emerald-700">-{toNepaliDigits(row.settledComplaints)}</span>
                            <span className="mx-1 text-slate-300">/</span>
                            <span className="font-bold text-[#dc2626]">
                              {toNepaliDigits(row.pendingComplaints)}
                            </span>
                          </td>
                          <td className="px-5 py-3 text-right tabular-nums text-xs font-semibold text-emerald-700">
                            {toNepaliDigits(row.settlementRatePct)}%
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Top Recorded Workload Chart (Clickable Bars) */}
          <section className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center gap-2 mb-4">
              <Clock3 className="w-4 h-4 text-[#1e3a8a]" />
              <div>
                <h3 className="text-sm font-semibold text-slate-900">सबैभन्दा बढी अभिलेखित कार्य समय</h3>
                <p className="text-xs text-slate-500">
                  नियमित/अन्य कार्य र उजुरी छानविन कार्यको तुलनात्मक समय (बारमा क्लिक गरी Drill-Down हेर्नुहोस्)
                </p>
              </div>
            </div>
            {loading ? (
              <div className="h-64 bg-slate-100 rounded-lg animate-pulse" />
            ) : chartData.length === 0 ? (
              <div className="h-40 flex items-center justify-center text-sm text-slate-500">
                यस अवधिमा कार्य विवरण अभिलेख गरिएको छैन।
              </div>
            ) : (
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={chartData}
                    layout="vertical"
                    margin={{ top: 4, right: 24, left: 8, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                    <XAxis type="number" tick={{ fontSize: 11, fill: '#475569' }} />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={120}
                      tick={{ fontSize: 11, fill: '#475569' }}
                    />
                    <Tooltip
                      formatter={(value: unknown, name: unknown) => [
                        `${value} घण्टा`,
                        name === 'complaintHours'
                          ? 'उजुरी छानविन कार्य'
                          : 'सूचीकृत तथा अन्य कार्य',
                      ]}
                      labelFormatter={(label, payload) =>
                        payload?.[0]?.payload?.role
                          ? `${String(label)} · ${payload[0].payload.role}`
                          : String(label)
                      }
                      contentStyle={{
                        borderRadius: '8px',
                        border: '1px solid #e2e8f0',
                        fontSize: '12px',
                      }}
                    />
                    <Legend
                      formatter={(val) =>
                        val === 'complaintHours'
                          ? 'उजुरी छानविन कार्य'
                          : 'सूचीकृत तथा अन्य कार्य'
                      }
                      wrapperStyle={{ fontSize: '12px' }}
                    />
                    <Bar
                      dataKey="regularHours"
                      stackId="total"
                      fill="#1e3a8a"
                      radius={[0, 0, 0, 0]}
                      className="cursor-pointer"
                      onClick={(data) => {
                        const uid = (data as { uid?: string; payload?: { uid?: string } })?.payload?.uid ?? (data as { uid?: string })?.uid;
                        const matched = uid ? userByUid.get(uid) : undefined;
                        if (!matched) return;
                        if (matched.role === 'supervisor') {
                          setDrillState({ kind: 'branch', department: matched.department });
                        } else {
                          setDrillState({ kind: 'employee', employee: matched });
                        }
                      }}
                    />
                    <Bar
                      dataKey="complaintHours"
                      stackId="total"
                      fill="#0f766e"
                      radius={[0, 4, 4, 0]}
                      className="cursor-pointer"
                      onClick={(data) => {
                        const uid = (data as { uid?: string; payload?: { uid?: string } })?.payload?.uid ?? (data as { uid?: string })?.uid;
                        const matched = uid ? userByUid.get(uid) : undefined;
                        if (!matched) return;
                        if (matched.role === 'supervisor') {
                          setDrillState({ kind: 'branch', department: matched.department });
                        } else {
                          setDrillState({ kind: 'employee', employee: matched });
                        }
                      }}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>
        </div>
      )}

      {analyticsTab === 'workload' && (
        <div className="space-y-4">
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="p-5 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-[#1e3a8a]" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    कर्मचारी तथा सुपरीवेक्षक कार्यबोझ क्षमता विवरण
                  </h3>
                  <p className="text-xs text-slate-500">
                    कर्मचारीमा क्लिक गर्दा निजको दैनिक, साप्ताहिक, मासिक, त्रैमासिक कार्य तथा उजुरी विवरण खुल्नेछ
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={workloadSearch}
                    onChange={(e) => setWorkloadSearch(e.target.value)}
                    placeholder="नाम, पद वा शाखा खोज्नुहोस्..."
                    className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-[#1e3a8a]"
                  />
                </div>
                {overloadedEmployeesCount > 0 && (
                  <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-50 border border-red-200 text-xs font-semibold text-[#dc2626] shrink-0">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>{toNepaliDigits(overloadedEmployeesCount)} अत्यधिक कार्यबोझमा</span>
                  </div>
                )}
              </div>
            </div>

            {loading ? (
              <div className="p-5 space-y-3">
                <div className="h-8 bg-slate-100 rounded animate-pulse" />
                <div className="h-8 bg-slate-100 rounded animate-pulse" />
                <div className="h-8 bg-slate-100 rounded animate-pulse" />
              </div>
            ) : filteredWorkloadRows.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                फिल्टर अनुसार प्रयोगकर्ता विवरण उपलब्ध छैन।
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[980px] text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500">
                    <tr>
                      <th className="px-5 py-3 font-semibold">नाम / शाखा</th>
                      <th className="px-4 py-3 font-semibold">भूमिका</th>
                      <th className="px-4 py-3 font-semibold text-right">कार्य समय / नमूना</th>
                      <th className="px-4 py-3 font-semibold">कार्यबोझ क्षमता (%)</th>
                      <th className="px-4 py-3 font-semibold text-right">उजुरी (+ / - / बाँकी)</th>
                      <th className="px-5 py-3 font-semibold text-right">स्थिति · बिदा/काज</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredWorkloadRows.map((row) => (
                      <tr
                        key={row.user.uid}
                        onClick={() => {
                          if (row.user.role === 'supervisor') {
                            setDrillState({ kind: 'branch', department: row.user.department });
                          } else {
                            setDrillState({ kind: 'employee', employee: row.user });
                          }
                        }}
                        className="text-slate-700 hover:bg-blue-50/50 transition-colors cursor-pointer"
                      >
                        <td className="px-5 py-3">
                          <p className="font-semibold text-[#1e3a8a] hover:underline">
                            {row.user.name}
                          </p>
                          <p className="mt-0.5 text-slate-500">{row.user.department}</p>
                        </td>
                        <td className="px-4 py-3">
                          <div>
                            {row.user.role === 'supervisor' ? 'सुपरीवेक्षक' : 'कर्मचारी'}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                            {toNepaliDigits(row.taskCount)} कार्य
                            {row.user.role === 'supervisor' &&
                              ` · ${toNepaliDigits(row.teamSize)} मातहत`}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          <div className="font-semibold text-slate-900">
                            {formatDurationNepali(row.totalMinutes)}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            नमूना: {formatDurationNepali(row.capacity.expectedMinutes)}
                          </div>
                        </td>
                        <td className="px-4 py-3 w-52">
                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full ${row.capacity.barClass}`}
                                style={{
                                  width: `${Math.min(100, row.capacity.utilizationPct)}%`,
                                }}
                              />
                            </div>
                            <span className="font-bold tabular-nums text-slate-900 w-10 text-right">
                              {toNepaliDigits(row.capacity.utilizationPct)}%
                            </span>
                          </div>
                          <div className="mt-1">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded border text-[10px] font-semibold ${row.capacity.badgeClass}`}
                            >
                              {row.capacity.label}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          <span className="text-[#1e3a8a]">+{toNepaliDigits(row.complaintsReceived)}</span>
                          <span className="mx-1 text-slate-400">/</span>
                          <span className="text-emerald-700">-{toNepaliDigits(row.complaintsSettled)}</span>
                          <span className="mx-1 text-slate-400">/</span>
                          <span className="font-bold text-[#dc2626]">
                            {toNepaliDigits(row.complaintsPending)} बाँकी
                          </span>
                        </td>
                        <td className="px-5 py-3 text-right tabular-nums">
                          {row.user.role === 'supervisor' ? (
                            <span className={row.pendingCount ? 'text-amber-700' : 'text-emerald-700'}>
                              {toNepaliDigits(row.pendingCount)} समीक्षा बाँकी
                            </span>
                          ) : (
                            <span>
                              {toNepaliDigits(row.reviewedCount)} स्वीकृत · {toNepaliDigits(row.pendingCount)} पेश
                            </span>
                          )}
                          {(row.capacity.leaveDays > 0 ||
                            row.capacity.kaajDays > 0 ||
                            row.capacity.holidayDays > 0) && (
                            <div className="mt-0.5 text-[11px] text-slate-500">
                              {row.capacity.leaveDays > 0 &&
                                `बिदा: ${toNepaliDigits(row.capacity.leaveDays)} `}
                              {row.capacity.kaajDays > 0 &&
                                `काज: ${toNepaliDigits(row.capacity.kaajDays)} `}
                              {row.capacity.holidayDays > 0 &&
                                `सा.बिदा: ${toNepaliDigits(row.capacity.holidayDays)}`}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <div className="flex items-center gap-2 text-[11px] text-slate-500">
            <ClipboardCheck className="w-3.5 h-3.5" />
            कर्मचारीमा क्लिक गर्दा व्यक्तिगत कार्य विवरण र सुपरीवेक्षकमा क्लिक गर्दा शाखाको सम्पूर्ण टोली विवरण खुल्छ।
          </div>
        </div>
      )}

      {analyticsTab === 'complaints' && (
        <div className="space-y-6">
          <StatGrid items={complaintStatItems} />

          {/* Jurisdiction Breakdown Table (Clickable Drill-Down) */}
          {jurisdictionPeriodRows.length > 0 && (
            <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="p-5 border-b border-slate-100 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Scale className="w-4 h-4 text-[#1e3a8a]" />
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      मन्त्रालय / निकाय / प्रदेश अनुसार उजुरी स्थिति ({periodLabel})
                    </h3>
                    <p className="text-xs text-slate-500">
                      निकायमा क्लिक गर्दा दैनिक उजुरी तथा छानविन चरण विवरण खुल्नेछ
                    </p>
                  </div>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[840px] text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500">
                    <tr>
                      <th className="px-5 py-3 font-semibold">मन्त्रालय / निकाय / प्रदेश</th>
                      <th className="px-4 py-3 font-semibold">जिम्मेवार कर्मचारी</th>
                      <th className="px-4 py-3 font-semibold text-right">अघिल्लो मौज्दात</th>
                      <th className="px-4 py-3 font-semibold text-right">थप प्राप्त (+)</th>
                      <th className="px-4 py-3 font-semibold text-right">फर्छ्यौट (-)</th>
                      <th className="px-4 py-3 font-semibold text-right">बाँकी मौज्दात</th>
                      <th className="px-5 py-3 font-semibold text-right">फर्छ्यौट दर (%)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {jurisdictionPeriodRows.map((row) => (
                      <tr
                        key={row.jurisdiction.id}
                        onClick={() => setDrillState({ kind: 'jurisdiction', row })}
                        className="hover:bg-blue-50/50 transition-colors cursor-pointer"
                      >
                        <td className="px-5 py-3">
                          <span className="font-semibold text-[#1e3a8a] hover:underline">
                            {row.jurisdiction.jurisdictionName}
                          </span>
                          <span className="ml-2 text-xs text-slate-500">
                            · {row.jurisdiction.jurisdictionType}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-700">{row.jurisdiction.employeeName}</td>
                        <td className="px-4 py-3 text-right tabular-nums text-slate-600">
                          {toNepaliDigits(row.opening)}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-[#1e3a8a] font-medium">
                          +{toNepaliDigits(row.received)}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-emerald-700 font-medium">
                          -{toNepaliDigits(row.settled)}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums font-bold text-[#dc2626]">
                          {toNepaliDigits(row.closing)}
                        </td>
                        <td className="px-5 py-3 text-right tabular-nums font-semibold text-emerald-700">
                          {toNepaliDigits(row.settlementRatePct)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Monthly Comparative Complaint Trend Line */}
            {scopedJurisdictions.length > 0 && monthlyComplaintTrend.length > 0 && (
              <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5">
                <div className="flex items-center gap-2 mb-4">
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
              </section>
            )}

            <section
              className={`${
                scopedJurisdictions.length > 0 && monthlyComplaintTrend.length > 0
                  ? 'lg:col-span-5'
                  : 'lg:col-span-12'
              } bg-white border border-slate-200 rounded-xl p-5 flex flex-col`}
            >
              <div className="mb-4">
                <h3 className="text-sm font-semibold text-slate-900">
                  उजुरी छानविन चरण अनुसार कार्यबोझ
                </h3>
                <p className="text-xs text-slate-500">
                  छनोट अवधिमा उजुरी छानविन प्रक्रियाका कार्यहरूमा खर्चिएको समय
                </p>
              </div>
              {loading ? (
                <div className="h-64 bg-slate-100 rounded-lg animate-pulse" />
              ) : stageWorkloadData.length === 0 ? (
                <div className="flex-1 flex items-center justify-center text-sm text-slate-500 py-10">
                  यस अवधिमा उजुरी छानविन कार्य अभिलेख गरिएको छैन।
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500">
                      <tr>
                        <th className="px-3 py-2 font-semibold">छानविन कार्य</th>
                        <th className="px-3 py-2 font-semibold text-right">पटक/थान</th>
                        <th className="px-3 py-2 font-semibold text-right">समय</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {stageWorkloadData.map((row) => (
                        <tr key={row.stage}>
                          <td className="px-3 py-2 font-medium text-slate-800">{row.stage}</td>
                          <td className="px-3 py-2 text-right tabular-nums text-slate-600">
                            {toNepaliDigits(row.quantity)}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums font-semibold text-[#0f766e]">
                            {formatDurationNepali(row.minutes)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        </div>
      )}
        </>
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
        backLabel={
          drillState?.kind === 'employee' && drillState.fromBranch
            ? `${drillState.fromBranch} मा फर्कनुहोस्`
            : undefined
        }
        onBack={
          drillState?.kind === 'employee' && drillState.fromBranch
            ? () =>
                setDrillState({
                  kind: 'branch',
                  department: drillState.fromBranch!,
                })
            : undefined
        }
        kicker={
          drillState?.kind === 'branch'
            ? `शाखागत कार्यबोझ विवरण · ${periodLabel}`
            : drillState?.kind === 'employee'
              ? `${drillState.employee.department} · ${drillState.employee.designation}`
              : drillState?.kind === 'jurisdiction'
                ? `${drillState.row.jurisdiction.jurisdictionType} · उजुरी छानविन विवरण`
                : undefined
        }
        title={
          drillState?.kind === 'branch'
            ? drillState.department
            : drillState?.kind === 'employee'
              ? drillState.employee.name
              : drillState?.kind === 'jurisdiction'
                ? drillState.row.jurisdiction.jurisdictionName
                : ''
        }
        subtitle={
          drillState?.kind === 'branch'
            ? `शाखा प्रमुख: ${
                userByUid.get(branchSupervisorIds[drillState.department] || '')?.name ||
                'तोकिएको छैन'
              }`
            : drillState?.kind === 'employee'
              ? 'दैनिक · साप्ताहिक · मासिक · त्रैमासिक कार्य तथा उजुरी विवरण'
              : drillState?.kind === 'jurisdiction'
                ? `अवधि: ${periodLabel}`
                : undefined
        }
      >
        {drillState?.kind === 'branch' && (() => {
          const dept = drillState.department;
          const bSummary = branchSummaryRows.find((b) => b.department === dept);
          const branchMembers = workloadRows.filter((r) => r.user.department === dept);
          return (
            <div className="space-y-4">
              {bSummary && (
                <section className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
                  <div>
                    <p className="text-[11px] text-slate-500">शाखा जनशक्ति</p>
                    <p className="text-base font-bold text-slate-900">
                      {toNepaliDigits(bSummary.staffCount)} जना
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500">कार्य समय / क्षमता</p>
                    <p className="text-base font-bold text-[#1e3a8a]">
                      {formatDurationNepali(bSummary.totalMinutes)} ({toNepaliDigits(bSummary.utilizationPct)}%)
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500">उजुरी (+ / -)</p>
                    <p className="text-base font-bold">
                      <span className="text-[#1e3a8a]">+{toNepaliDigits(bSummary.receivedComplaints)}</span>
                      <span className="mx-1 text-slate-300">/</span>
                      <span className="text-emerald-700">-{toNepaliDigits(bSummary.settledComplaints)}</span>
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500">बाँकी / फर्छ्यौट दर</p>
                    <p className="text-base font-bold text-[#dc2626]">
                      {toNepaliDigits(bSummary.pendingComplaints)} ({toNepaliDigits(bSummary.settlementRatePct)}%)
                    </p>
                  </div>
                </section>
              )}

              <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                  <h4 className="text-xs font-semibold text-slate-900">
                    शाखाका कर्मचारीहरूको कार्यबोझ (कर्मचारीमा क्लिक गरी दैनिक विवरण हेर्नुहोस्)
                  </h4>
                </div>
                {branchMembers.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">
                    यस शाखामा हाल कुनै कर्मचारी दर्ता गरिएको छैन।
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {branchMembers.map((m) => (
                      <button
                        key={m.user.uid}
                        type="button"
                        onClick={() =>
                          setDrillState({
                            kind: 'employee',
                            employee: m.user,
                            fromBranch: dept,
                          })
                        }
                        className="w-full text-left px-4 py-3 hover:bg-blue-50/50 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2 cursor-pointer"
                      >
                        <div>
                          <div className="font-semibold text-sm text-[#1e3a8a] hover:underline">
                            {m.user.name}
                          </div>
                          <div className="text-xs text-slate-500">
                            {m.user.designation} · {m.user.role === 'supervisor' ? 'सुपरीवेक्षक' : 'कर्मचारी'}
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-xs tabular-nums">
                          <span className="font-semibold text-slate-900">
                            {formatDurationNepali(m.totalMinutes)}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${m.capacity.badgeClass}`}
                          >
                            {toNepaliDigits(m.capacity.utilizationPct)}%
                          </span>
                          <span className="text-[#dc2626] font-semibold">
                            बाँकी उजुरी: {toNepaliDigits(m.complaintsPending)}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </section>
            </div>
          );
        })()}

        {drillState?.kind === 'employee' && (
          <EmployeeDrillDownContent
            employee={drillState.employee}
            workLogs={logs}
            attendanceLogs={attendanceLogs}
            jurisdictions={jurisdictions}
            complaintLogs={complaintLogs}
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
          />
        )}

        {drillState?.kind === 'jurisdiction' && (
          <JurisdictionDrillDownContent
            row={drillState.row}
            workLogs={logs}
            complaintLogs={complaintLogs}
            startBs={periodBounds.startBs}
            endBs={periodBounds.endBs}
            periodLabel={periodLabel}
          />
        )}
      </DrillDownDrawer>
    </div>
  );
};
