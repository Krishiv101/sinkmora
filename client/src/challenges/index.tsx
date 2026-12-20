// UI for all six challenge types: reference (memorize), input (recreate)
// and reveal (compare after the round closes).
import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  estimateTruth,
  gradientCss,
  hsvToCss,
  levenshtein,
  type Answer,
  type Challenge,
  type ColorChallenge,
  type EstimateChallenge,
  type GradientChallenge,
  type GradientStop,
  type PatternChallenge,
  type SequenceChallenge,
  type SoundChallenge,
} from '@sinkmora/shared';
import { audioReady, playTones, sfx, unlockAudio } from '../lib/audio';
import { send } from '../lib/net';
import { serverNow, useApp } from '../lib/store';
import { ShapeGlyph } from '../components/Art';
import { Button, Slider } from '../components/ui';
import { HsvSliders, Swatch, startingColor } from './common';
import { EstimateFigure } from './EstimateFigure';

export interface Ctx {
  gameId: number;
  round: number;
  phaseStartedAt: number;
  phaseEndsAt: number;
}

// ------------------------------------------------------------- initial answers
export function initialAnswer(c: Challenge): Answer {
  switch (c.type) {
    case 'color':
      return { type: 'color', color: startingColor(c.id) };
    case 'pattern':
      return { type: 'pattern', cells: c.cells.map(() => -1) };
    case 'gradient':
      return {
        type: 'gradient',
        stops: c.stops.map((_, i, arr) => ({ pos: Math.round((i / (arr.length - 1)) * 100), color: startingColor(`${c.id}${i}`) })),
      };
    case 'sound':
      // start each slider somewhere arbitrary (same for every player) rather than dead center
      return { type: 'sound', tones: c.tones.map((_, i) => Math.round(pos2hz(seedUnit(`${c.id}${i}`) * 1000, c) * 10) / 10) };
    case 'sequence':
      return { type: 'sequence', taps: [] };
    case 'estimate':
      return { type: 'estimate', value: Math.round(c.min + seedUnit(c.id) * (c.max - c.min)) };
  }
}

function seedUnit(seed: string) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return ((h >>> 0) % 1000) / 1000;
}

const PAD_NOTES = [261.63, 293.66, 329.63, 392, 440, 523.25, 587.33, 659.25, 783.99];

