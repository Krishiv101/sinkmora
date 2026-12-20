// Color science helpers. Accuracy for every color-based challenge is computed
// with CIEDE2000 (Delta E 2000) in CIELAB space, never raw RGB distance.

export interface HSV {
  /** hue 0-360 */
  h: number;
  /** saturation 0-100 */
  s: number;
  /** brightness / value 0-100 */
  v: number;
}

export type RGB = [number, number, number];
export type Lab = [number, number, number];

export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

export function normalizeHsv(c: HSV): HSV {
  const h = ((c.h % 360) + 360) % 360;
  return { h, s: clamp(c.s, 0, 100), v: clamp(c.v, 0, 100) };
}

export function hsvToRgb(c: HSV): RGB {
  const { h, s, v } = normalizeHsv(c);
  const S = s / 100;
  const V = v / 100;
  const k = (n: number) => (n + h / 60) % 6;
  const f = (n: number) => V - V * S * Math.max(0, Math.min(k(n), 4 - k(n), 1));
  return [f(5) * 255, f(3) * 255, f(1) * 255];
}

export function rgbToHex(rgb: RGB): string {
  return (
    '#' +
    rgb
      .map((x) => Math.round(clamp(x, 0, 255)).toString(16).padStart(2, '0'))
      .join('')
  );
}

export const hsvToHex = (c: HSV) => rgbToHex(hsvToRgb(c));

export function hsvToCss(c: HSV): string {
  const [r, g, b] = hsvToRgb(c).map((x) => Math.round(x));
  return `rgb(${r} ${g} ${b})`;
}

function srgbToLinear(c: number): number {
  const x = c / 255;
  return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
}

/** sRGB (D65) -> CIELAB */
export function rgbToLab(rgb: RGB): Lab {
  const [r, g, b] = rgb.map(srgbToLinear);
  const X = (r * 0.4124564 + g * 0.3575761 + b * 0.1804375) / 0.95047;
  const Y = r * 0.2126729 + g * 0.7151522 + b * 0.072175;
  const Z = (r * 0.0193339 + g * 0.119192 + b * 0.9503041) / 1.08883;
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  const fx = f(X);
  const fy = f(Y);
  const fz = f(Z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

const deg = (rad: number) => (rad * 180) / Math.PI;
const rad = (d: number) => (d * Math.PI) / 180;

/** CIEDE2000 color difference (Sharma, Wu, Dalal 2005). */
export function deltaE2000(lab1: Lab, lab2: Lab): number {
  const [L1, a1, b1] = lab1;
  const [L2, a2, b2] = lab2;
  const C1 = Math.hypot(a1, b1);
  const C2 = Math.hypot(a2, b2);
  const Cbar = (C1 + C2) / 2;
  const Cbar7 = Math.pow(Cbar, 7);
  const G = 0.5 * (1 - Math.sqrt(Cbar7 / (Cbar7 + Math.pow(25, 7))));
  const a1p = (1 + G) * a1;
  const a2p = (1 + G) * a2;
  const C1p = Math.hypot(a1p, b1);
  const C2p = Math.hypot(a2p, b2);
  const h1p = C1p === 0 ? 0 : (deg(Math.atan2(b1, a1p)) + 360) % 360;
  const h2p = C2p === 0 ? 0 : (deg(Math.atan2(b2, a2p)) + 360) % 360;

  const dLp = L2 - L1;
  const dCp = C2p - C1p;
  let dhp = 0;
  if (C1p * C2p !== 0) {
    dhp = h2p - h1p;
    if (dhp > 180) dhp -= 360;
    else if (dhp < -180) dhp += 360;
  }
  const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin(rad(dhp / 2));

  const Lbarp = (L1 + L2) / 2;
  const Cbarp = (C1p + C2p) / 2;
  let hbarp = h1p + h2p;
  if (C1p * C2p !== 0) {
    if (Math.abs(h1p - h2p) <= 180) hbarp = (h1p + h2p) / 2;
    else if (h1p + h2p < 360) hbarp = (h1p + h2p + 360) / 2;
    else hbarp = (h1p + h2p - 360) / 2;
  }

  const T =
    1 -
    0.17 * Math.cos(rad(hbarp - 30)) +
    0.24 * Math.cos(rad(2 * hbarp)) +
    0.32 * Math.cos(rad(3 * hbarp + 6)) -
    0.2 * Math.cos(rad(4 * hbarp - 63));
  const dTheta = 30 * Math.exp(-Math.pow((hbarp - 275) / 25, 2));
  const Cbarp7 = Math.pow(Cbarp, 7);
  const Rc = 2 * Math.sqrt(Cbarp7 / (Cbarp7 + Math.pow(25, 7)));
  const Sl = 1 + (0.015 * Math.pow(Lbarp - 50, 2)) / Math.sqrt(20 + Math.pow(Lbarp - 50, 2));
  const Sc = 1 + 0.045 * Cbarp;
  const Sh = 1 + 0.015 * Cbarp * T;
  const Rt = -Math.sin(rad(2 * dTheta)) * Rc;

  return Math.sqrt(
    Math.pow(dLp / Sl, 2) +
      Math.pow(dCp / Sc, 2) +
      Math.pow(dHp / Sh, 2) +
      Rt * (dCp / Sc) * (dHp / Sh),
  );
}

export const deltaERgb = (a: RGB, b: RGB) => deltaE2000(rgbToLab(a), rgbToLab(b));
export const deltaEHsv = (a: HSV, b: HSV) => deltaERgb(hsvToRgb(a), hsvToRgb(b));

export function lerpRgb(a: RGB, b: RGB, t: number): RGB {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/**
 * Sample a CSS-style linear gradient (sRGB interpolation, which is what
 * browsers use by default for `linear-gradient`) at position t in [0, 100].
 */
export function sampleGradient(stops: { pos: number; color: HSV }[], t: number): RGB {
  const sorted = stops.slice().sort((a, b) => a.pos - b.pos);
  if (t <= sorted[0].pos) return hsvToRgb(sorted[0].color);
  const last = sorted[sorted.length - 1];
  if (t >= last.pos) return hsvToRgb(last.color);
  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (t >= a.pos && t <= b.pos) {
      const span = b.pos - a.pos;
      const local = span <= 0 ? 0 : (t - a.pos) / span;
      return lerpRgb(hsvToRgb(a.color), hsvToRgb(b.color), local);
    }
  }
  return hsvToRgb(last.color);
}

export function gradientCss(stops: { pos: number; color: HSV }[], direction = '90deg'): string {
  const sorted = stops.slice().sort((a, b) => a.pos - b.pos);
  return `linear-gradient(${direction}, ${sorted
    .map((s) => `${hsvToHex(s.color)} ${s.pos.toFixed(1)}%`)
    .join(', ')})`;
}
