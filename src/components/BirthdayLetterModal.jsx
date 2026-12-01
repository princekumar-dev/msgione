import { createPortal } from 'react-dom';
import { Cake, Heart, Sparkles, X, Check } from 'lucide-react';
import apiClient from '../utils/apiClient.js';

export default function BirthdayLetterModal({ isOpen, onClose, user, notificationId, onAcknowledged }) {
  if (!isOpen) return null;

  const firstName = (user?.name || 'Friend').split(' ')[0];
  const todayLabel = new Date().toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  const handleAcknowledge = async () => {
    if (notificationId) {
      try {
        await apiClient.post(`/api/birthday/acknowledge/${notificationId}`);
        window.dispatchEvent(new CustomEvent('msgione:badgesUpdated'));
      } catch {
        // ignore
      }
    }
    onAcknowledged?.();
    onClose?.();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-[#3B1D2A]/35 backdrop-blur-sm animate-fadeIn"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-md rounded-[30px] overflow-hidden shadow-[0_24px_70px_rgba(190,24,93,0.22)] border border-[#F5C6D6] bg-gradient-to-br from-[#FFF9FB] via-[#FDF0F5] to-[#FCE4EE] text-[#4A2535] animate-slideUp"
      >
        {/* Soft pearlescent glow accents */}
        <div className="pointer-events-none absolute -top-16 -right-16 w-48 h-48 rounded-full bg-[#F9A8D4]/25 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-16 -left-16 w-48 h-48 rounded-full bg-[#FDE68A]/25 blur-2xl" />

        {/* Close button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close birthday letter"
          className="absolute top-4 right-4 z-10 w-8 h-8 rounded-full bg-white/80 hover:bg-white border border-[#F5C6D6] text-[#9D4E6D] flex items-center justify-center transition-colors shadow-sm"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Letter Header */}
        <div className="relative px-7 pt-7 pb-4 text-center border-b border-[#F4D0DF]/70">
          <div className="mx-auto mb-3 w-14 h-14 rounded-full bg-gradient-to-br from-[#F9A8D4] via-[#F472B6] to-[#E879A9] p-0.5 shadow-[0_6px_18px_rgba(244,114,182,0.35)]">
            <div className="w-full h-full rounded-full bg-gradient-to-br from-[#FFF5F8] to-[#FCE7F3] flex items-center justify-center">
              <Cake className="h-6 w-6 text-[#C24178]" />
            </div>
          </div>
          <p className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/80 border border-[#F4C7D8] text-[10px] font-bold tracking-[0.16em] uppercase text-[#B54877] shadow-sm">
            <Sparkles className="h-3 w-3 text-[#E879A9]" /> From MSGI ONE Family
          </p>
          <h2 className="mt-3 text-2xl font-black tracking-tight text-[#5E233C]">
            Happy Birthday, {firstName}!
          </h2>
          <p className="mt-0.5 text-[11px] font-medium text-[#9D5B78]">{todayLabel}</p>
        </div>

        {/* Letter Body */}
        <div className="relative px-7 py-6">
          <div className="rounded-2xl bg-white/75 backdrop-blur-sm border border-[#F5D0DF] p-5 shadow-inner space-y-3 text-[13.5px] leading-relaxed text-[#5C2B40]">
            <p className="font-semibold text-[#8E355B]">Dear {user?.name || firstName},</p>
            <p>
              Wishing you a calm, joyful, and unforgettable birthday! Everyone across the{' '}
              <span className="font-bold text-[#B54877]">MSGI ONE</span> community—students, faculty,
              and alumni—is celebrating you today.
            </p>
            <p>
              May the year ahead bring you meaningful connections, bold milestones, good health,
              and moments that make you smile.
            </p>
            <div className="pt-2 flex items-center justify-between text-xs font-semibold text-[#9D4E6D]">
              <span className="inline-flex items-center gap-1.5">
                <Heart className="h-3.5 w-3.5 fill-[#F472B6] text-[#E15B97]" /> With warm wishes,
              </span>
              <span className="font-bold text-[#7A2E4D]">MSGI ONE Family</span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleAcknowledge}
            className="mt-5 w-full py-3 rounded-2xl bg-gradient-to-r from-[#EC7CA8] via-[#E56997] to-[#D95B8A] hover:brightness-105 text-white text-xs font-bold tracking-wide shadow-[0_8px_20px_rgba(229,105,151,0.32)] flex items-center justify-center gap-2 transition-all active:scale-[0.99]"
          >
            <Check className="h-4 w-4" /> Acknowledge &amp; Thank MSGI ONE
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
