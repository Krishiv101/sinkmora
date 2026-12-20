import { motion } from 'framer-motion';
import { useEffect } from 'react';
import { ApiError, getToken, refreshPlayer } from './lib/api';
import { applyVolumes, startAmbient, unlockAudio } from './lib/audio';
import { connect, send } from './lib/net';
import { getState, setState, toast, useApp } from './lib/store';
import { OceanScene } from './components/OceanScene';
import { Toast } from './components/ui';
import { Onboarding } from './screens/Onboarding';
import { Menu } from './screens/Menu';
import { DiveSetup } from './screens/DiveSetup';
import { Practice } from './screens/Practice';
import { CreateRoom, JoinRoom } from './screens/Rooms';
import { RoomScreen } from './screens/RoomScreen';
import { Collection } from './screens/Collection';
import { Leaderboards } from './screens/Leaderboards';
import { Profile } from './screens/Profile';
import { SettingsScreen } from './screens/Settings';

async function boot() {
  const params = new URLSearchParams(location.search);
  const code = params.get('room');
  if (code) {
    setState({ pendingRoomCode: code.toUpperCase() });
    history.replaceState(null, '', location.pathname);
  }
  if (!getToken()) return setState({ screen: 'onboarding' });
  try {
    await refreshPlayer();
    setState({ screen: 'menu' });
    connect();
    flushPendingRoom();
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) setState({ screen: 'onboarding' });
    else {
      setState({ screen: 'menu' });
      toast(e instanceof Error ? e.message : 'Could not load your profile.', 'error');
    }
  }
}

export function flushPendingRoom() {
  const code = getState().pendingRoomCode;
  if (code) {
    setState({ pendingRoomCode: null });
    send({ t: 'joinRoom', code });
  }
}

export function App() {
  const screen = useApp((s) => s.screen);
  const room = useApp((s) => s.room);
  const you = useApp((s) => s.you);
  const player = useApp((s) => s.player);
  const reducedMotion = useApp((s) => s.settings.reducedMotion);
  const connection = useApp((s) => s.connection);

  useEffect(() => {
    void boot();
    const first = () => {
      unlockAudio();
      applyVolumes();
      startAmbient();
      window.removeEventListener('pointerdown', first);
      window.removeEventListener('keydown', first);
    };
    window.addEventListener('pointerdown', first);
    window.addEventListener('keydown', first);
    return () => {
      window.removeEventListener('pointerdown', first);
      window.removeEventListener('keydown', first);
    };
  }, []);

  // The ocean follows the dive while in a room, otherwise your lifetime depth.
  const myTotal = room?.players.find((p) => p.id === you)?.total ?? 0;
  const inDive = room && room.phase !== 'lobby';
  const depth = inDive ? myTotal : room ? 0 : Math.min(player?.profile.stats.lifetimeDepth ?? 0, 30000);

  const view = room ? 'room' : screen;
  let content: JSX.Element | null;
  switch (view) {
    case 'room':
      content = <RoomScreen />;
      break;
    case 'boot':
      content = null;
      break;
    case 'onboarding':
      content = <Onboarding />;
      break;
    case 'menu':
      content = <Menu />;
      break;
    case 'dive':
      content = <DiveSetup />;
      break;
    case 'practice':
      content = <Practice />;
      break;
    case 'create':
      content = <CreateRoom />;
      break;
    case 'join':
      content = <JoinRoom />;
      break;
    case 'collection':
      content = <Collection />;
      break;
    case 'leaderboards':
      content = <Leaderboards />;
      break;
    case 'profile':
      content = <Profile />;
      break;
    case 'settings':
      content = <SettingsScreen />;
      break;
    default:
      content = <Menu />;
  }

  return (
    <div className={reducedMotion ? 'reduce-motion' : ''}>
      <OceanScene depth={depth} reducedMotion={reducedMotion} />
      <div className="relative z-10 min-h-screen">
        <motion.div key={view} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: reducedMotion ? 0 : 0.3 }}>
          {content}
        </motion.div>
      </div>
      {player && connection !== 'online' && screen !== 'onboarding' && (
        <div className="fixed left-1/2 top-3 z-50 -translate-x-1/2 rounded-plate bg-[#3a1820]/90 px-3 py-1.5 text-sm text-[#ffd6cf] ring-1 ring-coral/40">
          {connection === 'connecting' ? 'Connecting to the server…' : 'Offline. Reconnecting…'}
        </div>
      )}
      <Toast />
    </div>
  );
}