// ------------------------------------------------------------------ helpers
function useServerClock(active: boolean) {
  const [now, setNow] = useState(serverNow());
  useEffect(() => {
    if (!active) return;
    let raf = 0;
    const loop = () => {
      setNow(serverNow());
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [active]);
  return now;
}

const hz2pos = (f: number, c: SoundChallenge) => (Math.log(f / c.minHz) / Math.log(c.maxHz / c.minHz)) * 1000;
const pos2hz = (p: number, c: SoundChallenge) => c.minHz * Math.pow(c.maxHz / c.minHz, p / 1000);

// =================================================================== REFERENCE
export function Reference({ c, ctx }: { c: Challenge; ctx: Ctx }) {
  switch (c.type) {
    case 'color':
      return <div className="h-full min-h-[240px] w-full rounded-plate ring-1 ring-inset ring-white/10" style={{ background: hsvToCss(c.target) }} />;
    case 'pattern':
      return (
        <div className="flex w-full items-center justify-center">
          <PatternGrid c={c} cells={c.cells} />
        </div>
      );
    case 'gradient':
      return <div className="h-full min-h-[200px] w-full rounded-plate ring-1 ring-inset ring-white/10" style={{ background: gradientCss(c.stops) }} />;
    case 'sound':
      return <SoundReference c={c} ctx={ctx} />;
    case 'sequence':
      return <SequenceReference c={c} ctx={ctx} />;
    case 'estimate':
      return (
        <div className="flex h-full w-full items-center justify-center">
          <EstimateFigure figure={c.figure} className="max-h-[340px] w-full max-w-[480px]" />
        </div>
      );
  }
}

function PatternGrid({ c, cells, onPaint, wrong }: { c: PatternChallenge; cells: number[]; onPaint?: (i: number, start: boolean) => void; wrong?: Set<number> }) {
  const painting = useRef(false);
  const lastCell = useRef(-1);
  const interactive = !!onPaint;
  return (
    <div
      className="mx-auto grid aspect-square w-full max-w-[min(420px,60vh)] gap-1.5 touch-none"
      style={{ gridTemplateColumns: `repeat(${c.size}, 1fr)` }}
      onPointerUp={() => (painting.current = false)}
      onPointerLeave={() => (painting.current = false)}
      onPointerMove={(e) => {
        if (!interactive || !painting.current) return;
        const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
        const idx = el?.dataset.cell;
        if (idx !== undefined && Number(idx) !== lastCell.current) {
          lastCell.current = Number(idx);
          onPaint(Number(idx), false);
        }
      }}
      role={interactive ? 'grid' : 'img'}
      aria-label={interactive ? 'Pattern grid' : 'Pattern to memorize'}
    >
      {cells.map((v, i) => {
        const style = v >= 0 ? { background: hsvToCss(c.palette[v]) } : undefined;
        const cls = `rounded-[4px] ${v >= 0 ? '' : 'bg-white/[0.06]'} ${wrong?.has(i) ? 'ring-2 ring-coral' : 'ring-1 ring-inset ring-white/10'}`;
        return interactive ? (
          <button
            key={i}
            data-cell={i}
            className={`${cls} focus-visible:outline focus-visible:outline-2 focus-visible:outline-sonar`}
            style={style}
            aria-label={`Cell ${Math.floor(i / c.size) + 1}, ${(i % c.size) + 1}`}
            onPointerDown={(e) => {
              (e.target as HTMLElement).releasePointerCapture?.(e.pointerId);
              painting.current = true;
              lastCell.current = i;
              onPaint(i, true);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onPaint(i, true);
              }
            }}
          />
        ) : (
          <div key={i} className={cls} style={style} />
        );
      })}
    </div>
  );
}

function SoundReference({ c, ctx }: { c: SoundChallenge; ctx: Ctx }) {
  const visual = useApp((s) => s.settings.visualSound);
  const [needsTap, setNeedsTap] = useState(false);
  const played = useRef(false);
  const now = useServerClock(true);
  const start = ctx.phaseStartedAt + c.leadMs;
  const step = c.toneMs + c.gapMs;
  const idx = Math.floor((now - start) / step);
  const inTone = now >= start && idx < c.tones.length && (now - start) % step < c.toneMs;

  useEffect(() => {
    if (played.current) return;
    if (!audioReady()) {
      setNeedsTap(true);
      return;
    }
    played.current = true;
    playTones(c.tones, c.toneMs, c.gapMs, (start - serverNow()) / 1000);
  }, [c, start]);

  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-6">
      <div className="flex items-end gap-3" aria-live="polite">
        {c.tones.map((f, i) => (
          <div key={i} className="flex flex-col items-center gap-2">
            <div className="relative h-40 w-12 overflow-hidden rounded-plate bg-white/[0.06] ring-1 ring-inset ring-white/10">
              {visual && (inTone && idx === i) && (
                <div className="absolute inset-x-1 h-2 rounded-full bg-sonar" style={{ bottom: `calc(${hz2pos(f, c) / 10}% - 4px)` }} />
              )}
              {!visual && <div className={`absolute inset-0 transition-opacity duration-150 ${inTone && idx === i ? 'bg-sonar/40 opacity-100' : 'opacity-0'}`} />}
            </div>
            <span className="font-gauge text-xs text-mist">Tone {i + 1}</span>
          </div>
        ))}
      </div>
      <p className="text-center text-sm text-mist">{visual ? 'Visual mode: remember how high each bar appears.' : 'Listen closely.'}</p>
      {needsTap && !visual && (
        <Button
          variant="primary"
          onClick={() => {
            unlockAudio();
            played.current = true;
            setNeedsTap(false);
            playTones(c.tones, c.toneMs, c.gapMs, 0.05);
          }}
        >
          Enable sound and play
        </Button>
      )}
    </div>
  );
}

