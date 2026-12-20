import { motion } from 'framer-motion';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ACHIEVEMENTS,
  CHALLENGE_INFO,
  TITLES,
  zoneFor,
  type Answer,
  type PlayerPublic,
  type RoomState,
  type RoundResult,
} from '@sinkmora/shared';
import { playFinale, sfx } from '../lib/audio';
import { send } from '../lib/net';
import { serverNow, setState, toast, useApp } from '../lib/store';
import { Avatar } from '../components/Art';
import { DepthRail } from '../components/DepthRail';
import { Button, Meters, Panel, PearlCount, TimerBar, useRemaining } from '../components/ui';
import { ChallengeIcon } from '../components/ChallengeIcon';
import { Input, Reference, Reveal, initialAnswer, type Ctx } from '../challenges';
import { RoomSettingsForm } from './Rooms';

const titleName = (id: string) => TITLES.find((t) => t.id === id)?.name ?? '';
const ordinal = (n: number) => `${n}${['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] ?? 'th'}`;

function leave() {
  send({ t: 'leaveRoom' });
  setState({ room: null, screen: 'menu', rewards: null });
}

export function RoomScreen() {
  const room = useApp((s) => s.room)!;
  const you = useApp((s) => s.you)!;
  if (room.phase === 'lobby') return <Lobby room={room} you={you} />;
  if (room.phase === 'final') return <Final room={room} you={you} />;
  return <Game room={room} you={you} />;
}

// =================================================================== LOBBY
function Lobby({ room, you }: { room: RoomState; you: string }) {
  const me = room.players.find((p) => p.id === you);
  const isHost = !!me?.isHost;
  const left = useRemaining(room.phaseEndsAt);
  const humans = room.players.filter((p) => !p.isBot);
  const notReady = humans.filter((p) => !p.ready && p.connected);
  const invite = `${location.origin}/?room=${room.code}`;
  const quick = room.kind === 'quick';

  const copy = async () => {
    try {
      if (navigator.share && /Mobi/.test(navigator.userAgent)) await navigator.share({ title: 'Join my dive', url: invite });
      else {
        await navigator.clipboard.writeText(invite);
        toast('Invite link copied.');
      }
    } catch {
      toast(invite);
    }
  };

  return (
    <main className="mx-auto grid max-w-5xl gap-6 px-5 py-6 md:grid-cols-[1fr_340px] md:px-8">
      <div>
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm text-mist">{quick ? 'Quick play room' : 'Room code'}</p>
            <p className="font-gauge text-5xl tracking-[0.2em] text-foam">{room.code}</p>
          </div>
          <div className="flex gap-2">
            {!quick && <Button onClick={copy}>Copy invite link</Button>}
            <Button variant="ghost" onClick={leave}>
              Leave
            </Button>
          </div>
        </div>
        <Panel className="divide-y divide-white/[0.06]">
          {room.players.map((p) => (
            <PlayerRow key={p.id} p={p} you={you} />
          ))}
          {Array.from({ length: Math.max(0, room.settings.maxPlayers - room.players.length) }, (_, i) => (
            <div key={i} className="flex items-center gap-3 px-4 py-3 text-mist/60">
              <span className="h-10 w-10 rounded-full border border-dashed border-white/15" />
              Open seat
            </div>
          ))}
        </Panel>
      </div>

      <div className="space-y-4">
        <Panel className="p-5">
          <h2 className="mb-4 font-display text-xl font-bold">Room settings</h2>
          <RoomSettingsForm value={room.settings} disabled={!isHost || quick} onChange={(settings) => send({ t: 'updateSettings', settings })} />
          {!isHost && !quick && <p className="mt-4 text-sm text-mist">Only the host can change settings.</p>}
        </Panel>
        {quick ? (
          <Panel className="p-5">
            <p className="text-mist">The dive starts in</p>
            <p className="font-gauge text-4xl">{Math.ceil(left / 1000)}s</p>
            <p className="mt-2 text-sm text-mist">Bots fill any seat nobody takes. Ready up to start sooner.</p>
            <Button variant={me?.ready ? 'quiet' : 'primary'} className="mt-4 w-full" onClick={() => send({ t: 'setReady', ready: !me?.ready })}>
              {me?.ready ? 'Not ready' : 'Ready'}
            </Button>
          </Panel>
        ) : isHost ? (
          <Panel className="p-5">
            <Button variant="primary" className="w-full !py-3" disabled={notReady.length > 0 || room.players.length < 2} onClick={() => send({ t: 'startGame' })}>
              Start the dive
            </Button>
            <p className="mt-3 text-sm text-mist">
              {room.players.length < 2
                ? 'You need at least one more diver. Share the invite link, or turn on bots.'
                : notReady.length
                  ? `Waiting for ${notReady.map((n) => n.name).join(', ')} to ready up.`
                  : 'Everyone is ready.'}
            </p>
          </Panel>
        ) : (
          <Panel className="p-5">
            <Button variant={me?.ready ? 'quiet' : 'primary'} className="w-full !py-3" onClick={() => send({ t: 'setReady', ready: !me?.ready })}>
              {me?.ready ? "I'm not ready" : "I'm ready"}
            </Button>
            <p className="mt-3 text-sm text-mist">The host starts the dive once everyone is ready.</p>
          </Panel>
        )}
      </div>
    </main>
  );
}

