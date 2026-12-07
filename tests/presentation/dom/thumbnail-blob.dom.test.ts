// @vitest-environment happy-dom
/** Release audit 2026-12-06 STB-07: HUD thumbnails come from `toBlob` (off-thread encode) when made ahead. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadedKeys, thumbnailBlobUrl, thumbnailDataUrl } from '../../../src/presentation/render/thumbnail';

const image = { width: 400, height: 300 };
const textures = {
  exists: (k: string) => k === 'building.dojo' || k === 'troop.shinobi',
  getFrame: () => ({ source: { image }, cutX: 0, cutY: 0, cutWidth: 400, cutHeight: 300 }),
} as unknown as Phaser.Textures.TextureManager;

afterEach(() => vi.restoreAllMocks());

function stubCanvas() {
  const drawn: number[][] = [];
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
    return { drawImage: (...a: number[]) => drawn.push([this.width, this.height, ...a.slice(1)]), imageSmoothingQuality: 'low' } as never;
  });
  const toBlob = vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb) => cb(new Blob(['png'], { type: 'image/png' })));
  const toDataURL = vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/png;base64,AA');
  URL.createObjectURL ??= () => '';
  const createUrl = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:thumb');
  return { drawn, toBlob, toDataURL, createUrl };
}

describe('STB-07: thumbnails', () => {
  it('makes an object URL from toBlob at HUD size, without toDataURL', async () => {
    const c = stubCanvas();
    expect(await thumbnailBlobUrl(textures, 'building.dojo')).toBe('blob:thumb');
    expect(c.toBlob).toHaveBeenCalledOnce();
    expect(c.toDataURL).not.toHaveBeenCalled();
    expect(Math.max(c.drawn[0]![0]!, c.drawn[0]![1]!)).toBeLessThanOrEqual(224);
  });

  it('a missing texture or failed encode gives an empty string', async () => {
    const c = stubCanvas();
    expect(await thumbnailBlobUrl(textures, 'building.none')).toBe('');
    c.toBlob.mockImplementation((cb) => cb(null));
    expect(await thumbnailBlobUrl(textures, 'building.dojo')).toBe('');
  });

  it('the synchronous fallback still works for a menu opened before the warm-up', () => {
    stubCanvas();
    expect(thumbnailDataUrl(textures, 'troop.shinobi')).toBe('data:image/png;base64,AA');
  });

  it('warms only art that is already loaded (never paints a texture to do it)', () => {
    expect(loadedKeys(textures, ['building.dojo', 'building.forge', 'troop.shinobi', 'troop.archer'])).toEqual(['building.dojo', 'troop.shinobi']);
  });
});
