import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, CheckCircle2, ClipboardCheck } from 'lucide-react';
import { submitWorkLogsBatch } from '../services/firestoreService';
import { WorkLog } from '../types';
import {
  NEPALI_WEEKDAYS,
  formatBsDisplay,
  formatDurationNepali,
  getBsWeekDates,
  getTodayBs,
  toNepaliDigits,
} from '../utils/nepaliCalendar';
import { NepaliDatePicker } from './NepaliDatePicker';
import { StatCardItem, StatGrid } from './StatGrid';

interface EmployeeDashboardProps {
  logs: WorkLog[];
  loading: boolean;
  onGoToLogs: () => void;
}

export const EmployeeDashboard: React.FC<EmployeeDashboardProps> = ({
  logs,
  loading,
  onGoToLogs,
}) => {
  const todayBs = useMemo(() => getTodayBs(), []);
  const [anchorBsDate, setAnchorBsDate] = useState(todayBs);
  const [submitting, setSubmitting] = useState(false);
  const [submitMessage, setSubmitMessage] = useState<string | null>(null);

  const weekDates = useMemo(() => getBsWeekDates(anchorBsDate), [anchorBsDate]);
  const weekStart = weekDates[0];
  const weekEnd = weekDates[6];

  const todayLogs = useMemo(
    () => logs.filter((l) => l.bsDate === todayBs),
    [logs, todayBs]
  );

  const weekLogs = useMemo(
    () => logs.filter((l) => l.bsDate >= weekStart && l.bsDate <= weekEnd),
    [logs, weekStart, weekEnd]
  );

  const draftWeekLogs = useMemo(
    () => weekLogs.filter((l) => l.status === 'draft'),
    [weekLogs]
  );

  const statItems: StatCardItem[] = useMemo(() => {
    const todayMins = todayLogs.reduce((s, l) => s + l.timeSpentMinutes, 0);
    const weekMins = weekLogs.reduce((s, l) => s + l.timeSpentMinutes, 0);
    const listedCount = weekLogs.filter((l) => l.isListedTask).length;
    const otherCount = weekLogs.length - listedCount;
    const listedPct =
      weekLogs.length > 0 ? Math.round((listedCount / weekLogs.length) * 100) : 0;

    const draftCount = weekLogs.filter((l) => l.status === 'draft').length;
    const submittedCount = weekLogs.filter((l) => l.status === 'submitted').length;
    const reviewedCount = weekLogs.filter((l) => l.status === 'reviewed').length;

    return [
      {
        label: 'आज सम्पन्न कार्य (वि.सं.)',
        value: `${toNepaliDigits(todayLogs.length)} कार्य`,
        detail: `${formatBsDisplay(todayBs)} · ${formatDurationNepali(todayMins)}`,
        emphasis: 'navy',
      },
      {
        label: 'यो हप्ताको जम्मा कार्य समय',
        value: `${toNepaliDigits((weekMins / 60).toFixed(1))} घण्टा`,
        detail: `${toNepaliDigits(weekLogs.length)} कार्य · ${formatDurationNepali(weekMins)}`,
        emphasis: 'default',
      },
      {
        label: 'सूचीकृत Vs अन्य कार्य',
        value: `${toNepaliDigits(listedPct)}% सूचीकृत`,
        detail: `सूचीकृत: ${toNepaliDigits(listedCount)} · अन्य: ${toNepaliDigits(otherCount)}`,
        emphasis: 'crimson',
      },
      {
        label: 'प्रतिवेदन पेश स्थिति (हप्ता)',
        value:
          draftCount > 0
            ? `${toNepaliDigits(draftCount)} मस्यौदा बाँकी`
            : weekLogs.length > 0
            ? 'सबै पेश गरियो'
            : 'विवरण खाली छ',
        detail: `पेश: ${toNepaliDigits(submittedCount)} · स्वीकृत: ${toNepaliDigits(reviewedCount)}`,
        emphasis: draftCount > 0 ? 'amber' : 'emerald',
      },
    ];
  }, [todayLogs, weekLogs, todayBs]);

  const weeklyBarData = useMemo(() => {
    return weekDates.map((dateIso, idx) => {
      const dayLogs = weekLogs.filter((l) => l.bsDate === dateIso);
      const totalMinutes = dayLogs.reduce((s, l) => s + l.timeSpentMinutes, 0);
      return {
        weekday: NEPALI_WEEKDAYS[idx],
        bsDate: dateIso,
        hours: Number((totalMinutes / 60).toFixed(2)),
        tasks: dayLogs.length,
      };
    });
  }, [weekDates, weekLogs]);

  const ratioPieData = useMemo(() => {
    const listedMins = weekLogs
      .filter((l) => l.isListedTask)
      .reduce((s, l) => s + l.timeSpentMinutes, 0);
    const otherMins = weekLogs
      .filter((l) => !l.isListedTask)
      .reduce((s, l) => s + l.timeSpentMinutes, 0);

    return [
      { name: 'सूचीकृत कार्य', value: listedMins, color: '#1e3a8a' },
      { name: 'अन्य काम', value: otherMins, color: '#dc2626' },
    ].filter((d) => d.value > 0);
  }, [weekLogs]);

  const handleSubmitWeek = async () => {
    if (draftWeekLogs.length === 0) return;
    setSubmitting(true);
    setSubmitMessage(null);
    try {
      await submitWorkLogsBatch(draftWeekLogs);
      setSubmitMessage(
        `${toNepaliDigits(draftWeekLogs.length)} वटा साप्ताहिक विवरण सुपरीवेक्षक समक्ष पेश गरियो।`
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            कर्मचारी कार्यबोझ ड्यासबोर्ड
          </h2>
          <p className="mt-1 text-sm text-slate-600 tabular-nums">
            साप्ताहिक अवधि: {formatBsDisplay(weekStart)} देखि {formatBsDisplay(weekEnd)} सम्म
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="w-60">
            <NepaliDatePicker value={anchorBsDate} onChange={setAnchorBsDate} />
          </div>

          {draftWeekLogs.length > 0 && (
            <button
              type="button"
              disabled={submitting}
              onClick={handleSubmitWeek}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#dc2626] hover:bg-red-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <ClipboardCheck className="w-4 h-4" />
              सुपरीवेक्षक समक्ष पेश गर्नुहोस् ({toNepaliDigits(draftWeekLogs.length)})
            </button>
          )}

          <button
            type="button"
            onClick={onGoToLogs}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-[#1e3a8a] hover:bg-blue-900 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            दैनिक विवरण भर्नुहोस्
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {submitMessage && (
        <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{submitMessage}</span>
        </div>
      )}

      <StatGrid items={statItems} />

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Weekly Bar Chart */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                साप्ताहिक कार्य समय र संख्या (आइत–शनि)
              </h3>
              <p className="text-xs text-slate-500">
                प्रत्येक दिनको जम्मा कार्य घण्टा र सम्पन्न कार्य संख्या
              </p>
            </div>
          </div>

          {loading ? (
            <div className="h-72 bg-slate-100 rounded-lg animate-pulse" />
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weeklyBarData} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="weekday" tick={{ fontSize: 12, fill: '#475569' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#475569' }} />
                  <Tooltip
                    formatter={(value: unknown, name: unknown) => {
                      if (name === 'hours') return [`${value} घण्टा`, 'कार्य समय'];
                      return [`${value} वटा`, 'कार्य संख्या'];
                    }}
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
                    formatter={(val) => (val === 'hours' ? 'लागेको समय (घण्टा)' : 'कार्य संख्या')}
                    wrapperStyle={{ fontSize: '12px' }}
                  />
                  <Bar dataKey="hours" fill="#1e3a8a" radius={[4, 4, 0, 0]} maxBarSize={32} />
                  <Bar dataKey="tasks" fill="#dc2626" radius={[4, 4, 0, 0]} maxBarSize={32} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Listed vs Other Pie Chart */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 flex flex-col">
          <h3 className="text-sm font-semibold text-slate-900">
            सूचीकृत Vs अन्य कार्य अनुपात
          </h3>
          <p className="text-xs text-slate-500">यस हप्तामा खर्च गरिएको समयका आधारमा</p>

          {loading ? (
            <div className="flex-1 mt-4 bg-slate-100 rounded-lg animate-pulse" />
          ) : ratioPieData.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-10">
              <p className="text-sm text-slate-500">यस हप्तामा कार्य विवरण अभिलेख गरिएको छैन।</p>
              <button
                type="button"
                onClick={onGoToLogs}
                className="mt-3 text-xs font-semibold text-[#1e3a8a] hover:underline"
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
    </div>
  );
};