function PlayerRow({ p, you }: { p: PlayerPublic; you: string }) {
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <Avatar suit={p.suit} frame={p.frame} size={40} dim={!p.connected} />
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">
          {p.name}
          {p.id === you && <span className="ml-2 text-sm text-mist">(you)</span>}
        </p>
        <p className="truncate text-sm text-mist">{p.isBot ? `Bot, ${p.botLevel}. ${p.tagline}` : titleName(p.title)}</p>
      </div>
      <div className="flex items-center gap-2 text-sm">
        {p.isHost && <span className="rounded-[4px] bg-brass/15 px-2 py-0.5 text-brass">Host</span>}
        {!p.connected ? (
          <span className="text-coral">Reconnecting</span>
        ) : p.isBot || p.isHost ? null : p.ready ? (
          <span className="text-sonar">Ready</span>
        ) : (
          <span className="text-mist">Not ready</span>
        )}
      </div>
    </div>
  );
}

// ==================================================================== GAME
function Game({ room, you }: { room: RoomState; you: string }) {
  const c = room.challenge;
  const me = room.players.find((p) => p.id === you)!;
  const multi = room.players.length > 1;
  const markers = room.players.map((p) => ({ id: p.id, total: p.total, suit: p.suit, frame: p.frame, name: p.name, me: p.id === you }));
  const left = useRemaining(room.phaseEndsAt);
  const lastTick = useRef(-1);

  // countdown ticks and phase cues
  useEffect(() => {
    if (room.phase === 'countdown') {
      const s = Math.ceil(left / 1000);
      if (s !== lastTick.current && s > 0) {
        lastTick.current = s;
        sfx('tick');
      }
    }
  }, [left, room.phase]);
  useEffect(() => {
    if (room.phase === 'intro') sfx('go');
    if (room.phase === 'view') sfx('reveal');
  }, [room.phase, room.round]);

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 h-screen shrink-0 py-4 pl-1 md:pl-4">
        <DepthRail markers={markers} compact={typeof window !== 'undefined' && window.innerWidth < 768} />
      </aside>
      <main className="flex min-w-0 flex-1 flex-col px-3 pb-4 pt-4 md:px-8">
        <header className="flex items-center gap-4">
          <div className="min-w-0">
            <p className="text-sm text-mist">
              {room.kind === 'practice' ? 'Practice' : room.kind === 'daily' ? 'Daily dive' : `Round ${Math.max(1, room.round + 1)} of ${room.totalRounds}`}
            </p>
            <p className="truncate font-display text-xl font-bold md:text-2xl">{c ? CHALLENGE_INFO[c.type].name : 'Get ready'}</p>
          </div>
          <div className="ml-auto text-right">
            <p className="text-sm text-mist">Depth</p>
            <Meters value={me.total} className="text-xl md:text-2xl" />
          </div>
          <Button variant="ghost" className="!px-2 text-sm" onClick={() => confirm('Leave this dive? Your progress in it will be lost.') && leave()}>
            Leave
          </Button>
        </header>

        <div className="relative mt-4 flex flex-1 flex-col">
          <>
            {room.phase === 'countdown' && (
              <motion.div key="cd" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-1 flex-col items-center justify-center text-center">
                <p className="text-mist">{multi ? `${room.players.length} divers. Same prompts, same clock.` : 'Seven rounds. Accuracy is all that counts.'}</p>
                <motion.p key={Math.ceil(left / 1000)} initial={{ scale: 1.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="mt-4 font-gauge text-[120px] leading-none">
                  {Math.max(1, Math.ceil(left / 1000))}
                </motion.p>
              </motion.div>
            )}
            {room.phase === 'intro' && c && (
              <motion.div
                key={`intro-${c.id}`}
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -24 }}
                className="flex flex-1 flex-col items-center justify-center text-center"
              >
                <span className="text-sonar">
                  <ChallengeIcon type={c.type} size={44} />
                </span>
                <h2 className="mt-4 font-display text-5xl font-extrabold tracking-tight md:text-6xl">{CHALLENGE_INFO[c.type].name}</h2>
                <p className="mt-3 max-w-md text-lg text-mist">{CHALLENGE_INFO[c.type].brief}</p>
                <p className="mt-6 font-gauge text-sm text-mist">
                  {(c.viewMs / 1000).toFixed(1)}s to memorize, {Math.round(c.answerMs / 1000)}s to answer
                </p>
              </motion.div>
            )}
            {(room.phase === 'view' || room.phase === 'answer') && c && <Stage key={`stage-${room.gameId}-${c.id}`} room={room} you={you} />}
            {room.phase === 'results' && c && <Results key={`res-${c.id}`} room={room} you={you} />}
          </>
        </div>
      </main>
    </div>
  );
}

