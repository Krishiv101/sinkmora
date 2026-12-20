import { useState } from 'react';
import { ACHIEVEMENTS, CATALOG, TITLES, type CatalogItem, type ItemCategory } from '@sinkmora/shared';
import { api, applyPlayer } from '../lib/api';
import { sfx } from '../lib/audio';
import { go, toast, useApp, type PublicPlayer } from '../lib/store';
import { Avatar, Companion, Diver, Pearl, SUITS } from '../components/Art';
import { Button, Panel, PearlCount, ScreenHeader, Segmented } from '../components/ui';

type Tab = ItemCategory | 'title' | 'badge';
const TABS: { value: Tab; label: string }[] = [
  { value: 'suit', label: 'Outfits' },
  { value: 'trail', label: 'Trails' },
  { value: 'companion', label: 'Companions' },
  { value: 'frame', label: 'Decorations' },
  { value: 'title', label: 'Titles' },
  { value: 'badge', label: 'Badges' },
];

export function Collection() {
  const player = useApp((s) => s.player);
  const [tab, setTab] = useState<Tab>('suit');
  const [busy, setBusy] = useState<string | null>(null);
  const [preview, setPreview] = useState<CatalogItem | null>(null);
  if (!player) return null;
  const p = player.profile;

  const call = async (path: string, body: unknown, ok: string) => {
    setBusy(JSON.stringify(body));
    try {
      const { player: next } = await api<{ player: PublicPlayer }>(path, { method: 'POST', body });
      applyPlayer(next);
      if (path.includes('buy')) sfx('buy');
      toast(ok);
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(null);
    }
  };

  const equipped = { ...p.equipped };
  if (preview) equipped[preview.category] = preview.id;

  return (
    <main className="mx-auto max-w-6xl px-5 py-6 md:px-8">
      <ScreenHeader title="Collection" onBack={() => go('menu')} right={<PearlCount value={p.pearls} />} />
      <div className="grid gap-6 md:grid-cols-[300px_1fr]">
        <Panel className="flex flex-col items-center p-6 md:sticky md:top-6 md:self-start">
          <div className="relative">
            <Diver suit={equipped.suit} trail={equipped.trail} className="bob h-72 w-auto" />
            <Companion kind={equipped.companion} className="absolute -right-10 top-24 w-16" />
          </div>
          <div className="mt-4 flex items-center gap-3">
            <Avatar suit={equipped.suit} frame={equipped.frame} size={48} />
            <div>
              <p className="font-medium">{player.name}</p>
              <p className="text-sm text-mist">{TITLES.find((t) => t.id === p.equipped.title)?.name}</p>
            </div>
          </div>
          {preview && <p className="mt-3 text-center text-sm text-sonar">Previewing {preview.name}</p>}
        </Panel>

        <div>
          <Segmented value={tab} onChange={(t) => { setTab(t); setPreview(null); }} options={TABS} />
          {tab === 'title' ? (
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              {TITLES.map((t) => {
                const unlocked = player.titles.includes(t.id);
                const on = p.equipped.title === t.id;
                return (
                  <Panel key={t.id} className={`flex items-center justify-between gap-3 p-4 ${unlocked ? '' : 'opacity-55'}`}>
                    <div>
                      <p className="font-display text-lg font-bold">{t.name}</p>
                      <p className="text-sm text-mist">{t.requirement}</p>
                    </div>
                    {on ? (
                      <span className="text-sm text-sonar">Showing</span>
                    ) : unlocked ? (
                      <Button disabled={!!busy} onClick={() => call('/equip', { slot: 'title', id: t.id }, `Title set to ${t.name}.`)}>
                        Use title
                      </Button>
                    ) : (
                      <span className="text-sm text-mist">Locked</span>
                    )}
                  </Panel>
                );
              })}
            </div>
          ) : tab === 'badge' ? (
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              {ACHIEVEMENTS.map((a) => {
                const got = p.achievements.includes(a.id);
                return (
                  <Panel key={a.id} className={`flex items-start gap-3 p-4 ${got ? '' : 'opacity-55'}`}>
                    <Badge earned={got} />
                    <div className="flex-1">
                      <p className="font-display text-lg font-bold">{a.name}</p>
                      <p className="text-sm text-mist">{a.description}</p>
                    </div>
                    <span className="flex items-center gap-1 font-gauge text-sm text-brass">
                      <Pearl className="h-3.5 w-3.5" />
                      {a.pearls}
                    </span>
                  </Panel>
                );
              })}
            </div>
          ) : (
            <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {CATALOG.filter((i) => i.category === tab).map((item) => {
                const owned = p.owned.includes(item.id);
                const on = p.equipped[item.category] === item.id;
                return (
                  <Panel key={item.id} className={`flex flex-col p-4 ${preview?.id === item.id ? 'ring-2 ring-sonar/60' : ''}`}>
                    <button className="mb-3 flex h-24 items-center justify-center rounded-plate bg-abyss/50" onClick={() => setPreview(item)} aria-label={`Preview ${item.name}`}>
                      <ItemArt item={item} />
                    </button>
                    <p className="font-display text-lg font-bold">{item.name}</p>
                    <p className="flex-1 text-sm text-mist">{item.description}</p>
                    <div className="mt-3 flex items-center justify-between">
                      {on ? (
                        <span className="text-sm text-sonar">Equipped</span>
                      ) : owned ? (
                        <Button disabled={!!busy} onClick={() => call('/equip', { slot: item.category, id: item.id }, `${item.name} equipped.`)}>
                          Equip
                        </Button>
                      ) : item.achievement ? (
                        <span className="text-sm text-mist">Earned through a badge</span>
                      ) : (
                        <Button variant="brass" disabled={!!busy || p.pearls < item.price} onClick={() => call('/shop/buy', { itemId: item.id }, `${item.name} added to your collection.`)}>
                          <Pearl className="h-3.5 w-3.5" /> {item.price}
                        </Button>
                      )}
                      {!owned && !item.achievement && p.pearls < item.price && <span className="text-xs text-mist">{item.price - p.pearls} more pearls</span>}
                    </div>
                  </Panel>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}

function ItemArt({ item }: { item: CatalogItem }) {
  if (item.category === 'suit') {
    const s = SUITS[item.id];
    return (
      <div className="flex items-center gap-2">
        <Avatar suit={item.id} size={64} />
        <span className="flex flex-col gap-1">
          {[s.body, s.trim].map((c) => (
            <span key={c} className="h-4 w-4 rounded-full" style={{ background: c }} />
          ))}
        </span>
      </div>
    );
  }
  if (item.category === 'companion') return item.id === 'comp-none' ? <span className="text-sm text-mist">No companion</span> : <Companion kind={item.id} className="w-20 !animate-none" />;
  if (item.category === 'frame') return <Avatar suit="suit-brass" frame={item.id} size={72} />;
  return <Diver suit="suit-abyss" trail={item.id} className="h-24 w-auto" />;
}

function Badge({ earned }: { earned: boolean }) {
  return (
    <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden className="shrink-0">
      <path d="M20 3 L34 11 V29 L20 37 L6 29 V11 Z" fill={earned ? '#d6a85c' : 'none'} stroke={earned ? '#a87b3a' : 'rgba(230,239,242,0.3)'} strokeWidth="2" />
      <path d="M20 11 v14 M14 20 l6 6 6-6" stroke={earned ? '#061526' : 'rgba(230,239,242,0.3)'} strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
