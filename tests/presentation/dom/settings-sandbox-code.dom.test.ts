// @vitest-environment happy-dom
/**
 * Exploit audit 2026-12-20, EXP-11: Settings → "Load from code" outside the testing sandbox refuses a save code copied
 * in the sandbox (it carries `flags.sandbox`: free test store, time skips), with a message, and leaves the village as
 * it was. The sandbox itself still loads it, and a real code still loads in the real game.
 */
import { describe, expect, it } from 'vitest';
import { GameController } from '../../../src/gameplay/control/controller';
import { Analytics, MemoryEventStore } from '../../../src/backend/analytics/events';
import { MemorySaveStore } from '../../../src/backend/persist/saveStore';
import { defaultData as data } from '../../../src/gameplay/sim/data';
import { encodeExportCode, serialize } from '../../../src/gameplay/sim/save';
import { sandboxCodeRefused, SettingsUi, type SettingsHost } from '../../../src/presentation/ui/settingsUi';
import { t } from '../../../src/presentation/ui/i18n';
import { T0 } from './harness';

async function game(sandbox: boolean) {
  const clock = { now: () => T0 };
  const analytics = new Analytics(new MemoryEventStore(), clock, 'test');
  const { controller } = await GameController.start({ clock, store: new MemorySaveStore({ data: null }), data, analytics, sandbox });
  return { controller, analytics };
}

async function settings(sandbox: boolean) {
  const g = await game(sandbox);
  const toasts: { text: string; kind: string }[] = [];
  let confirmed = 0;
  const host = {
    c: g.controller,
    deps: { sandbox, analytics: g.analytics },
    bus: { emit: () => undefined },
    toast: (text: string, kind: string) => void toasts.push({ text, kind }),
    confirm: async () => (confirmed++, true),
    closeAllModals: () => undefined,
  } as unknown as SettingsHost;
  const ui = new SettingsUi(host) as unknown as { importSave(code: string): Promise<void> };
  return { ...g, ui, toasts, confirmed: () => confirmed };
}

async function sandboxCode(): Promise<string> {
  const sb = await game(true);
  expect(sb.controller.state.flags.sandbox).toBe(true);
  await sb.controller.replace({ ...sb.controller.state, resources: { ...sb.controller.state.resources, moonstones: 50_000 } });
  return encodeExportCode(serialize(sb.controller.state, T0));
}

describe('EXP-11: a sandbox save code does not load outside the sandbox', () => {
  it('the real game refuses it with a message and keeps its own village', async () => {
    const code = await sandboxCode();
    const real = await settings(false);
    const before = real.controller.state.resources.moonstones;
    await real.ui.importSave(code);
    expect(real.toasts).toEqual([{ text: t('settings.sandboxCodeRefused'), kind: 'error' }]);
    expect(real.toasts[0].text).not.toBe('settings.sandboxCodeRefused');
    expect(real.confirmed()).toBe(0);
    expect(real.controller.state.flags.sandbox).toBeUndefined();
    expect(real.controller.state.resources.moonstones).toBe(before);
  });

  it('the sandbox loads it, and the real game loads a real code', async () => {
    const code = await sandboxCode();
    const sb = await settings(true);
    await sb.ui.importSave(code);
    expect(sb.controller.state.resources.moonstones).toBe(50_000);
    const other = await game(false);
    const realCode = encodeExportCode(serialize({ ...other.controller.state, resources: { ...other.controller.state.resources, moonstones: 777 } }, T0));
    const real = await settings(false);
    await real.ui.importSave(realCode);
    expect(real.confirmed()).toBe(1);
    expect(real.controller.state.resources.moonstones).toBe(777);
    expect(sandboxCodeRefused({ flags: {} }, false)).toBe(false);
    expect(sandboxCodeRefused({ flags: { sandbox: true } }, true)).toBe(false);
  });
});
