import { hsvToCss, type HSV } from '@sinkmora/shared';
import { Slider } from '../components/ui';

export function HsvSliders({ value, onChange, disabled }: { value: HSV; onChange: (v: HSV) => void; disabled?: boolean }) {
  const pure = hsvToCss({ h: value.h, s: 100, v: 100 });
  return (
    <div className="space-y-4">
      <Slider
        label="Hue"
        min={0}
        max={359}
        value={Math.round(value.h)}
        disabled={disabled}
        onChange={(h) => onChange({ ...value, h })}
        track="linear-gradient(90deg,#ff0000,#ffff00,#00ff00,#00ffff,#0000ff,#ff00ff,#ff0000)"
      />
      <Slider
        label="Saturation"
        min={0}
        max={100}
        value={Math.round(value.s)}
        disabled={disabled}
        onChange={(s) => onChange({ ...value, s })}
        track={`linear-gradient(90deg, ${hsvToCss({ h: value.h, s: 0, v: value.v })}, ${hsvToCss({ h: value.h, s: 100, v: value.v })})`}
      />
      <Slider
        label="Brightness"
        min={0}
        max={100}
        value={Math.round(value.v)}
        disabled={disabled}
        onChange={(v) => onChange({ ...value, v })}
        track={`linear-gradient(90deg, #000, ${hsvToCss({ h: value.h, s: value.s, v: 100 })})`}
      />
      <span className="sr-only">Current hue {Math.round(value.h)}. Pure hue reference {pure}.</span>
    </div>
  );
}

export function Swatch({ color, label, className = '' }: { color: HSV; label?: string; className?: string }) {
  return (
    <figure className={`flex flex-col ${className}`}>
      <div className="min-h-[96px] flex-1 rounded-plate ring-1 ring-inset ring-white/10" style={{ background: hsvToCss(color) }} />
      {label && <figcaption className="mt-2 text-sm text-mist">{label}</figcaption>}
    </figure>
  );
}

/** A neutral but non-gray starting color that gives nothing away. */
export function startingColor(seed: string): HSV {
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return { h, s: 50, v: 60 };
}
