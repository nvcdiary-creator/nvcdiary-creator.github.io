import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ClipboardCheck, Clock3, Scale, Users } from 'lucide-react';
import {
  ComplaintDailyLog,
  ComplaintJurisdiction,
  UserProfile,
  WorkLog,
  getEffectiveTaskType,
} from '../types';
import {
  BS_MAX_YEAR,
  BS_MIN_YEAR,
  NEPALI_MONTHS,
  formatBsDisplay,
  formatBsYearMonth,
  formatDurationNepali,
  getBsMonthRange,
  getBsWeekRange,
  getTodayBs,
  pad2,
  toNepaliDigits,
} from '../utils/nepaliCalendar';
import { NepaliDatePicker } from './NepaliDatePicker';
import { StatCardItem, StatGrid } from './StatGrid';

interface AdminDashboardProps {
  users: UserProfile[];
  logs: WorkLog[];
  jurisdictions: ComplaintJurisdiction[];
  complaintLogs: ComplaintDailyLog[];
  loading: boolean;
  adminUid: string;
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
}

type DateScope = 'today' | 'week' | 'month' | 'custom_month' | 'all';

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  users,
  logs,
  jurisdictions,
  complaintLogs,
  loading,
  adminUid,
}) => {
  const todayBs = useMemo(() => getTodayBs(), []);
  const [dateScope, setDateScope] = useState<DateScope>('month');
  const [anchorBsDate, setAnchorBsDate] = useState(todayBs);
  const [customYear, setCustomYear] = useState(Number(todayBs.slice(0, 4)));
  const [customMonth, setCustomMonth] = useState(Number(todayBs.slice(5, 7)));
  const [selectedSupervisorId, setSelectedSupervisorId] = useState('all');
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('all');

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

  useEffect(() => {
    if (
      selectedEmployeeId !== 'all' &&
      !employeesForSupervisor.some((employee) => employee.uid === selectedEmployeeId)
    ) {
      setSelectedEmployeeId('all');
    }
  }, [employeesForSupervisor, selectedEmployeeId]);

  const scopedLogs = useMemo(() => {
    const weekRange = getBsWeekRange(anchorBsDate);
    const monthRange = getBsMonthRange(anchorBsDate);
    const customYearMonth = `${customYear}-${pad2(customMonth)}`;

    return logs.filter((log) => {
      if (dateScope === 'today' && log.bsDate !== anchorBsDate) return false;
      if (
        dateScope === 'week' &&
        (log.bsDate < weekRange.start || log.bsDate > weekRange.end)
      ) {
        return false;
      }
      if (dateScope === 'month' && log.bsYearMonth !== monthRange.yearMonth) return false;
      if (dateScope === 'custom_month' && log.bsYearMonth !== customYearMonth) return false;
      if (selectedSupervisorId !== 'all' && log.supervisorId !== selectedSupervisorId) {
        return false;
      }
      if (selectedEmployeeId !== 'all' && log.userId !== selectedEmployeeId) return false;
      return true;
    });
  }, [
    logs,
    dateScope,
    anchorBsDate,
    customYear,
    customMonth,
    selectedSupervisorId,
    selectedEmployeeId,
  ]);

  const scopedComplaintLogs = useMemo(() => {
    const weekRange = getBsWeekRange(anchorBsDate);
    const monthRange = getBsMonthRange(anchorBsDate);
    const customYearMonth = `${customYear}-${pad2(customMonth)}`;

    return complaintLogs.filter((rec) => {
      if (dateScope === 'today' && rec.bsDate !== anchorBsDate) return false;
      if (
        dateScope === 'week' &&
        (rec.bsDate < weekRange.start || rec.bsDate > weekRange.end)
      ) {
        return false;
      }
      if (dateScope === 'month' && rec.bsYearMonth !== monthRange.yearMonth) return false;
      if (dateScope === 'custom_month' && rec.bsYearMonth !== customYearMonth) return false;
      if (selectedSupervisorId !== 'all' && rec.supervisorId !== selectedSupervisorId) {
        return false;
      }
      if (selectedEmployeeId !== 'all' && rec.userId !== selectedEmployeeId) return false;
      return true;
    });
  }, [
    complaintLogs,
    dateScope,
    anchorBsDate,
    customYear,
    customMonth,
    selectedSupervisorId,
    selectedEmployeeId,
  ]);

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
        };
      })
      .sort((a, b) => b.totalMinutes - a.totalMinutes || a.user.name.localeCompare(b.user.name));
  }, [
    visibleUsers,
    scopedLogs,
    scopedComplaintLogs,
    complaintLogs,
    jurisdictions,
    employees,
  ]);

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
      },
      {
        label: 'सुपरीवेक्षक',
        value: `${toNepaliDigits(visibleUsers.filter((user) => user.role === 'supervisor').length)} जना`,
        detail: 'छनोटमा रहेका सुपरीवेक्षक',
        emphasis: 'default',
      },
      {
        label: 'छनोट अवधिको कार्यभार',
        value: `${toNepaliDigits((totalMinutes / 60).toFixed(1))} घण्टा`,
        detail: `${toNepaliDigits(scopedLogs.length)} अभिलेख · ${formatDurationNepali(totalMinutes)}`,
        emphasis: 'crimson',
      },
      {
        label: 'समीक्षा बाँकी',
        value: `${toNepaliDigits(pendingCount)} अभिलेख`,
        detail: 'सुपरीवेक्षकबाट समीक्षा हुन बाँकी',
        emphasis: pendingCount ? 'amber' : 'emerald',
      },
    ];
  }, [visibleUsers, scopedLogs, scopedComplaintLogs]);

  const complaintSummary = useMemo(() => {
    const initialSum = scopedJurisdictions.reduce(
      (s, j) => s + j.initialPendingCount,
      0
    );
    const allMatchingComplaints = complaintLogs.filter((c) => {
      if (selectedSupervisorId !== 'all' && c.supervisorId !== selectedSupervisorId) {
        return false;
      }
      if (selectedEmployeeId !== 'all' && c.userId !== selectedEmployeeId) return false;
      return true;
    });
    const allRec = allMatchingComplaints.reduce((s, c) => s + c.receivedCount, 0);
    const allSet = allMatchingComplaints.reduce((s, c) => s + c.settledCount, 0);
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
    complaintLogs,
    scopedComplaintLogs,
    scopedLogs,
    selectedSupervisorId,
    selectedEmployeeId,
  ]);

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
          name: row.user.name,
          hours: Number((row.totalMinutes / 60).toFixed(1)),
          complaintHours: Number((row.complaintMinutes / 60).toFixed(1)),
          regularHours: Number(((row.totalMinutes - row.complaintMinutes) / 60).toFixed(1)),
          role: row.user.role === 'supervisor' ? 'सुपरीवेक्षक टोली' : 'कर्मचारी',
        })),
    [workloadRows]
  );

  const periodLabel =
    dateScope === 'today'
      ? formatBsDisplay(anchorBsDate)
      : dateScope === 'week'
        ? `${formatBsDisplay(getBsWeekRange(anchorBsDate).start)} देखि ${formatBsDisplay(
            getBsWeekRange(anchorBsDate).end
          )}`
        : dateScope === 'month'
          ? formatBsYearMonth(getBsMonthRange(anchorBsDate).yearMonth)
          : dateScope === 'custom_month'
            ? formatBsYearMonth(`${customYear}-${pad2(customMonth)}`)
            : 'सबै अवधि';

  return (
    <div className="space-y-6">
      <div>
        <div>
          <h2 className="text-xl font-bold text-slate-900">समग्र कार्यबोझ ड्यासबोर्ड</h2>
          <p className="mt-1 text-sm text-slate-600">
            अवधि, सुपरीवेक्षक र कर्मचारी छानेर कार्यबोझ तथा उजुरी छानविन स्थिति विश्लेषण गर्नुहोस्।
          </p>
        </div>
      </div>

      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="inline-flex flex-wrap p-1 bg-slate-100 rounded-lg gap-1">
            {(
              [
                { id: 'today', label: 'आज' },
                { id: 'week', label: 'यो हप्ता' },
                { id: 'month', label: 'यो महिना' },
                { id: 'custom_month', label: 'नेपाली महिना छान्नुहोस्' },
                { id: 'all', label: 'सबै अवधि' },
              ] as const
            ).map((scope) => (
              <button
                key={scope.id}
                type="button"
                onClick={() => setDateScope(scope.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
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
                  onChange={(event) => setCustomYear(Number(event.target.value))}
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
                  onChange={(event) => setCustomMonth(Number(event.target.value))}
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

      <p className="text-xs text-slate-500 tabular-nums">छनोट गरिएको अवधि: {periodLabel}</p>

      <StatGrid items={statItems} />

      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <Scale className="w-4 h-4 text-[#1e3a8a]" />
          <h3 className="text-base font-bold text-slate-900">
            समग्र उजुरी छानविन तथा फर्छ्यौट विश्लेषण
          </h3>
        </div>
        <StatGrid items={complaintStatItems} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <Clock3 className="w-4 h-4 text-[#1e3a8a]" />
            <div>
              <h3 className="text-sm font-semibold text-slate-900">सबैभन्दा बढी अभिलेखित कार्य समय</h3>
              <p className="text-xs text-slate-500">
                नियमित/अन्य कार्य र उजुरी छानविन कार्यको तुलनात्मक समय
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
                  />
                  <Bar
                    dataKey="complaintHours"
                    stackId="total"
                    fill="#0f766e"
                    radius={[0, 4, 4, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 flex flex-col">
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

      {/* Jurisdiction Breakdown Table */}
      {scopedJurisdictions.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-5 border-b border-slate-100 flex items-center gap-2">
            <Scale className="w-4 h-4 text-[#1e3a8a]" />
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                मन्त्रालय / निकाय / प्रदेश अनुसार उजुरी स्थिति
              </h3>
              <p className="text-xs text-slate-500">
                जिम्मेवार कर्मचारी, प्राप्त (+), फर्छ्यौट (-) र हालको बाँकी मौज्दात
              </p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-semibold">मन्त्रालय / निकाय / प्रदेश</th>
                  <th className="px-4 py-3 font-semibold">जिम्मेवार कर्मचारी</th>
                  <th className="px-4 py-3 font-semibold text-right">सुरु मौज्दात</th>
                  <th className="px-4 py-3 font-semibold text-right">अवधिमा प्राप्त (+)</th>
                  <th className="px-4 py-3 font-semibold text-right">अवधिमा फर्छ्यौट (-)</th>
                  <th className="px-5 py-3 font-semibold text-right">हालको बाँकी मौज्दात</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {scopedJurisdictions.map((jur) => {
                  const allForJ = complaintLogs.filter(
                    (c) => c.jurisdictionId === jur.id
                  );
                  const periodForJ = scopedComplaintLogs.filter(
                    (c) => c.jurisdictionId === jur.id
                  );
                  const totalRec = allForJ.reduce((s, c) => s + c.receivedCount, 0);
                  const totalSet = allForJ.reduce((s, c) => s + c.settledCount, 0);
                  const currentPending = jur.initialPendingCount + totalRec - totalSet;
                  const periodRec = periodForJ.reduce((s, c) => s + c.receivedCount, 0);
                  const periodSet = periodForJ.reduce((s, c) => s + c.settledCount, 0);

                  return (
                    <tr key={jur.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3">
                        <span className="font-semibold text-slate-900">
                          {jur.jurisdictionName}
                        </span>
                        <span className="ml-2 text-xs text-slate-500">
                          · {jur.jurisdictionType}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-700">{jur.employeeName}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-slate-600">
                        {toNepaliDigits(jur.initialPendingCount)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-[#1e3a8a] font-medium">
                        +{toNepaliDigits(periodRec)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-emerald-700 font-medium">
                        -{toNepaliDigits(periodSet)}
                      </td>
                      <td className="px-5 py-3 text-right tabular-nums font-bold text-[#dc2626]">
                        {toNepaliDigits(currentPending)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex items-center gap-2">
          <Users className="w-4 h-4 text-[#1e3a8a]" />
          <div>
            <h3 className="text-sm font-semibold text-slate-900">कर्मचारी तथा सुपरीवेक्षक विवरण</h3>
            <p className="text-xs text-slate-500">
              सुपरीवेक्षकको कार्यभार तथा उजुरी विवरण सम्बन्धित टोलीका अभिलेखबाट गणना गरिएको
            </p>
          </div>
        </div>
        {loading ? (
          <div className="p-5 space-y-3">
            <div className="h-8 bg-slate-100 rounded animate-pulse" />
            <div className="h-8 bg-slate-100 rounded animate-pulse" />
            <div className="h-8 bg-slate-100 rounded animate-pulse" />
          </div>
        ) : workloadRows.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">प्रयोगकर्ता विवरण उपलब्ध छैन।</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] text-left text-xs">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-semibold">नाम / शाखा</th>
                  <th className="px-4 py-3 font-semibold">भूमिका</th>
                  <th className="px-4 py-3 font-semibold text-right">कार्य / टोली</th>
                  <th className="px-4 py-3 font-semibold text-right">कार्य समय</th>
                  <th className="px-4 py-3 font-semibold text-right">उजुरी (+ / - / बाँकी)</th>
                  <th className="px-5 py-3 font-semibold text-right">स्थिति</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {workloadRows.map((row) => (
                  <tr key={row.user.uid} className="text-slate-700">
                    <td className="px-5 py-3">
                      <p className="font-semibold text-slate-900">{row.user.name}</p>
                      <p className="mt-0.5 text-slate-500">{row.user.department}</p>
                    </td>
                    <td className="px-4 py-3">
                      {row.user.role === 'supervisor' ? 'सुपरीवेक्षक' : 'कर्मचारी'}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {toNepaliDigits(row.taskCount)} कार्य
                      {row.user.role === 'supervisor' && (
                        <p className="mt-0.5 text-slate-500">{toNepaliDigits(row.teamSize)} मातहत</p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {formatDurationNepali(row.totalMinutes)}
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
        कर्मचारीको समय व्यक्तिगत अभिलेखबाट र सुपरीवेक्षकको समय उनको टोलीका अभिलेखबाट देखाइएको छ।
      </div>
    </div>
  );
};