function SequenceReference({ c, ctx }: { c: SequenceChallenge; ctx: Ctx }) {
  const now = useServerClock(true);
  const start = ctx.phaseStartedAt + c.leadMs;
  const step = Math.floor((now - start) / c.stepMs);
  const on = now >= start && step < c.sequence.length && (now - start) % c.stepMs < c.stepMs * 0.72;
  const lit = on ? c.sequence[step] : -1;
  const lastStep = useRef(-1);
  useEffect(() => {
    if (on && step !== lastStep.current) {
      lastStep.current = step;
      sfx('pad', PAD_NOTES[c.sequence[step] % PAD_NOTES.length]);
    }
  }, [on, step, c.sequence]);
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-5">
      <Pads c={c} lit={lit} />
      <div className="flex gap-1.5" aria-label="Sequence progress">
        {c.sequence.map((_, i) => (
          <span key={i} className={`h-1.5 w-5 rounded-full ${i < step || (i === step && on) ? 'bg-sonar' : 'bg-white/15'}`} />
        ))}
      </div>
    </div>
  );
}

function Pads({ c, lit, onTap, flash }: { c: SequenceChallenge; lit: number; onTap?: (i: number) => void; flash?: { i: number; ok: boolean; n: number } | null }) {
  const cols = c.pads.length === 4 ? 2 : 3;
  return (
    <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
      {c.pads.map((p, i) => {
        const isLit = lit === i;
        const flashing = flash?.i === i;
        const color = hsvToCss(p.color);
        return (
          <motion.button
            key={`${i}-${flashing ? flash!.n : 0}`}
            type="button"
            disabled={!onTap}
            onPointerDown={(e) => {
              e.preventDefault();
              onTap?.(i);
            }}
            onKeyDown={(e) => {
              if (onTap && (e.key === 'Enter' || e.key === ' ')) {
                e.preventDefault();
                onTap(i);
              }
            }}
            initial={flashing ? { scale: 0.92 } : false}
            animate={{ scale: 1 }}
            aria-label={`${p.shape} pad`}
            className={`flex h-[clamp(64px,13vh,104px)] w-[clamp(64px,13vh,104px)] items-center justify-center rounded-plate transition-[background,box-shadow] duration-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sonar ${
              isLit ? 'ring-2 ring-inset ring-white' : 'bg-white/[0.06] ring-1 ring-inset ring-white/10'
            } ${flashing ? (flash!.ok ? '!ring-2 !ring-sonar' : '!ring-2 !ring-coral') : ''} ${onTap ? 'active:bg-white/20' : 'cursor-default'}`}
            style={isLit ? { background: color, boxShadow: `0 0 40px ${color}` } : undefined}
          >
            <ShapeGlyph shape={p.shape} color={isLit ? '#ffffff' : color} size={44} />
          </motion.button>
        );
      })}
    </div>
  );
}

