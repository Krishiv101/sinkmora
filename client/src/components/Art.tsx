// Original vector art for Sinkmora: logo, diver, companions, avatar frames
// and challenge glyphs. Drawn by hand in SVG for this project.
import type { PadShape } from '@sinkmora/shared';

export const SUITS: Record<string, { body: string; helmet: string; trim: string; glass: string; glow?: string }> = {
  'suit-brass': { body: '#38566f', helmet: '#d6a85c', trim: '#a87b3a', glass: '#1b3954' },
  'suit-rust': { body: '#6a4a3b', helmet: '#b86b3f', trim: '#7e4425', glass: '#2a2a33' },
  'suit-kelp': { body: '#3e6a50', helmet: '#c3bb6a', trim: '#7d7a3a', glass: '#17362e' },
  'suit-coral': { body: '#b9666a', helmet: '#f1b7a0', trim: '#c27a66', glass: '#3a2034' },
  'suit-abyss': { body: '#18202d', helmet: '#2c394b', trim: '#6fd3df', glass: '#04080e' },
  'suit-lantern': { body: '#23415a', helmet: '#e8d08a', trim: '#b99a45', glass: '#173041', glow: '#ffe7a3' },
  'suit-pearl': { body: '#cfd6e1', helmet: '#f3efe7', trim: '#b9a9d6', glass: '#2b2f4a', glow: '#e6dcff' },
};

export function Logo({ className = '' }: { className?: string }) {
  // Wordmark: the I of SINKMORA is a sounding line with a brass plumb bob.
  const font = { font: '800 64px "Bricolage Grotesque Variable", system-ui', letterSpacing: '-1.5px' };
  return (
    <svg viewBox="0 0 358 112" className={className} role="img" aria-label="Sinkmora">
      <text x="0" y="100" fill="#e6eff2" style={font}>
        S
      </text>
      {/* sounding line above the letter, with depth ticks */}
      <line x1="52" y1="4" x2="52" y2="54" stroke="#6fd3df" strokeWidth="3" strokeLinecap="round" />
      {[14, 26, 38].map((y, i) => (
        <line key={y} x1="43" x2={i === 1 ? 48 : 47} y1={y} y2={y} stroke="#6fd3df" strokeOpacity="0.55" strokeWidth="2" strokeLinecap="round" />
      ))}
      {/* the stem of the I */}
      <rect x="46" y="54" width="12" height="32" rx="1" fill="#e6eff2" />
      {/* the plumb bob it carries */}
      <path d="M40 84 L64 84 L52 108 Z" fill="#d6a85c" />
      <circle cx="52" cy="91" r="2.6" fill="#061526" />
      <text x="66" y="100" fill="#e6eff2" style={font}>
        NKMORA
      </text>
    </svg>
  );
}

export function Trail({ kind }: { kind: string }) {
  if (kind === 'trail-plankton')
    return (
      <g className="trail">
        {Array.from({ length: 9 }, (_, i) => (
          <circle key={i} cx={52 + ((i * 17) % 24)} cy={20 - i * 3} r={1.4} fill="#cfe9b8" opacity={0.7} style={{ animationDelay: `${i * 0.22}s` }} className="trail-dot" />
        ))}
      </g>
    );
  if (kind === 'trail-ink')
    return (
      <path
        className="trail-ink"
        d="M60 22 C 48 8, 72 -6, 58 -22 S 66 -48, 56 -60"
        fill="none"
        stroke="#7b6bd6"
        strokeWidth="5"
        strokeLinecap="round"
        opacity="0.7"
      />
    );
  if (kind === 'trail-sparks')
    return (
      <g>
        {Array.from({ length: 7 }, (_, i) => (
          <circle key={i} cx={50 + ((i * 11) % 22)} cy={18 - i * 6} r={2} fill="#7ef0e0" className="trail-dot spark" style={{ animationDelay: `${i * 0.3}s` }} />
        ))}
      </g>
    );
  return (
    <g>
      {[0, 1, 2, 3].map((i) => (
        <circle key={i} cx={58 + (i % 2) * 6} cy={18 - i * 9} r={2.5 + (i % 3)} fill="none" stroke="#d9f2fb" strokeWidth="1.4" opacity={0.8} className="trail-dot" style={{ animationDelay: `${i * 0.35}s` }} />
      ))}
    </g>
  );
}

