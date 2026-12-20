// Full-screen procedural ocean. Water color, light, particles and creatures
// all respond to depth, so the world changes as the player descends.
import { useEffect, useRef } from 'react';

const ANCHORS: { depth: number; top: [number, number, number]; bottom: [number, number, number] }[] = [
  { depth: 0, top: [46, 140, 196], bottom: [12, 70, 122] },
  { depth: 2000, top: [18, 70, 118], bottom: [7, 31, 64] },
  { depth: 5000, top: [7, 25, 50], bottom: [2, 8, 18] },
  { depth: 10000, top: [5, 13, 26], bottom: [1, 3, 7] },
  { depth: 20000, top: [11, 7, 24], bottom: [0, 0, 2] },
  { depth: 40000, top: [6, 3, 14], bottom: [0, 0, 0] },
];

function waterAt(depth: number) {
  for (let i = 0; i < ANCHORS.length - 1; i++) {
    const a = ANCHORS[i];
    const b = ANCHORS[i + 1];
    if (depth <= b.depth) {
      const t = Math.max(0, (depth - a.depth) / (b.depth - a.depth));
      const mix = (x: number[], y: number[]) => x.map((v, k) => Math.round(v + (y[k] - v) * t));
      return { top: mix(a.top, b.top), bottom: mix(a.bottom, b.bottom) };
    }
  }
  const l = ANCHORS[ANCHORS.length - 1];
  return { top: l.top, bottom: l.bottom };
}

/** 0..1 presence of a zone given depth, with soft edges. */
function band(depth: number, from: number, to: number, soft = 900) {
  const up = Math.min(1, Math.max(0, (depth - from + soft) / soft));
  const down = to === Infinity ? 1 : Math.min(1, Math.max(0, (to + soft - depth) / soft));
  return Math.min(up, down);
}

interface Particle {
  x: number;
  y: number;
  r: number;
  s: number;
  glow: boolean;
  phase: number;
}

interface Fish {
  x: number;
  y: number;
  v: number;
  size: number;
  color: string;
  phase: number;
}

