import { useCallback, useEffect, useId, useRef, useState } from 'react';

const MSGI_S_PATH = 'M815,109 L804,121 L797,126 L787,130 L772,130 L727,115 L691,109 L653,110 L623,116 L593,128 L563,148 L544,167 L536,178 L526,197 L519,223 L520,252 L523,263 L531,280 L541,295 L553,309 L577,331 L621,362 L662,386 L733,424 L765,445 L785,466 L792,477 L796,489 L796,512 L789,530 L784,537 L769,552 L754,562 L735,571 L709,578 L691,580 L624,579 L623,580 L659,589 L701,590 L723,587 L744,582 L784,566 L812,548 L828,533 L836,523 L850,495 L853,479 L853,465 L849,446 L840,427 L828,411 L811,395 L771,368 L678,316 L639,292 L618,277 L594,254 L582,237 L574,217 L573,192 L577,176 L587,158 L597,147 L610,137 L624,130 L641,125 L656,123 L675,123 L700,128 L732,143 L750,156 L763,168 L777,185 L788,202 L811,249 L814,247 Z';

export const MSGI_LOADER_FAST_WAVE_MS = 800;
const MIN_LOADER_VISIBLE_MS = 280;

export function useMinimumLoaderTime(initialLoading = false) {
  const [isLoading, setIsLoading] = useState(initialLoading);
  const startedAtRef = useRef(initialLoading ? Date.now() : null);
  const timeoutRef = useRef(null);
  const resolveRef = useRef(null);
  const mountedRef = useRef(false);

  const startLoading = useCallback(() => {
    if (!mountedRef.current) return;
    if (timeoutRef.current !== null) clearTimeout(timeoutRef.current);
    timeoutRef.current = null;
    if (resolveRef.current) {
      resolveRef.current();
      resolveRef.current = null;
    }
    startedAtRef.current = Date.now();
    setIsLoading(true);
  }, []);

  const finishLoading = useCallback(() => new Promise((resolve) => {
    if (!mountedRef.current) {
      startedAtRef.current = null;
      resolve();
      return;
    }

    if (timeoutRef.current !== null) clearTimeout(timeoutRef.current);
    timeoutRef.current = null;
    if (resolveRef.current) {
      resolveRef.current();
      resolveRef.current = null;
    }

    const elapsed = startedAtRef.current === null
      ? MIN_LOADER_VISIBLE_MS
      : Date.now() - startedAtRef.current;
    const remaining = Math.max(0, MIN_LOADER_VISIBLE_MS - elapsed);

    if (remaining === 0) {
      startedAtRef.current = null;
      setIsLoading(false);
      resolve();
      return;
    }

    resolveRef.current = resolve;
    timeoutRef.current = setTimeout(() => {
      timeoutRef.current = null;
      startedAtRef.current = null;
      if (mountedRef.current) setIsLoading(false);
      if (resolveRef.current) {
        resolveRef.current();
        resolveRef.current = null;
      }
    }, remaining);
  }), []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (timeoutRef.current !== null) clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
      if (resolveRef.current) resolveRef.current();
      resolveRef.current = null;
    };
  }, []);

  return [isLoading, startLoading, finishLoading];
}

