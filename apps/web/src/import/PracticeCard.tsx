import { useEffect } from 'react';
import { TASKS, type PracticeState } from './practice';
import { STEPS, type Step } from './stepList';

interface PracticeCardProps {
  /** An index into TASKS, or its length once all are done. */
  task: number;
  state: PracticeState;
  onGo: (step: Step) => void;
  /** Stop, and stay in the practice hall. */
  onEnd: () => void;
  /** Go to the start, to bring in a hall of one's own. */
  onOwn: () => void;
}

/** What to do next in the practice run, with the thing to press lit up on the page. */
export function PracticeCard({ task: index, state, onGo, onEnd, onOwn }: PracticeCardProps) {
  const task = TASKS[index];
  const away = task && task.step !== state.step;
  const pickFirst = task?.onSeats === true && state.selected.size === 0;
  const target = !task || away ? null : pickFirst ? 'plan' : task.target;

  // Bring what is lit into view, once the page has drawn it.
  useEffect(() => {
    if (!target) return;
    const frame = requestAnimationFrame(() =>
      requestAnimationFrame(() => document.querySelector(`[data-guide="${target}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })),
    );
    return () => cancelAnimationFrame(frame);
  }, [target, index]);

  const title = !task ? 'You’ve done every step' : away ? `Practice goes on in “${STEPS[task.step].title}”` : pickFirst ? 'Pick a seat first' : task.title;
  const text = !task
    ? 'With your own hall, you would now press “Save the hall” and then “Put a film in it”. This practice hall is only kept if you save it.'
    : away
      ? 'Look around here as long as you like.'
      : pickFirst
        ? 'Click or tap any seat on the plan, then carry on.'
        : task.text;

  return (
    <section aria-label="Practice" className="relative shrink-0 bg-screen px-4 py-3 text-auditorium short:py-2">
      {target && <style>{`[data-guide="${target}"] { outline: 2px solid var(--color-gold); outline-offset: ${target === 'plan' ? '-3px' : '3px'}; scroll-margin: 20px; animation: guide-pulse 1.1s ease-in-out 3; }`}</style>}
      <div aria-live="polite">
        <h3 className="text-base leading-snug font-semibold short:sr-only">{title}</h3>
        <p className="mt-1 text-sm leading-snug short:mt-0">{text}</p>
      </div>
      <div className="mt-2 flex min-h-8 flex-wrap short:mt-1 short:min-h-0 items-center justify-between gap-x-4 gap-y-2 text-sm">
        {task ? (
          <>
            {away ? (
              <button type="button" className="rounded font-semibold underline underline-offset-4 focus-visible:outline-auditorium pointer-coarse:min-h-11 short:min-h-8" onClick={() => onGo(task.step)}>
                Take me there
              </button>
            ) : (
              <span className="tabular-nums">
                {index + 1} of {TASKS.length}
              </span>
            )}
            <button type="button" className="rounded underline underline-offset-4 focus-visible:outline-auditorium pointer-coarse:min-h-11 short:min-h-8" onClick={onEnd}>
              Stop practice
            </button>
          </>
        ) : (
          <>
            <button type="button" className="rounded-full bg-auditorium px-4 py-2 font-semibold text-screen focus-visible:outline-auditorium pointer-coarse:min-h-11 short:min-h-8" onClick={onOwn}>
              Bring in my own hall
            </button>
            <button type="button" className="rounded underline underline-offset-4 focus-visible:outline-auditorium pointer-coarse:min-h-11 short:min-h-8" onClick={onEnd}>
              Stay here
            </button>
          </>
        )}
      </div>
    </section>
  );
}
