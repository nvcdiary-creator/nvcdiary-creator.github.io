import { AttendanceDayType, AttendanceLog, WorkLog } from '../types';
import {
  addDaysBs,
  getBsWeekdayIndex,
  getTodayBs,
  parseBsDate,
} from './nepaliCalendar';

export type CapacityLevel = 'light' | 'normal' | 'balanced' | 'overloaded' | 'none';

export interface CapacitySummary {
  actualMinutes: number;
  expectedMinutes: number;
  workingDaysCount: number;
  leaveDays: number;
  kaajDays: number;
  holidayDays: number;
  utilizationPct: number;
  level: CapacityLevel;
  label: string;
  badgeClass: string;
  barClass: string;
}

export const DAY_TYPE_META: Record<
  AttendanceDayType,
  { label: string; shortLabel: string; colorClass: string }
> = {
  working: {
    label: 'नियमित कार्यदिन',
    shortLabel: 'कार्यदिन',
    colorClass: 'text-slate-700 bg-slate-100 border-slate-200',
  },
  leave: {
    label: 'बिदा (Leave)',
    shortLabel: 'बिदा',
    colorClass: 'text-amber-800 bg-amber-50 border-amber-200',
  },
  kaaj: {
    label: 'काज / फिल्ड भ्रमण (Kaaj)',
    shortLabel: 'काज',
    colorClass: 'text-[#1e3a8a] bg-blue-50 border-blue-200',
  },
  holiday: {
    label: 'सार्वजनिक बिदा (Holiday)',
    shortLabel: 'सार्वजनिक बिदा',
    colorClass: 'text-purple-800 bg-purple-50 border-purple-200',
  },
};

/**
 * Nepal Government official daily office minutes for a BS date:
 * - Saturday (weekday 6): 0 mins (साप्ताहिक बिदा)
 * - Friday (weekday 5): 300 mins (5 hours, १०:००–३:००)
 * - Sun–Thu (weekdays 0–4):
 *   - कार्तिक १६ – माघ १५ (Winter): 360 mins (6 hours, १०:००–४:००)
 *   - माघ १६ – कार्तिक १५ (Summer/Regular): 420 mins (7 hours, १०:००–५:००)
 */
export function getStandardOfficeMinutesForBsDate(bsDate: string): {
  minutes: number;
  seasonLabel: string;
  isSaturday: boolean;
} {
  const parsed = parseBsDate(bsDate);
  if (!parsed) {
    return { minutes: 420, seasonLabel: 'नमूना ७ घण्टा', isSaturday: false };
  }

  const weekday = getBsWeekdayIndex(bsDate);
  if (weekday === 6) {
    return { minutes: 0, seasonLabel: 'शनिबार (साप्ताहिक बिदा)', isSaturday: true };
  }
  if (weekday === 5) {
    return { minutes: 300, seasonLabel: 'शुक्रबार (५ घण्टा)', isSaturday: false };
  }

  const isWinter =
    (parsed.month === 7 && parsed.day >= 16) ||
    parsed.month === 8 ||
    parsed.month === 9 ||
    (parsed.month === 10 && parsed.day <= 15);

  return isWinter
    ? { minutes: 360, seasonLabel: 'जाडो समय (कार्तिक १६–माघ १५ · ६ घण्टा)', isSaturday: false }
    : { minutes: 420, seasonLabel: 'नियमित समय (माघ १६–कार्तिक १५ · ७ घण्टा)', isSaturday: false };
}

