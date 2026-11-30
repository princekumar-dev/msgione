import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Cake, X, Gift, Check, ArrowRight } from 'lucide-react';
import apiClient from '../utils/apiClient.js';
import { getRoleLabel } from '../utils/auth.js';

export default function BirthdayAlertPopup({ user }) {
  const userId = user?.id || user?._id;
  const [birthdays, setBirthdays] = useState([]);
  const [visible, setVisible] = useState(false);
  const [wishedIds, setWishedIds] = useState({});

  const todayKey = new Date().toISOString().slice(0, 10);
  const storageKey = userId ? `msgione_bday_alert_${userId}_${todayKey}` : null;

  useEffect(() => {
    if (!userId || !storageKey) return;
    if (localStorage.getItem(storageKey) === 'dismissed') return;

    let active = true;
    apiClient
      .get('/api/birthday/today', { cache: false })
      .then((res) => {
        if (!active || !res?.success) return;
        const others = (res.birthdays || []).filter((b) => !b.isSelf);
        if (others.length > 0) {
          setBirthdays(others);
          setVisible(true);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [userId, storageKey]);

  const handleDismiss = () => {
    if (storageKey) localStorage.setItem(storageKey, 'dismissed');
    setVisible(false);
  };

  const handleWish = async (b) => {
    const uid = typeof b.userId === 'object' ? b.userId._id : b.userId;
    if (!uid || wishedIds[uid]) return;
    try {
      const res = await apiClient.post(`/api/birthday/${uid}/wish`);
      if (res.success) {
        setWishedIds((prev) => ({ ...prev, [uid]: true }));
      }
    } catch {
      // ignore
    }
  };

  if (!visible || birthdays.length === 0) return null;

  return (
    <div className="fixed bottom-24 right-4 md:bottom-8 md:right-24 z-[95] w-[calc(100vw-2rem)] max-w-sm animate-slideUp">
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-amber-200 dark:border-amber-800/60 shadow-2xl overflow-hidden">
        <div className="px-4 py-3 bg-gradient-to-r from-amber-500 via-rose-500 to-violet-600 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Cake className="h-4 w-4" />
            <span className="text-xs font-black tracking-wide uppercase">
              Birthday Alert · Today
            </span>
          </div>
          <button
            type="button"
            onClick={handleDismiss}
            className="p-1 rounded-full hover:bg-white/20 transition-colors"
            aria-label="Dismiss birthday alert"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 max-h-72 overflow-y-auto">
          {birthdays.slice(0, 3).map((b) => {
            const uid = typeof b.userId === 'object' ? b.userId._id : b.userId;
            const name = typeof b.userId === 'object' ? b.userId.name : b.userName;
            const role = typeof b.userId === 'object' ? b.userId.role : b.userRole;
            const photo = typeof b.userId === 'object' ? b.userId.profilePhoto : b.userPhoto;
            const isWished = b.isWished || wishedIds[uid];

            return (
              <div key={uid} className="flex items-center justify-between gap-2.5">
                <Link to={`/profile/${uid}`} onClick={handleDismiss} className="flex items-center gap-2.5 min-w-0">
                  <div className="p-0.5 rounded-full bg-gradient-to-tr from-amber-400 via-rose-500 to-violet-600 flex-shrink-0">
                    {photo ? (
                      <img src={photo} alt={name} className="w-9 h-9 rounded-full object-cover border border-white" />
                    ) : (
                      <div className="w-9 h-9 rounded-full bg-slate-900 text-white text-xs font-bold flex items-center justify-center border border-white">
                        {(name || 'U')[0].toUpperCase()}
                      </div>
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{name}</p>
                    <p className="text-[10px] text-slate-500 truncate">
                      {getRoleLabel(role)}
                      {b.isConnected ? ' · Connected' : ''}
                    </p>
                  </div>
                </Link>

                <button
                  type="button"
                  disabled={isWished}
                  onClick={() => handleWish(b)}
                  className={`px-2.5 py-1 rounded-xl text-[11px] font-bold flex items-center gap-1 flex-shrink-0 ${
                    isWished
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'btn-gold text-white'
                  }`}
                >
                  {isWished ? (
                    <>
                      <Check className="h-3 w-3" /> Wished
                    </>
                  ) : (
                    <>
                      <Gift className="h-3 w-3" /> Wish 🎂
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>

        <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <button type="button" onClick={handleDismiss} className="text-[11px] font-semibold text-slate-500 hover:text-slate-700">
            Dismiss
          </button>
          <Link
            to="/birthday"
            onClick={handleDismiss}
            className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-900 dark:text-white hover:underline"
          >
            Celebrate all <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
      </div>
    </div>
  );
}

