import { useRef, useState } from 'react';
import { Check, ChevronRight, Send } from 'lucide-react';

export default function MsgiSwipeButton({
  onConfirm,
  label = 'Slide to confirm',
  confirmLabel = 'Release to confirm',
  loadingLabel = 'Processing…',
  completedLabel = 'Done',
  loading = false,
  completed = false,
  disabled = false,
  icon: Icon = Send,
  variant = 'teal', // 'teal' | 'pink'
  className = '',
}) {
  const trackRef = useRef(null);
  const startXRef = useRef(0);
  const maxTravelRef = useRef(0);
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);

  const isLocked = disabled || loading || completed;
  const thumbSize = 32; // w-8 h-8
  const pad = 4; // p-1

  const progress = maxTravelRef.current > 0 ? Math.min(1, dragX / maxTravelRef.current) : 0;
  const readyToTrigger = progress >= 0.76;

  const palettes = {
    pink: {
      track: 'bg-gradient-to-r from-[#FFF0F6] via-[#FDF2F8] to-[#FDECE6] dark:from-rose-950/45 dark:via-slate-900 dark:to-pink-950/35 border-[#F4C2D7] dark:border-rose-800/60',
      fill: 'from-[#F9A8D4]/45 via-[#EC7CA8]/35 to-[#F1A78C]/45',
      thumb: 'bg-gradient-to-br from-[#F472B6] via-[#EC7CA8] to-[#D95B8A] text-white shadow-[0_4px_14px_rgba(229,105,151,0.40)]',
      doneTrack: 'bg-gradient-to-r from-emerald-50 to-teal-50 border-emerald-200 text-emerald-700 dark:from-emerald-950/40 dark:to-teal-950/30 dark:border-emerald-800 dark:text-emerald-300',
      text: 'text-[#8B3A5C] dark:text-pink-200',
    },
    sponsor: {
      track: 'bg-gradient-to-r from-[#ECFDF5] via-[#F4FAF6] to-[#FEF7EE] dark:from-emerald-950/40 dark:via-slate-900 dark:to-amber-950/25 border-[#B7E4CE] dark:border-emerald-800/60',
      fill: 'from-[#34D399]/40 via-[#10B981]/30 to-[#F59E0B]/35',
      thumb: 'bg-gradient-to-br from-[#34D399] via-[#10B981] to-[#059669] text-white shadow-[0_4px_14px_rgba(16,185,129,0.36)]',
      doneTrack: 'bg-gradient-to-r from-emerald-50 to-teal-50 border-emerald-200 text-emerald-700 dark:from-emerald-950/40 dark:to-teal-950/30 dark:border-emerald-800 dark:text-emerald-300',
      text: 'text-[#065F46] dark:text-emerald-200',
    },
    project: {
      track: 'bg-gradient-to-r from-[#EBF6F5] via-[#F3F8FA] to-[#EEF2FF] dark:from-teal-950/40 dark:via-slate-900 dark:to-indigo-950/35 border-[#C4DFDC] dark:border-slate-700',
      fill: 'from-[#66C7C0]/40 via-[#387E89]/30 to-[#6366F1]/35',
      thumb: 'bg-gradient-to-br from-[#48B0A8] via-[#387E89] to-[#4338CA] text-white shadow-[0_4px_14px_rgba(56,126,137,0.36)]',
      doneTrack: 'bg-gradient-to-r from-emerald-50 to-teal-50 border-emerald-200 text-emerald-700 dark:from-emerald-950/40 dark:to-teal-950/30 dark:border-emerald-800 dark:text-emerald-300',
      text: 'text-[#2D6D76] dark:text-[#8DD7CF]',
    },
    teal: {
      track: 'bg-gradient-to-r from-[#E6F7F5] via-[#F2FAF9] to-[#FDF1EC] dark:from-teal-950/40 dark:via-slate-900 dark:to-orange-950/25 border-[#BFE3DF] dark:border-slate-700',
      fill: 'from-[#66C7C0]/45 via-[#387E89]/35 to-[#F1A78C]/45',
      thumb: 'bg-gradient-to-br from-[#66C7C0] via-[#387E89] to-[#2D6D76] text-white shadow-[0_4px_14px_rgba(56,126,137,0.36)]',
      doneTrack: 'bg-gradient-to-r from-emerald-50 to-teal-50 border-emerald-200 text-emerald-700 dark:from-emerald-950/40 dark:to-teal-950/30 dark:border-emerald-800 dark:text-emerald-300',
      text: 'text-[#265D66] dark:text-[#8DD7CF]',
    },
  };
  const palette = palettes[variant] || palettes.teal;

  const handlePointerDown = (e) => {
    if (isLocked || !trackRef.current) return;
    const rect = trackRef.current.getBoundingClientRect();
    maxTravelRef.current = Math.max(1, rect.width - thumbSize - pad * 2);
    startXRef.current = e.clientX - dragX;
    setDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e) => {
    if (!dragging || isLocked) return;
    const next = Math.max(0, Math.min(maxTravelRef.current, e.clientX - startXRef.current));
    setDragX(next);
  };

  const finishDrag = (e) => {
    if (!dragging) return;
    setDragging(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore if already released
    }
    if (maxTravelRef.current > 0 && dragX / maxTravelRef.current >= 0.76) {
      setDragX(0);
      onConfirm?.();
    } else {
      setDragX(0);
    }
  };

  if (completed) {
    return (
      <div
        className={`inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-full border text-xs font-bold ${palette.doneTrack} ${className}`}
      >
        <Check className="h-3.5 w-3.5" />
        <span>{completedLabel}</span>
      </div>
    );
  }

  const fillWidth = dragging || dragX > 0 ? `${Math.round(dragX + thumbSize + pad)}px` : '0px';

  return (
    <div
      ref={trackRef}
      role="button"
      tabIndex={isLocked ? -1 : 0}
      aria-label={label}
      onKeyDown={(e) => {
        if (!isLocked && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onConfirm?.();
        }
      }}
      className={`relative h-10 min-w-[210px] w-full sm:w-auto sm:min-w-[235px] rounded-full border p-1 flex items-center overflow-hidden select-none transition-colors ${palette.track} ${
        isLocked ? 'opacity-60 cursor-not-allowed' : ''
      } ${className}`}
    >
      {/* Fluid Curved Gradient Fill hugging the circular handle */}
      <div
        aria-hidden="true"
        style={{ width: fillWidth }}
        className={`pointer-events-none absolute inset-y-0 left-0 rounded-full bg-gradient-to-r ${palette.fill} ${
          dragging ? '' : 'transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]'
        }`}
      />

      {/* Center Label */}
      <div className="pointer-events-none relative z-10 w-full flex items-center justify-center pl-8 pr-3">
        <span
          className={`text-[11px] font-bold tracking-tight truncate transition-opacity duration-200 ${palette.text}`}
          style={{ opacity: Math.max(0.35, 1 - progress * 0.65) }}
        >
          {loading ? loadingLabel : readyToTrigger ? confirmLabel : label}
        </span>
        {!loading && !readyToTrigger && (
          <span className="ml-1 inline-flex items-center opacity-55">
            <ChevronRight className={`h-3 w-3 ${palette.text}`} />
          </span>
        )}
      </div>

      {/* Draggable Icon Handle */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        style={{
          transform: `translate3d(${dragX}px, 0, 0)`,
        }}
        className={`absolute left-1 top-1 z-20 w-8 h-8 rounded-full flex items-center justify-center touch-none cursor-grab active:cursor-grabbing ${
          palette.thumb
        } ${dragging ? 'scale-105' : 'transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]'}`}
      >
        <Icon className="h-3.5 w-3.5" />
      </div>
    </div>
  );
}
