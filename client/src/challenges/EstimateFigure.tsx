import type { EstimateFigure as Fig } from '@sinkmora/shared';

const INK = '#e6eff2';
const FILL = '#6fd3df';

export function EstimateFigure({ figure, className = '' }: { figure: Fig; className?: string }) {
  const W = 360;
  const H = 260;
  let body: JSX.Element;
  switch (figure.kind) {
    case 'angle': {
      const cx = W / 2;
      const cy = H / 2 + 20;
      const r = 110;
      const a0 = (figure.rotation * Math.PI) / 180;
      const a1 = a0 - (figure.angle * Math.PI) / 180;
      body = (
        <g strokeLinecap="round">
          <line x1={cx} y1={cy} x2={cx + Math.cos(a0) * r * figure.armA} y2={cy + Math.sin(a0) * r * figure.armA} stroke={INK} strokeWidth="4" />
          <line x1={cx} y1={cy} x2={cx + Math.cos(a1) * r * figure.armB} y2={cy + Math.sin(a1) * r * figure.armB} stroke={INK} strokeWidth="4" />
          <circle cx={cx} cy={cy} r="6" fill={FILL} />
        </g>
      );
      break;
    }
    case 'fill': {
      const cx = W / 2;
      const cy = H / 2;
      const top = cy - 100;
      const levelY = top + 200 * (1 - figure.level);
      const id = `clip-${figure.shape}-${Math.round(figure.level * 1000)}`;
      const shape =
        figure.shape === 'rect' ? (
          <rect x={cx - 80} y={top} width={160} height={200} />
        ) : figure.shape === 'circle' ? (
          <circle cx={cx} cy={cy} r={100} />
        ) : (
          <path d={`M${cx} ${top} L${cx + 115} ${top + 200} L${cx - 115} ${top + 200} Z`} />
        );
      body = (
        <g transform={`rotate(${figure.rotation} ${cx} ${cy})`}>
          <defs>
            <clipPath id={id}>{shape}</clipPath>
          </defs>
          <rect x={0} y={levelY} width={W} height={H} fill={FILL} fillOpacity="0.85" clipPath={`url(#${id})`} />
          <g fill="none" stroke={INK} strokeWidth="3">
            {shape}
          </g>
        </g>
      );
      break;
    }
    case 'length': {
      const L = 300;
      const la = figure.a * L;
      const lb = figure.b * L;
      const line = (len: number, y: number, ang: number, shift: number) => {
        const cx = W / 2 + shift;
        const dx = (Math.cos((ang * Math.PI) / 180) * len) / 2;
        const dy = (Math.sin((ang * Math.PI) / 180) * len) / 2;
        return <line x1={cx - dx} y1={y - dy} x2={cx + dx} y2={y + dy} stroke={INK} strokeWidth="5" strokeLinecap="round" />;
      };
      const shift = ((figure.a * 997) % 1) * 60 - 30;
      body = (
        <g>
          {line(la, H * 0.32, figure.angleA, shift)}
          {line(lb, H * 0.72, figure.angleB, -shift)}
        </g>
      );
      break;
    }
    case 'area': {
      const R = 95;
      body = (
        <g>
          <circle cx={W * 0.33} cy={H / 2 + figure.offset * 40} r={figure.r1 * R} fill={FILL} fillOpacity="0.85" />
          <circle cx={W * 0.74} cy={H / 2 - figure.offset * 40} r={figure.r2 * R} fill={INK} fillOpacity="0.9" />
        </g>
      );
      break;
    }
  }
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={className} role="img" aria-label="Figure to estimate">
      {body}
    </svg>
  );
}
