import { useState } from 'react';
import { CHALLENGE_INFO, CHALLENGE_TYPES, type BotLevel, type ChallengeType, type DiveMode } from '@sinkmora/shared';
import { send } from '../lib/net';
import { go, useApp } from '../lib/store';
import { Button, Panel, ScreenHeader, Segmented } from '../components/ui';
import { ChallengeIcon } from '../components/ChallengeIcon';

export function DiveSetup() {
  const stats = useApp((s) => s.player?.profile.stats);
  const [mode, setMode] = useState<'mixed' | ChallengeType>('mixed');
  const [bots, setBots] = useState<'0' | '1' | '3'>('0');
  const [level, setLevel] = useState<BotLevel | 'mixed'>('medium');

  const start = () => {
    const m: DiveMode = mode === 'mixed' ? { kind: 'mixed' } : { kind: 'themed', theme: mode };
    send({ t: 'startSolo', kind: 'solo', settings: { mode: m, maxPlayers: 1, botsFill: false, botLevel: level, botCount: Number(bots) } });
  };

  return (
    <main className="mx-auto max-w-4xl px-5 py-6 md:px-8">
      <ScreenHeader title="Plan your dive" onBack={() => go('menu')} />
      <div className="grid gap-3 sm:grid-cols-2">
        <ModeCard active={mode === 'mixed'} onClick={() => setMode('mixed')} title="Mixed dive" text="Seven rounds, a different challenge each time." />
        {CHALLENGE_TYPES.map((t) => {
          const st = stats?.byType[t];
          const avg = st && st.rounds ? `${(st.accSum / st.rounds).toFixed(1)}% average` : 'Not tried yet';
          return (
            <ModeCard
              key={t}
              active={mode === t}
              onClick={() => setMode(t)}
              title={`${CHALLENGE_INFO[t].name}`}
              text={CHALLENGE_INFO[t].brief}
              meta={avg}
              icon={<ChallengeIcon type={t} />}
              done={stats?.themesCompleted.includes(t)}
            />
          );
        })}
      </div>

      <Panel className="mt-6 flex flex-wrap items-end gap-6 p-4">
        <div>
          <p className="mb-2 text-sm text-mist">Rivals</p>
          <Segmented
            value={bots}
            onChange={setBots}
            options={[
              { value: '0', label: 'Alone' },
              { value: '1', label: '1 bot' },
              { value: '3', label: '3 bots' },
            ]}
          />
        </div>
        {bots !== '0' && (
          <div>
            <p className="mb-2 text-sm text-mist">Bot skill</p>
            <Segmented
              value={level}
              onChange={setLevel}
              options={[
                { value: 'easy', label: 'Easy' },
                { value: 'medium', label: 'Medium' },
                { value: 'hard', label: 'Hard' },
                { value: 'mixed', label: 'Mixed' },
              ]}
            />
          </div>
        )}
        <Button variant="primary" className="ml-auto !px-6 !py-3" onClick={start}>
          {mode === 'mixed' ? 'Begin mixed dive' : `Begin ${CHALLENGE_INFO[mode].short.toLowerCase()} dive`}
        </Button>
      </Panel>
      <p className="mt-3 text-sm text-mist">Themed dives get harder every round: less time to look and more to remember.</p>
    </main>
  );
}

function ModeCard({ active, onClick, title, text, meta, icon, done }: { active: boolean; onClick: () => void; title: string; text: string; meta?: string; icon?: JSX.Element; done?: boolean }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={`flex gap-4 rounded-plate p-4 text-left ring-inset transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-sonar ${
        active ? 'bg-plate ring-2 ring-sonar/70' : 'bg-hull/80 ring-1 ring-white/[0.07] hover:bg-plate/70'
      }`}
    >
      {icon && <span className="mt-0.5 text-sonar">{icon}</span>}
      <span className="flex-1">
        <span className="flex items-center justify-between gap-2">
          <span className="font-display text-lg font-bold">{title}</span>
          {done && <span className="text-xs text-brass">Completed</span>}
        </span>
        <span className="mt-1 block text-sm text-mist">{text}</span>
        {meta && <span className="mt-2 block font-gauge text-xs text-mist/80">{meta}</span>}
      </span>
    </button>
  );
}
