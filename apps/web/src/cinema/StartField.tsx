'use client';

import { useId } from 'react';
import { formatTime } from '../data/showtimes';
import { FIELD, type StartCheck } from './start';

/** The start time, with what is wrong with it and a time that works. */
export function StartField({ time, check, onTime, autoFocus }: { time: string; check: StartCheck; onTime: (time: string) => void; autoFocus?: boolean }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="text-usher">
        Starts at
      </label>
      <input
        id={id}
        type="time"
        autoFocus={autoFocus}
        step={300}
        value={time}
        onChange={(e) => onTime(e.target.value)}
        aria-invalid={!check.ok}
        aria-describedby={`${id}-check`}
        className={`${FIELD} mt-2`}
      />
      <p id={`${id}-check`} role="status" className={`mt-2 text-[0.9375rem] ${check.ok ? 'text-usher' : 'text-velvet'}`}>
        {check.text}{' '}
        {check.instead && check.instead !== time && (
          <button type="button" onClick={() => onTime(check.instead!)} className="rounded font-medium text-gold hover:text-gold-light">
            Use {formatTime(check.instead)}
          </button>
        )}
      </p>
    </div>
  );
}
