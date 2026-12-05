import { ComplaintDailyLog, ComplaintJurisdiction } from '../types';
import {
  NEPALI_MONTHS,
  enumerateBsYearMonthsBetween,
  getFiscalYearRange,
  getBsFiscalYearForDate,
  getTodayBs,
  toNepaliDigits,
} from './nepaliCalendar';

export interface JurisdictionPeriodRow {
  jurisdiction: ComplaintJurisdiction;
  opening: number;
  received: number;
  settled: number;
  closing: number;
  settlementRatePct: number;
}

export interface MonthlyComplaintTrendPoint {
  yearMonth: string;
  monthLabel: string;
  opening: number;
  received: number;
  settled: number;
  closing: number;
  settlementRatePct: number;
}

export function computeJurisdictionPeriodBreakdown(
  jurisdictions: ComplaintJurisdiction[],
  allComplaintLogs: ComplaintDailyLog[],
  startBs?: string,
  endBs?: string
): JurisdictionPeriodRow[] {
  return jurisdictions.map((jur) => {
    const logsForJur = allComplaintLogs.filter((c) => c.jurisdictionId === jur.id);

    const priorLogs = startBs
      ? logsForJur.filter((c) => c.bsDate < startBs)
      : [];
    const opening =
      jur.initialPendingCount +
      priorLogs.reduce((s, c) => s + c.receivedCount, 0) -
      priorLogs.reduce((s, c) => s + c.settledCount, 0);

    const periodLogs = logsForJur.filter((c) => {
      if (startBs && c.bsDate < startBs) return false;
      if (endBs && c.bsDate > endBs) return false;
      return true;
    });

    const received = periodLogs.reduce((s, c) => s + c.receivedCount, 0);
    const settled = periodLogs.reduce((s, c) => s + c.settledCount, 0);
    const closing = opening + received - settled;
    const totalPool = opening + received;
    const settlementRatePct =
      totalPool > 0
        ? Math.round((settled / totalPool) * 100)
        : settled > 0
          ? 100
          : 0;

    return {
      jurisdiction: jur,
      opening,
      received,
      settled,
      closing,
      settlementRatePct,
    };
  });
}

export function computeComplaintMonthlyTrend(
  jurisdictions: ComplaintJurisdiction[],
  allComplaintLogs: ComplaintDailyLog[],
  yearMonths?: string[]
): MonthlyComplaintTrendPoint[] {
  let months = yearMonths;
  if (!months || months.length === 0) {
    const todayBs = getTodayBs();
    const fy = getBsFiscalYearForDate(todayBs);
    const fyRange = getFiscalYearRange(fy);
    months = fyRange.yearMonths;
  }

  // Ensure chronological order
  const orderedMonths = [...months].sort();
  if (orderedMonths.length === 0) return [];

  const firstYm = orderedMonths[0];
  const baseInitial = jurisdictions.reduce((s, j) => s + j.initialPendingCount, 0);

  let runningBalance = baseInitial;
  for (const log of allComplaintLogs) {
    if (log.bsYearMonth < firstYm) {
      runningBalance += log.receivedCount - log.settledCount;
    }
  }

  return orderedMonths.map((ym) => {
    const monthLogs = allComplaintLogs.filter((c) => c.bsYearMonth === ym);
    const opening = runningBalance;
    const received = monthLogs.reduce((s, c) => s + c.receivedCount, 0);
    const settled = monthLogs.reduce((s, c) => s + c.settledCount, 0);
    const closing = opening + received - settled;
    runningBalance = closing;

    const pool = opening + received;
    const settlementRatePct =
      pool > 0 ? Math.round((settled / pool) * 100) : settled > 0 ? 100 : 0;

    const y = Number(ym.slice(0, 4));
    const m = Number(ym.slice(5, 7));
    const monthName = NEPALI_MONTHS[m - 1] || ym;

    return {
      yearMonth: ym,
      monthLabel: `${monthName} ${toNepaliDigits(String(y).slice(2))}`,
      opening,
      received,
      settled,
      closing,
      settlementRatePct,
    };
  });
}

export function resolveTrendYearMonths(
  startBs?: string,
  endBs?: string,
  explicitYearMonths?: string[]
): string[] {
  if (explicitYearMonths && explicitYearMonths.length > 0) {
    return explicitYearMonths;
  }
  if (startBs && endBs) {
    const startYm = startBs.slice(0, 7);
    const endYm = endBs.slice(0, 7);
    if (startYm === endYm) {
      // Single month selected: show full fiscal year containing that month for meaningful trend line
      const fy = getBsFiscalYearForDate(startBs);
      return getFiscalYearRange(fy).yearMonths;
    }
    return enumerateBsYearMonthsBetween(startYm, endYm);
  }
  const fy = getBsFiscalYearForDate(getTodayBs());
  return getFiscalYearRange(fy).yearMonths;
}
