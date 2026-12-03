import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ClipboardCheck, Clock3, Users } from 'lucide-react';
import { UserProfile, WorkLog } from '../types';
import {
  formatBsDisplay,
  formatDurationNepali,
  getBsWeekRange,
  getTodayBs,
  toNepaliDigits,
} from '../utils/nepaliCalendar';
import { NepaliDatePicker } from './NepaliDatePicker';
import { StatCardItem, StatGrid } from './StatGrid';

interface AdminDashboardProps {
  users: UserProfile[];
  logs: WorkLog[];
  loading: boolean;
  adminUid: string;
}

interface WorkloadRow {
  user: UserProfile;
  taskCount: number;
  totalMinutes: number;
  pendingCount: number;
  reviewedCount: number;
  teamSize: number;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  users,
  logs,
  loading,
  adminUid,
}) => {
  const [anchorBsDate, setAnchorBsDate] = useState(getTodayBs);
  const { start: weekStart, end: weekEnd } = useMemo(
    () => getBsWeekRange(anchorBsDate),
    [anchorBsDate]
  );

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
  const weeklyLogs = useMemo(
    () => logs.filter((log) => log.bsDate >= weekStart && log.bsDate <= weekEnd),
    [logs, weekStart, weekEnd]
  );

  const workloadRows = useMemo<WorkloadRow[]>(() => {
    return organizationUsers
      .map((user) => {
        const userLogs =
          user.role === 'supervisor'
            ? weeklyLogs.filter((log) => log.supervisorId === user.uid)
            : weeklyLogs.filter((log) => log.userId === user.uid);
        return {
          user,
          taskCount: userLogs.length,
          totalMinutes: userLogs.reduce((sum, log) => sum + log.timeSpentMinutes, 0),
          pendingCount: userLogs.filter((log) => log.status === 'submitted').length,
          reviewedCount: userLogs.filter((log) => log.status === 'reviewed').length,
          teamSize:
            user.role === 'supervisor'
              ? employees.filter((employee) => employee.supervisorId === user.uid).length
              : 0,
        };
      })
      .sort((a, b) => b.totalMinutes - a.totalMinutes || a.user.name.localeCompare(b.user.name));
  }, [organizationUsers, weeklyLogs, employees]);

  const statItems: StatCardItem[] = useMemo(() => {
    const totalMinutes = weeklyLogs.reduce((sum, log) => sum + log.timeSpentMinutes, 0);
    const pendingCount = weeklyLogs.filter((log) => log.status === 'submitted').length;
    return [
      {
        label: 'कर्मचारी',
        value: `${toNepaliDigits(employees.length)} जना`,
        detail: 'दर्ता भएका कर्मचारी',
        emphasis: 'navy',
      },
      {
        label: 'सुपरीवेक्षक',
        value: `${toNepaliDigits(supervisors.length)} जना`,
        detail: 'दर्ता भएका सुपरीवेक्षक',
        emphasis: 'default',
      },
      {
        label: 'यस हप्ताको कार्यभार',
        value: `${toNepaliDigits((totalMinutes / 60).toFixed(1))} घण्टा`,
        detail: `${toNepaliDigits(weeklyLogs.length)} अभिलेख · ${formatDurationNepali(totalMinutes)}`,
        emphasis: 'crimson',
      },
      {
        label: 'समीक्षा बाँकी',
        value: `${toNepaliDigits(pendingCount)} कार्य`,
        detail: 'सुपरीवेक्षकबाट समीक्षा हुन बाँकी',
        emphasis: pendingCount ? 'amber' : 'emerald',
      },
    ];
  }, [employees.length, supervisors.length, weeklyLogs]);

  const chartData = useMemo(
    () =>
      workloadRows
        .filter((row) => row.totalMinutes > 0)
        .slice(0, 10)
        .map((row) => ({
          name: row.user.name,
          hours: Number((row.totalMinutes / 60).toFixed(1)),
          role: row.user.role === 'supervisor' ? 'सुपरीवेक्षक टोली' : 'कर्मचारी',
        })),
    [workloadRows]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">समग्र कार्यबोझ ड्यासबोर्ड</h2>
          <p className="mt-1 text-sm text-slate-600">
            सबै कर्मचारी तथा सुपरीवेक्षकको साप्ताहिक कार्य विवरण
          </p>
        </div>
        <div className="w-full sm:w-60">
          <NepaliDatePicker value={anchorBsDate} onChange={setAnchorBsDate} />
        </div>
      </div>

      <p className="text-xs text-slate-500 tabular-nums">
        अवधि: {formatBsDisplay(weekStart)} देखि {formatBsDisplay(weekEnd)} सम्म
      </p>

      <StatGrid items={statItems} />

      <section className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex items-center gap-2 mb-4">
          <Clock3 className="w-4 h-4 text-[#1e3a8a]" />
          <div>
            <h3 className="text-sm font-semibold text-slate-900">सबैभन्दा बढी अभिलेखित कार्य समय</h3>
            <p className="text-xs text-slate-500">कर्मचारीको व्यक्तिगत र सुपरीवेक्षकको टोलीगत समय</p>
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
                  formatter={(value: unknown) => [`${value} घण्टा`, 'कार्य समय']}
                  labelFormatter={(label, payload) =>
                    payload?.[0]?.payload?.role
                      ? `${String(label)} · ${payload[0].payload.role}`
                      : String(label)
                  }
                  contentStyle={{ borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '12px' }}
                />
                <Bar dataKey="hours" name="कार्य समय" fill="#1e3a8a" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex items-center gap-2">
          <Users className="w-4 h-4 text-[#1e3a8a]" />
          <div>
            <h3 className="text-sm font-semibold text-slate-900">कर्मचारी तथा सुपरीवेक्षक विवरण</h3>
            <p className="text-xs text-slate-500">सुपरीवेक्षकको कार्यभार सम्बन्धित टोलीका अभिलेखबाट गणना गरिएको</p>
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
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-semibold">नाम / शाखा</th>
                  <th className="px-4 py-3 font-semibold">भूमिका</th>
                  <th className="px-4 py-3 font-semibold text-right">कार्य / टोली</th>
                  <th className="px-4 py-3 font-semibold text-right">कार्य समय</th>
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
