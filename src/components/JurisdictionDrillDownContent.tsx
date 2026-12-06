import React, { useMemo } from 'react';
import { Clock3, Scale } from 'lucide-react';
import {
  ComplaintDailyLog,
  WorkLog,
  getEffectiveTaskType,
} from '../types';
import { JurisdictionPeriodRow } from '../utils/complaintAnalytics';
import { formatBsDisplay, formatDurationNepali, toNepaliDigits } from '../utils/nepaliCalendar';

interface JurisdictionDrillDownContentProps {
  row: JurisdictionPeriodRow;
  workLogs: WorkLog[];
  complaintLogs: ComplaintDailyLog[];
  startBs?: string;
  endBs?: string;
  periodLabel: string;
}

export const JurisdictionDrillDownContent: React.FC<JurisdictionDrillDownContentProps> = ({
  row,
  workLogs,
  complaintLogs,
  startBs,
  endBs,
  periodLabel,
}) => {
  const scopedWorkLogs = useMemo(
    () =>
      workLogs
        .filter((l) => {
          if (l.jurisdictionId !== row.jurisdiction.id) return false;
          if (getEffectiveTaskType(l) !== 'complaint') return false;
          if (startBs && l.bsDate < startBs) return false;
          if (endBs && l.bsDate > endBs) return false;
          return true;
        })
        .sort((a, b) => b.bsDate.localeCompare(a.bsDate)),
    [workLogs, row.jurisdiction.id, startBs, endBs]
  );

  const scopedDailyEntries = useMemo(
    () =>
      complaintLogs
        .filter((c) => {
          if (c.jurisdictionId !== row.jurisdiction.id) return false;
          if (startBs && c.bsDate < startBs) return false;
          if (endBs && c.bsDate > endBs) return false;
          return true;
        })
        .sort((a, b) => b.bsDate.localeCompare(a.bsDate)),
    [complaintLogs, row.jurisdiction.id, startBs, endBs]
  );

  const totalMinutes = useMemo(
    () => scopedWorkLogs.reduce((s, l) => s + l.timeSpentMinutes, 0),
    [scopedWorkLogs]
  );

  const stageSummary = useMemo(() => {
    const map = new Map<string, { stage: string; count: number; minutes: number }>();
    for (const log of scopedWorkLogs) {
      const stage = log.complaintStage || log.taskTitle;
      const prev = map.get(stage) ?? { stage, count: 0, minutes: 0 };
      prev.count += log.quantity;
      prev.minutes += log.timeSpentMinutes;
      map.set(stage, prev);
    }
    return Array.from(map.values()).sort((a, b) => b.minutes - a.minutes);
  }, [scopedWorkLogs]);

  return (
    <div className="space-y-4">
      <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
          <span>जिम्मेवार कर्मचारी: <strong className="text-slate-900">{row.jurisdiction.employeeName}</strong></span>
          <span className="tabular-nums">{periodLabel}</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-2 border-t border-slate-100 tabular-nums">
          <div>
            <p className="text-[11px] text-slate-500">अघिल्लो मौज्दात</p>
            <p className="text-base font-bold text-slate-800">{toNepaliDigits(row.opening)}</p>
          </div>
          <div>
            <p className="text-[11px] text-slate-500">थप प्राप्त (+)</p>
            <p className="text-base font-bold text-[#1e3a8a]">+{toNepaliDigits(row.received)}</p>
          </div>
          <div>
            <p className="text-[11px] text-slate-500">फर्छ्यौट (-)</p>
            <p className="text-base font-bold text-emerald-700">-{toNepaliDigits(row.settled)}</p>
          </div>
          <div>
            <p className="text-[11px] text-slate-500">बाँकी मौज्दात</p>
            <p className="text-base font-bold text-[#dc2626]">{toNepaliDigits(row.closing)}</p>
          </div>
          <div>
            <p className="text-[11px] text-slate-500">फर्छ्यौट दर</p>
            <p className="text-base font-bold text-emerald-700">
              {toNepaliDigits(row.settlementRatePct)}%
            </p>
          </div>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Scale className="w-3.5 h-3.5 text-[#1e3a8a]" />
            <h4 className="text-xs font-semibold text-slate-900">
              दैनिक उजुरी प्राप्ति र फर्छ्यौट अभिलेख ({toNepaliDigits(scopedDailyEntries.length)})
            </h4>
          </div>
          <span className="text-xs text-slate-500 tabular-nums">
            छानविन समय: <strong className="text-slate-800">{formatDurationNepali(totalMinutes)}</strong>
          </span>
        </div>
        {scopedDailyEntries.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            यो अवधिमा दैनिक उजुरी प्राप्ति/फर्छ्यौट अभिलेख गरिएको छैन।
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {scopedDailyEntries.map((rec) => (
              <div
                key={rec.id}
                className="px-4 py-3 flex items-center justify-between gap-3 text-xs"
              >
                <div>
                  <p className="font-semibold text-slate-900 tabular-nums">
                    {formatBsDisplay(rec.bsDate)}
                  </p>
                  {rec.remarks && <p className="mt-0.5 text-slate-500">{rec.remarks}</p>}
                </div>
                <div className="tabular-nums font-semibold shrink-0">
                  <span className="text-[#1e3a8a]">+{toNepaliDigits(rec.receivedCount)}</span>
                  <span className="mx-1.5 text-slate-300">/</span>
                  <span className="text-emerald-700">-{toNepaliDigits(rec.settledCount)}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200">
          <h4 className="text-xs font-semibold text-slate-900">
            उजुरी छानविन कार्य चरण र समय ({toNepaliDigits(scopedWorkLogs.length)})
          </h4>
        </div>
        {stageSummary.length > 0 && (
          <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-100 flex flex-wrap gap-x-4 gap-y-1 text-xs">
            {stageSummary.map((st) => (
              <span key={st.stage} className="text-slate-600 tabular-nums">
                {st.stage}: <strong className="text-slate-900">{formatDurationNepali(st.minutes)}</strong>
              </span>
            ))}
          </div>
        )}
        {scopedWorkLogs.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            यो अवधिमा उजुरी छानविन कार्य विवरण अभिलेख गरिएको छैन।
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {scopedWorkLogs.map((log) => (
              <div
                key={log.id}
                className="px-4 py-3 flex items-start justify-between gap-3 text-xs"
              >
                <div>
                  <p className="font-semibold text-slate-900">{log.taskTitle}</p>
                  <p className="mt-0.5 text-slate-500 tabular-nums">
                    {formatBsDisplay(log.bsDate)}
                    {log.complaintStage && ` · ${log.complaintStage}`}
                  </p>
                  {log.remarks && <p className="mt-0.5 text-slate-600">{log.remarks}</p>}
                </div>
                <div className="inline-flex items-center gap-1 font-semibold text-[#1e3a8a] tabular-nums shrink-0">
                  <Clock3 className="w-3.5 h-3.5" />
                  <span>{formatDurationNepali(log.timeSpentMinutes)}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
