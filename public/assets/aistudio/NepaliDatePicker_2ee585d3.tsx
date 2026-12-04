import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, X } from 'lucide-react';
import {
  BS_MAX_YEAR,
  BS_MIN_YEAR,
  NEPALI_MONTHS,
  NEPALI_WEEKDAYS,
  formatBsDisplay,
  formatBsIso,
  getBsWeekdayIndex,
  getDaysInBsMonth,
  getTodayBs,
  parseBsDate,
  toNepaliDigits,
} from '../utils/nepaliCalendar';

export interface NepaliDatePickerProps {
  value: string; // YYYY-MM-DD in BS
  onChange: (bsDate: string) => void;
  label?: string;
  disabled?: boolean;
  id?: string;
  className?: string;
}

export const NepaliDatePicker: React.FC<NepaliDatePickerProps> = ({
  value,
  onChange,
  label,
  disabled = false,
  id,
  className = '',
}) => {
  const todayBs = useMemo(() => getTodayBs(), []);
  const activeParsed = useMemo(
    () => parseBsDate(value) ?? parseBsDate(todayBs) ?? { year: 2083, month: 8, day: 15 },
    [value, todayBs]
  );

  const [isOpen, setIsOpen] = useState(false);
  const [viewYear, setViewYear] = useState(activeParsed.year);
  const [viewMonth, setViewMonth] = useState(activeParsed.month);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) {
      setViewYear(activeParsed.year);
      setViewMonth(activeParsed.month);
    }
  }, [isOpen, activeParsed.year, activeParsed.month]);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };

    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const calendarCells = useMemo(() => {
    const firstDayIso = formatBsIso(viewYear, viewMonth, 1);
    const startWeekday = getBsWeekdayIndex(firstDayIso);
    const totalDays = getDaysInBsMonth(viewYear, viewMonth);

    const cells: Array<{ day: number | null; iso: string | null; weekday: number }> = [];
    for (let i = 0; i < startWeekday; i++) {
      cells.push({ day: null, iso: null, weekday: i });
    }
    for (let d = 1; d <= totalDays; d++) {
      const iso = formatBsIso(viewYear, viewMonth, d);
      cells.push({ day: d, iso, weekday: (startWeekday + d - 1) % 7 });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const handlePrevMonth = () => {
    if (viewMonth === 1) {
      if (viewYear > BS_MIN_YEAR) {
        setViewYear(viewYear - 1);
        setViewMonth(12);
      }
    } else {
      setViewMonth(viewMonth - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 12) {
      if (viewYear < BS_MAX_YEAR) {
        setViewYear(viewYear + 1);
        setViewMonth(1);
      }
    } else {
      setViewMonth(viewMonth + 1);
    }
  };

  const handleSelectDay = (iso: string) => {
    onChange(iso);
    setIsOpen(false);
  };

  const handleSelectToday = () => {
    const t = getTodayBs();
    const p = parseBsDate(t);
    if (p) {
      setViewYear(p.year);
      setViewMonth(p.month);
    }
    onChange(t);
    setIsOpen(false);
  };

  const years = useMemo(
    () => Array.from({ length: BS_MAX_YEAR - BS_MIN_YEAR + 1 }, (_, i) => BS_MIN_YEAR + i),
    []
  );

  const canGoPrev = !(viewYear === BS_MIN_YEAR && viewMonth === 1);
  const canGoNext = !(viewYear === BS_MAX_YEAR && viewMonth === 12);

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {label && (
        <label
          htmlFor={id}
          className="block text-xs font-medium text-slate-700 mb-1.5"
        >
          {label}
        </label>
      )}
      <button
        id={id}
        type="button"
        disabled={disabled}
        onClick={() => setIsOpen((prev) => !prev)}
        className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 hover:border-[#1e3a8a] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1e3a8a]/30 focus-visible:border-[#1e3a8a] disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed transition-colors"
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <CalendarIcon className="w-4 h-4 text-[#1e3a8a] shrink-0" />
          <span className="font-medium truncate">
            {formatBsDisplay(value)}
          </span>
        </span>
        <span className="font-mono-tabular text-xs text-slate-500 shrink-0">
          {value}
        </span>
      </button>

      {isOpen && (
        <>
          {/* Mobile backdrop */}
          <div
            className="fixed inset-0 bg-slate-900/40 z-40 sm:hidden"
            onClick={() => setIsOpen(false)}
          />
          <div
            role="dialog"
            aria-label="नेपाली पात्रो छनोट"
            className="fixed inset-x-4 top-1/2 -translate-y-1/2 sm:translate-y-0 sm:inset-x-auto sm:absolute sm:top-full sm:left-0 sm:mt-2 z-50 w-auto sm:w-80 bg-white border border-slate-200 rounded-xl shadow-lg p-4"
          >
            {/* Header Controls */}
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <button
                type="button"
                onClick={handlePrevMonth}
                disabled={!canGoPrev}
                aria-label="अघिल्लो महिना"
                className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-1.5">
                <select
                  aria-label="महिना छान्नुहोस्"
                  value={viewMonth}
                  onChange={(e) => setViewMonth(Number(e.target.value))}
                  className="px-2 py-1 text-sm font-semibold text-slate-900 bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:border-[#1e3a8a]"
                >
                  {NEPALI_MONTHS.map((mName, idx) => (
                    <option key={mName} value={idx + 1}>
                      {mName}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="वर्ष छान्नुहोस्"
                  value={viewYear}
                  onChange={(e) => setViewYear(Number(e.target.value))}
                  className="px-2 py-1 text-sm font-semibold text-slate-900 bg-slate-50 border border-slate-200 rounded-md tabular-nums focus:outline-none focus:border-[#1e3a8a]"
                >
                  {years.map((yr) => (
                    <option key={yr} value={yr}>
                      {toNepaliDigits(yr)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleNextMonth}
                  disabled={!canGoNext}
                  aria-label="अर्को महिना"
                  className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  aria-label="बन्द गर्नुहोस्"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 sm:hidden"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Weekday Header */}
            <div className="grid grid-cols-7 gap-1 mt-3 mb-1.5 text-center">
              {NEPALI_WEEKDAYS.map((wd, idx) => (
                <div
                  key={wd}
                  className={`text-[11px] font-semibold py-1 ${
                    idx === 6 ? 'text-[#dc2626]' : 'text-slate-500'
                  }`}
                >
                  {wd}
                </div>
              ))}
            </div>

            {/* Calendar Days */}
            <div className="grid grid-cols-7 gap-1">
              {calendarCells.map((cell, idx) => {
                if (!cell.day || !cell.iso) {
                  return <div key={`empty-${idx}`} className="h-9" />;
                }
                const isSelected = cell.iso === value;
                const isToday = cell.iso === todayBs;
                const isSaturday = cell.weekday === 6;

                return (
                  <button
                    key={cell.iso}
                    type="button"
                    onClick={() => handleSelectDay(cell.iso!)}
                    className={`h-9 rounded-lg text-sm font-medium tabular-nums flex items-center justify-center transition-colors ${
                      isSelected
                        ? 'bg-[#1e3a8a] text-white font-semibold'
                        : isToday
                        ? 'border border-[#dc2626] text-[#dc2626] bg-red-50/60 hover:bg-red-50'
                        : isSaturday
                        ? 'text-[#dc2626] hover:bg-red-50/60'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {toNepaliDigits(cell.day)}
                  </button>
                );
              })}
            </div>

            {/* Footer with Today button */}
            <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
              <span className="text-xs text-slate-500 truncate">
                आज: {formatBsDisplay(todayBs)}
              </span>
              <button
                type="button"
                onClick={handleSelectToday}
                className="px-3 py-1.5 text-xs font-semibold text-[#1e3a8a] bg-blue-50 hover:bg-blue-100 rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                आज (Today)
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