export function MsgiLoader({ label = 'Preparing MSGI ONE', size = 'md', fullHeight = false, inline = false }) {
  const svgDim = inline ? 'w-4 h-5' : size === 'sm' ? 'w-6 h-8' : size === 'lg' ? 'w-9 h-12' : 'w-7 h-10';
  const gradientId = `msgi-loader-fill-${useId().replace(/:/g, '')}`;
  const prefersReducedMotion = typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const mark = (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="510 102 355 496"
      className={`${svgDim} block shrink-0`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient
          id={gradientId}
          gradientUnits="userSpaceOnUse"
          x1="510"
          y1="102"
          x2="510"
          y2="590"
          spreadMethod="reflect"
        >
          <stop offset="0%" stopColor="#66C7C0" />
          <stop offset="50%" stopColor="#F1A78C" />
          <stop offset="100%" stopColor="#66C7C0" />
          <animateTransform
            attributeName="gradientTransform"
            type="translate"
            values="0 -180;0 180;0 -180"
            dur={`${MSGI_LOADER_FAST_WAVE_MS / 1000}s`}
            repeatCount="1"
            calcMode="spline"
            keyTimes="0;0.5;1"
            keySplines="0.42 0 0.58 1;0.42 0 0.58 1"
            begin={prefersReducedMotion ? 'indefinite' : '0s'}
            fill="freeze"
          />
          <animateTransform
            attributeName="gradientTransform"
            type="translate"
            values="0 -180;0 180;0 -180"
            dur="2.8s"
            repeatCount="indefinite"
            calcMode="spline"
            keyTimes="0;0.5;1"
            keySplines="0.42 0 0.58 1;0.42 0 0.58 1"
            begin={prefersReducedMotion ? 'indefinite' : `${MSGI_LOADER_FAST_WAVE_MS}ms`}
          />
        </linearGradient>
      </defs>
      <path fill={`url(#${gradientId})`} d={MSGI_S_PATH} />
    </svg>
  );

  if (inline) return mark;

  return (
    <div
      className={`w-full flex flex-col items-center justify-center gap-3.5 transition-opacity duration-300 ${
        fullHeight ? 'min-h-[calc(100dvh-11.5rem)] sm:min-h-[calc(100dvh-10rem)]' : 'py-12'
      }`}
    >
      <div className="flex items-center justify-center">
        {mark}
      </div>
      {label && (
        <div className="flex items-center justify-center gap-2 text-center px-4" role="status" aria-live="polite">
          <span className="text-xs font-medium tracking-wide text-[#68777B] dark:text-slate-300">{label}</span>
          <span className="msgi-loader-dots" aria-hidden="true">
            <span className="msgi-loader-dot" />
            <span className="msgi-loader-dot" />
            <span className="msgi-loader-dot" />
          </span>
        </div>
      )}
    </div>
  );
}

export function FeedSkeleton() {
  return (
    <div className="space-y-5 animate-contentReveal">
      {/* Desktop Command Hero Skeleton */}
      <div className="hidden md:block rounded-3xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-6 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-14 h-14 rounded-2xl msgi-shimmer flex-shrink-0" />
            <div className="space-y-2">
              <div className="h-3 w-36 rounded-full msgi-shimmer" />
              <div className="h-5 w-56 rounded-full msgi-shimmer" />
              <div className="h-3 w-24 rounded-full msgi-shimmer" />
            </div>
          </div>
          <div className="w-44 h-14 rounded-2xl msgi-shimmer flex-shrink-0" />
        </div>
        <div className="pt-3.5 border-t border-[#E5EAE7]/70 flex items-center gap-2">
          <div className="h-9 flex-1 rounded-2xl msgi-shimmer" />
          <div className="h-9 w-20 rounded-xl msgi-shimmer" />
          <div className="h-9 w-24 rounded-xl msgi-shimmer" />
          <div className="h-9 w-24 rounded-xl msgi-shimmer" />
        </div>
      </div>

      {/* Responsive 2-Column Bento Skeleton */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start">
        <div className="lg:col-span-8 min-w-0 space-y-4">
          {/* Pulse Row Skeleton */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="h-3 w-28 rounded-full msgi-shimmer" />
              <div className="h-3 w-16 rounded-full msgi-shimmer" />
            </div>
            <div className="flex items-center gap-3.5 overflow-hidden">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="flex flex-col items-center gap-1.5 flex-shrink-0">
                  <div className="w-16 h-16 rounded-full p-[2.5px] bg-[#E5EAE7]">
                    <div className="w-full h-full rounded-full msgi-shimmer border-2 border-white" />
                  </div>
                  <div className="h-2.5 w-11 rounded-full msgi-shimmer" />
                </div>
              ))}
            </div>
          </div>

          {/* Filter Pills Skeleton */}
          <div className="flex items-center gap-2 overflow-hidden">
            {[72, 68, 60, 62, 74].map((w, i) => (
              <div key={i} style={{ width: `${w}px` }} className="h-7 rounded-xl msgi-shimmer flex-shrink-0" />
            ))}
          </div>

          {/* Post Card Skeletons */}
          {[0, 1].map((idx) => (
            <div
              key={idx}
              className="rounded-3xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-4 sm:p-5 space-y-3.5"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full msgi-shimmer flex-shrink-0" />
                  <div className="space-y-1.5">
                    <div className="h-3.5 w-32 rounded-full msgi-shimmer" />
                    <div className="h-2.5 w-24 rounded-full msgi-shimmer" />
                  </div>
                </div>
                <div className="h-5 w-20 rounded-full msgi-shimmer" />
              </div>
              <div className="space-y-2">
                <div className="h-3 w-full rounded-full msgi-shimmer" />
                <div className="h-3 w-4/5 rounded-full msgi-shimmer" />
              </div>
              {idx === 0 && <div className="h-52 w-full rounded-2xl msgi-shimmer" />}
              <div className="flex items-center justify-between pt-2 border-t border-[#E5EAE7]/70">
                <div className="flex items-center gap-4">
                  <div className="h-4 w-10 rounded-full msgi-shimmer" />
                  <div className="h-4 w-10 rounded-full msgi-shimmer" />
                  <div className="h-4 w-12 rounded-full msgi-shimmer" />
                </div>
                <div className="h-4 w-6 rounded-full msgi-shimmer" />
              </div>
            </div>
          ))}
        </div>

        {/* Desktop Right Rail Skeleton */}
        <aside className="hidden lg:block lg:col-span-4 space-y-4">
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-4 space-y-2.5">
            <div className="h-3 w-36 rounded-full msgi-shimmer mb-3" />
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-10 w-full rounded-xl msgi-shimmer" />
            ))}
          </div>
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="h-3.5 w-32 rounded-full msgi-shimmer" />
              <div className="h-3 w-20 rounded-full msgi-shimmer" />
            </div>
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl msgi-shimmer flex-shrink-0" />
                  <div className="space-y-1.5">
                    <div className="h-3 w-24 rounded-full msgi-shimmer" />
                    <div className="h-2.5 w-16 rounded-full msgi-shimmer" />
                  </div>
                </div>
                <div className="h-7 w-16 rounded-xl msgi-shimmer" />
              </div>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
}

