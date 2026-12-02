import { useState, useEffect, useRef } from 'react';
import { ChevronDown, Check, Calendar } from 'lucide-react';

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
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [open]);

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

      {open && (
        <div
          data-lenis-prevent
          className="absolute left-0 right-0 mt-1.5 z-50 rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-700 shadow-xl overflow-hidden animate-slideUp"
        >
          <div className="max-h-60 overflow-y-auto py-1">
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
                  className={`w-full px-3.5 py-2 text-left flex items-center justify-between gap-2 transition-colors ${
                    isActive
                      ? 'bg-[#387E89]/10 text-[#387E89] font-bold'
                      : 'text-[#26363A] dark:text-slate-200 hover:bg-[#F7F8F5] dark:hover:bg-slate-800'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm truncate">{opt.label}</p>
                    {opt.sublabel && (
                      <p className="text-[10px] font-semibold text-slate-400">
                        {opt.sublabel}
                      </p>
                    )}
                  </div>
                  {isActive && <Check className="h-3.5 w-3.5 text-[#387E89] flex-shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>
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
const DOB_YEARS = Array.from({ length: 75 }, (_, i) => {
  const y = String(CURRENT_YEAR - 14 - i);
  return { value: y, label: y };
});

export function MsgiDobSelector({ value, onChange }) {
  const parts = (value || '').split('-');
  const year = parts[0] && parts[0].length === 4 ? parts[0] : '';
  const month = parts[1] && parts[1].length === 2 ? parts[1] : '';
  const day = parts[2] && parts[2].length === 2 ? parts[2] : '';

  const maxDays =
    year && month ? new Date(Number(year), Number(month), 0).getDate() : 31;
  const days = Array.from({ length: maxDays }, (_, i) => {
    const d = String(i + 1).padStart(2, '0');
    return { value: d, label: d };
  });

  const emit = (nextY, nextM, nextD) => {
    const y = nextY || '2000';
    const m = nextM || '01';
    const maxD = new Date(Number(y), Number(m), 0).getDate();
    const clampedD = String(Math.min(Number(nextD || '01'), maxD)).padStart(2, '0');
    onChange(`${y}-${m}-${clampedD}`);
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
        options={MONTHS}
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
