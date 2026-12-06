/**
 * SOAK-3 (blueprint 2026-11-27): a notice meant for the village HUD that arrives while the HUD is hidden (a battle is
 * open) used to be toasted inside the hidden HUD and was gone before the player came home. `whenShown` runs `fn` at
 * once while `el` is shown, else the next time its `hidden` turns false. Calls made while hidden with the same `key`
 * collapse into the last one (the update notice is said once, not once per worker change).
 */
const waiting = new Map<string, () => void>();

export function whenShown(el: HTMLElement, key: string, fn: () => void): void {
  if (!el.hidden) {
    fn();
    return;
  }
  const first = !waiting.has(key);
  waiting.set(key, fn);
  if (!first) return;
  const obs = new MutationObserver(() => {
    if (el.hidden) return;
    obs.disconnect();
    const run = waiting.get(key);
    waiting.delete(key);
    run?.();
  });
  obs.observe(el, { attributes: true, attributeFilter: ['hidden'] });
}