function Stage({ room, you }: { room: RoomState; you: string }) {
  const c = room.challenge!;
  const [answer, setAnswer] = useState<Answer>(() => initialAnswer(c));
  const [submitted, setSubmitted] = useState(false);
  const answerRef = useRef(answer);
  answerRef.current = answer;
  const submittedRef = useRef(false);
  const ctx: Ctx = { gameId: room.gameId, round: room.round, phaseStartedAt: room.phaseStartedAt, phaseEndsAt: room.phaseEndsAt };
  const answering = room.phase === 'answer';
  const meSubmitted = room.players.find((p) => p.id === you)?.submitted;

  const submit = (override?: Answer) => {
    if (submittedRef.current) return;
    submittedRef.current = true;
    setSubmitted(true);
    sfx('submit');
    send({ t: 'submit', gameId: room.gameId, round: room.round, answer: override ?? answerRef.current });
  };

  // Auto-submit whatever is on screen just before the deadline.
  useEffect(() => {
    if (!answering) return;
    const ms = room.phaseEndsAt - serverNow() - 250;
    const id = setTimeout(() => submit(), Math.max(0, ms));
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [answering, room.phaseEndsAt]);

  const waiting = room.players.filter((p) => !p.submitted);
  const locked = submitted || !!meSubmitted;

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-1 flex-col">
      <TimerBar endsAt={room.phaseEndsAt} startedAt={room.phaseStartedAt} tone={answering ? 'sonar' : 'brass'} />
      <div className="mt-2 flex justify-between text-sm text-mist">
        <span>{answering ? (locked ? 'Answer locked in' : 'Recreate it') : c.type === 'sound' ? 'Listen' : c.type === 'sequence' ? 'Watch the order' : 'Memorize'}</span>
        <Seconds endsAt={room.phaseEndsAt} />
      </div>
      <Panel className="mt-3 flex flex-1 flex-col p-4 md:p-6">
        {answering ? (
          <div className={`flex-1 ${locked ? 'pointer-events-none opacity-60' : ''}`}>
            <Input c={c} value={answer} onChange={setAnswer} onSubmit={submit} disabled={locked} ctx={ctx} />
          </div>
        ) : (
          <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className="flex flex-1 items-center justify-center">
            <Reference c={c} ctx={ctx} />
          </motion.div>
        )}
      </Panel>
      {answering && (
        <div className="mt-4 flex flex-wrap items-center justify-end gap-4">
          {locked && room.players.length > 1 && (
            <span className="text-sm text-mist">
              {waiting.length ? `Waiting for ${waiting.map((w) => w.name).join(', ')}` : 'Everyone is in.'}
            </span>
          )}
          {c.type !== 'sequence' && (
            <Button variant="primary" className="!px-8 !py-3" disabled={locked} onClick={() => submit()}>
              {locked ? 'Locked in' : 'Lock in answer'}
            </Button>
          )}
        </div>
      )}
    </motion.div>
  );
}