export function DirectorySkeleton({ count = 3 }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 animate-contentReveal">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-3xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-5 space-y-3"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl msgi-shimmer flex-shrink-0" />
              <div className="space-y-1.5">
                <div className="h-3.5 w-28 rounded-full msgi-shimmer" />
                <div className="h-2.5 w-20 rounded-full msgi-shimmer" />
              </div>
            </div>
            <div className="h-5 w-14 rounded-full msgi-shimmer" />
          </div>
          <div className="h-3 w-3/4 rounded-full msgi-shimmer" />
          <div className="h-3 w-full rounded-full msgi-shimmer" />
          <div className="flex gap-2 pt-2 border-t border-[#E5EAE7]/70">
            <div className="h-8 flex-1 rounded-xl msgi-shimmer" />
            <div className="h-8 w-16 rounded-xl msgi-shimmer" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ChatListSkeleton() {
  return (
    <div className="divide-y divide-[#E5EAE7]/70 animate-contentReveal">
      {[0, 1, 2, 3, 4].map((idx) => (
        <div key={idx} className="flex items-center gap-3 px-4 py-3">
          <div className="w-11 h-11 rounded-full msgi-shimmer flex-shrink-0" />
          <div className="flex-1 space-y-1.5">
            <div className="flex items-center justify-between">
              <div className="h-3.5 w-28 rounded-full msgi-shimmer" />
              <div className="h-2.5 w-10 rounded-full msgi-shimmer" />
            </div>
            <div className="h-2.5 w-44 rounded-full msgi-shimmer" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function PostsOnlySkeleton({ count = 2 }) {
  return (
    <div className="space-y-4 animate-contentReveal">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-3xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-4 sm:p-5 space-y-3.5"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full msgi-shimmer flex-shrink-0" />
              <div className="space-y-1.5">
                <div className="h-3.5 w-32 rounded-full msgi-shimmer" />
                <div className="h-2.5 w-24 rounded-full msgi-shimmer" />
              </div>
            </div>
            <div className="h-5 w-20 rounded-full msgi-shimmer" />
          </div>
          <div className="space-y-2">
            <div className="h-3 w-full rounded-full msgi-shimmer" />
            <div className="h-3 w-4/5 rounded-full msgi-shimmer" />
          </div>
          <div className="flex items-center justify-between pt-2 border-t border-[#E5EAE7]/70">
            <div className="flex items-center gap-4">
              <div className="h-4 w-10 rounded-full msgi-shimmer" />
              <div className="h-4 w-10 rounded-full msgi-shimmer" />
            </div>
            <div className="h-4 w-6 rounded-full msgi-shimmer" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ProfileSkeleton() {
  return (
    <div className="max-w-4xl mx-auto space-y-6 animate-contentReveal">
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 overflow-hidden">
        <div className="h-32 sm:h-40 w-full msgi-shimmer" />
        <div className="px-5 pb-6 -mt-12 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="flex items-end gap-4">
              <div className="w-24 h-24 rounded-full msgi-shimmer border-4 border-white dark:border-slate-900 flex-shrink-0" />
              <div className="space-y-2 pb-1">
                <div className="h-5 w-40 rounded-full msgi-shimmer" />
                <div className="h-3 w-28 rounded-full msgi-shimmer" />
              </div>
            </div>
            <div className="flex gap-2">
              <div className="h-9 w-24 rounded-xl msgi-shimmer" />
              <div className="h-9 w-24 rounded-xl msgi-shimmer" />
            </div>
          </div>
          <div className="space-y-2 pt-2">
            <div className="h-3 w-full rounded-full msgi-shimmer" />
            <div className="h-3 w-2/3 rounded-full msgi-shimmer" />
          </div>
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="md:col-span-2">
          <PostsOnlySkeleton count={2} />
        </div>
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-5 space-y-3 h-fit">
          <div className="h-4 w-28 rounded-full msgi-shimmer" />
          <div className="flex flex-wrap gap-2">
            {[60, 72, 54, 68].map((w, i) => (
              <div key={i} style={{ width: `${w}px` }} className="h-6 rounded-full msgi-shimmer" />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export default MsgiLoader;