export function Companion({ kind, className = '' }: { kind: string; className?: string }) {
  if (kind === 'comp-none') return null;
  return (
    <svg viewBox="0 0 60 60" className={`companion ${className}`} aria-hidden>
      {kind === 'comp-lanternfish' && (
        <g>
          <path d="M14 32 Q28 18 44 30 Q28 42 14 32 Z" fill="#3c5d78" />
          <path d="M14 32 L5 25 L7 32 L5 39 Z" fill="#2c4a63" />
          <circle cx="38" cy="29" r="2" fill="#e6eff2" />
          <path d="M40 24 Q46 14 52 16" stroke="#6b8aa3" strokeWidth="1.2" fill="none" />
          <circle cx="52" cy="16" r="3.2" fill="#ffe7a3" className="glow-pulse" />
        </g>
      )}
      {kind === 'comp-jelly' && (
        <g>
          <path d="M14 30 Q30 6 46 30 Z" fill="#b6c4ff" opacity="0.85" />
          {[18, 24, 30, 36, 42].map((x) => (
            <path key={x} d={`M${x} 30 q -3 8 0 14 q 3 6 0 12`} stroke="#b6c4ff" strokeWidth="1.3" fill="none" opacity="0.6" />
          ))}
        </g>
      )}
      {kind === 'comp-nautilus' && (
        <g>
          <circle cx="32" cy="30" r="16" fill="#e8d9c2" />
          <path d="M32 30 m0 -12 a12 12 0 1 1 -11 7 a8 8 0 1 1 7 9 a4 4 0 1 1 4 -4" stroke="#b4744a" strokeWidth="2" fill="none" />
          <path d="M16 34 q-6 4 -8 10 M18 36 q-4 6 -4 12" stroke="#c99b82" strokeWidth="2" fill="none" strokeLinecap="round" />
        </g>
      )}
      {kind === 'comp-ray' && (
        <g>
          <path d="M30 14 Q52 26 54 34 Q40 32 30 42 Q20 32 6 34 Q8 26 30 14 Z" fill="#4c6b86" />
          <path d="M30 42 Q31 52 36 58" stroke="#4c6b86" strokeWidth="2" fill="none" />
          <circle cx="25" cy="26" r="1.6" fill="#e6eff2" />
          <circle cx="35" cy="26" r="1.6" fill="#e6eff2" />
        </g>
      )}
    </svg>
  );
}

export function Diver({ suit = 'suit-brass', trail = 'trail-bubbles', className = '' }: { suit?: string; trail?: string; className?: string }) {
  const c = SUITS[suit] ?? SUITS['suit-brass'];
  const id = `glass-${suit}`;
  return (
    <svg viewBox="0 -64 120 230" className={className} aria-hidden>
      <defs>
        <radialGradient id={id} cx="0.35" cy="0.35" r="0.8">
          <stop offset="0" stopColor="#9fd7ef" stopOpacity="0.55" />
          <stop offset="0.45" stopColor={c.glass} />
          <stop offset="1" stopColor={c.glass} />
        </radialGradient>
        {suit === 'suit-pearl' && (
          <linearGradient id="pearl-sheen" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#f6f2ea" />
            <stop offset="0.5" stopColor="#dcd2f2" />
            <stop offset="1" stopColor="#cfe7ec" />
          </linearGradient>
        )}
      </defs>
      <Trail kind={trail} />
      {/* air hose */}
      <path d="M86 50 C 104 40, 108 18, 100 -6" stroke="#55606b" strokeWidth="4" fill="none" strokeLinecap="round" opacity="0.8" />
      {/* legs + fins */}
      <path d="M46 118 L42 150 M74 118 L78 150" stroke={c.body} strokeWidth="15" strokeLinecap="round" />
      <path d="M30 150 Q42 146 50 152 L48 162 Q36 164 30 158 Z" fill={c.trim} />
      <path d="M90 150 Q78 146 70 152 L72 162 Q84 164 90 158 Z" fill={c.trim} />
      {/* arms */}
      <path d="M36 74 Q20 92 24 112" stroke={c.body} strokeWidth="13" strokeLinecap="round" fill="none" />
      <path d="M84 74 Q100 90 98 110" stroke={c.body} strokeWidth="13" strokeLinecap="round" fill="none" />
      <circle cx="24" cy="114" r="7" fill={c.trim} />
      <circle cx="98" cy="112" r="7" fill={c.trim} />
      {/* torso */}
      <path d="M34 66 Q60 56 86 66 L84 120 Q60 128 36 120 Z" fill={c.body} />
      <path d="M40 92 H80" stroke={c.trim} strokeWidth="5" />
      <rect x="54" y="86" width="12" height="12" rx="2" fill={c.helmet} />
      {/* collar */}
      <ellipse cx="60" cy="64" rx="30" ry="9" fill={c.trim} />
      {/* helmet */}
      <circle cx="60" cy="36" r="30" fill={suit === 'suit-pearl' ? 'url(#pearl-sheen)' : c.helmet} />
      <circle cx="60" cy="38" r="17" fill={`url(#${id})`} stroke={c.trim} strokeWidth="4" />
      <path d="M50 30 Q54 25 60 24" stroke="#ffffff" strokeOpacity="0.5" strokeWidth="2.5" fill="none" strokeLinecap="round" />
      {[
        [33, 30],
        [87, 30],
        [60, 9],
      ].map(([x, y]) => (
        <circle key={`${x}${y}`} cx={x} cy={y} r="3" fill={c.trim} />
      ))}
      {c.glow && (
        <g>
          <circle cx="60" cy="6" r="6" fill={c.glow} className="glow-pulse" />
          <circle cx="60" cy="6" r="14" fill={c.glow} opacity="0.15" />
        </g>
      )}
    </svg>
  );
}

