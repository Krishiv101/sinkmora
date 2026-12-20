import type { ChallengeType } from '@sinkmora/shared';

/** Small line icons for each challenge type, drawn for this project. */
export function ChallengeIcon({ type, size = 28 }: { type: ChallengeType; size?: number }) {
  const s = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden>
      {type === 'color' && (
        <g {...s}>
          <circle cx="14" cy="14" r="10" />
          <path d="M14 4v20M4 14h10" opacity="0.5" />
        </g>
      )}
      {type === 'pattern' && (
        <g {...s}>
          <rect x="4" y="4" width="8" height="8" rx="1" />
          <rect x="16" y="4" width="8" height="8" rx="1" opacity="0.5" />
          <rect x="4" y="16" width="8" height="8" rx="1" opacity="0.5" />
          <rect x="16" y="16" width="8" height="8" rx="1" />
        </g>
      )}
      {type === 'gradient' && (
        <g {...s}>
          <rect x="3" y="8" width="22" height="12" rx="2" />
          <path d="M8 8v12M13 8v12M18 8v12" opacity="0.35" />
        </g>
      )}
      {type === 'sound' && (
        <g {...s}>
          <path d="M3 14h3l3-7 4 14 4-11 3 6 2-2h3" />
        </g>
      )}
      {type === 'sequence' && (
        <g {...s}>
          <circle cx="6" cy="14" r="3" />
          <circle cx="14" cy="14" r="3" opacity="0.6" />
          <circle cx="22" cy="14" r="3" opacity="0.3" />
        </g>
      )}
      {type === 'estimate' && (
        <g {...s}>
          <path d="M5 22 L23 22 M5 22 L19 8" />
          <path d="M11 22 A6 6 0 0 0 9.3 17.8" />
        </g>
      )}
    </svg>
  );
}
