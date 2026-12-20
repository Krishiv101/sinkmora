import { useState } from 'react';
import { BRAND } from '@sinkmora/shared';
import { api, ApiError, setToken } from '../lib/api';
import { connect } from '../lib/net';
import { setState, type PublicPlayer } from '../lib/store';
import { Diver, Logo } from '../components/Art';
import { Button } from '../components/ui';
import { flushPendingRoom } from '../App';

export function Onboarding() {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { token, player } = await api<{ token: string; player: PublicPlayer }>('/guest', { method: 'POST', body: { name } });
      setToken(token);
      setState({ player, screen: 'menu' });
      connect();
      flushPendingRoom();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col items-center justify-center gap-10 px-6 py-12 md:flex-row md:gap-16">
      <div className="max-w-sm">
        <Logo className="w-64 md:w-80" />
        <p className="mt-6 text-lg leading-relaxed text-mist">
          Seven rounds. Each one tests how well you see, hear and remember. Every point of accuracy takes you ten meters deeper.
        </p>
        <form onSubmit={submit} className="mt-8 space-y-3">
          <label className="block text-sm text-mist" htmlFor="name">
            What should other divers call you?
          </label>
          <input
            id="name"
            autoFocus
            autoComplete="nickname"
            maxLength={16}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Your diver name"
            className="w-full rounded-plate bg-abyss/70 px-4 py-3 text-lg text-foam ring-1 ring-inset ring-white/15 placeholder:text-mist/50 focus:outline-none focus:ring-2 focus:ring-sonar"
          />
          {error && <p className="text-sm text-coral">{error}</p>}
          <Button variant="primary" type="submit" disabled={busy || name.trim().length < 2} className="w-full !py-3">
            {busy ? 'Suiting up…' : 'Start diving'}
          </Button>
          <p className="text-xs leading-relaxed text-mist/70">
            Your progress is saved to this browser. {BRAND.name} stores your diver name, scores and unlocks on our server.
          </p>
        </form>
      </div>
      <Diver className="bob w-40 md:w-56" />
    </main>
  );
}

