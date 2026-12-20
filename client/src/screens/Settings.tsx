import { applyVolumes, sfx } from '../lib/audio';
import { getState, go, setState, useApp } from '../lib/store';
import { Panel, ScreenHeader, Slider } from '../components/ui';

export function SettingsScreen() {
  const s = useApp((st) => st.settings);
  const set = (patch: Partial<typeof s>) => {
    setState({ settings: { ...getState().settings, ...patch } });
    applyVolumes();
  };
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  return (
    <main className="mx-auto max-w-lg px-5 py-6">
      <ScreenHeader title="Settings" onBack={() => go('menu')} />
      <Panel className="space-y-5 p-5">
        <h2 className="font-display text-lg font-bold">Sound</h2>
        <Slider label="Master volume" min={0} max={1} step={0.05} value={s.master} format={pct} onChange={(master) => set({ master })} />
        <Slider label="Music and ambience" min={0} max={1} step={0.05} value={s.music} format={pct} onChange={(music) => set({ music })} />
        <Slider
          label="Sound effects"
          min={0}
          max={1}
          step={0.05}
          value={s.sfx}
          format={pct}
          onChange={(v) => {
            set({ sfx: v });
            sfx('tick');
          }}
        />
        <p className="text-sm text-mist">Sound Memory tones always play at master volume so the challenge stays fair.</p>
      </Panel>
      <Panel className="mt-4 space-y-4 p-5">
        <h2 className="font-display text-lg font-bold">Accessibility</h2>
        <label className="flex items-start gap-3">
          <input type="checkbox" className="mt-1 h-5 w-5 accent-[#6fd3df]" checked={s.visualSound} onChange={(e) => set({ visualSound: e.target.checked })} />
          <span>
            <span className="block">Visual Sound Memory</span>
            <span className="block text-sm text-mist">Shows each tone's pitch as a bar height instead of relying on hearing. Scoring is identical.</span>
          </span>
        </label>
        <label className="flex items-start gap-3">
          <input type="checkbox" className="mt-1 h-5 w-5 accent-[#6fd3df]" checked={s.reducedMotion} onChange={(e) => set({ reducedMotion: e.target.checked })} />
          <span>
            <span className="block">Reduce motion</span>
            <span className="block text-sm text-mist">Calms the water, bobbing and screen transitions.</span>
          </span>
        </label>
      </Panel>
    </main>
  );
}
