import { useEffect, useState } from 'react';
import { BRAND, TITLES, zoneFor } from '@sinkmora/shared';
import { api } from '../lib/api';
import { send } from '../lib/net';
import { go, useApp } from '../lib/store';
import { Avatar, Companion, Diver, Logo } from '../components/Art';
import { Button, Panel, PearlCount } from '../components/ui';

interface DailyInfo {
  dateKey: string;
  resetsAt: number;
  best: number | null;
  streak: number;
}

function useDaily() {
  const [daily, setDaily] = useState<DailyInfo | null>(null);
  useEffect(() => {
    api<DailyInfo>('/daily').then(setDaily).catch(() => setDaily(null));
  }, []);
  return daily;
}

function resetIn(ms: number) {
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

export function Menu() {
  const player = useApp((s) => s.player);
  const daily = useDaily();
  if (!player) return null;
  const p = player.profile;
  const title = TITLES.find((t) => t.id === p.equipped.title)?.name ?? 'Surface Dweller';
  const zone = zoneFor(p.stats.lifetimeDepth);

  return (
    <main className="mx-auto grid min-h-screen max-w-6xl grid-cols-1 gap-8 px-5 pb-10 pt-5 md:grid-cols-[minmax(320px,420px)_1fr] md:px-8">
      <div className="flex flex-col">
        <header className="flex items-center justify-between md:hidden">
          <PearlCount value={p.pearls} />
          <button onClick={() => go('profile')} className="flex items-center gap-2 text-sm text-mist">
            <Avatar suit={p.equipped.suit} frame={p.equipped.frame} size={32} />
            {player.name}
          </button>
        </header>
        <div className="mt-6 md:mt-14">
          <Logo className="w-56 md:w-80" />
          <p className="mt-4 max-w-xs text-foam/85 [text-shadow:0_1px_8px_rgba(6,21,38,0.6)]">{BRAND.tagline}</p>
        </div>

        <nav className="mt-8 flex flex-col gap-3" aria-label="Main menu">
          <Button variant="primary" className="!justify-between !py-4 text-lg" onClick={() => go('dive')}>
            <span>Start diving</span>
            <span className="text-sm font-normal opacity-70">Solo, seven rounds</span>
          </Button>
          <Button variant="quiet" className="!justify-between !py-3.5" onClick={() => send({ t: 'quickPlay' })}>
            <span>Quick play</span>
            <span className="text-sm text-mist">Match with anyone online</span>
          </Button>
          <div className="grid grid-cols-3 gap-2">
            <Button onClick={() => go('create')}>Create room</Button>
            <Button onClick={() => go('join')}>Join room</Button>
            <Button onClick={() => go('practice')}>Solo practice</Button>
          </div>
        </nav>

        <Panel className="mt-6 p-4">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-display text-xl font-bold">Daily dive</h2>
            {daily && <span className="text-sm text-mist">New prompts in {resetIn(daily.resetsAt - Date.now())}</span>}
          </div>
          <p className="mt-1 text-sm text-mist">Everyone gets the same seven prompts today.</p>
          <div className="mt-3 flex items-center gap-4">
            <Button variant="brass" onClick={() => send({ t: 'startSolo', kind: 'daily', settings: { mode: { kind: 'mixed' }, maxPlayers: 1, botsFill: false, botLevel: 'medium' } })}>
              {daily?.best ? 'Dive again' : "Dive today's seven"}
            </Button>
            <dl className="flex gap-4 text-sm">
              <div>
                <dt className="text-mist">Today's best</dt>
                <dd className="whitespace-nowrap font-gauge">{daily?.best ? `${daily.best.toLocaleString()} m` : 'Not yet'}</dd>
              </div>
              <div>
                <dt className="text-mist">Streak</dt>
                <dd className="whitespace-nowrap font-gauge">{daily?.streak ?? 0} days</dd>
              </div>
            </dl>
          </div>
        </Panel>

        <div className="mt-6 flex flex-wrap gap-1">
          <Button variant="ghost" onClick={() => go('collection')}>
            Collection
          </Button>
          <Button variant="ghost" onClick={() => go('leaderboards')}>
            Leaderboards
          </Button>
          <Button variant="ghost" onClick={() => go('settings')}>
            Settings
          </Button>
        </div>
      </div>

      <section className="relative hidden flex-col md:flex" aria-label="Your diver">
        <div className="flex items-center justify-end gap-5 pt-1">
          <PearlCount value={p.pearls} />
          <button onClick={() => go('profile')} className="flex items-center gap-3 rounded-plate px-2 py-1 text-left hover:bg-white/5">
            <Avatar suit={p.equipped.suit} frame={p.equipped.frame} size={40} />
            <span>
              <span className="block font-medium">{player.name}</span>
              <span className="block text-sm text-mist">{title}</span>
            </span>
          </button>
        </div>
        <div className="relative flex flex-1 items-center justify-center">
          <div className="relative">
            <Diver suit={p.equipped.suit} trail={p.equipped.trail} className="bob h-[420px] w-auto drop-shadow-[0_30px_40px_rgba(0,0,0,0.35)]" />
            <Companion kind={p.equipped.companion} className="absolute -right-16 top-40 w-20" />
          </div>
        </div>
        <Panel className="grid grid-cols-3 gap-4 px-5 py-4 text-sm">
          <div>
            <p className="text-mist">Lifetime depth</p>
            <p className="font-gauge text-2xl">{p.stats.lifetimeDepth.toLocaleString()} m</p>
          </div>
          <div className="text-center">
            <p className="text-mist">You are in</p>
            <p className="font-display text-2xl font-bold">{zone.name}</p>
          </div>
          <div className="text-right">
            <p className="text-mist">Best dive</p>
            <p className="font-gauge text-2xl">{p.stats.bestDive.toLocaleString()} m</p>
          </div>
        </Panel>
      </section>

      <section className="flex items-center justify-between md:hidden">
        <Diver suit={p.equipped.suit} trail={p.equipped.trail} className="bob h-44 w-auto" />
        <div className="text-right text-sm">
          <p className="text-mist">Best dive</p>
          <p className="font-gauge text-xl">{p.stats.bestDive.toLocaleString()} m</p>
          <p className="mt-2 text-mist">{zone.name}</p>
          <p className="font-gauge">{p.stats.lifetimeDepth.toLocaleString()} m lifetime</p>
        </div>
      </section>
    </main>
  );
}
