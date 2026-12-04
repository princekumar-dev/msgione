import { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Check,
  Calendar,
  Clock,
  X,
} from 'lucide-react';

export const DEPARTMENT_OPTIONS = [
  { value: 'AI&DS', label: 'Artificial Intelligence & Data Science', sublabel: 'AI&DS' },
  { value: 'CSE', label: 'Computer Science & Engineering', sublabel: 'CSE' },
  { value: 'IT', label: 'Information Technology', sublabel: 'IT' },
  { value: 'EEE', label: 'Electrical & Electronics Engineering', sublabel: 'EEE' },
  { value: 'ECE', label: 'Electronics & Communication Engineering', sublabel: 'ECE' },
  { value: 'CIVIL', label: 'Civil Engineering', sublabel: 'CIVIL' },
  { value: 'MECH', label: 'Mechanical Engineering', sublabel: 'MECH' },
  { value: 'Machine Learning', label: 'Machine Learning', sublabel: 'AIML' },
  { value: 'Cyber Security', label: 'Cyber Security', sublabel: 'Cyber Security' },
];

export function MsgiSelect({
  value,
  onChange,
  options = [],
  placeholder = 'Select...',
  icon: Icon,
  compact = false,
  menuAlign = 'left',
}) {
  const [open, setOpen] = useState(false);
  const [menuPos, setMenuPos] = useState(null);
  const containerRef = useRef(null);
  const menuRef = useRef(null);

  const updateMenuPosition = useCallback(() => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openUpward = spaceBelow < 220 && spaceAbove > spaceBelow;
    const maxHeight = Math.max(120, Math.min(256, openUpward ? spaceAbove : spaceBelow));
    const maxW = Math.min(window.innerWidth - 24, 320);
    const minW = Math.min(rect.width, maxW);
    let left = menuAlign === 'right' ? rect.right - minW : rect.left;
    left = Math.max(12, Math.min(left, window.innerWidth - minW - 12));

    setMenuPos({
      openUpward,
      maxHeight,
      minWidth: minW,
      maxWidth: maxW,
      left,
      ...(openUpward
        ? { bottom: window.innerHeight - rect.top + 6 }
        : { top: rect.bottom + 6 }),
    });
  }, [menuAlign]);

  useEffect(() => {
    if (!open) return;
    updateMenuPosition();
    const handleOutside = (e) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target) &&
        (!menuRef.current || !menuRef.current.contains(e.target))
      ) {
        setOpen(false);
      }
    };
    const handleKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    window.addEventListener('resize', updateMenuPosition);
    window.addEventListener('scroll', updateMenuPosition, true);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('resize', updateMenuPosition);
      window.removeEventListener('scroll', updateMenuPosition, true);
    };
  }, [open, updateMenuPosition]);

  const normalized = options.map((opt) =>
    typeof opt === 'string' ? { value: opt, label: opt } : opt
  );
  const selected = normalized.find((o) => String(o.value) === String(value));
  const displayLabel = selected ? selected.label : value || placeholder;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`w-full flex items-center justify-between gap-2 rounded-2xl border bg-white/95 dark:bg-slate-800/90 text-left transition-all ${
          compact ? 'px-2.5 py-2.5 text-xs' : 'px-3.5 py-2.5 text-sm'
        } ${
          open
            ? 'border-[#387E89] ring-2 ring-[#387E89]/20'
            : 'border-[#E5EAE7] dark:border-slate-700 hover:border-[#387E89]/50'
        }`}
      >
        <span className="flex items-center gap-2 min-w-0">
          {Icon && <Icon className="h-4 w-4 text-[#387E89] flex-shrink-0" />}
          <span
            className={`truncate font-medium ${
              selected || value
                ? 'text-[#26363A] dark:text-white'
                : 'text-slate-400'
            }`}
          >
            {displayLabel}
          </span>
        </span>
        <ChevronDown
          className={`h-4 w-4 text-[#387E89] flex-shrink-0 transition-transform duration-200 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && menuPos && createPortal(
        <div
          ref={menuRef}
          data-lenis-prevent
          style={{
            position: 'fixed',
            left: `${menuPos.left}px`,
            minWidth: `${menuPos.minWidth}px`,
            maxWidth: `${menuPos.maxWidth}px`,
            ...(menuPos.openUpward
              ? { bottom: `${menuPos.bottom}px` }
              : { top: `${menuPos.top}px` }),
          }}
          className="z-[200] rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-[#DCE6E3] dark:border-slate-700 shadow-[0_14px_38px_rgba(38,54,58,0.18)] overflow-hidden animate-slideUp"
        >
          <div
            style={{ maxHeight: `${menuPos.maxHeight}px` }}
            className="overflow-y-auto no-scrollbar p-1.5 space-y-0.5"
          >
            {normalized.map((opt) => {
              const isActive = String(opt.value) === String(value);
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={`w-full px-3 py-2 rounded-xl text-left flex items-center justify-between gap-3 transition-colors ${
                    isActive
                      ? 'bg-[#EBF5F3] dark:bg-[#387E89]/25 text-[#2D6D76] dark:text-[#8DD7CF] font-bold'
                      : 'text-[#26363A] dark:text-slate-200 hover:bg-[#F7F8F5] dark:hover:bg-slate-800'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs sm:text-[13px] whitespace-normal leading-snug">{opt.label}</p>
                  </div>
                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    {opt.sublabel && (
                      <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${
                        isActive
                          ? 'bg-white/80 text-[#2D6D76] dark:bg-slate-800 dark:text-[#8DD7CF]'
                          : 'bg-[#F3F6F5] text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                      }`}>
                        {opt.sublabel}
                      </span>
                    )}
                    {isActive && <Check className="h-3.5 w-3.5 text-[#387E89] flex-shrink-0" />}
                  </div>
                </button>
              );
            })}
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

