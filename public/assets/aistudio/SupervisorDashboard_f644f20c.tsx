import React, { useMemo, useState } from 'react';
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
import { Check, CheckCircle2, Copy, Users } from 'lucide-react';
import { approveWorkLogsBatch } from '../services/firestoreService';
import { TASK_CATEGORIES, UserProfile, WorkLog, WorkLogStatus } from '../types';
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

interface SupervisorDashboardProps {
  supervisor: UserProfile;
  subordinates: UserProfile[];
  teamLogs: WorkLog[];
  loading: boolean;
  mode: 'overview' | 'reviews';
}

type DateScope = 'today' | 'week' | 'month' | 'custom_month' | 'all';

const STATUS_META: Record<WorkLogStatus, { text: string; colorClass: string }> = {
  draft: { text: 'मस्यौदा (Draft)', colorClass: 'text-amber-700' },
  submitted: { text: 'पेश गरिएको (Pending)', colorClass: 'text-[#1e3a8a]' },
  reviewed: { text: 'स्वीकृत (Approved)', colorClass: 'text-emerald-700' },
};

export const SupervisorDashboard: React.FC<SupervisorDashboardProps> = ({
  supervisor,
  subordinates,
  teamLogs,
  loading,
  mode,
}) => {
  const todayBs = useMemo(() => getTodayBs(), []);
  const [dateScope, setDateScope] = useState<DateScope>('month');
  const [anchorBsDate, setAnchorBsDate] = useState(todayBs);
  const [customYear, setCustomYear] = useState<number>(Number(todayBs.slice(0, 4)));
  const [customMonth, setCustomMonth] = useState<number>(Number(todayBs.slice(5, 7)));
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | WorkLogStatus>(
    mode === 'reviews' ? 'submitted' : 'all'
  );
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [remarksByLogId, setRemarksByLogId] = useState<Record<string, string>>({});
  const [batchApproving, setBatchApproving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [copiedUid, setCopiedUid] = useState(false);

  const filteredLogs = useMemo(() => {
    const weekRange = getBsWeekRange(anchorBsDate);
    const monthRange = getBsMonthRange(anchorBsDate);
    const customYm = `${customYear}-${pad2(customMonth)}`;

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
        if (dateScope === 'today' && log.bsDate !== anchorBsDate) {
          return false;
        }
        if (
          dateScope === 'week' &&
          (log.bsDate < weekRange.start || log.bsDate > weekRange.end)
        ) {
          return false;
        }
        if (dateScope === 'month' && log.bsYearMonth !== monthRange.yearMonth) {
          return false;
        }
        if (dateScope === 'custom_month' && log.bsYearMonth !== customYm) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.bsDate.localeCompare(a.bsDate));
  }, [
    teamLogs,
    selectedEmployeeId,
    selectedCategory,
    statusFilter,
    dateScope,
    anchorBsDate,
    customYear,
    customMonth,
  ]);

  const pendingApprovals = useMemo(
    () => filteredLogs.filter((l) => l.status === 'submitted'),
    [filteredLogs]
  );

  const statItems: StatCardItem[] = useMemo(() => {
    const totalMins = filteredLogs.reduce((s, l) => s + l.timeSpentMinutes, 0);
    const listedCount = filteredLogs.filter((l) => l.isListedTask).length;
    const listedPct =
      filteredLogs.length > 0 ? Math.round((listedCount / filteredLogs.length) * 100) : 0;
    const approvedCount = filteredLogs.filter((l) => l.status === 'reviewed').length;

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
        label: 'सूचीकृत कार्य अनुपात',
        value: `${toNepaliDigits(listedPct)}%`,
        detail: `सूचीकृत: ${toNepaliDigits(listedCount)} · अन्य: ${toNepaliDigits(
          filteredLogs.length - listedCount
        )}`,
        emphasis: 'crimson',
      },
      {
        label: 'स्वीकृति स्थिति',
        value: `${toNepaliDigits(pendingApprovals.length)} बाँकी`,
        detail: `स्वीकृत भइसकेका: ${toNepaliDigits(approvedCount)} कार्य`,
        emphasis: pendingApprovals.length > 0 ? 'amber' : 'emerald',
      },
    ];
  }, [subordinates.length, supervisor.department, filteredLogs, pendingApprovals.length]);

  const employeeChartData = useMemo(() => {
    const map = new Map<
      string,
      {
        name: string;
        listedMinutes: number;
        otherMinutes: number;
        taskCount: number;
        pendingCount: number;
      }
    >();

    for (const emp of subordinates) {
      map.set(emp.uid, {
        name: emp.name,
        listedMinutes: 0,
        otherMinutes: 0,
        taskCount: 0,
        pendingCount: 0,
      });
    }

    for (const log of filteredLogs) {
      const existing = map.get(log.userId) ?? {
        name: log.employeeName,
        listedMinutes: 0,
        otherMinutes: 0,
        taskCount: 0,
        pendingCount: 0,
      };
      if (log.isListedTask) {
        existing.listedMinutes += log.timeSpentMinutes;
      } else {
        existing.otherMinutes += log.timeSpentMinutes;
      }
      existing.taskCount += 1;
      if (log.status === 'submitted') {
        existing.pendingCount += 1;
      }
      map.set(log.userId, existing);
    }

    return Array.from(map.entries()).map(([uid, stats]) => ({
      uid,
      name: stats.name.split(' ').slice(0, 2).join(' '),
      fullName: stats.name,
      listedHours: Number((stats.listedMinutes / 60).toFixed(2)),
      otherHours: Number((stats.otherMinutes / 60).toFixed(2)),
      totalHours: Number(((stats.listedMinutes + stats.otherMinutes) / 60).toFixed(2)),
      taskCount: stats.taskCount,
      pendingCount: stats.pendingCount,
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

  const handleApproveAll = async () => {
    if (pendingApprovals.length === 0) return;
    setBatchApproving(true);
    setFeedback(null);
    try {
      await approveWorkLogsBatch(pendingApprovals, supervisor.uid);
      setFeedback(
        `${toNepaliDigits(pendingApprovals.length)} वटा पेश गरिएका कार्य विवरण स्वीकृत गरियो।`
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

  const years = useMemo(
    () => Array.from({ length: BS_MAX_YEAR - BS_MIN_YEAR + 1 }, (_, i) => BS_MIN_YEAR + i),
    []
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            {mode === 'reviews'
              ? 'कार्य विवरण समीक्षा तथा स्वीकृति'
              : 'सुपरीवेक्षक टोली कार्यबोझ विश्लेषण'}
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            तपाईंको मातहतका कर्मचारीहरूको दैनिक/साप्ताहिक कार्यबोझ, वि.सं. मिति अनुसार विश्लेषण र
            प्रतिवेदन स्वीकृति।
          </p>
        </div>

        {pendingApprovals.length > 0 && (
          <button
            type="button"
            disabled={batchApproving}
            onClick={handleApproveAll}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            सबै पेश गरिएका स्वीकृत गर्नुहोस् ({toNepaliDigits(pendingApprovals.length)})
          </button>
        )}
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
                कर्मचारीहरूले आफ्नो प्रोफाइल सेटअप वा सेटिङमा गएर सुपरीवेक्षक सूचीबाट{' '}
                <strong className="text-slate-900">{supervisor.name}</strong> छनोट गरेपछि उनीहरूको
                कार्य विवरण यहाँ स्वतः देखिनेछ।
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

      {/* Stacked Bar Chart (Shown in overview mode) */}
      {mode === 'overview' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                कर्मचारी अनुसार कार्यबोझ तुलना (सूचीकृत Vs अन्य कार्य)
              </h3>
              <p className="text-xs text-slate-500">
                {dateScope === 'custom_month'
                  ? formatBsYearMonth(`${customYear}-${pad2(customMonth)}`)
                  : `छनोट गरिएको अवधि अनुसार कुल कार्य घण्टा`}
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
                      name === 'listedHours' ? 'सूचीकृत कार्य' : 'अन्य काम',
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
                      val === 'listedHours' ? 'सूचीकृत कार्य (घण्टा)' : 'अन्य काम (घण्टा)'
                    }
                    wrapperStyle={{ fontSize: '12px' }}
                  />
                  <Bar
                    dataKey="listedHours"
                    stackId="workload"
                    fill="#1e3a8a"
                    radius={[0, 0, 0, 0]}
                    maxBarSize={42}
                  />
                  <Bar
                    dataKey="otherHours"
                    stackId="workload"
                    fill="#dc2626"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={42}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      )}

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
                  return (
                    <tr key={log.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 whitespace-nowrap font-medium text-slate-900">
                        {log.employeeName}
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
                          <span>{log.isListedTask ? 'सूचीकृत कार्य' : 'अन्य काम'}</span>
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
  );
};
