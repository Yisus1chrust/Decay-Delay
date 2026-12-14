import React, { useLayoutEffect, useRef, useState } from 'react';

// Compact design canvas for the plugin window (scaled uniformly to fit the editor).
export const DESIGN_W = 890;
export const DESIGN_H = 590;

export function ViewportScaler({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);

  useLayoutEffect(() => {
    const update = () => {
      const h = Math.max(DESIGN_H, ref.current?.scrollHeight ?? DESIGN_H);
      const s = Math.min(window.innerWidth / DESIGN_W, window.innerHeight / h);
      setScale(isFinite(s) && s > 0 ? s : 1);
    };
    update();
    window.addEventListener('resize', update);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
    if (ro && ref.current) ro.observe(ref.current);
    return () => {
      window.removeEventListener('resize', update);
      ro?.disconnect();
    };
  }, []);

  return (
    <div className="viewport-scale-shell">
      <div
        ref={ref}
        className="viewport-scale-root"
        style={{ width: DESIGN_W, minHeight: DESIGN_H, transform: `scale(${scale})`, transformOrigin: 'top left' }}
      >
        {children}
      </div>
    </div>
  );
}

export default ViewportScaler;
