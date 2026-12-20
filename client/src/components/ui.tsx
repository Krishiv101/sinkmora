import { animate, motion, useMotionValue, useTransform } from 'framer-motion';
import { useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { sfx, unlockAudio } from '../lib/audio';
import { serverNow, useApp } from '../lib/store';
import { Pearl } from './Art';

type Variant = 'primary' | 'quiet' | 'ghost' | 'brass';

export function Button({ variant = 'quiet', className = '', children, onClick, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  const base =
    'inline-flex items-center justify-center gap-2 rounded-plate px-4 py-2.5 text-[15px] font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sonar disabled:cursor-not-allowed disabled:opacity-40';
  const styles: Record<Variant, string> = {
    primary: 'bg-sonar text-abyss hover:bg-[#8fe0ea] font-semibold',
    brass: 'bg-brass text-abyss hover:bg-[#e3b972] font-semibold',
    quiet: 'bg-plate/95 text-foam ring-1 ring-inset ring-white/10 hover:bg-rivet',
    ghost: 'text-mist hover:text-foam hover:bg-white/5',
  };
  return (
    <button
      {...rest}
      className={`${base} ${styles[variant]} ${className}`}
      onClick={(e) => {
        unlockAudio();
        sfx('click');
        onClick?.(e);
      }}
    >
      {children}
    </button>
  );
}

export function Panel({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-plate bg-hull/85 ring-1 ring-inset ring-white/[0.07] backdrop-blur-sm ${className}`}>{children}</div>;
}

export function ScreenHeader({ title, onBack, right }: { title: string; onBack: () => void; right?: ReactNode }) {
  return (
    <div className="mb-6 flex items-center gap-3">
      <Button variant="ghost" onClick={onBack} aria-label="Back" className="!px-2">
        <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden>
          <path d="M12.5 4 6.5 10l6 6" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </Button>
      <h1 className="font-display text-3xl font-extrabold tracking-tight text-foam">{title}</h1>
      <div className="ml-auto">{right}</div>
    </div>
  );
}

export function PearlCount({ value }: { value: number }) {
  return (
    <span className="inline-flex items-center gap-1.5 font-gauge text-base text-brass" title="Pearls">
      <Pearl />
      {value.toLocaleString()}
    </span>
  );
}

/** Animated meter readout, e.g. 0 m -> 4,210 m */
export function Meters({ value, className = '', duration = 1.4 }: { value: number; className?: string; duration?: number }) {
  const mv = useMotionValue(value);
  const text = useTransform(mv, (v) => `${Math.round(v).toLocaleString()} m`);
  useEffect(() => {
    const ctl = animate(mv, value, { duration, ease: [0.2, 0.8, 0.2, 1] });
    return () => ctl.stop();
  }, [value, duration, mv]);
  return <motion.span className={`${className.includes('font-') ? '' : 'font-gauge'} tabular-nums ${className}`}>{text}</motion.span>;
}

export function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  track,
  format,
  disabled,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  track?: string;
  format?: (v: number) => string;
  disabled?: boolean;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 flex justify-between text-sm text-mist">
        <span>{label}</span>
        {format && <span className="font-gauge text-foam/80">{format(value)}</span>}
      </span>
      <input
        type="range"
        className="dd-range w-full"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        style={track ? ({ '--track': track } as React.CSSProperties) : undefined}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  );
}

/** Seconds remaining until a server timestamp, refreshed every frame-ish. */
export function useRemaining(endsAt: number) {
  const [now, setNow] = useState(serverNow());
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      setNow(serverNow());
      raf = requestAnimationFrame(tick);
    };
    const id = setInterval(() => setNow(serverNow()), 250);
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      clearInterval(id);
    };
  }, [endsAt]);
  return Math.max(0, endsAt - now);
}

export function TimerBar({ endsAt, startedAt, tone = 'sonar' }: { endsAt: number; startedAt: number; tone?: 'sonar' | 'brass' }) {
  const left = useRemaining(endsAt);
  const total = Math.max(1, endsAt - startedAt);
  const frac = Math.min(1, left / total);
  return (
    <div className="h-1 w-full overflow-hidden rounded-full bg-white/10" role="timer" aria-label={`${Math.ceil(left / 1000)} seconds left`}>
      <div className={`h-full ${tone === 'sonar' ? 'bg-sonar' : 'bg-brass'} ${left < 5000 && tone === 'sonar' ? '!bg-coral' : ''}`} style={{ width: `${frac * 100}%` }} />
    </div>
  );
}

export function Toast() {
  const t = useApp((s) => s.toast);
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center px-4" aria-live="polite">
      {t && (
        <motion.div
          key={t.id}
          initial={{ y: 16, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          className={`max-w-md rounded-plate px-4 py-3 text-sm shadow-lg ring-1 ring-inset ${t.tone === 'error' ? 'bg-[#3a1820] text-[#ffd6cf] ring-coral/40' : 'bg-plate text-foam ring-white/10'}`}
        >
          {t.text}
        </motion.div>
      )}
    </div>
  );
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="inline-flex flex-wrap gap-1 rounded-plate bg-abyss/60 p-1 ring-1 ring-inset ring-white/10" role="radiogroup">
      {options.map((o) => (
        <button
          key={o.value}
          role="radio"
          aria-checked={value === o.value}
          onClick={() => {
            sfx('click');
            onChange(o.value);
          }}
          className={`rounded-[4px] px-3 py-1.5 text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-sonar ${
            value === o.value ? 'bg-plate text-foam ring-1 ring-inset ring-sonar/50' : 'text-mist hover:text-foam'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
