import { useEffect, useState } from 'react';
import { CHALLENGE_INFO, CHALLENGE_TYPES, TITLES } from '@sinkmora/shared';
import { api, applyPlayer } from '../lib/api';
import { go, toast, useApp, type PublicPlayer } from '../lib/store';
import { Avatar } from '../components/Art';
import { Button, Panel, ScreenHeader } from '../components/ui';
import { ChallengeIcon } from '../components/ChallengeIcon';

interface Friend {
  id: string;
  name: string;
  friendCode: string;
}

export function Profile() {
  const player = useApp((s) => s.player);
  const [name, setName] = useState(player?.name ?? '');
  const [code, setCode] = useState('');
  const [friends, setFriends] = useState<Friend[]>([]);

  useEffect(() => {
    api<{ friends: Friend[] }>('/friends')
      .then((r) => setFriends(r.friends))
      .catch(() => undefined);
  }, []);

  if (!player) return null;
  const p = player.profile;
  const s = p.stats;
  const avg = s.roundsPlayed ? s.accuracySum / s.roundsPlayed : 0;

  const rename = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const r = await api<{ player: PublicPlayer }>('/me', { method: 'PATCH', body: { name } });
      applyPlayer(r.player);
      toast('Name saved.');
    } catch (err) {
      toast((err as Error).message, 'error');
    }
  };

  const addFriend = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const r = await api<{ friends: Friend[] }>('/friends', { method: 'POST', body: { code } });
      setFriends(r.friends);
      setCode('');
      toast('Friend added.');
    } catch (err) {
      toast((err as Error).message, 'error');
    }
  };

  return (
    <main className="mx-auto max-w-4xl px-5 py-6 md:px-8">
      <ScreenHeader title="Profile" onBack={() => go('menu')} />
      <div className="grid gap-5 md:grid-cols-2">
        <Panel className="p-5">
          <div className="flex items-center gap-4">
            <Avatar suit={p.equipped.suit} frame={p.equipped.frame} size={64} />
            <div>
              <p className="font-display text-2xl font-bold">{player.name}</p>
              <p className="text-mist">{TITLES.find((t) => t.id === p.equipped.title)?.name}</p>
            </div>
          </div>
          <form onSubmit={rename} className="mt-5 flex gap-2">
            <label className="sr-only" htmlFor="rename">
              Diver name
            </label>
            <input
              id="rename"
              value={name}
              maxLength={16}
              onChange={(e) => setName(e.target.value)}
              className="min-w-0 flex-1 rounded-plate bg-abyss/70 px-3 py-2 ring-1 ring-inset ring-white/15 focus:outline-none focus:ring-2 focus:ring-sonar"
            />
            <Button type="submit" disabled={name.trim() === player.name || name.trim().length < 2}>
              Save name
            </Button>
          </form>
          <dl className="mt-6 grid grid-cols-2 gap-4">
            <Stat label="Dives" value={s.dives.toLocaleString()} />
            <Stat label="Best dive" value={`${s.bestDive.toLocaleString()} m`} />
            <Stat label="Lifetime depth" value={`${s.lifetimeDepth.toLocaleString()} m`} />
            <Stat label="Best round" value={`${s.bestRound.toFixed(1)}%`} />
            <Stat label="Average accuracy" value={`${avg.toFixed(1)}%`} />
            <Stat label="Multiplayer wins" value={`${s.mpWins} of ${s.mpGames}`} />
            <Stat label="Daily streak" value={`${p.daily.streak} days`} />
            <Stat label="Longest streak" value={`${p.daily.bestStreak} days`} />
          </dl>
        </Panel>

        <div className="space-y-5">
          <Panel className="p-5">
            <h2 className="font-display text-lg font-bold">By challenge</h2>
            <ul className="mt-3 space-y-2.5">
              {CHALLENGE_TYPES.map((t) => {
                const st = s.byType[t];
                const a = st.rounds ? st.accSum / st.rounds : 0;
                return (
                  <li key={t} className="flex items-center gap-3">
                    <span className="text-sonar">
                      <ChallengeIcon type={t} size={22} />
                    </span>
                    <span className="w-36 text-sm">{CHALLENGE_INFO[t].name}</span>
                    <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                      <span className="block h-full bg-sonar" style={{ width: `${a}%` }} />
                    </span>
                    <span className="w-14 text-right font-gauge text-sm text-mist">{st.rounds ? `${a.toFixed(0)}%` : 'none'}</span>
                  </li>
                );
              })}
            </ul>
          </Panel>

          <Panel className="p-5">
            <h2 className="font-display text-lg font-bold">Friends</h2>
            <p className="mt-1 text-sm text-mist">
              Your friend code is <span className="font-gauge text-foam">{player.friendCode}</span>. Share it so friends can add you.
            </p>
            <form onSubmit={addFriend} className="mt-3 flex gap-2">
              <label className="sr-only" htmlFor="fcode">
                Friend code
              </label>
              <input
                id="fcode"
                inputMode="numeric"
                placeholder="6-digit code"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                className="min-w-0 flex-1 rounded-plate bg-abyss/70 px-3 py-2 font-gauge ring-1 ring-inset ring-white/15 focus:outline-none focus:ring-2 focus:ring-sonar"
              />
              <Button type="submit" disabled={code.length !== 6}>
                Add friend
              </Button>
            </form>
            <ul className="mt-3 space-y-1 text-sm">
              {friends.length === 0 && <li className="text-mist">No friends added yet.</li>}
              {friends.map((f) => (
                <li key={f.id}>{f.name}</li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>
    </main>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-sm text-mist">{label}</dt>
      <dd className="font-gauge text-lg">{value}</dd>
    </div>
  );
}
