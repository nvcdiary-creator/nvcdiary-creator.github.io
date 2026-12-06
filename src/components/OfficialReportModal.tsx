import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Printer, X } from 'lucide-react';
import { WorkLog, getEffectiveTaskType } from '../types';
import { JurisdictionPeriodRow } from '../utils/complaintAnalytics';
import {
  formatBsDisplay,
  formatDurationNepali,
  getTodayBs,
  toNepaliDigits,
} from '../utils/nepaliCalendar';
import { CapacitySummary, DAY_TYPE_META } from '../utils/workloadCapacity';
import { NepalEmblem } from './NepalEmblem';

export interface OfficialReportData {
  reportTitle: string;
  periodLabel: string;
  subjectName: string;
  subjectDesignation: string;
  subjectDepartment: string;
  submittedByName: string;
  submittedByDesignation: string;
  certifiedByName: string;
  certifiedByDesignation: string;
  logs: WorkLog[];
  capacity: CapacitySummary;
  jurisdictionRows: JurisdictionPeriodRow[];
  workloadSummaryRows?: Array<{
    name: string;
    designation: string;
    department: string;
    taskCount: number;
    totalMinutes: number;
    utilizationPct: number;
    capacityLabel: string;
    complaintsPending: number;
  }>;
}

interface OfficialReportModalProps {
  report: OfficialReportData;
  onClose: () => void;
}

const STATUS_NEPALI: Record<WorkLog['status'], string> = {
  draft: 'मस्यौदा',
  submitted: 'पेश गरिएको',
  reviewed: 'स्वीकृत',
};

