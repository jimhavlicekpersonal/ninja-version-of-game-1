/**
 * Rampage (2026-11-30): the streak stab and the extra battle drums. Sound stays optional: nothing is made
 * while effects are off, and the drums only join the battle loop while the raid runs hot.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

let oscillators = 0;
let sources = 0;
class FakeParam {
  value = 0;
  setValueAtTime() {}
  linearRampToValueAtTime() {}
  exponentialRampToValueAtTime() {}
}
class FakeNode {
  gain = new FakeParam();
  frequency = new FakeParam();
  Q = new FakeParam();
  connect() {
    return this;
  }
  start() {}
  stop() {}
}
class FakeAudioContext {
  state = 'running';
  currentTime = 0;
  sampleRate = 8000;
  destination = new FakeNode();
  createGain = () => new FakeNode();
  createOscillator = () => (oscillators++, new FakeNode());
  createBiquadFilter = () => new FakeNode();
  createBufferSource = () => (sources++, new FakeNode());
  createBuffer = (_c: number, len: number) => ({ getChannelData: () => new Float32Array(len) });
  resume = async () => undefined;
  suspend = async () => undefined;
}

let sound: typeof import('../../../src/presentation/audio/sound').sound;
const ctxOf = () => (sound as unknown as { ctx: FakeAudioContext }).ctx;

beforeAll(async () => {
  vi.useFakeTimers();
  vi.stubGlobal('window', { AudioContext: FakeAudioContext, setInterval, clearInterval, setTimeout, clearTimeout });
  vi.resetModules();
  sound = (await import('../../../src/presentation/audio/sound')).sound;
});
afterAll(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('streak stab', () => {
  it('makes no audio context while sound is off', () => {
    sound.setSfx(false);
    sound.setMusic(false);
    sound.streak(64, 1, false);
    sound.heat(1);
    expect(sound.started).toBe(false);
  });

  it('plays once per building, is rate-limited, and a milestone adds the drums', () => {
    sound.setSfx(true);
    sound.unlock();
    const ctx = ctxOf();
    ctx.currentTime = 10;
    const o0 = oscillators;
    const s0 = sources;
    sound.streak(64, 1, false);
    const plain = { osc: oscillators - o0, src: sources - s0 };
    expect(plain.src).toBeGreaterThan(0); // the koto buffer and the clack
    expect(plain.osc).toBe(0);
    // Within 70 ms: dropped, so ten buildings on one tick are one stab.
    ctx.currentTime = 10.03;
    sound.streak(65, 1, false);
    expect(sources - s0).toBe(plain.src);
    ctx.currentTime = 10.5;
    const o1 = oscillators;
    sound.streak(72, 2, true);
    expect(oscillators - o1).toBeGreaterThan(0); // the great drum
    // Effects off: silent.
    sound.setSfx(false);
    ctx.currentTime = 11;
    const s2 = sources;
    sound.streak(76, 3, true);
    expect(sources).toBe(s2);
  });
});

describe('battle drums follow the heat', () => {
  /** Oscillators one second of the battle loop schedules at `level`. */
  const drumsAt = (level: number): number => {
    sound.music(null);
    sound.setMusic(true);
    sound.unlock();
    const ctx = ctxOf();
    sound.music('battle');
    sound.heat(level);
    const before = oscillators;
    for (let i = 0; i < 10; i++) {
      ctx.currentTime += 0.1;
      vi.advanceTimersByTime(100);
    }
    return oscillators - before;
  };

  it('the loop adds drums while hot and is the usual loop at 0', () => {
    const cool = drumsAt(0);
    const hot = drumsAt(1);
    expect(cool).toBeGreaterThan(0);
    expect(hot).toBeGreaterThan(cool);
    expect(drumsAt(0)).toBe(cool);
  });

  it('a new track starts cool, and the level is clamped', () => {
    sound.music('battle');
    sound.heat(7);
    expect((sound as unknown as { heatLevel: number }).heatLevel).toBe(1);
    sound.music('village');
    expect((sound as unknown as { heatLevel: number }).heatLevel).toBe(0);
  });
});