function Seconds({ endsAt }: { endsAt: number }) {
  const left = useRemaining(endsAt);
  return <span className="font-gauge tabular-nums">{(left / 1000).toFixed(1)}s</span>;
}

// ================================================================= RESULTS
function Results({ room, you }: { room: RoomState; you: string }) {
  const c = room.challenge!;
  const mine = room.results?.find((r) => r.playerId === you);
  const last = room.round >= room.totalRounds - 1;
  useEffect(() => {
    if (!mine) return;
    sfx(mine.accuracy >= 85 ? 'good' : mine.accuracy >= 60 ? 'ok' : 'bad');
    const id = setTimeout(() => sfx('depth'), 500);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!mine || !room.solution) return null;
  const multi = room.players.length > 1;

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="grid flex-1 content-start gap-5 md:grid-cols-[1fr_minmax(280px,380px)]">
      <Panel className="p-5 md:p-6">
        <div className="flex flex-wrap items-end gap-x-8 gap-y-3">
          <div>
            <p className="text-sm text-mist">Accuracy</p>
            <motion.p initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 180, damping: 14 }} className="font-display text-7xl font-extrabold leading-none tracking-tight">
              {mine.accuracy.toFixed(1)}
              <span className="text-4xl text-mist">%</span>
            </motion.p>
          </div>
          <div>
            <p className="text-sm text-mist">Descended</p>
            <motion.p initial={{ y: -10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.35 }} className="font-gauge text-3xl text-brass">
              +{mine.depth.toLocaleString()} m
            </motion.p>
          </div>
          <div>
            <p className="text-sm text-mist">Total depth</p>
            <Meters value={mine.total} className="text-3xl" duration={1.8} />
          </div>
        </div>
        <p className="mt-2 text-sm text-mist">{mine.errorLabel}</p>
        <div className="mt-6">
          <Reveal c={c} solution={room.solution} answer={mine.answer} />
        </div>
      </Panel>
      <div className="space-y-4">
        {multi && <Standings results={room.results!} players={room.players} you={you} />}
        <Panel className="p-4">
          <p className="text-sm text-mist">{room.kind === 'practice' ? 'Practice round finished' : last ? 'Final results in' : `Round ${room.round + 2} starts in`}</p>
          <Seconds endsAt={room.phaseEndsAt} />
          <p className="mt-1 text-sm text-mist">Depth zone: {zoneFor(mine.total).name}</p>
        </Panel>
      </div>
    </motion.div>
  );
}

