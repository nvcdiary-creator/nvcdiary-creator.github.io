import { WorkLog, getEffectiveTaskType } from '../types';
import { JurisdictionPeriodRow } from './complaintAnalytics';
import { CapacitySummary } from './workloadCapacity';

function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(raw)) {
    return `"${raw.replace(/"/g, '""')}"`;
  }
  return raw;
}

export function downloadCsvFile(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number>>
): void {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  // UTF-8 BOM ensures Excel opens Nepali Unicode cleanly
  const csvContent = `\uFEFF${lines.join('\r\n')}`;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename.endsWith('.csv') ? filename : `${filename}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export interface WorkloadCsvRow {
  name: string;
  designation: string;
  department: string;
  roleLabel: string;
  taskCount: number;
  actualMinutes: number;
  capacity: CapacitySummary;
  complaintsReceived: number;
  complaintsSettled: number;
  complaintsPending: number;
  pendingApprovalCount: number;
}

export function exportWorkloadSummaryCsv(
  filename: string,
  periodLabel: string,
  items: WorkloadCsvRow[]
): void {
  const headers = [
    'अवधि',
    'कर्मचारी / सुपरीवेक्षक नाम',
    'पद',
    'शाखा',
    'भूमिका',
    'कार्य संख्या',
    'वास्तविक कार्य समय (घण्टा)',
    'वास्तविक कार्य समय (मिनेट)',
    'नमूना कार्य समय (घण्टा)',
    'कार्यबोझ क्षमता (%)',
    'क्षमता स्तर',
    'सक्रिय कार्यदिन',
    'बिदा (दिन)',
    'काज (दिन)',
    'सार्वजनिक बिदा (दिन)',
    'प्राप्त उजुरी (+)',
    'फर्छ्यौट उजुरी (-)',
    'बाँकी उजुरी मौज्दात',
    'स्वीकृति बाँकी अभिलेख',
  ];

  const rows = items.map((item) => [
    periodLabel,
    item.name,
    item.designation,
    item.department,
    item.roleLabel,
    item.taskCount,
    (item.actualMinutes / 60).toFixed(2),
    item.actualMinutes,
    (item.capacity.expectedMinutes / 60).toFixed(2),
    item.capacity.utilizationPct,
    item.capacity.label,
    item.capacity.workingDaysCount,
    item.capacity.leaveDays,
    item.capacity.kaajDays,
    item.capacity.holidayDays,
    item.complaintsReceived,
    item.complaintsSettled,
    item.complaintsPending,
    item.pendingApprovalCount,
  ]);

  downloadCsvFile(filename, headers, rows);
}

export interface BranchCsvRow {
  department: string;
  branchHeadName: string;
  staffCount: number;
  taskCount: number;
  totalMinutes: number;
  expectedMinutes: number;
  utilizationPct: number;
  receivedComplaints: number;
  settledComplaints: number;
  pendingComplaints: number;
  settlementRatePct: number;
}

export function exportBranchSummaryCsv(
  filename: string,
  periodLabel: string,
  items: BranchCsvRow[]
): void {
  const headers = [
    'अवधि',
    'शाखा',
    'शाखा प्रमुख',
    'जनशक्ति संख्या',
    'कार्य संख्या',
    'कुल कार्य समय (घण्टा)',
    'नमूना कार्य समय (घण्टा)',
    'कार्यबोझ क्षमता (%)',
    'प्राप्त उजुरी (+)',
    'फर्छ्यौट उजुरी (-)',
    'हालको बाँकी उजुरी',
    'उजुरी फर्छ्यौट दर (%)',
  ];

  const rows = items.map((b) => [
    periodLabel,
    b.department,
    b.branchHeadName,
    b.staffCount,
    b.taskCount,
    (b.totalMinutes / 60).toFixed(2),
    (b.expectedMinutes / 60).toFixed(2),
    b.utilizationPct,
    b.receivedComplaints,
    b.settledComplaints,
    b.pendingComplaints,
    b.settlementRatePct,
  ]);

  downloadCsvFile(filename, headers, rows);
}

export function exportJurisdictionSummaryCsv(
  filename: string,
  periodLabel: string,
  rowsData: JurisdictionPeriodRow[]
): void {
  const headers = [
    'अवधि',
    'मन्त्रालय / निकाय / प्रदेश',
    'प्रकार',
    'जिम्मेवार कर्मचारी',
    'अघिल्लो सरेको मौज्दात (Opening)',
    'अवधिमा थप प्राप्त (+)',
    'अवधिमा फर्छ्यौट (-)',
    'बाँकी मौज्दात (Closing)',
    'फर्छ्यौट दर (%)',
  ];

  const rows = rowsData.map((r) => [
    periodLabel,
    r.jurisdiction.jurisdictionName,
    r.jurisdiction.jurisdictionType,
    r.jurisdiction.employeeName,
    r.opening,
    r.received,
    r.settled,
    r.closing,
    r.settlementRatePct,
  ]);

  downloadCsvFile(filename, headers, rows);
}

export function exportDetailedWorkLogsCsv(
  filename: string,
  logs: WorkLog[]
): void {
  const headers = [
    'मिति (वि.सं.)',
    'कर्मचारी',
    'कार्य विवरण',
    'कार्य प्रकार',
    'कार्य वर्ग',
    'मन्त्रालय / निकाय',
    'छानविन चरण',
    'संख्या / पटक',
    'लागेको समय (मिनेट)',
    'लागेको समय (घण्टा)',
    'स्थिति',
    'कैफियत',
    'सुपरीवेक्षक टिप्पणी',
  ];

  const rows = logs.map((l) => {
    const tType = getEffectiveTaskType(l);
    const tLabel =
      tType === 'listed'
        ? 'सूचीकृत कार्य'
        : tType === 'complaint'
          ? 'उजुरी छानविन कार्य'
          : 'अन्य काम';
    const statusLabel =
      l.status === 'reviewed'
        ? 'स्वीकृत'
        : l.status === 'submitted'
          ? 'पेश गरिएको'
          : 'मस्यौदा';
    return [
      l.bsDate,
      l.employeeName,
      l.taskTitle,
      tLabel,
      l.category,
      l.jurisdictionName || '',
      l.complaintStage || '',
      l.quantity,
      l.timeSpentMinutes,
      (l.timeSpentMinutes / 60).toFixed(2),
      statusLabel,
      l.remarks,
      l.supervisorRemarks || '',
    ];
  });

  downloadCsvFile(filename, headers, rows);
}