// ======================================================================= INPUT
export function Input({
  c,
  value,
  onChange,
  onSubmit,
  disabled,
  ctx,
}: {
  c: Challenge;
  value: Answer;
  onChange: (a: Answer) => void;
  onSubmit: (override?: Answer) => void;
  disabled: boolean;
  ctx: Ctx;
}) {
  switch (c.type) {
    case 'color':
      return <ColorInput c={c} value={value as Extract<Answer, { type: 'color' }>} onChange={onChange} disabled={disabled} />;
    case 'pattern':
      return <PatternInput c={c} value={value as Extract<Answer, { type: 'pattern' }>} onChange={onChange} disabled={disabled} />;
    case 'gradient':
      return <GradientInput c={c} value={value as Extract<Answer, { type: 'gradient' }>} onChange={onChange} disabled={disabled} />;
    case 'sound':
      return <SoundInput c={c} value={value as Extract<Answer, { type: 'sound' }>} onChange={onChange} disabled={disabled} ctx={ctx} />;
    case 'sequence':
      return <SequenceInput c={c} value={value as Extract<Answer, { type: 'sequence' }>} onChange={onChange} onSubmit={onSubmit} disabled={disabled} />;
    case 'estimate':
      return <EstimateInput c={c} value={value as Extract<Answer, { type: 'estimate' }>} onChange={onChange} disabled={disabled} />;
  }
}

type In<C, T extends Answer['type']> = { c: C; value: Extract<Answer, { type: T }>; onChange: (a: Answer) => void; disabled: boolean };

function ColorInput({ value, onChange, disabled }: In<ColorChallenge, 'color'>) {
  return (
    <div className="grid h-full gap-6 md:grid-cols-[1fr_minmax(260px,340px)]">
      <Swatch color={value.color} className="min-h-[160px]" />
      <div className="self-center">
        <HsvSliders value={value.color} disabled={disabled} onChange={(color) => onChange({ type: 'color', color })} />
      </div>
    </div>
  );
}

function PatternInput({ c, value, onChange, disabled }: In<PatternChallenge, 'pattern'>) {
  const [brush, setBrush] = useState(0);
  const mode = useRef<number>(0);
  const cellsRef = useRef(value.cells);
  cellsRef.current = value.cells;
  const paint = (i: number, start: boolean) => {
    if (disabled) return;
    const cells = cellsRef.current.slice();
    // tapping a cell that already has the brush color clears it; a drag keeps that choice
    if (start) mode.current = brush !== -1 && cells[i] === brush ? -1 : brush;
    cells[i] = mode.current;
    cellsRef.current = cells;
    onChange({ type: 'pattern', cells });
  };
  return (
    <div className="flex h-full flex-col items-center gap-4 md:flex-row md:items-center md:justify-center md:gap-8">
      <PatternGrid c={c} cells={value.cells} onPaint={paint} />
      <div className="flex flex-row flex-wrap items-center justify-center gap-2 md:flex-col md:items-stretch">
        <span className="hidden text-sm text-mist md:block">Brush</span>
        {c.palette.map((p, i) => (
          <button
            key={i}
            onClick={() => setBrush(i)}
            aria-label={`Color ${i + 1}`}
            aria-pressed={brush === i}
            className={`h-10 w-10 rounded-plate ring-inset focus-visible:outline focus-visible:outline-2 focus-visible:outline-sonar md:w-24 ${brush === i ? 'ring-[3px] ring-foam' : 'ring-1 ring-white/20'}`}
            style={{ background: hsvToCss(p) }}
          />
        ))}
        <button
          onClick={() => setBrush(-1)}
          aria-pressed={brush === -1}
          className={`h-10 rounded-plate px-3 text-sm text-mist ring-inset md:w-24 ${brush === -1 ? 'bg-white/10 ring-[3px] ring-foam' : 'ring-1 ring-white/20'}`}
        >
          Eraser
        </button>
        <button disabled={disabled} onClick={() => onChange({ type: 'pattern', cells: value.cells.map(() => -1) })} className="h-10 rounded-plate px-3 text-sm text-mist hover:text-foam md:w-24">
          Clear grid
        </button>
      </div>
    </div>
  );
}