function Standings({ results, players, you }: { results: RoundResult[]; players: PlayerPublic[]; you: string }) {
  return (
    <Panel className="p-2">
      <ol>
        {results.map((r, i) => {
          const p = players.find((x) => x.id === r.playerId);
          if (!p) return null;
          return (
            <motion.li
              key={r.playerId}
              layout
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.15 * i }}
              className={`flex items-center gap-3 rounded-plate px-3 py-2 ${p.id === you ? 'bg-white/[0.06]' : ''}`}
            >
              <span className="w-5 font-gauge text-sm text-mist">{i + 1}</span>
              <Avatar suit={p.suit} frame={p.frame} size={30} />
              <span className="min-w-0 flex-1 truncate">{p.name}</span>
              <span className="font-gauge text-sm text-mist">{r.accuracy.toFixed(1)}%</span>
              <span className="w-20 text-right font-gauge">{r.total.toLocaleString()} m</span>
            </motion.li>
          );
        })}
      </ol>
    </Panel>
  );
}

// =================================================================== FINAL
function Final({ room, you }: { room: RoomState; you: string }) {
  const rewardsState = useApp((s) => s.rewards);
  const rewards = rewardsState && rewardsState.gameId === room.gameId ? rewardsState.rewards : null;
  const me = room.players.find((p) => p.id === you)!;
  const ranked = useMemo(() => room.players.slice().sort((a, b) => b.total - a.total), [room.players]);
  const rank = ranked.findIndex((p) => p.id === you) + 1;
  const hist = room.history[you] ?? [];
  const multi = room.players.length > 1;
  const practice = room.kind === 'practice';
  const played = useRef(false);
  useEffect(() => {
    if (played.current) return;
    played.current = true;
    playFinale(practice ? (hist[0] ?? 0) >= 75 : me.total >= 4500);
  }, [practice, hist, me.total]);

  if (practice) {
    const c = room.challenge;
    return (
      <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center px-5 py-10 text-center">
        <p className="text-mist">{c ? CHALLENGE_INFO[c.type].name : 'Practice'}, difficulty {(c?.difficulty ?? 0) + 1}</p>
        <p className="mt-2 font-display text-7xl font-extrabold">{(hist[0] ?? 0).toFixed(1)}%</p>
        <p className="mt-2 text-mist">Practice rounds don't count toward stats.</p>
        <div className="mt-8 flex justify-center gap-3">
          <Button variant="primary" onClick={() => send({ t: 'practiceAgain' })}>
            Practice again
          </Button>
          <Button
            onClick={() => {
              send({ t: 'leaveRoom' });
              setState({ room: null, screen: 'practice' });
            }}
          >
            Change challenge
          </Button>
          <Button variant="ghost" onClick={leave}>
            Menu
          </Button>
        </div>
      </main>
    );
  }

  const othersWant = room.players.filter((p) => !p.isBot && p.wantsRematch && p.id !== you);

  return (
    <main className="mx-auto max-w-5xl px-5 py-8 md:px-8">
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
        <p className="text-mist">
          {room.kind === 'daily' ? 'Daily dive complete' : multi ? `You finished ${ordinal(rank)} of ${room.players.length}` : 'Dive complete'}
        </p>
        <h1 className="mt-1 font-display text-5xl font-extrabold leading-tight tracking-tight md:text-7xl">
          <Meters value={me.total} duration={2.4} className="font-display" />
        </h1>
        <p className="mt-2 text-lg text-mist">
          You reached the {zoneFor(me.total).name}.
          {rewards?.personalBest && rewards.previousBest > 0 && <span className="text-brass"> New personal best, {(me.total - rewards.previousBest).toLocaleString()} m deeper than before.</span>}
          {rewards?.personalBest && rewards.previousBest === 0 && <span className="text-brass"> Your first recorded dive.</span>}
        </p>
      </motion.div>

      <div className="mt-8 grid gap-5 md:grid-cols-[1fr_340px]">
        <Panel className="p-5">
          <h2 className="mb-4 font-display text-lg font-bold">Round by round</h2>
          <div className="flex h-44 items-end gap-2" role="list">
            {hist.map((acc, i) => (
              <div key={i} role="listitem" className="flex flex-1 flex-col items-center gap-2" aria-label={`Round ${i + 1}: ${acc}%`}>
                <span className="font-gauge text-xs text-mist">{acc.toFixed(0)}</span>
                <motion.div
                  className={`w-full rounded-t-[4px] ${acc >= 90 ? 'bg-sonar' : acc >= 60 ? 'bg-sonar/60' : 'bg-coral/70'}`}
                  initial={{ height: 0 }}
                  animate={{ height: `${Math.max(4, acc) * 1.2}px` }}
                  transition={{ delay: 0.3 + i * 0.12, type: 'spring', stiffness: 80, damping: 14 }}
                />
                <span className="text-sonar/80" title={room.roundTypes[i] ? CHALLENGE_INFO[room.roundTypes[i]].name : undefined}>
                  {room.roundTypes[i] && <ChallengeIcon type={room.roundTypes[i]} size={18} />}
                </span>
              </div>
            ))}
          </div>
          {multi && (
            <div className="mt-6">
              <h2 className="mb-2 font-display text-lg font-bold">Final standings</h2>
              <ol className="space-y-1">
                {ranked.map((p, i) => (
                  <li key={p.id} className={`flex items-center gap-3 rounded-plate px-3 py-2 ${p.id === you ? 'bg-white/[0.06]' : ''}`}>
                    <span className="w-6 font-gauge text-mist">{i + 1}</span>
                    <Avatar suit={p.suit} frame={p.frame} size={34} />
                    <span className="flex-1 truncate">
                      {p.name}
                      {p.isBot && <span className="ml-2 text-xs text-mist">bot</span>}
                    </span>
                    {!p.isBot && p.wantsRematch && p.id !== you && <span className="text-xs text-sonar">wants a rematch</span>}
                    <span className="font-gauge">{p.total.toLocaleString()} m</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </Panel>

        <div className="space-y-4">
          <Panel className="p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold">Rewards</h2>
              {rewards && <PearlCount value={rewards.pearls} />}
            </div>
            {!rewards ? (
              <p className="mt-3 text-sm text-mist">Saving your dive…</p>
            ) : (
              <ul className="mt-3 space-y-1.5 text-sm">
                {rewards.lines.map((l, i) => (
                  <motion.li key={i} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.6 + i * 0.15 }} className="flex justify-between">
                    <span className="text-mist">{l.label}</span>
                    <span className="font-gauge text-brass">+{l.pearls}</span>
                  </motion.li>
                ))}
                {rewards.newTitles.map((t) => (
                  <li key={t} className="pt-2 text-foam">
                    New title unlocked: <strong>{titleName(t)}</strong>
                  </li>
                ))}
                {rewards.newAchievements.length > 0 && (
                  <li className="pt-2 text-foam">Badges earned: {rewards.newAchievements.map((a) => ACHIEVEMENTS.find((x) => x.id === a)?.name).join(', ')}</li>
                )}
                {rewards.dailyStreak ? <li className="pt-2 text-foam">Daily streak: {rewards.dailyStreak} days</li> : null}
              </ul>
            )}
          </Panel>
          <div className="flex flex-col gap-2">
            {room.kind === 'daily' ? (
              <Button variant="primary" className="!py-3" onClick={() => send({ t: 'rematch' })}>
                Dive today's seven again
              </Button>
            ) : (
              <Button variant="primary" className="!py-3" onClick={() => send({ t: 'rematch' })} disabled={multi && me.wantsRematch && !me.isHost}>
                {multi ? (me.isHost ? 'Rematch' : me.wantsRematch ? 'Waiting for the host' : 'Ask for a rematch') : 'Dive again'}
              </Button>
            )}
            {multi && othersWant.length > 0 && me.isHost && <p className="text-sm text-sonar">{othersWant.map((o) => o.name).join(', ')} want a rematch.</p>}
            <Button onClick={leave}>Back to menu</Button>
          </div>
        </div>
      </div>
    </main>
  );
}
