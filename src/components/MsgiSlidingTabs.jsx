import { useEffect, useLayoutEffect, useRef, useState } from 'react';

/**
 * Returns the directional page-slide animation class ('animate-pageSlideForward' | 'animate-pageSlideBackward')
 * whenever activeKey changes along the ordered keys array.
 */
export function useTabSlideDirection(activeKey, orderedKeys) {
  const prevKeyRef = useRef(activeKey);
  const animClassRef = useRef('animate-pageEnter');

  if (prevKeyRef.current !== activeKey) {
    const prevIdx = orderedKeys.indexOf(prevKeyRef.current);
    const nextIdx = orderedKeys.indexOf(activeKey);
    if (prevIdx !== -1 && nextIdx !== -1 && prevIdx !== nextIdx) {
      animClassRef.current = nextIdx > prevIdx ? 'animate-pageSlideForward' : 'animate-pageSlideBackward';
    } else {
      animClassRef.current = 'animate-pageEnter';
    }
    prevKeyRef.current = activeKey;
  }

  return animClassRef.current;
}

/**
 * Segmented tab switcher with a fluid gliding active pill matching Header.jsx.
 */
export default function MsgiSlidingTabs({
  tabs,
  activeKey,
  onChange,
  containerClassName = '',
  buttonClassName = '',
  activeTextClassName = 'text-white',
  inactiveTextClassName = 'text-[#26363A]/70 dark:text-slate-300 hover:text-[#387E89]',
  pillClassName = 'bg-[#387E89] shadow-sm',
}) {
  const tabRefs = useRef({});
  const containerRef = useRef(null);
  const [pillStyle, setPillStyle] = useState({ left: 0, width: 0, opacity: 0 });

  useLayoutEffect(() => {
    const updatePill = () => {
      const el = tabRefs.current[activeKey];
      if (el) {
        setPillStyle({
          left: el.offsetLeft,
          width: el.offsetWidth,
          opacity: 1,
        });
      } else {
        setPillStyle((prev) => ({ ...prev, opacity: 0 }));
      }
    };

    updatePill();
    window.addEventListener('resize', updatePill);
    let ro;
    if (typeof ResizeObserver !== 'undefined' && containerRef.current) {
      ro = new ResizeObserver(updatePill);
      ro.observe(containerRef.current);
    }
    return () => {
      window.removeEventListener('resize', updatePill);
      ro?.disconnect();
    };
  }, [activeKey, tabs]);

  useEffect(() => {
    const el = tabRefs.current[activeKey];
    if (el) {
      setPillStyle({ left: el.offsetLeft, width: el.offsetWidth, opacity: 1 });
    }
  }, [activeKey]);

  return (
    <div ref={containerRef} className={`relative ${containerClassName}`}>
      <span
        aria-hidden="true"
        style={{
          left: `${pillStyle.left}px`,
          width: `${pillStyle.width}px`,
          opacity: pillStyle.opacity,
        }}
        className={`pointer-events-none absolute top-1 bottom-1 rounded-xl transition-[left,width,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${pillClassName}`}
      />
      {tabs.map((tab) => {
        const isActive = tab.id === activeKey;
        return (
          <button
            key={tab.id}
            ref={(el) => {
              tabRefs.current[tab.id] = el;
            }}
            type="button"
            onClick={() => onChange(tab.id)}
            className={`relative z-10 inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-xl transition-colors duration-200 ${
              isActive ? activeTextClassName : inactiveTextClassName
            } ${buttonClassName}`}
          >
            {tab.content}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Smoothly animates container height changes when tab or modal content resizes.
 */
export function SmoothHeightContainer({ children, className = '' }) {
  const innerRef = useRef(null);
  const [height, setHeight] = useState(null);

  useLayoutEffect(() => {
    const el = innerRef.current;
    if (!el) return;
    const measure = () => {
      const next = el.offsetHeight;
      if (next > 0) setHeight(next);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div
      style={height !== null ? { height: `${height}px` } : undefined}
      className={`overflow-hidden transition-[height] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${className}`}
    >
      <div ref={innerRef}>{children}</div>
    </div>
  );
}
