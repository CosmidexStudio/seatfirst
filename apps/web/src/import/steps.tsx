import { CheckIcon } from '../components/icons';
import { STEPS, type Step } from './stepList';

/** What the four steps are, before the first one is taken. */
export function StepOverview() {
  return (
    <ol className="mt-10 grid gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-4" aria-label="How it works">
      {STEPS.map((s, i) => (
        <li key={s.title} className="flex gap-3">
          <StepNumber state={i === 0 ? 'current' : 'ahead'}>{i + 1}</StepNumber>
          <div>
            <p className="font-semibold text-screen">{s.title}</p>
            <p className="mt-1 text-sm text-usher">{s.text}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

interface StepBarProps {
  step: Step;
  /** The furthest step looked at: those before it are ticked off. */
  reached: Step;
  /** A step with something to put right. */
  problem: Step | null;
  onGo: (step: Step) => void;
}

/** The steps across the top of the editor. Any of them can be opened at any time. */
export function StepBar({ step, reached, problem, onGo }: StepBarProps) {
  return (
    <nav aria-label="Steps" className="border-b border-seam">
      <ol className="grid grid-cols-4">
        {STEPS.map((s, i) => {
          const wrong = problem === i;
          const done = !wrong && i !== step && i < reached;
          return (
            <li key={s.title}>
              <button
                type="button"
                aria-current={i === step ? 'step' : undefined}
                aria-label={`Step ${i + 1}: ${s.title}${wrong ? ', needs fixing' : done ? ', done' : ''}`}
                onClick={() => onGo(i as Step)}
                className={`flex h-12 w-full short:h-10 items-center justify-center gap-2 border-b-2 px-1 text-sm -outline-offset-2 sm:gap-2.5 ${
                  i === step ? 'border-gold font-semibold text-screen' : 'border-transparent text-usher hover:text-screen'
                }`}
              >
                <StepNumber state={wrong ? 'wrong' : i === step ? 'current' : done ? 'done' : 'ahead'}>
                  {wrong ? '!' : done ? <CheckIcon /> : i + 1}
                </StepNumber>
                <span className="lg:hidden">{s.short}</span>
                <span className="hidden lg:inline">{s.title}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

const NUMBER = {
  current: 'bg-gold text-gold-ink',
  done: 'bg-white/[0.1] text-screen',
  ahead: 'text-usher shadow-[inset_0_0_0_1px_rgb(255_255_255/0.2)]',
  wrong: 'bg-velvet text-white',
};

export function StepNumber({ state, children }: { state: keyof typeof NUMBER; children: React.ReactNode }) {
  return (
    <span className={`grid size-6 shrink-0 place-items-center rounded-full text-xs font-semibold tabular-nums ${NUMBER[state]}`} aria-hidden="true">
      {children}
    </span>
  );
}
