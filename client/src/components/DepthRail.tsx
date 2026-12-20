// The signature element: a vertical sounding line. Your diver hangs from it
// and drops after every round; rivals appear as small markers.
import { motion } from 'framer-motion';
import { Avatar } from './Art';

const MAX = 7000;
const ZONE_BANDS = [
  { from: 0, to: 2000, label: 'Sunlit Reef', color: 'rgba(111,211,223,0.18)' },
  { from: 2000, to: 5000, label: 'Twilight', color: 'rgba(120,140,230,0.12)' },
  { from: 5000, to: 7000, label: 'Midnight', color: 'rgba(40,60,110,0.18)' },
];

export interface RailMarker {
  id: string;
  total: number;
  suit: string;
  frame: string;
  name: string;
  me: boolean;
}

export function DepthRail({ markers, compact = false }: { markers: RailMarker[]; compact?: boolean }) {
  const pct = (m: number) => `${(Math.min(MAX, m) / MAX) * 100}%`;
  return (
    <div className={`relative h-full overflow-hidden ${compact ? 'w-10' : 'w-24'} select-none`} aria-label="Depth">
      <div className="absolute inset-x-0 bottom-6 top-6">
      <div className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-white/10" />
      {ZONE_BANDS.map((z) => (
        <div key={z.from} className="absolute left-1/2 w-1 -translate-x-1/2 rounded-full" style={{ top: pct(z.from), height: `calc(${pct(z.to)} - ${pct(z.from)})`, background: z.color }} />
      ))}
      {Array.from({ length: 8 }, (_, i) => i * 1000).map((m) => (
        <div key={m} className="absolute left-1/2 flex items-center" style={{ top: pct(m) }}>
          <span className="h-px w-2 bg-white/25" />
          {!compact && <span className="ml-1 -translate-y-px font-gauge text-[10px] text-mist/70">{m === 0 ? '0' : `${m / 1000}k`}</span>}
        </div>
      ))}
      {markers
        .filter((m) => !m.me)
        .map((m) => (
          <motion.div
            key={m.id}
            className="absolute right-1/2 mr-2 -translate-y-1/2"
            initial={false}
            animate={{ top: pct(m.total) }}
            transition={{ type: 'spring', stiffness: 40, damping: 14 }}
            title={`${m.name}: ${m.total.toLocaleString()} m`}
          >
            <Avatar suit={m.suit} frame={m.frame} size={compact ? 16 : 20} dim />
          </motion.div>
        ))}
      {markers
        .filter((m) => m.me)
        .map((m) => (
          <motion.div
            key={m.id}
            className="absolute left-1/2 -translate-x-1/2 -translate-y-1/2"
            initial={false}
            animate={{ top: pct(m.total) }}
            transition={{ type: 'spring', stiffness: 34, damping: 12 }}
          >
            <div className="absolute bottom-1/2 left-1/2 h-[200vh] w-[2px] -translate-x-1/2 bg-sonar/70" />
            <div className="relative">
              <Avatar suit={m.suit} frame={m.frame} size={compact ? 26 : 34} />
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
