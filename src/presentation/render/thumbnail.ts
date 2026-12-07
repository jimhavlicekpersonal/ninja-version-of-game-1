/**
 * HUD thumbnails (device F11, review M10; release audit 2026-12-06 STB-07). Its own module, with Phaser's types only,
 * so it loads without a renderer.
 */
import type Phaser from 'phaser';

/** Longest side of a HUD thumbnail in CSS pixels: the largest place one is shown (the Build menu's 96 px cards) plus a margin. */
const THUMB_CSS_PX = 112;

/** The texture drawn at HUD size (112 CSS px at the screen's density, at most 2x), or null when it has no readable image. */
function thumbnailCanvas(textures: Phaser.Textures.TextureManager, key: string): HTMLCanvasElement | null {
  if (!textures.exists(key)) return null;
  const frame = textures.getFrame(key);
  const img = frame?.source.image as CanvasImageSource & { width: number; height: number } | undefined;
  if (!frame || !img || img.width <= 1) return null;
  const dpr = typeof window === 'undefined' ? 1 : Math.min(2, window.devicePixelRatio || 1);
  const max = Math.round(THUMB_CSS_PX * dpr);
  const k = Math.min(1, max / Math.max(frame.cutWidth, frame.cutHeight));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(frame.cutWidth * k));
  c.height = Math.max(1, Math.round(frame.cutHeight * k));
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, frame.cutX, frame.cutY, frame.cutWidth, frame.cutHeight, 0, 0, c.width, c.height);
  return c;
}

/**
 * A small PNG of a texture for the HUD (device F11, review M10). `getBase64` encoded the whole
 * texture (buildings at 2.5x: 100-300 KB data URLs, 5-20 ms of main-thread encoding each on a
 * slow phone, kept for the session); this draws it at the size the HUD shows first, so the encode
 * and the string are several times smaller. Empty when the texture has no readable image. The
 * fallback for a thumbnail the idle warm-up (`thumbnailBlobUrl`) has not made yet.
 */
export function thumbnailDataUrl(textures: Phaser.Textures.TextureManager, key: string): string {
  const c = thumbnailCanvas(textures, key);
  if (!c) return '';
  try {
    // PNG: WebP was 6x smaller but 5x slower to encode in Chromium (measured), and this runs on a tap.
    return c.toDataURL('image/png');
  } catch {
    return '';
  }
}

/**
 * Release audit 2026-12-06 STB-07: the same thumbnail as an object URL from `toBlob`, whose PNG encode runs off the
 * main thread in Chromium and WebKit (`toDataURL` encodes on it and keeps a base64 string a third larger). Only the
 * small draw is on the main thread. Resolves to '' when the texture has no readable image or the encode fails.
 */
export function thumbnailBlobUrl(textures: Phaser.Textures.TextureManager, key: string): Promise<string> {
  const c = thumbnailCanvas(textures, key);
  if (!c || typeof c.toBlob !== 'function' || typeof URL.createObjectURL !== 'function') return Promise.resolve('');
  return new Promise((resolve) => {
    try {
      c.toBlob((blob) => resolve(blob ? URL.createObjectURL(blob) : ''), 'image/png');
    } catch {
      resolve('');
    }
  });
}

/** The keys whose textures are already loaded: thumbnails made ahead never paint a texture to do it. */
export function loadedKeys(textures: Phaser.Textures.TextureManager, keys: readonly string[]): string[] {
  return keys.filter((k) => textures.exists(k));
}
