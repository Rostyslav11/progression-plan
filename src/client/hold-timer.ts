import { useEffect, useState } from 'react';

/** Time to put the phone down and get into the position. */
export const LEAD_IN = 5;

type State = { at: 'idle' } | { at: 'ready' | 'running'; from: number };

/** Counts a hold: first five seconds to get ready, then up until it is stopped. */
export function useHoldTimer(onCount: (seconds: number) => void) {
  const [state, setState] = useState<State>({ at: 'idle' });
  const [now, setNow] = useState(0);

  useEffect(() => {
    if (state.at === 'idle') return;
    const timer = setInterval(() => {
      const time = Date.now();
      setNow(time);
      if (state.at === 'running') onCount(Math.floor((time - state.from) / 1000));
      else if (time - state.from >= LEAD_IN * 1000) {
        setState({ at: 'running', from: state.from + LEAD_IN * 1000 });
        onCount(0);
      }
    }, 100);
    return () => clearInterval(timer);
  });

  return {
    state: state.at,
    /** Seconds until the hold starts. */
    lead: state.at === 'ready' ? Math.max(1, Math.ceil(LEAD_IN - (Math.max(now, state.from) - state.from) / 1000)) : 0,
    start: () => {
      const time = Date.now();
      setNow(time);
      setState({ at: 'ready', from: time });
    },
    stop: () => setState({ at: 'idle' }),
  };
}