function GradientInput({ c, value, onChange, disabled }: In<GradientChallenge, 'gradient'>) {
  const [sel, setSel] = useState(0);
  const stop = value.stops[sel];
  const update = (patch: Partial<GradientStop>) => onChange({ type: 'gradient', stops: value.stops.map((s, i) => (i === sel ? { ...s, ...patch } : s)) });
  return (
    <div className="flex h-full flex-col gap-5">
      <div className="relative">
        <div className="h-24 rounded-plate ring-1 ring-inset ring-white/10 md:h-32" style={{ background: gradientCss(value.stops) }} />
        {value.stops.map((s, i) => (
          <button
            key={i}
            onClick={() => setSel(i)}
            aria-label={`Stop ${i + 1}`}
            aria-pressed={sel === i}
            className={`absolute -bottom-3 h-6 w-6 -translate-x-1/2 rounded-full ring-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sonar ${sel === i ? 'ring-foam' : 'ring-abyss'}`}
            style={{ left: `${s.pos}%`, background: hsvToCss(s.color) }}
          />
        ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        {value.stops.map((_, i) => (
          <button key={i} onClick={() => setSel(i)} className={`rounded-plate px-3 py-1.5 text-sm ${sel === i ? 'bg-plate text-foam ring-1 ring-inset ring-sonar/50' : 'text-mist hover:text-foam'}`}>
            Stop {i + 1}
          </button>
        ))}
        <span className="ml-auto self-center text-sm text-mist">{c.stops.length} color stops</span>
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        <HsvSliders value={stop.color} disabled={disabled} onChange={(color) => update({ color })} />
        <div className="space-y-4">
          <Slider label="Position" min={0} max={100} value={Math.round(stop.pos)} format={(v) => `${v}%`} disabled={disabled} onChange={(pos) => update({ pos })} />
          <p className="text-sm text-mist">Drag each stop to where its color sat in the original. Stops can cross each other.</p>
        </div>
      </div>
    </div>
  );
}

function SoundInput({ c, value, onChange, disabled, ctx }: In<SoundChallenge, 'sound'> & { ctx: Ctx }) {
  const visual = useApp((s) => s.settings.visualSound);
  const replaysLeft = useApp((s) => s.replaysLeft) ?? c.replays;
  const [peek, setPeek] = useState(false);
  const lastReplays = useRef(replaysLeft);
  useEffect(() => {
    // play the original once the server approves a replay
    if (replaysLeft < lastReplays.current) {
      if (visual) {
        setPeek(true);
        setTimeout(() => setPeek(false), 1600);
      } else playTones(c.tones, c.toneMs, c.gapMs, 0.05);
    }
    lastReplays.current = replaysLeft;
  }, [replaysLeft, visual, c]);

  return (
    <div className="flex h-full flex-col items-center justify-center gap-6">
      <div className="flex gap-6">
        {value.tones.map((f, i) => (
          <div key={i} className="flex flex-col items-center gap-3">
            <div className="relative h-52 w-16">
              <input
                type="range"
                aria-label={`Tone ${i + 1} pitch`}
                className="dd-range dd-vertical absolute left-1/2 top-1/2 w-52 -translate-x-1/2 -translate-y-1/2 -rotate-90"
                min={0}
                max={1000}
                value={Math.round(hz2pos(f, c))}
                disabled={disabled}
                onChange={(e) => onChange({ type: 'sound', tones: value.tones.map((t, k) => (k === i ? Math.round(pos2hz(Number(e.target.value), c) * 10) / 10 : t)) })}
              />
              {visual && peek && <div className="pointer-events-none absolute inset-x-0 h-1.5 rounded-full bg-brass" style={{ bottom: `calc(${hz2pos(c.tones[i], c) / 10}% - 3px)` }} />}
            </div>
            <Button variant="quiet" className="!px-3 !py-1.5 text-sm" disabled={disabled} onClick={() => playTones([f], 700, 0)}>
              Play mine
            </Button>
          </div>
        ))}
      </div>
      <div className="flex items-center gap-3">
        <Button
          variant="ghost"
          disabled={disabled || replaysLeft <= 0}
          onClick={() => {
            unlockAudio();
            send({ t: 'replay', gameId: ctx.gameId, round: ctx.round });
          }}
        >
          {visual ? 'Show original' : 'Replay original'} ({replaysLeft} left)
        </Button>
      </div>
      <p className="text-sm text-mist">Higher on the slider means higher pitch.</p>
    </div>
  );
}

function SequenceInput({ c, value, onChange, onSubmit, disabled }: In<SequenceChallenge, 'sequence'> & { onSubmit: (a?: Answer) => void }) {
  const [flash, setFlash] = useState<{ i: number; ok: boolean; n: number } | null>(null);
  const tap = (i: number) => {
    if (disabled || value.taps.length >= c.sequence.length) return;
    const taps = [...value.taps, i];
    const ok = c.sequence[taps.length - 1] === i;
    sfx(ok ? 'pad' : 'error', PAD_NOTES[i % PAD_NOTES.length]);
    setFlash({ i, ok, n: taps.length });
    const next: Answer = { type: 'sequence', taps };
    onChange(next);
    if (taps.length === c.sequence.length) setTimeout(() => onSubmit(next), 350);
  };
  return (
    <div className="flex h-full flex-col items-center justify-center gap-5">
      <Pads c={c} lit={-1} onTap={disabled ? undefined : tap} flash={flash} />
      <div className="flex gap-1.5" aria-label={`${value.taps.length} of ${c.sequence.length} entered`}>
        {c.sequence.map((s, i) => {
          const t = value.taps[i];
          const cls = t === undefined ? 'bg-white/15' : t === s ? 'bg-sonar' : 'bg-coral';
          return <span key={i} className={`h-1.5 w-5 rounded-full ${cls}`} />;
        })}
      </div>
      <p className="text-sm text-mist">
        {value.taps.length}/{c.sequence.length}. Mistakes show in red and can't be undone.
      </p>
    </div>
  );
}

function EstimateInput({ c, value, onChange, disabled }: In<EstimateChallenge, 'estimate'>) {
  return (
    <div className="mx-auto flex h-full w-full max-w-xl flex-col justify-center gap-6">
      <p className="text-center font-display text-2xl font-bold text-foam">{c.prompt}</p>
      <div className="flex items-baseline justify-center gap-2">
        <input
          type="number"
          inputMode="decimal"
          aria-label="Your estimate"
          className="w-32 rounded-plate bg-abyss/70 px-3 py-2 text-center font-gauge text-3xl text-foam ring-1 ring-inset ring-white/15 focus:outline-none focus:ring-sonar"
          min={c.min}
          max={c.max}
          value={value.value}
          disabled={disabled}
          onChange={(e) => {
            const v = Number(e.target.value);
            if (Number.isFinite(v)) onChange({ type: 'estimate', value: Math.min(c.max, Math.max(c.min, v)) });
          }}
        />
        <span className="font-gauge text-2xl text-mist">{c.unit}</span>
      </div>
      <Slider label="Estimate" min={c.min} max={c.max} value={value.value} disabled={disabled} onChange={(v) => onChange({ type: 'estimate', value: v })} />
    </div>
  );
}

// ====================================================================== REVEAL
export function Reveal({ c, solution, answer }: { c: Challenge; solution: Answer; answer: Answer | null }) {
  switch (c.type) {
    case 'color': {
      const s = solution as Extract<Answer, { type: 'color' }>;
      const a = answer as Extract<Answer, { type: 'color' }> | null;
      return (
        <div className="grid h-36 grid-cols-2 gap-2">
          <Swatch color={s.color} label="Original" />
          {a ? <Swatch color={a.color} label="Yours" /> : <NoAnswer />}
        </div>
      );
    }
    case 'pattern': {
      const a = answer as Extract<Answer, { type: 'pattern' }> | null;
      const wrong = new Set(c.cells.map((v, i) => (a && a.cells[i] !== v ? i : -1)).filter((i) => i >= 0));
      return (
        <div className="grid grid-cols-2 gap-4">
          <div>
            <PatternGrid c={c} cells={c.cells} />
            <p className="mt-2 text-sm text-mist">Original</p>
          </div>
          <div>
            {a ? <PatternGrid c={c} cells={a.cells} wrong={wrong} /> : <NoAnswer />}
            <p className="mt-2 text-sm text-mist">Yours, misses outlined</p>
          </div>
        </div>
      );
    }
    case 'gradient': {
      const a = answer as Extract<Answer, { type: 'gradient' }> | null;
      return (
        <div className="space-y-2">
          <div className="h-12 rounded-plate" style={{ background: gradientCss(c.stops) }} />
          <p className="text-sm text-mist">Original</p>
          {a ? <div className="h-12 rounded-plate" style={{ background: gradientCss(a.stops) }} /> : <NoAnswer />}
          <p className="text-sm text-mist">Yours</p>
        </div>
      );
    }
    case 'sound': {
      const a = answer as Extract<Answer, { type: 'sound' }> | null;
      return (
        <div className="space-y-2">
          {c.tones.map((f, i) => {
            const mine = a?.tones[i];
            const cents = mine ? Math.round(1200 * Math.log2(mine / f)) : null;
            return (
              <div key={i} className="flex items-center gap-3 text-sm">
                <span className="w-14 text-mist">Tone {i + 1}</span>
                <button className="rounded-plate bg-white/5 px-2 py-1 font-gauge text-foam hover:bg-white/10" onClick={() => playTones([f], 700, 0)}>
                  {Math.round(f)} Hz
                </button>
                {mine && (
                  <button className="rounded-plate bg-white/5 px-2 py-1 font-gauge text-foam hover:bg-white/10" onClick={() => playTones([mine], 700, 0)}>
                    yours {Math.round(mine)} Hz
                  </button>
                )}
                {cents !== null && <span className="font-gauge text-mist">{cents > 0 ? '+' : ''}{cents} cents</span>}
              </div>
            );
          })}
        </div>
      );
    }
    case 'sequence': {
      const a = answer as Extract<Answer, { type: 'sequence' }> | null;
      const row = (taps: number[], mark: boolean) => (
        <div className="flex flex-wrap gap-1">
          {taps.map((t, i) => (
            <span key={i} className={`rounded-[4px] p-0.5 ${mark && t !== c.sequence[i] ? 'ring-2 ring-coral' : ''}`}>
              <ShapeGlyph shape={c.pads[t].shape} color={hsvToCss(c.pads[t].color)} size={26} />
            </span>
          ))}
        </div>
      );
      return (
        <div className="space-y-2">
          {row(c.sequence, false)}
          <p className="text-sm text-mist">Original</p>
          {a ? row(a.taps, true) : <NoAnswer />}
          <p className="text-sm text-mist">Yours{a ? `, ${levenshtein(c.sequence, a.taps)} edits away` : ''}</p>
        </div>
      );
    }
    case 'estimate': {
      const a = answer as Extract<Answer, { type: 'estimate' }> | null;
      return (
        <div className="flex items-center gap-4">
          <EstimateFigure figure={c.figure} className="h-32 w-44" />
          <div className="text-sm">
            <p className="text-mist">Actual</p>
            <p className="font-gauge text-2xl text-foam">
              {estimateTruth(c.figure).toFixed(1)}
              {c.unit}
            </p>
            <p className="mt-2 text-mist">Yours</p>
            <p className="font-gauge text-xl text-foam">{a ? `${a.value.toFixed(1)}${c.unit}` : 'None'}</p>
          </div>
        </div>
      );
    }
  }
}

function NoAnswer() {
  return <div className="flex min-h-[48px] items-center justify-center rounded-plate bg-white/5 text-sm text-mist">No answer</div>;
}

export function useChallengeKey(c: Challenge | null) {
  return useMemo(() => (c ? c.id : ''), [c]);
}