export function OceanScene({ depth, className = '', reducedMotion = false }: { depth: number; className?: string; reducedMotion?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const target = useRef(depth);
  target.current = depth;

  useEffect(() => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d')!;
    let W = 0;
    let H = 0;
    let raf = 0;
    let shown = target.current;
    let last = performance.now();
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);

    const particles: Particle[] = [];
    const fish: Fish[] = [];
    const jellies = Array.from({ length: 4 }, (_, i) => ({ x: Math.random(), y: 0.2 + Math.random() * 0.6, s: 0.6 + Math.random() * 0.7, phase: i * 1.7 }));
    const coralSeed = Array.from({ length: 22 }, () => Math.random());

    const resize = () => {
      W = canvas.clientWidth;
      H = canvas.clientHeight;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.round(Math.min(110, (W * H) / 14000));
      particles.length = 0;
      for (let i = 0; i < n; i++)
        particles.push({ x: Math.random() * W, y: Math.random() * H, r: 0.6 + Math.random() * 1.8, s: 4 + Math.random() * 14, glow: Math.random() < 0.35, phase: Math.random() * 6.28 });
      fish.length = 0;
      const colors = ['#f2b45a', '#ef8a76', '#7fd6c2', '#f4d27a', '#9ec7f2'];
      for (let i = 0; i < 16; i++) {
        const school = Math.floor(i / 5);
        fish.push({
          x: Math.random() * W,
          y: H * (0.3 + school * 0.18) + Math.random() * 40,
          v: (18 + Math.random() * 16) * (school % 2 ? -1 : 1),
          size: 5 + Math.random() * 5,
          color: colors[(i + school) % colors.length],
          phase: Math.random() * 6.28,
        });
      }
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const t = now / 1000;
      // ease the shown depth toward the target; the speed drives the descent effect
      const prev = shown;
      shown += (target.current - shown) * Math.min(1, dt * 1.6);
      if (Math.abs(target.current - shown) < 0.5) shown = target.current;
      const speed = Math.abs(shown - prev) / Math.max(dt, 0.001); // m/s
      const motion = reducedMotion ? 0.25 : 1;

      const w = waterAt(shown);
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, `rgb(${w.top.join(',')})`);
      g.addColorStop(1, `rgb(${w.bottom.join(',')})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);

      const reef = band(shown, -1000, 2000, 1200);
      const twilight = band(shown, 2000, 5000);
      const midnight = band(shown, 5000, 10000);
      const abyss = band(shown, 10000, 20000, 1500);
      const unknown = band(shown, 20000, Infinity, 2500);

      // sunlight shafts
      const light = Math.max(0, 1 - shown / 3800);
      if (light > 0.01) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 6; i++) {
          const x = W * (0.1 + i * 0.17) + Math.sin(t * 0.25 * motion + i) * 30;
          const lg = ctx.createLinearGradient(x, 0, x + 120, H * 0.85);
          lg.addColorStop(0, `rgba(190,235,255,${0.09 * light})`);
          lg.addColorStop(1, 'rgba(190,235,255,0)');
          ctx.fillStyle = lg;
          ctx.beginPath();
          ctx.moveTo(x - 30, 0);
          ctx.lineTo(x + 40, 0);
          ctx.lineTo(x + 220, H * 0.9);
          ctx.lineTo(x + 60, H * 0.9);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }

      // reef: coral silhouettes along the floor and schools of fish
      if (reef > 0.01) {
        ctx.save();
        ctx.globalAlpha = reef;
        const floor = H - 6;
        coralSeed.forEach((s, i) => {
          const x = (i / coralSeed.length) * W + s * 30;
          const h = 30 + s * 90;
          const hue = ['#c9604f', '#e08a5f', '#b8577a', '#d9a75a', '#5fa39a'][i % 5];
          ctx.strokeStyle = hue;
          ctx.globalAlpha = reef * 0.55;
          ctx.lineCap = 'round';
          ctx.lineWidth = 5 + s * 5;
          const sway = Math.sin(t * 0.6 * motion + i) * 4;
          ctx.beginPath();
          ctx.moveTo(x, floor);
          ctx.quadraticCurveTo(x + sway, floor - h * 0.5, x + sway * 2, floor - h);
          ctx.stroke();
          if (s > 0.4) {
            ctx.lineWidth = 3 + s * 3;
            ctx.beginPath();
            ctx.moveTo(x + sway, floor - h * 0.45);
            ctx.quadraticCurveTo(x + 16 + sway, floor - h * 0.6, x + 22 + sway * 2, floor - h * 0.8);
            ctx.stroke();
          }
        });
        ctx.fillStyle = 'rgba(8,40,70,0.6)';
        ctx.fillRect(0, floor, W, 6);
        for (const f of fish) {
          f.x += f.v * dt * motion;
          if (f.v > 0 && f.x > W + 30) f.x = -30;
          if (f.v < 0 && f.x < -30) f.x = W + 30;
          const y = f.y + Math.sin(t * 1.2 + f.phase) * 6 - shown * 0.05;
          const dir = Math.sign(f.v);
          ctx.globalAlpha = reef * 0.8;
          ctx.fillStyle = f.color;
          ctx.beginPath();
          ctx.ellipse(f.x, y, f.size * 1.6, f.size * 0.75, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          const tail = f.x - dir * f.size * 1.5;
          const wag = Math.sin(t * 8 + f.phase) * 2;
          ctx.moveTo(tail, y);
          ctx.lineTo(tail - dir * f.size, y - f.size * 0.7 + wag);
          ctx.lineTo(tail - dir * f.size, y + f.size * 0.7 + wag);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }

      // twilight: drifting jellies with faint glow
      if (twilight > 0.01) {
        ctx.save();
        for (const j of jellies) {
          const x = ((j.x * W + t * 8 * motion * j.s) % (W + 120)) - 60;
          const pulse = 0.85 + Math.sin(t * 1.6 * motion + j.phase) * 0.15;
          const y = j.y * H + Math.sin(t * 0.5 + j.phase) * 20;
          const r = 22 * j.s;
          const glow = ctx.createRadialGradient(x, y, 0, x, y, r * 2.6);
          glow.addColorStop(0, `rgba(150,170,255,${0.18 * twilight})`);
          glow.addColorStop(1, 'rgba(150,170,255,0)');
          ctx.fillStyle = glow;
          ctx.fillRect(x - r * 3, y - r * 3, r * 6, r * 6);
          ctx.globalAlpha = 0.55 * twilight;
          ctx.fillStyle = '#b6c4ff';
          ctx.beginPath();
          ctx.ellipse(x, y, r * pulse, r * 0.7 * (2 - pulse), 0, Math.PI, 0);
          ctx.fill();
          ctx.strokeStyle = 'rgba(182,196,255,0.45)';
          ctx.lineWidth = 1.2;
          for (let k = -2; k <= 2; k++) {
            ctx.beginPath();
            ctx.moveTo(x + k * r * 0.3, y);
            ctx.quadraticCurveTo(x + k * r * 0.3 + Math.sin(t * 2 + k) * 6, y + r * 1.4, x + k * r * 0.25, y + r * 2.6);
            ctx.stroke();
          }
          ctx.globalAlpha = 1;
        }
        ctx.restore();
      }

      // abyss: trench walls and vents
      if (abyss > 0.01) {
        ctx.save();
        ctx.globalAlpha = abyss;
        ctx.fillStyle = '#02060c';
        ctx.beginPath();
        ctx.moveTo(0, H);
        for (let x = 0; x <= W; x += 24) {
          const n = Math.sin(x * 0.013) * 40 + Math.sin(x * 0.037 + 1) * 18;
          const valley = Math.abs(x - W * 0.55) < W * 0.12 ? 120 : 0;
          ctx.lineTo(x, H * 0.72 + n + valley);
        }
        ctx.lineTo(W, H);
        ctx.fill();
        // faint rim light along the trench edge
        ctx.strokeStyle = 'rgba(111,211,223,0.18)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (let x = 0; x <= W; x += 24) {
          const n = Math.sin(x * 0.013) * 40 + Math.sin(x * 0.037 + 1) * 18;
          const valley = Math.abs(x - W * 0.55) < W * 0.12 ? 120 : 0;
          if (x === 0) ctx.moveTo(x, H * 0.72 + n + valley);
          else ctx.lineTo(x, H * 0.72 + n + valley);
        }
        ctx.stroke();
        for (let i = 0; i < 3; i++) {
          const vx = W * (0.2 + i * 0.3);
          const vg = ctx.createRadialGradient(vx, H * 0.74, 0, vx, H * 0.74, 60);
          vg.addColorStop(0, `rgba(255,140,90,${0.18 + Math.sin(t + i) * 0.05})`);
          vg.addColorStop(1, 'rgba(255,140,90,0)');
          ctx.fillStyle = vg;
          ctx.fillRect(vx - 60, H * 0.74 - 60, 120, 120);
        }
        ctx.restore();
      }

      // the unknown: monoliths ringed with slow light
      if (unknown > 0.01) {
        ctx.save();
        ctx.globalAlpha = unknown;
        for (let i = 0; i < 4; i++) {
          const x = W * (0.12 + i * 0.26);
          const h = H * (0.35 + (i % 2) * 0.18);
          ctx.fillStyle = '#05030c';
          ctx.fillRect(x - 14, H - h, 28, h);
          ctx.strokeStyle = 'rgba(170,130,255,0.22)';
          ctx.lineWidth = 1;
          ctx.strokeRect(x - 14, H - h, 28, h);
          const ring = (t * 0.25 + i * 0.3) % 1;
          ctx.strokeStyle = `rgba(170,130,255,${0.35 * (1 - ring)})`;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.ellipse(x, H - h + 10, 20 + ring * 70, (20 + ring * 70) * 0.3, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }

      // particles: marine snow, bioluminescence deeper down
      const bio = Math.min(1, midnight + abyss + unknown + twilight * 0.4);
      const rise = (speed * 0.09 + 0) * motion;
      for (const p of particles) {
        p.y -= (rise + (p.glow ? 2 : 0)) * dt * 6;
        p.y += p.s * dt * 0.6 * motion; // gentle sinking
        p.x += Math.sin(t * 0.4 + p.phase) * 0.15 * motion;
        if (p.y < -10) p.y = H + 10;
        if (p.y > H + 10) p.y = -10;
        if (p.glow && bio > 0.05) {
          const a = bio * (0.35 + 0.35 * Math.sin(t * 1.3 + p.phase));
          const col = unknown > 0.5 ? '190,150,255' : '110,230,220';
          const gg = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 6);
          gg.addColorStop(0, `rgba(${col},${a})`);
          gg.addColorStop(1, `rgba(${col},0)`);
          ctx.fillStyle = gg;
          ctx.fillRect(p.x - p.r * 6, p.y - p.r * 6, p.r * 12, p.r * 12);
        } else {
          ctx.fillStyle = `rgba(220,235,245,${0.12 + 0.1 * light})`;
          if (rise > 3) {
            ctx.fillRect(p.x, p.y, p.r * 0.7, Math.min(28, p.r + rise * 0.6));
          } else {
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r * 0.6, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // vignette
      const v = ctx.createRadialGradient(W / 2, H * 0.45, Math.min(W, H) * 0.3, W / 2, H * 0.5, Math.max(W, H) * 0.8);
      v.addColorStop(0, 'rgba(0,0,0,0)');
      v.addColorStop(1, 'rgba(0,4,10,0.55)');
      ctx.fillStyle = v;
      ctx.fillRect(0, 0, W, H);

      raf = requestAnimationFrame(draw);
    };

    const onVis = () => {
      cancelAnimationFrame(raf);
      if (!document.hidden) {
        last = performance.now();
        raf = requestAnimationFrame(draw);
      }
    };
    document.addEventListener('visibilitychange', onVis);
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [reducedMotion]);

  return <canvas ref={canvasRef} aria-hidden className={`fixed inset-0 h-full w-full ${className}`} />;
}
