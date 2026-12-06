/**
 * Blueprint 2026-11-27, native shells (NAT-2 to NAT-8). No Android SDK or Xcode runs here, so these read the
 * sources: each check failed on 4b79711. Device behaviour is not verified by them.
 */
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const main = () => read('android/app/src/main/java/com/toadstoolkingdoms/app/MainActivity.java');

describe('blueprint 2026-11-27 native shells', () => {
  it('NAT-2/NAT-5: an old WebView gets an update page, and the floor matches what the bundle needs', () => {
    const cfg = read('capacitor.config.ts');
    expect(Number(/minWebViewVersion:\s*(\d+)/.exec(cfg)?.[1])).toBeGreaterThanOrEqual(88);
    const errorPath = /errorPath:\s*'([^']+)'/.exec(cfg)?.[1];
    expect(errorPath, 'server.errorPath: without it Capacitor ignores minWebViewVersion').toBeDefined();
    const page = read(`public/${errorPath}`);
    expect(page).toContain('Android System WebView');
    expect(page).not.toMatch(/<script/i); // shown by a WebView too old for the game: no script at all
    // The boot guard's probe must work under the build's CSP (no 'unsafe-eval'): a feature test, not only eval.
    expect(read('src/backend/pwa/boot.js')).toMatch(/replaceAll/);
  });

  it('NAT-3: a renderer death rebuilds at most 3 times a minute, and only in the foreground; billing closes', () => {
    const src = main();
    expect(src).toMatch(/MAX_REBUILDS\s*=\s*3/);
    expect(src).toMatch(/REBUILD_WINDOW_MS\s*=\s*60_?000/);
    expect(src).toMatch(/onStart\(\)[\s\S]*rebuildPending/);
    expect(src).toMatch(/finishAndRemoveTask\(\)/);
    expect(read('android/app/src/main/java/com/toadstoolkingdoms/app/TkBillingPlugin.java')).toMatch(/handleOnDestroy\(\)[\s\S]*endConnection\(\)/);
  });

  it('NAT-4: no listener on a missing bridge', () => {
    expect(main()).toMatch(/if \(getBridge\(\) == null\) return;\s*[\s\S]*getBridge\(\)\.addWebViewListener/);
  });

  it('NAT-6: low memory also from onLowMemory and the ActivityManager poll (Android 14+)', () => {
    const src = main();
    expect(src).toMatch(/public void onLowMemory\(\)/);
    expect(src).toMatch(/getMemoryInfo\(/);
    expect(src).toMatch(/\.lowMemory/);
    expect(src).toMatch(/onPause\(\)[\s\S]*removeCallbacks/);
  });

  it('NAT-7: a reinstalled iPhone app starts signed out (the Keychain is cleared on the first run)', () => {
    const swift = read('ios/App/App/TkSecureStorePlugin.swift');
    expect(swift).toMatch(/UserDefaults\.standard/);
    expect(swift).toMatch(/installedKey/);
    expect(swift).toMatch(/override public func load\(\)[\s\S]*clearService\(\)/);
  });

  it('NAT-8: reminders and pushes use the game\'s status-bar icon', () => {
    expect(read('capacitor.config.ts')).toMatch(/smallIcon:\s*'ic_stat_kagemura'/);
    expect(existsSync(new URL('../../android/app/src/main/res/drawable/ic_stat_kagemura.xml', import.meta.url))).toBe(true);
    expect(read('android/app/src/main/AndroidManifest.xml')).toMatch(/com\.google\.firebase\.messaging\.default_notification_icon[\s\S]{0,80}@drawable\/ic_stat_kagemura/);
  });
});