const MONTHS = [
  { value: '01', label: 'Jan' },
  { value: '02', label: 'Feb' },
  { value: '03', label: 'Mar' },
  { value: '04', label: 'Apr' },
  { value: '05', label: 'May' },
  { value: '06', label: 'Jun' },
  { value: '07', label: 'Jul' },
  { value: '08', label: 'Aug' },
  { value: '09', label: 'Sep' },
  { value: '10', label: 'Oct' },
  { value: '11', label: 'Nov' },
  { value: '12', label: 'Dec' },
];

const CURRENT_YEAR = new Date().getFullYear();
const DOB_YEARS = Array.from({ length: 101 }, (_, i) => {
  const y = String(CURRENT_YEAR - i);
  return { value: y, label: y };
});

export function MsgiDobSelector({ value, onChange }) {
  const parts = (value || '').split('-');
  const year = parts[0] && parts[0].length === 4 ? parts[0] : '';
  const month = parts[1] && parts[1].length === 2 ? parts[1] : '';
  const day = parts[2] && parts[2].length === 2 ? parts[2] : '';

  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;
  const currentDay = now.getDate();
  const isCurrentYear = Number(year) === currentYear;

  const availableMonths = isCurrentYear ? MONTHS.slice(0, currentMonth) : MONTHS;
  const daysInMonth =
    year && month ? new Date(Number(year), Number(month), 0).getDate() : 31;
  const maxDays =
    isCurrentYear && Number(month) === currentMonth
      ? Math.min(daysInMonth, currentDay)
      : daysInMonth;
  const days = Array.from({ length: maxDays }, (_, i) => {
    const d = String(i + 1).padStart(2, '0');
    return { value: d, label: d };
  });

  const emit = (nextY, nextM, nextD) => {
    const yNum = Number(nextY || '2000');
    const maxM = yNum === currentYear ? currentMonth : 12;
    const mNum = Math.min(Number(nextM || '01'), maxM);
    const m = String(mNum).padStart(2, '0');
    const monthDays = new Date(yNum, mNum, 0).getDate();
    const maxD =
      yNum === currentYear && mNum === currentMonth
        ? Math.min(monthDays, currentDay)
        : monthDays;
    const clampedD = String(Math.min(Number(nextD || '01'), maxD)).padStart(2, '0');
    onChange(`${String(yNum).padStart(4, '0')}-${m}-${clampedD}`);
  };

  return (
    <div className="grid grid-cols-[70px_1fr_86px] gap-1.5 items-center">
      <MsgiSelect
        compact
        value={day}
        onChange={(d) => emit(year, month, d)}
        options={days}
        placeholder="DD"
      />
      <MsgiSelect
        compact
        value={month}
        onChange={(m) => emit(year, m, day)}
        options={availableMonths}
        placeholder="Month"
        icon={Calendar}
      />
      <MsgiSelect
        compact
        value={year}
        onChange={(y) => emit(y, month, day)}
        options={DOB_YEARS}
        placeholder="YYYY"
      />
    </div>
  );
}

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const TIME_PRESETS = ['10:00 AM', '2:00 PM', '4:30 PM', '11:59 PM'];

