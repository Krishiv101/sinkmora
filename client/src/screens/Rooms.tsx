import { useState } from 'react';
import { CHALLENGE_INFO, CHALLENGE_TYPES, type BotLevel, type RoomSettings } from '@sinkmora/shared';
import { send } from '../lib/net';
import { go } from '../lib/store';
import { Button, Panel, ScreenHeader, Segmented } from '../components/ui';

export function RoomSettingsForm({ value, onChange, disabled }: { value: RoomSettings; onChange: (s: RoomSettings) => void; disabled?: boolean }) {
  const modeValue = value.mode.kind === 'mixed' ? 'mixed' : value.mode.theme;
  return (
    <div className="space-y-5">
      <label className="block">
        <span className="mb-2 block text-sm text-mist">Dive type</span>
        <select
          disabled={disabled}
          value={modeValue}
          onChange={(e) => onChange({ ...value, mode: e.target.value === 'mixed' ? { kind: 'mixed' } : { kind: 'themed', theme: e.target.value as never } })}
          className="w-full rounded-plate bg-abyss/70 px-3 py-2.5 text-foam ring-1 ring-inset ring-white/15 focus:outline-none focus:ring-2 focus:ring-sonar disabled:opacity-60"
        >
          <option value="mixed">Mixed dive</option>
          {CHALLENGE_TYPES.map((t) => (
            <option key={t} value={t}>
              Themed: {CHALLENGE_INFO[t].name}
            </option>
          ))}
        </select>
      </label>
      <div>
        <span className="mb-2 block text-sm text-mist">Room size</span>
        <div className="flex flex-wrap gap-1.5">
          {[2, 3, 4, 5, 6, 7, 8].map((n) => (
            <button
              key={n}
              disabled={disabled}
              onClick={() => onChange({ ...value, maxPlayers: n })}
              aria-pressed={value.maxPlayers === n}
              className={`h-10 w-10 rounded-plate font-gauge ring-inset disabled:opacity-60 ${value.maxPlayers === n ? 'bg-sonar text-abyss' : 'bg-abyss/60 ring-1 ring-white/10 hover:bg-plate'}`}
            >
              {n}
            </button>
          ))}
        </div>
      </div>
      <label className="flex items-center gap-3">
        <input
          type="checkbox"
          disabled={disabled}
          checked={value.botsFill}
          onChange={(e) => onChange({ ...value, botsFill: e.target.checked })}
          className="h-5 w-5 accent-[#6fd3df]"
        />
        <span>Fill empty seats with bots</span>
      </label>
      {value.botsFill && (
        <div>
          <span className="mb-2 block text-sm text-mist">Bot skill</span>
          {disabled ? (
            <span className="capitalize">{value.botLevel}</span>
          ) : (
            <Segmented<BotLevel | 'mixed'>
              value={value.botLevel}
              onChange={(botLevel) => onChange({ ...value, botLevel })}
              options={[
                { value: 'easy', label: 'Easy' },
                { value: 'medium', label: 'Medium' },
                { value: 'hard', label: 'Hard' },
                { value: 'mixed', label: 'Mixed' },
              ]}
            />
          )}
        </div>
      )}
    </div>
  );
}

export function CreateRoom() {
  const [settings, setSettings] = useState<RoomSettings>({ mode: { kind: 'mixed' }, maxPlayers: 4, botsFill: true, botLevel: 'mixed' });
  return (
    <main className="mx-auto max-w-lg px-5 py-6">
      <ScreenHeader title="Create a room" onBack={() => go('menu')} />
      <Panel className="p-5">
        <RoomSettingsForm value={settings} onChange={setSettings} />
        <Button variant="primary" className="mt-6 w-full !py-3" onClick={() => send({ t: 'createRoom', settings })}>
          Create room
        </Button>
      </Panel>
      <p className="mt-3 text-sm text-mist">You'll get a room code and an invite link to share. You can change settings in the lobby.</p>
    </main>
  );
}

export function JoinRoom() {
  const [code, setCode] = useState('');
  const clean = code.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
  return (
    <main className="mx-auto max-w-md px-5 py-6">
      <ScreenHeader title="Join a room" onBack={() => go('menu')} />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (clean.length === 5) send({ t: 'joinRoom', code: clean });
        }}
      >
        <Panel className="p-5">
          <label htmlFor="code" className="mb-2 block text-sm text-mist">
            Room code
          </label>
          <input
            id="code"
            autoFocus
            autoCapitalize="characters"
            autoComplete="off"
            value={clean}
            onChange={(e) => setCode(e.target.value)}
            placeholder="ABCDE"
            className="w-full rounded-plate bg-abyss/70 px-4 py-3 text-center font-gauge text-3xl tracking-[0.4em] text-foam ring-1 ring-inset ring-white/15 placeholder:text-mist/30 focus:outline-none focus:ring-2 focus:ring-sonar"
          />
          <Button variant="primary" type="submit" disabled={clean.length !== 5} className="mt-4 w-full !py-3">
            Join room
          </Button>
        </Panel>
      </form>
      <p className="mt-3 text-sm text-mist">Got an invite link instead? Opening it joins the room automatically.</p>
    </main>
  );
}