const FRAME_STYLE: Record<string, (r: number) => JSX.Element | null> = {
  'frame-none': (r) => <circle cx="32" cy="32" r={r} fill="none" stroke="rgba(230,239,242,0.18)" strokeWidth="1.5" />,
  'frame-rope': (r) => (
    <g>
      <circle cx="32" cy="32" r={r} fill="none" stroke="#a58660" strokeWidth="4" />
      <circle cx="32" cy="32" r={r} fill="none" stroke="#6e5536" strokeWidth="4" strokeDasharray="3 3" />
    </g>
  ),
  'frame-coral': (r) => (
    <g>
      <circle cx="32" cy="32" r={r} fill="none" stroke="#e07f6e" strokeWidth="3" />
      {Array.from({ length: 10 }, (_, i) => {
        const a = (i / 10) * Math.PI * 2;
        return <circle key={i} cx={32 + Math.cos(a) * r} cy={32 + Math.sin(a) * r} r={2.6} fill="#f2a08e" />;
      })}
    </g>
  ),
  'frame-pearl': (r) => (
    <g>
      {Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2;
        return <circle key={i} cx={32 + Math.cos(a) * r} cy={32 + Math.sin(a) * r} r={3} fill="#f2ede4" stroke="#c9bfae" strokeWidth="0.6" />;
      })}
    </g>
  ),
  'frame-abyss': (r) => (
    <g>
      <circle cx="32" cy="32" r={r} fill="none" stroke="#0b1522" strokeWidth="5" />
      <circle cx="32" cy="32" r={r} fill="none" stroke="#6fd3df" strokeWidth="1.5" strokeDasharray="22 8" />
    </g>
  ),
  'frame-unknown': (r) => (
    <g>
      <defs>
        <linearGradient id="unk" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#a98bff" />
          <stop offset="1" stopColor="#3b2a7a" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="32" r={r} fill="none" stroke="url(#unk)" strokeWidth="4" />
    </g>
  ),
};

/** Helmet portrait used in lobbies and leaderboards. */
export function Avatar({ suit, frame = 'frame-none', size = 40, dim = false }: { suit: string; frame?: string; size?: number; dim?: boolean }) {
  const c = SUITS[suit] ?? SUITS['suit-brass'];
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden style={{ opacity: dim ? 0.45 : 1 }} className="shrink-0">
      <circle cx="32" cy="32" r="26" fill="#0c2440" />
      <circle cx="32" cy="33" r="18" fill={c.helmet} />
      <circle cx="32" cy="34" r="9.5" fill={c.glass} stroke={c.trim} strokeWidth="2.5" />
      <path d="M27 30 q3 -3 6 -3" stroke="#fff" strokeOpacity="0.45" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      {(FRAME_STYLE[frame] ?? FRAME_STYLE['frame-none'])(28)}
    </svg>
  );
}

export function Pearl({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" className={className} aria-hidden>
      <defs>
        <radialGradient id="pearlg" cx="0.35" cy="0.3" r="0.8">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.5" stopColor="#efe6d6" />
          <stop offset="1" stopColor="#bba98a" />
        </radialGradient>
      </defs>
      <circle cx="10" cy="10" r="8" fill="#e9dfcc" />
      <circle cx="10" cy="10" r="8" fill="url(#pearlg)" />
      <circle cx="7.5" cy="7" r="2.2" fill="#fff" opacity="0.8" />
    </svg>
  );
}

export function ShapeGlyph({ shape, color, size = 36, lit = false }: { shape: PadShape; color: string; size?: number; lit?: boolean }) {
  const common = { fill: color, stroke: lit ? '#ffffff' : 'none', strokeWidth: lit ? 2 : 0 };
  const el = (() => {
    switch (shape) {
      case 'circle':
        return <circle cx="20" cy="20" r="13" {...common} />;
      case 'triangle':
        return <path d="M20 5 L35 33 H5 Z" {...common} />;
      case 'square':
        return <rect x="7" y="7" width="26" height="26" rx="2" {...common} />;
      case 'diamond':
        return <path d="M20 4 L36 20 L20 36 L4 20 Z" {...common} />;
      case 'star':
        return <path d="M20 4 L24.3 14.6 L35.5 15.3 L26.9 22.6 L29.6 33.5 L20 27.5 L10.4 33.5 L13.1 22.6 L4.5 15.3 L15.7 14.6 Z" {...common} />;
      case 'hex':
        return <path d="M20 4 L34 12 V28 L20 36 L6 28 V12 Z" {...common} />;
      case 'cross':
        return <path d="M15 5 H25 V15 H35 V25 H25 V35 H15 V25 H5 V15 H15 Z" {...common} />;
      case 'ring':
        return <circle cx="20" cy="20" r="11" fill="none" stroke={color} strokeWidth="6" />;
      case 'wave':
        return <path d="M4 24 Q12 10 20 20 T36 16 V30 H4 Z" {...common} />;
    }
  })();
  return (
    <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden>
      {el}
    </svg>
  );
}
