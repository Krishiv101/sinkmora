import { useState } from 'react';
import { CHALLENGE_INFO, CHALLENGE_TYPES, type ChallengeType } from '@sinkmora/shared';
import { send } from '../lib/net';
import { go } from '../lib/store';
import { Button, Panel, ScreenHeader } from '../components/ui';
import { ChallengeIcon } from '../components/ChallengeIcon';

export function Practice() {
  const [type, setType] = useState<ChallengeType>('color');
  const [difficulty, setDifficulty] = useState(0);
  return (
    <main className="mx-auto max-w-3xl px-5 py-6 md:px-8">
      <ScreenHeader title="Solo practice" onBack={() => go('menu')} />
      <p className="mb-5 max-w-prose text-mist">Pick one challenge and a difficulty, then repeat it as often as you like. Practice rounds never count toward stats, pearls or leaderboards.</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {CHALLENGE_TYPES.map((t) => (
          <button
            key={t}
            onClick={() => setType(t)}
            aria-pressed={type === t}
            className={`flex items-center gap-3 rounded-plate p-3 text-left ring-inset focus-visible:outline focus-visible:outline-2 focus-visible:outline-sonar ${
              type === t ? 'bg-plate ring-2 ring-sonar/70' : 'bg-hull/80 ring-1 ring-white/[0.07] hover:bg-plate/70'
            }`}
          >
            <span className="text-sonar">
              <ChallengeIcon type={t} />
            </span>
            <span className="font-medium">{CHALLENGE_INFO[t].name}</span>
          </button>
        ))}
      </div>
      <Panel className="mt-5 p-4">
        <p className="mb-3 text-sm text-mist">Difficulty, matching rounds 1 to 7 of a dive</p>
        <div className="flex flex-wrap gap-2">
          {Array.from({ length: 7 }, (_, d) => (
            <button
              key={d}
              onClick={() => setDifficulty(d)}
              aria-pressed={difficulty === d}
              className={`h-11 w-11 rounded-plate font-gauge ring-inset ${difficulty === d ? 'bg-sonar text-abyss' : 'bg-abyss/60 text-foam ring-1 ring-white/10 hover:bg-plate'}`}
            >
              {d + 1}
            </button>
          ))}
        </div>
        <Button
          variant="primary"
          className="mt-5 w-full !py-3"
          onClick={() => send({ t: 'startSolo', kind: 'practice', settings: { mode: { kind: 'themed', theme: type }, maxPlayers: 1, botsFill: false, botLevel: 'medium', practice: { type, difficulty } } })}
        >
          Practice {CHALLENGE_INFO[type].name.toLowerCase()}
        </Button>
      </Panel>
    </main>
  );
}