export const OfficialReportModal: React.FC<OfficialReportModalProps> = ({
  report,
  onClose,
}) => {
  useEffect(() => {
    document.body.classList.add('printing-report');
    return () => {
      document.body.classList.remove('printing-report');
    };
  }, []);

  const todayBs = formatBsDisplay(getTodayBs(), { includeWeekday: true });
  const totalMinutes = report.logs.reduce((s, l) => s + l.timeSpentMinutes, 0);
  const totalReceived = report.jurisdictionRows.reduce((s, r) => s + r.received, 0);
  const totalSettled = report.jurisdictionRows.reduce((s, r) => s + r.settled, 0);
  const totalClosing = report.jurisdictionRows.reduce((s, r) => s + r.closing, 0);
  const totalOpening = report.jurisdictionRows.reduce((s, r) => s + r.opening, 0);
  const totalPool = totalOpening + totalReceived;
  const overallSettlementRate =
    totalPool > 0
      ? Math.round((totalSettled / totalPool) * 100)
      : totalSettled > 0
        ? 100
        : 0;

  const sortedLogs = [...report.logs].sort((a, b) => a.bsDate.localeCompare(b.bsDate));

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="आधिकारिक कार्यबोझ प्रतिवेदन"
      className="official-print-backdrop fixed inset-0 z-50 bg-slate-900/60 overflow-y-auto p-4 sm:p-6"
    >
      {/* Print Controls Bar */}
      <div className="print:hidden max-w-4xl mx-auto mb-4 bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-slate-900">
            आधिकारिक सरकारी प्रतिवेदन पूर्वावलोकन (A4 प्रिन्ट / PDF)
          </p>
          <p className="text-xs text-slate-500">
            प्रिन्ट संवादबाट &ldquo;Save as PDF&rdquo; छानेर सिधै आधिकारिक PDF सुरक्षित गर्न सकिन्छ।
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1e3a8a] hover:bg-blue-900 rounded-lg cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            प्रिन्ट / PDF डाउनलोड
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
            बन्द
          </button>
        </div>
      </div>

      {/* Printable Official A4 Sheet */}
      <div className="official-print-sheet max-w-4xl mx-auto bg-white border border-slate-300 rounded-xl p-6 sm:p-10 text-slate-900 space-y-6">
        {/* Official Letterhead */}
        <div className="border-b-2 border-[#1e3a8a] pb-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <NepalEmblem className="w-16 h-16 shrink-0" />
            <div>
              <p className="text-xs font-semibold text-[#dc2626]">नेपाल सरकार</p>
              <h1 className="text-lg sm:text-xl font-bold text-[#1e3a8a]">
                राष्ट्रिय सतर्कता केन्द्र
              </h1>
              <p className="text-xs text-slate-600">
                National Vigilance Centre · सिहंदरबार, काठमाडौँ
              </p>
            </div>
          </div>
          <div className="text-right text-xs text-slate-600">
            <p className="font-semibold text-slate-900">{report.reportTitle}</p>
            <p className="mt-1">तयार मिति: {todayBs}</p>
          </div>
        </div>

        {/* Metadata Block */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-slate-50 border border-slate-200 rounded-lg p-3.5">
          <div>
            <p className="text-slate-500">कर्मचारी / एकाइ</p>
            <p className="font-semibold text-slate-900 mt-0.5">{report.subjectName}</p>
          </div>
          <div>
            <p className="text-slate-500">पद / स्तर</p>
            <p className="font-semibold text-slate-900 mt-0.5">{report.subjectDesignation}</p>
          </div>
          <div>
            <p className="text-slate-500">शाखा</p>
            <p className="font-semibold text-slate-900 mt-0.5">{report.subjectDepartment}</p>
          </div>
          <div>
            <p className="text-slate-500">प्रतिवेदन अवधि (वि.सं.)</p>
            <p className="font-semibold text-[#1e3a8a] mt-0.5 tabular-nums">
              {report.periodLabel}
            </p>
          </div>
        </div>

        {/* Key Metrics Summary */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs print-avoid-break">
          <div className="border border-slate-200 rounded-lg p-3">
            <p className="text-slate-500">कुल कार्य र समय</p>
            <p className="text-sm font-bold text-slate-900 mt-1 tabular-nums">
              {toNepaliDigits(report.logs.length)} कार्य · {formatDurationNepali(totalMinutes)}
            </p>
          </div>
          <div className="border border-slate-200 rounded-lg p-3">
            <p className="text-slate-500">सरकारी नमूना र क्षमता</p>
            <p className="text-sm font-bold text-[#1e3a8a] mt-1 tabular-nums">
              {toNepaliDigits(report.capacity.utilizationPct)}% ({report.capacity.label})
            </p>
          </div>
          <div className="border border-slate-200 rounded-lg p-3">
            <p className="text-slate-500">कार्यदिन / बिदा / काज</p>
            <p className="text-sm font-bold text-slate-900 mt-1 tabular-nums">
              कार्य: {toNepaliDigits(report.capacity.workingDaysCount)} · {DAY_TYPE_META.leave.shortLabel}:{' '}
              {toNepaliDigits(report.capacity.leaveDays)} · {DAY_TYPE_META.kaaj.shortLabel}:{' '}
              {toNepaliDigits(report.capacity.kaajDays)}
            </p>
          </div>
          <div className="border border-slate-200 rounded-lg p-3">
            <p className="text-slate-500">उजुरी फर्छ्यौट दर</p>
            <p className="text-sm font-bold text-emerald-700 mt-1 tabular-nums">
              {toNepaliDigits(overallSettlementRate)}% (बाँकी: {toNepaliDigits(totalClosing)})
            </p>
          </div>
        </div>

        {/* Optional Team Summary Table (for Supervisor / Admin reports) */}
        {report.workloadSummaryRows && report.workloadSummaryRows.length > 0 && (
          <div className="space-y-2 print-avoid-break">
            <h2 className="text-sm font-bold text-slate-900">
              १. कर्मचारी अनुसार कार्यबोझ सारांश
            </h2>
            <table className="w-full border-collapse border border-slate-300 text-xs">
              <thead>
                <tr className="bg-slate-100 text-slate-700">
                  <th className="border border-slate-300 px-2.5 py-2 text-left">नाम र पद</th>
                  <th className="border border-slate-300 px-2.5 py-2 text-left">शाखा</th>
                  <th className="border border-slate-300 px-2.5 py-2 text-right">कार्य</th>
                  <th className="border border-slate-300 px-2.5 py-2 text-right">कुल समय</th>
                  <th className="border border-slate-300 px-2.5 py-2 text-right">क्षमता (%)</th>
                  <th className="border border-slate-300 px-2.5 py-2 text-right">बाँकी उजुरी</th>
                </tr>
              </thead>
              <tbody>
                {report.workloadSummaryRows.map((row, idx) => (
                  <tr key={`${row.name}-${idx}`}>
                    <td className="border border-slate-300 px-2.5 py-1.5">
                      <span className="font-semibold">{row.name}</span> ({row.designation})
                    </td>
                    <td className="border border-slate-300 px-2.5 py-1.5">{row.department}</td>
                    <td className="border border-slate-300 px-2.5 py-1.5 text-right tabular-nums">
                      {toNepaliDigits(row.taskCount)}
                    </td>
                    <td className="border border-slate-300 px-2.5 py-1.5 text-right tabular-nums">
                      {formatDurationNepali(row.totalMinutes)}
                    </td>
                    <td className="border border-slate-300 px-2.5 py-1.5 text-right tabular-nums">
                      {toNepaliDigits(row.utilizationPct)}% ({row.capacityLabel})
                    </td>
                    <td className="border border-slate-300 px-2.5 py-1.5 text-right tabular-nums">
                      {toNepaliDigits(row.complaintsPending)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Jurisdiction Complaint Progress Table */}
        {report.jurisdictionRows.length > 0 && (
          <div className="space-y-2 print-avoid-break">
            <h2 className="text-sm font-bold text-slate-900">
              {report.workloadSummaryRows ? '२.' : '१.'} मन्त्रालय / निकाय अनुसार उजुरी फर्छ्यौट प्रगति
            </h2>
            <table className="w-full border-collapse border border-slate-300 text-xs">
              <thead>
                <tr className="bg-slate-100 text-slate-700">
                  <th className="border border-slate-300 px-2.5 py-2 text-left">
                    मन्त्रालय / निकाय / प्रदेश
                  </th>
                  <th className="border border-slate-300 px-2 py-2 text-right">अघिल्लो मौज्दात</th>
                  <th className="border border-slate-300 px-2 py-2 text-right">थप प्राप्त (+)</th>
                  <th className="border border-slate-300 px-2 py-2 text-right">फर्छ्यौट (-)</th>
                  <th className="border border-slate-300 px-2 py-2 text-right">बाँकी मौज्दात</th>
                  <th className="border border-slate-300 px-2 py-2 text-right">फर्छ्यौट दर (%)</th>
                </tr>
              </thead>
              <tbody>
                {report.jurisdictionRows.map((row) => (
                  <tr key={row.jurisdiction.id}>
                    <td className="border border-slate-300 px-2.5 py-1.5 font-medium">
                      {row.jurisdiction.jurisdictionName} ({row.jurisdiction.jurisdictionType})
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right tabular-nums">
                      {toNepaliDigits(row.opening)}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right tabular-nums">
                      +{toNepaliDigits(row.received)}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right tabular-nums">
                      -{toNepaliDigits(row.settled)}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right tabular-nums font-bold">
                      {toNepaliDigits(row.closing)}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right tabular-nums font-semibold">
                      {toNepaliDigits(row.settlementRatePct)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Detailed Work Log Table */}
        <div className="space-y-2">
          <h2 className="text-sm font-bold text-slate-900">
            सम्पादित कार्य विवरण तालिका ({toNepaliDigits(sortedLogs.length)} अभिलेख)
          </h2>
          {sortedLogs.length === 0 ? (
            <p className="text-xs text-slate-500 border border-slate-200 rounded-lg p-4 text-center">
              छनोट गरिएको अवधिमा कुनै कार्य अभिलेख फेला परेन।
            </p>
          ) : (
            <table className="w-full border-collapse border border-slate-300 text-xs">
              <thead>
                <tr className="bg-slate-100 text-slate-700">
                  <th className="border border-slate-300 px-2 py-2 text-left whitespace-nowrap">
                    मिति (वि.सं.)
                  </th>
                  <th className="border border-slate-300 px-2 py-2 text-left">कर्मचारी</th>
                  <th className="border border-slate-300 px-2 py-2 text-left">कार्य विवरण र वर्ग</th>
                  <th className="border border-slate-300 px-2 py-2 text-right">संख्या</th>
                  <th className="border border-slate-300 px-2 py-2 text-right">समय</th>
                  <th className="border border-slate-300 px-2 py-2 text-left">स्थिति</th>
                </tr>
              </thead>
              <tbody>
                {sortedLogs.map((log) => {
                  const tType = getEffectiveTaskType(log);
                  const typeLabel =
                    tType === 'listed'
                      ? 'सूचीकृत'
                      : tType === 'complaint'
                        ? 'उजुरी छानविन'
                        : 'अन्य';
                  return (
                    <tr key={log.id} className="print-avoid-break">
                      <td className="border border-slate-300 px-2 py-1.5 whitespace-nowrap tabular-nums">
                        {formatBsDisplay(log.bsDate)}
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5 whitespace-nowrap">
                        {log.employeeName}
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5">
                        <div className="font-medium text-slate-900">{log.taskTitle}</div>
                        <div className="text-[11px] text-slate-500">
                          {typeLabel} · {log.category}
                          {log.remarks ? ` · ${log.remarks}` : ''}
                        </div>
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5 text-right tabular-nums">
                        {toNepaliDigits(log.quantity)}
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5 text-right tabular-nums whitespace-nowrap">
                        {formatDurationNepali(log.timeSpentMinutes)}
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5 whitespace-nowrap">
                        {STATUS_NEPALI[log.status]}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Official Signature Block */}
        <div className="pt-8 grid grid-cols-1 sm:grid-cols-2 gap-10 border-t border-slate-200 print-avoid-break text-xs">
          <div className="space-y-6">
            <p className="font-bold text-slate-900">पेश गर्ने (Submitted By)</p>
            <div className="pt-6 border-b border-slate-400 w-56" />
            <div className="space-y-0.5 text-slate-700">
              <p>
                नाम: <strong className="text-slate-900">{report.submittedByName}</strong>
              </p>
              <p>पद: {report.submittedByDesignation}</p>
              <p>शाखा: {report.subjectDepartment}</p>
              <p>मिति: ..............................</p>
            </div>
          </div>

          <div className="space-y-6 sm:pl-12">
            <p className="font-bold text-slate-900">प्रमाणित गर्ने (Certified By)</p>
            <div className="pt-6 border-b border-slate-400 w-56" />
            <div className="space-y-0.5 text-slate-700">
              <p>
                नाम: <strong className="text-slate-900">{report.certifiedByName}</strong>
              </p>
              <p>पद: {report.certifiedByDesignation}</p>
              <p>शाखा / निकाय: राष्ट्रिय सतर्कता केन्द्र</p>
              <p>मिति: ..............................</p>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
