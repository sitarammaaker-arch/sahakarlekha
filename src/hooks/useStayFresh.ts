import { useEffect, useRef } from 'react';

/**
 * Ask the server again while somebody is looking: when the tab is looked at again, and every `everyMs` while it stays in
 * view. A hidden tab asks nothing. `reload` should be quiet — it must leave the screen as it is when the call fails.
 */
export function useStayFresh(reload: () => void, everyMs: number, on = true): void {
  const run = useRef(reload);
  run.current = reload;
  useEffect(() => {
    if (!on) return;
    let last = Date.now();
    const ask = () => {
      if (document.visibilityState !== 'visible') return;
      last = Date.now();
      run.current();
    };
    // focus and visibilitychange often come together; one question is enough
    const back = () => { if (Date.now() - last > 3000) ask(); };
    const timer = window.setInterval(ask, everyMs);
    window.addEventListener('focus', back);
    document.addEventListener('visibilitychange', back);
    return () => { window.clearInterval(timer); window.removeEventListener('focus', back); document.removeEventListener('visibilitychange', back); };
  }, [everyMs, on]);
}
