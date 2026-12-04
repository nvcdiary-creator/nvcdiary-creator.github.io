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
import { ArrowRight, CheckCircle2, ClipboardCheck, Scale } from 'lucide-react';
import {
  submitComplaintDailyLogsBatch,
  submitWorkLogsBatch,
} from '../services/firestoreService';
import {
  ComplaintDailyLog,
  ComplaintJurisdiction,
  WorkLog,
  getEffectiveTaskType,
} from '../types';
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
  jurisdictions: ComplaintJurisdiction[];
  complaintLogs: ComplaintDailyLog[];
  loading: boolean;
  onGoToLogs: () => void;
  onGoToComplaints: () => void;
}

export const EmployeeDashboard: React.FC<EmployeeDashboardProps> = ({
  logs,
  jurisdictions,
  complaintLogs,
  loading,
  onGoToLogs,
  onGoToComplaints,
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

  const weekComplaintLogs = useMemo(
    () => complaintLogs.filter((c) => c.bsDate >= weekStart && c.bsDate <= weekEnd),
    [complaintLogs, weekStart, weekEnd]
  );

  const draftWeekLogs = useMemo(
    () => weekLogs.filter((l) => l.status === 'draft'),
    [weekLogs]
  );
  const draftWeekComplaints = useMemo(
    () => weekComplaintLogs.filter((c) => c.status === 'draft'),
    [weekComplaintLogs]
  );
  const totalDraftCount = draftWeekLogs.length + draftWeekComplaints.length;

  const statItems: StatCardItem[] = useMemo(() => {
    const todayMins = todayLogs.reduce((s, l) => s + l.timeSpentMinutes, 0);
    const weekMins = weekLogs.reduce((s, l) => s + l.timeSpentMinutes, 0);
    const listedCount = weekLogs.filter((l) => getEffectiveTaskType(l) === 'listed').length;
    const complaintTaskCount = weekLogs.filter(
      (l) => getEffectiveTaskType(l) === 'complaint'
    ).length;
    const otherCount = weekLogs.length - listedCount - complaintTaskCount;
    const listedPct =
      weekLogs.length > 0 ? Math.round((listedCount / weekLogs.length) * 100) : 0;

    const draftCount = draftWeekLogs.length + draftWeekComplaints.length;
    const submittedCount =
      weekLogs.filter((l) => l.status === 'submitted').length +
      weekComplaintLogs.filter((c) => c.status === 'submitted').length;
    const reviewedCount =
      weekLogs.filter((l) => l.status === 'reviewed').length +
      weekComplaintLogs.filter((c) => c.status === 'reviewed').length;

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
        label: 'सूचीकृत · उजुरी · अन्य कार्य',
        value: `${toNepaliDigits(listedPct)}% सूचीकृत`,
        detail: `सूचीकृत: ${toNepaliDigits(listedCount)} · उजुरी: ${toNepaliDigits(
          complaintTaskCount
        )} · अन्य: ${toNepaliDigits(otherCount)}`,
        emphasis: 'crimson',
      },
      {
        label: 'प्रतिवेदन पेश स्थिति (हप्ता)',
        value:
          draftCount > 0
            ? `${toNepaliDigits(draftCount)} मस्यौदा बाँकी`
            : weekLogs.length + weekComplaintLogs.length > 0
              ? 'सबै पेश गरियो'
              : 'विवरण खाली छ',
        detail: `पेश: ${toNepaliDigits(submittedCount)} · स्वीकृत: ${toNepaliDigits(
          reviewedCount
        )}`,
        emphasis: draftCount > 0 ? 'amber' : 'emerald',
      },
    ];
  }, [
    todayLogs,
    weekLogs,
    weekComplaintLogs,
    draftWeekLogs.length,
    draftWeekComplaints.length,
    todayBs,
  ]);

  const complaintMetrics = useMemo(() => {
    const initialSum = jurisdictions.reduce((s, j) => s + j.initialPendingCount, 0);
    const totalReceivedAll = complaintLogs.reduce((s, c) => s + c.receivedCount, 0);
    const totalSettledAll = complaintLogs.reduce((s, c) => s + c.settledCount, 0);
    const currentPending = initialSum + totalReceivedAll - totalSettledAll;

    const weekReceived = weekComplaintLogs.reduce((s, c) => s + c.receivedCount, 0);
    const weekSettled = weekComplaintLogs.reduce((s, c) => s + c.settledCount, 0);
    const weekComplaintMins = weekLogs
      .filter((l) => getEffectiveTaskType(l) === 'complaint')
      .reduce((s, l) => s + l.timeSpentMinutes, 0);

    return {
      currentPending,
      weekReceived,
      weekSettled,
      weekComplaintMins,
      totalReceivedAll,
      totalSettledAll,
    };
  }, [jurisdictions, complaintLogs, weekComplaintLogs, weekLogs]);

  const complaintStatItems: StatCardItem[] = useMemo(
    () => [
      {
        label: 'हालको बाँकी उजुरी मौज्दात',
        value: `${toNepaliDigits(complaintMetrics.currentPending)} उजुरी`,
        detail: `${toNepaliDigits(jurisdictions.length)} मन्त्रालय / निकाय / प्रदेश`,
        emphasis: complaintMetrics.currentPending > 0 ? 'crimson' : 'emerald',
      },
      {
        label: 'यो हप्ता प्राप्त उजुरी (+)',
        value: `+${toNepaliDigits(complaintMetrics.weekReceived)}`,
        detail: `कुल प्राप्त: ${toNepaliDigits(complaintMetrics.totalReceivedAll)}`,
        emphasis: 'navy',
      },
      {
        label: 'यो हप्ता फर्छ्यौट उजुरी (-)',
        value: `-${toNepaliDigits(complaintMetrics.weekSettled)}`,
        detail: `कुल फर्छ्यौट: ${toNepaliDigits(complaintMetrics.totalSettledAll)}`,
        emphasis: 'emerald',
      },
      {
        label: 'उजुरी छानविन कार्य समय (हप्ता)',
        value: `${toNepaliDigits((complaintMetrics.weekComplaintMins / 60).toFixed(1))} घण्टा`,
        detail: formatDurationNepali(complaintMetrics.weekComplaintMins),
        emphasis: 'default',
      },
    ],
    [complaintMetrics, jurisdictions.length]
  );

  const weeklyBarData = useMemo(() => {
    return weekDates.map((dateIso, idx) => {
      const dayLogs = weekLogs.filter((l) => l.bsDate === dateIso);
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
        weekday: NEPALI_WEEKDAYS[idx],
        bsDate: dateIso,
        listedHours: Number((listedMinutes / 60).toFixed(2)),
        complaintHours: Number((complaintMinutes / 60).toFixed(2)),
        otherHours: Number((otherMinutes / 60).toFixed(2)),
      };
    });
  }, [weekDates, weekLogs]);

  const weeklyComplaintBarData = useMemo(() => {
    return weekDates.map((dateIso, idx) => {
      const dayCmp = weekComplaintLogs.filter((c) => c.bsDate === dateIso);
      return {
        weekday: NEPALI_WEEKDAYS[idx],
        bsDate: dateIso,
        received: dayCmp.reduce((s, c) => s + c.receivedCount, 0),
        settled: dayCmp.reduce((s, c) => s + c.settledCount, 0),
      };
    });
  }, [weekDates, weekComplaintLogs]);

  const ratioPieData = useMemo(() => {
    const listedMins = weekLogs
      .filter((l) => getEffectiveTaskType(l) === 'listed')
      .reduce((s, l) => s + l.timeSpentMinutes, 0);
    const complaintMins = weekLogs
      .filter((l) => getEffectiveTaskType(l) === 'complaint')
      .reduce((s, l) => s + l.timeSpentMinutes, 0);
    const otherMins = weekLogs
      .filter((l) => getEffectiveTaskType(l) === 'other')
      .reduce((s, l) => s + l.timeSpentMinutes, 0);

    return [
      { name: 'सूचीकृत कार्य', value: listedMins, color: '#1e3a8a' },
      { name: 'उजुरी छानविन कार्य', value: complaintMins, color: '#0f766e' },
      { name: 'अन्य काम', value: otherMins, color: '#dc2626' },
    ].filter((d) => d.value > 0);
  }, [weekLogs]);

  const stageBreakdown = useMemo(() => {
    const map = new Map<string, { stage: string; count: number; minutes: number }>();
    for (const log of weekLogs) {
      if (getEffectiveTaskType(log) !== 'complaint') continue;
      const stage = log.complaintStage || log.taskTitle;
      const prev = map.get(stage) ?? { stage, count: 0, minutes: 0 };
      prev.count += log.quantity;
      prev.minutes += log.timeSpentMinutes;
      map.set(stage, prev);
    }
    return Array.from(map.values()).sort((a, b) => b.minutes - a.minutes);
  }, [weekLogs]);

  const jurisdictionRows = useMemo(() => {
    return jurisdictions.map((j) => {
      const allForJ = complaintLogs.filter((c) => c.jurisdictionId === j.id);
      const totalReceived = allForJ.reduce((s, c) => s + c.receivedCount, 0);
      const totalSettled = allForJ.reduce((s, c) => s + c.settledCount, 0);
      const weekMinutes = weekLogs
        .filter((l) => l.jurisdictionId === j.id)
        .reduce((s, l) => s + l.timeSpentMinutes, 0);
      return {
        ...j,
        totalReceived,
        totalSettled,
        pending: j.initialPendingCount + totalReceived - totalSettled,
        weekMinutes,
      };
    });
  }, [jurisdictions, complaintLogs, weekLogs]);

  const handleSubmitWeek = async () => {
    if (totalDraftCount === 0) return;
    setSubmitting(true);
    setSubmitMessage(null);
    try {
      await submitWorkLogsBatch(draftWeekLogs);
      await submitComplaintDailyLogsBatch(draftWeekComplaints);
      setSubmitMessage(
        `${toNepaliDigits(totalDraftCount)} वटा साप्ताहिक विवरण सुपरीवेक्षक समक्ष पेश गरियो।`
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

          {totalDraftCount > 0 && (
            <button
              type="button"
              disabled={submitting}
              onClick={handleSubmitWeek}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#dc2626] hover:bg-red-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <ClipboardCheck className="w-4 h-4" />
              सुपरीवेक्षक समक्ष पेश गर्नुहोस् ({toNepaliDigits(totalDraftCount)})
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

      {/* Charts Row 1: Weekly Task Hours Stacked + Ratio Pie */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                साप्ताहिक कार्य समय वितरण (आइत–शनि)
              </h3>
              <p className="text-xs text-slate-500">
                सूचीकृत कार्य, उजुरी छानविन कार्य र अन्य काम अनुसार दैनिक घण्टा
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
                    maxBarSize={32}
                  />
                  <Bar
                    dataKey="complaintHours"
                    stackId="hours"
                    fill="#0f766e"
                    maxBarSize={32}
                  />
                  <Bar
                    dataKey="otherHours"
                    stackId="hours"
                    fill="#dc2626"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={32}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 flex flex-col">
          <h3 className="text-sm font-semibold text-slate-900">
            कार्य प्रकार समय अनुपात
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

      {/* Complaint Tracking Section */}
      <div className="pt-2 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Scale className="w-4 h-4 text-[#1e3a8a]" />
            <h3 className="text-base font-bold text-slate-900">
              उजुरी प्राप्त, फर्छ्यौट तथा छानविन कार्य विश्लेषण
            </h3>
          </div>
          <button
            type="button"
            onClick={onGoToComplaints}
            className="text-xs font-semibold text-[#1e3a8a] hover:underline self-start sm:self-auto"
          >
            दैनिक उजुरी प्रविष्टि र मौज्दात व्यवस्थापन →
          </button>
        </div>

        <StatGrid items={complaintStatItems} />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5">
            <h4 className="text-sm font-semibold text-slate-900">
              साप्ताहिक उजुरी प्राप्त Vs फर्छ्यौट (आइत–शनि)
            </h4>
            <p className="text-xs text-slate-500 mb-4">
              प्रत्येक दिन प्राप्त (+) र फर्छ्यौट (-) उजुरी संख्या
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
                  <Bar dataKey="received" fill="#1e3a8a" radius={[4, 4, 0, 0]} maxBarSize={28} />
                  <Bar dataKey="settled" fill="#15803d" radius={[4, 4, 0, 0]} maxBarSize={28} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 flex flex-col">
            <h4 className="text-sm font-semibold text-slate-900">
              छानविन चरण अनुसार कार्यबोझ (यो हप्ता)
            </h4>
            <p className="text-xs text-slate-500 mb-4">
              उजुरी इन्ट्री, बैठक, माइन्युट, पत्राचार, टीप्पणी तथा कार्यान्वयन कार्य
            </p>
            {stageBreakdown.length === 0 ? (
              <div className="flex-1 flex items-center justify-center text-sm text-slate-500 py-10">
                यस हप्तामा उजुरी छानविन कार्य विवरण प्रविष्ट गरिएको छैन।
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

        {/* Jurisdiction Balance Table */}
        {jurisdictionRows.length > 0 && (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200">
              <h4 className="text-sm font-semibold text-slate-900">
                मन्त्रालय / निकाय / प्रदेश अनुसार उजुरी मौज्दात
              </h4>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[660px] text-left text-xs">
                <thead className="bg-slate-50 text-slate-500">
                  <tr>
                    <th className="px-5 py-2.5 font-semibold">निकाय / प्रदेश</th>
                    <th className="px-4 py-2.5 font-semibold text-right">सुरु मौज्दात</th>
                    <th className="px-4 py-2.5 font-semibold text-right">कुल प्राप्त (+)</th>
                    <th className="px-4 py-2.5 font-semibold text-right">कुल फर्छ्यौट (-)</th>
                    <th className="px-4 py-2.5 font-semibold text-right">बाँकी मौज्दात</th>
                    <th className="px-5 py-2.5 font-semibold text-right">साप्ताहिक छानविन समय</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {jurisdictionRows.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-2.5">
                        <span className="font-medium text-slate-900">
                          {row.jurisdictionName}
                        </span>
                        <span className="ml-2 text-xs text-slate-500">
                          · {row.jurisdictionType}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-slate-600">
                        {toNepaliDigits(row.initialPendingCount)}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-[#1e3a8a]">
                        +{toNepaliDigits(row.totalReceived)}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-emerald-700">
                        -{toNepaliDigits(row.totalSettled)}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums font-bold text-[#dc2626]">
                        {toNepaliDigits(row.pending)}
                      </td>
                      <td className="px-5 py-2.5 text-right tabular-nums text-slate-700">
                        {formatDurationNepali(row.weekMinutes)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
