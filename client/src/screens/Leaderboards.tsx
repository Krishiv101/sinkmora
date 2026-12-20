import { useEffect, useState } from 'react';
import { TITLES } from '@sinkmora/shared';
import { api } from '../lib/api';
import { go, useApp } from '../lib/store';
import { Avatar } from '../components/Art';
import { Button, Panel, ScreenHeader, Segmented } from '../components/ui';

type Board = 'dive' | 'lifetime' | 'round' | 'daily' | 'friends';
interface Entry {
  playerId: string;
  name: string;
  title: string;
  frame: string;
  suit: string;
  value: number;
}

const BOARDS: { value: Board; label: string; blurb: string }[] = [
  { value: 'dive', label: 'Best dive', blurb: 'Deepest single seven-round dive.' },
  { value: 'lifetime', label: 'Total depth', blurb: 'Every meter ever descended, added up.' },
  { value: 'round', label: 'Best round', blurb: 'Highest accuracy on a single round.' },
  { value: 'daily', label: 'Today', blurb: 'Best run on today\u2019s daily dive. Resets at 00:00 UTC.' },
  { value: 'friends', label: 'Friends', blurb: 'You and your friends, by best dive.' },
];

export function Leaderboards() {
  const me = useApp((s) => s.player);
  const [board, setBoard] = useState<Board>('dive');
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setEntries(null);
    setError(null);
    api<{ entries: Entry[] }>(`/leaderboard/${board}`)
      .then((r) => setEntries(r.entries))
      .catch((e) => setError((e as Error).message));
  }, [board]);

  const fmt = (v: number) => (board === 'round' ? `${v.toFixed(1)}%` : `${Math.round(v).toLocaleString()} m`);
  const info = BOARDS.find((b) => b.value === board)!;

  return (
    <main className="mx-auto max-w-3xl px-5 py-6 md:px-8">
      <ScreenHeader title="Leaderboards" onBack={() => go('menu')} />
      <Segmented value={board} onChange={setBoard} options={BOARDS} />
      <p className="mt-3 text-sm text-mist">{info.blurb}</p>
      <Panel className="mt-4">
        {error && <p className="p-6 text-coral">{error}</p>}
        {!error && entries === null && <p className="p-6 text-mist">Loading…</p>}
        {entries?.length === 0 && (
          <div className="p-6 text-mist">
            {board === 'friends' ? (
              <>
                No friends yet. Share your friend code from your profile, or add someone else's.
                <div className="mt-3">
                  <Button onClick={() => go('profile')}>Open profile</Button>
                </div>
              </>
            ) : (
              'Nobody has dived here yet. Be the first.'
            )}
          </div>
        )}
        {entries && entries.length > 0 && (
          <ol className="divide-y divide-white/[0.06]">
            {entries.map((e, i) => (
              <li key={e.playerId} className={`flex items-center gap-3 px-4 py-3 ${e.playerId === me?.id ? 'bg-white/[0.05]' : ''}`}>
                <span className={`w-7 font-gauge ${i < 3 ? 'text-brass' : 'text-mist'}`}>{i + 1}</span>
                <Avatar suit={e.suit} frame={e.frame} size={38} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{e.name}</span>
                  <span className="block truncate text-sm text-mist">{TITLES.find((t) => t.id === e.title)?.name}</span>
                </span>
                <span className="font-gauge">{fmt(e.value)}</span>
              </li>
            ))}
          </ol>
        )}
      </Panel>
    </main>
  );
}