function formatEventDateLabel(dateObj, timeLabel) {
  if (!dateObj || Number.isNaN(dateObj.getTime())) return '';
  const datePart = dateObj.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  return timeLabel ? `${datePart} · ${timeLabel}` : datePart;
}

function parseInitialDate(value) {
  if (!value) return null;
  const dateOnly = String(value).split('·')[0].trim();
  const parsed = new Date(dateOnly);
  if (!Number.isNaN(parsed.getTime())) {
    return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
  }
  return null;
}

function parseInitialTime(value) {
  if (!value) return '';
  const parts = String(value).split('·');
  if (parts.length > 1) return parts[1].trim();
  const timeMatch = String(value).match(/\b(\d{1,2}:\d{2}\s?(?:AM|PM|am|pm))\b/);
  return timeMatch ? timeMatch[1].toUpperCase() : '';
}

export function MsgiEventDatePicker({
  value,
  onChange,
  placeholder = 'Select date or deadline...',
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);

  const selectedDate = parseInitialDate(value);
  const [viewDate, setViewDate] = useState(() => {
    const base = selectedDate || new Date();
    return new Date(base.getFullYear(), base.getMonth(), 1);
  });
  const [timeStr, setTimeStr] = useState(() => parseInitialTime(value));

  useEffect(() => {
    setTimeStr(parseInitialTime(value));
    const parsed = parseInitialDate(value);
    if (parsed) {
      setViewDate(new Date(parsed.getFullYear(), parsed.getMonth(), 1));
    }
  }, [value]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const firstDayOffset = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const today = new Date();

  const applyDate = (nextDate, nextTime = timeStr) => {
    onChange(formatEventDateLabel(nextDate, nextTime));
  };

  const applyPresetOffset = (daysOffset) => {
    const target = new Date();
    target.setDate(target.getDate() + daysOffset);
    const clean = new Date(target.getFullYear(), target.getMonth(), target.getDate());
    setViewDate(new Date(clean.getFullYear(), clean.getMonth(), 1));
    applyDate(clean, timeStr);
  };

  const handleTimeSelect = (presetTime) => {
    const nextTime = timeStr === presetTime ? '' : presetTime;
    setTimeStr(nextTime);
    const target = selectedDate || new Date();
    const clean = new Date(target.getFullYear(), target.getMonth(), target.getDate());
    applyDate(clean, nextTime);
  };

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`w-full flex items-center justify-between gap-2 rounded-xl border bg-white px-3 py-2 text-left text-sm transition-all ${
          open
            ? 'border-[#387E89] ring-2 ring-[#387E89]/15'
            : 'border-[#DCE5E1] hover:border-[#9EB7B4]'
        }`}
      >
        <span className="flex items-center gap-2 min-w-0">
          <Calendar className="h-4 w-4 text-[#387E89] flex-shrink-0" />
          <span
            className={`truncate ${
              value ? 'text-[#26363A] font-medium' : 'text-slate-400'
            }`}
          >
            {value || placeholder}
          </span>
        </span>
        <span className="flex items-center gap-1 flex-shrink-0">
          {value && (
            <span
              role="button"
              tabIndex={0}
              onClick={(e) => {
                e.stopPropagation();
                setTimeStr('');
                onChange('');
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.stopPropagation();
                  setTimeStr('');
                  onChange('');
                }
              }}
              className="p-0.5 rounded-full text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
              title="Clear date"
            >
              <X className="h-3.5 w-3.5" />
            </span>
          )}
          <ChevronDown
            className={`h-4 w-4 text-[#697C80] transition-transform duration-150 ${
              open ? 'rotate-180 text-[#387E89]' : ''
            }`}
          />
        </span>
      </button>

      {open && (
        <div className="absolute right-0 sm:left-0 z-50 mt-1.5 w-[300px] rounded-2xl border border-[#DCE5E1] bg-white p-3.5 shadow-[0_16px_40px_rgba(38,54,58,0.16)]">
          {/* Quick Presets */}
          <div className="flex flex-wrap gap-1.5 pb-2.5 mb-2.5 border-b border-[#EBF0ED]">
            <button
              type="button"
              onClick={() => applyPresetOffset(0)}
              className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-[#F3F7F5] text-[#26363A] hover:bg-[#387E89] hover:text-white transition-colors"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => applyPresetOffset(1)}
              className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-[#F3F7F5] text-[#26363A] hover:bg-[#387E89] hover:text-white transition-colors"
            >
              Tomorrow
            </button>
            <button
              type="button"
              onClick={() => applyPresetOffset(7)}
              className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-[#F3F7F5] text-[#26363A] hover:bg-[#387E89] hover:text-white transition-colors"
            >
              Next Week
            </button>
            <button
              type="button"
              onClick={() => {
                setTimeStr('');
                onChange('Rolling / Open');
                setOpen(false);
              }}
              className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-[#EAF3F2] text-[#2F6A73] hover:bg-[#387E89] hover:text-white transition-colors"
            >
              Rolling
            </button>
          </div>

          {/* Month Header */}
          <div className="flex items-center justify-between mb-2">
            <button
              type="button"
              onClick={() => setViewDate(new Date(year, month - 1, 1))}
              className="p-1.5 rounded-lg text-[#566C70] hover:bg-[#F3F7F5] hover:text-[#26363A] transition-colors"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="text-xs font-bold text-[#26363A] tracking-tight">
              {viewDate.toLocaleDateString('en-US', {
                month: 'long',
                year: 'numeric',
              })}
            </span>
            <button
              type="button"
              onClick={() => setViewDate(new Date(year, month + 1, 1))}
              className="p-1.5 rounded-lg text-[#566C70] hover:bg-[#F3F7F5] hover:text-[#26363A] transition-colors"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {/* Weekday Labels */}
          <div className="grid grid-cols-7 gap-1 mb-1">
            {WEEKDAYS.map((wd) => (
              <div
                key={wd}
                className="text-center text-[10px] font-bold uppercase text-slate-400 py-1"
              >
                {wd}
              </div>
            ))}
          </div>

          {/* Calendar Grid */}
          <div className="grid grid-cols-7 gap-1">
            {Array.from({ length: firstDayOffset }).map((_, idx) => (
              <div key={`empty-${idx}`} />
            ))}
            {Array.from({ length: daysInMonth }, (_, i) => {
              const dayNum = i + 1;
              const cellDate = new Date(year, month, dayNum);
              const isToday =
                today.getFullYear() === year &&
                today.getMonth() === month &&
                today.getDate() === dayNum;
              const isSelected =
                selectedDate &&
                selectedDate.getFullYear() === year &&
                selectedDate.getMonth() === month &&
                selectedDate.getDate() === dayNum;

              return (
                <button
                  key={dayNum}
                  type="button"
                  onClick={() => applyDate(cellDate, timeStr)}
                  className={`h-8 rounded-lg text-xs font-semibold transition-all ${
                    isSelected
                      ? 'bg-[#387E89] text-white shadow-sm'
                      : isToday
                        ? 'bg-[#EAF3F2] text-[#2F6A73] ring-1 ring-[#387E89]/30 hover:bg-[#387E89]/15'
                        : 'text-[#26363A] hover:bg-[#F3F7F5]'
                  }`}
                >
                  {dayNum}
                </button>
              );
            })}
          </div>

          {/* Optional Time Selector */}
          <div className="mt-3 pt-2.5 border-t border-[#EBF0ED]">
            <div className="flex items-center justify-between mb-1.5">
              <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                <Clock className="h-3 w-3 text-[#387E89]" />
                Time (Optional)
              </span>
              {timeStr && (
                <button
                  type="button"
                  onClick={() => handleTimeSelect(timeStr)}
                  className="text-[10px] font-semibold text-slate-400 hover:text-rose-600"
                >
                  Clear time
                </button>
              )}
            </div>
            <div className="grid grid-cols-4 gap-1">
              {TIME_PRESETS.map((preset) => {
                const active = timeStr === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => handleTimeSelect(preset)}
                    className={`py-1 rounded-lg text-[10px] font-semibold border transition-colors ${
                      active
                        ? 'bg-[#387E89] text-white border-[#387E89]'
                        : 'bg-[#F7F9F8] text-[#4B6165] border-[#DCE5E1] hover:border-[#387E89]/50'
                    }`}
                  >
                    {preset}
                  </button>
                );
              })}
            </div>
            <div className="mt-2 flex items-center justify-end">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="px-3 py-1 rounded-lg bg-[#26363A] text-white text-[11px] font-semibold hover:bg-[#387E89] transition-colors"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