export function classifyCapacityLevel(
  utilizationPct: number,
  expectedMinutes: number,
  actualMinutes: number
): {
  level: CapacityLevel;
  label: string;
  badgeClass: string;
  barClass: string;
} {
  if (expectedMinutes <= 0 && actualMinutes <= 0) {
    return {
      level: 'none',
      label: 'अपेक्षित कार्यसमय शून्य',
      badgeClass: 'text-slate-600 bg-slate-100 border-slate-200',
      barClass: 'bg-slate-400',
    };
  }
  if (expectedMinutes <= 0 && actualMinutes > 0) {
    return {
      level: 'overloaded',
      label: 'अतिरिक्त / बिदा कार्य',
      badgeClass: 'text-[#dc2626] bg-red-50 border-red-200',
      barClass: 'bg-[#dc2626]',
    };
  }
  if (utilizationPct > 110) {
    return {
      level: 'overloaded',
      label: 'अत्यधिक कार्यबोझ (Overloaded)',
      badgeClass: 'text-[#dc2626] bg-red-50 border-red-200',
      barClass: 'bg-[#dc2626]',
    };
  }
  if (utilizationPct >= 85) {
    return {
      level: 'balanced',
      label: 'सन्तुलित कार्यबोझ',
      badgeClass: 'text-emerald-800 bg-emerald-50 border-emerald-200',
      barClass: 'bg-emerald-600',
    };
  }
  if (utilizationPct >= 60) {
    return {
      level: 'normal',
      label: 'सामान्य कार्यबोझ',
      badgeClass: 'text-[#1e3a8a] bg-blue-50 border-blue-200',
      barClass: 'bg-[#1e3a8a]',
    };
  }
  return {
    level: 'light',
    label: 'न्यून कार्यबोझ',
    badgeClass: 'text-amber-800 bg-amber-50 border-amber-200',
    barClass: 'bg-amber-500',
  };
}

/**
 * Enumerate BS dates from startBs to endBs inclusive (capped at 400 days to avoid runaway loops).
 */
export function enumerateBsDateRange(startBs: string, endBs: string): string[] {
  if (!parseBsDate(startBs) || !parseBsDate(endBs) || startBs > endBs) {
    return [];
  }
  const dates: string[] = [];
  let cursor = startBs;
  for (let i = 0; i < 400; i++) {
    dates.push(cursor);
    if (cursor >= endBs) break;
    cursor = addDaysBs(cursor, 1);
  }
  return dates;
}

export interface ComputeCapacityInput {
  logs: WorkLog[];
  attendanceLogs: AttendanceLog[];
  startBs?: string;
  endBs?: string;
  clampEndToToday?: boolean;
}

export function computeWorkloadCapacity({
  logs,
  attendanceLogs,
  startBs,
  endBs,
  clampEndToToday = true,
}: ComputeCapacityInput): CapacitySummary {
  const actualMinutes = logs.reduce((sum, l) => sum + l.timeSpentMinutes, 0);

  const attendanceByDate = new Map<string, AttendanceDayType>();
  for (const att of attendanceLogs) {
    attendanceByDate.set(att.bsDate, att.dayType);
  }

  let effectiveDates: string[] = [];
  if (startBs && endBs) {
    const todayBs = getTodayBs();
    let effectiveEnd = endBs;
    if (clampEndToToday && startBs <= todayBs && todayBs < endBs) {
      effectiveEnd = todayBs;
    }
    effectiveDates = enumerateBsDateRange(startBs, effectiveEnd);
  } else {
    // 'all' scope: evaluate across every unique BS date present in logs or attendance
    const uniqueDates = new Set<string>();
    for (const l of logs) uniqueDates.add(l.bsDate);
    for (const a of attendanceLogs) uniqueDates.add(a.bsDate);
    effectiveDates = Array.from(uniqueDates).sort();
  }

  let expectedMinutes = 0;
  let workingDaysCount = 0;
  let leaveDays = 0;
  let kaajDays = 0;
  let holidayDays = 0;

  for (const bsDate of effectiveDates) {
    const std = getStandardOfficeMinutesForBsDate(bsDate);
    const dayType = attendanceByDate.get(bsDate) ?? 'working';

    if (dayType === 'leave') {
      leaveDays += 1;
      continue;
    }
    if (dayType === 'holiday') {
      holidayDays += 1;
      continue;
    }
    if (dayType === 'kaaj') {
      kaajDays += 1;
    }

    if (std.minutes > 0) {
      expectedMinutes += std.minutes;
      workingDaysCount += 1;
    }
  }

  const utilizationPct =
    expectedMinutes > 0
      ? Math.round((actualMinutes / expectedMinutes) * 100)
      : actualMinutes > 0
        ? 100
        : 0;

  const meta = classifyCapacityLevel(utilizationPct, expectedMinutes, actualMinutes);

  return {
    actualMinutes,
    expectedMinutes,
    workingDaysCount,
    leaveDays,
    kaajDays,
    holidayDays,
    utilizationPct,
    ...meta,
  };
}
