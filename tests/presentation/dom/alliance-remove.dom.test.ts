// @vitest-environment happy-dom
/**
 * Blueprint API-1: the Alliance leader can remove a member from the member's "⋯" dialog, after a confirm step that
 * names the rejoin wait; other members never see the option.
 */
import { describe, expect, it } from 'vitest';
import type { GroveSnapshot } from '../../../src/backend/social/groveSource';
import type { GroveUi } from '../../../src/presentation/ui/groveUi';
import { ALLIANCE_REMOVED_DAYS } from '../../../src/backend/net/protocol';
import { buildHud } from './harness';

async function openMembers(canRemove: boolean) {
  const { hud } = await buildHud();
  const deps = (hud as unknown as { deps: { groveSource: { snapshot(): GroveSnapshot; removeMember(id: string): Promise<{ ok: boolean }> } } }).deps;
  const removed: string[] = [];
  const local = deps.groveSource.snapshot.bind(deps.groveSource);
  deps.groveSource.snapshot = () => ({
    ...local(),
    kind: 'online',
    joined: true,
    moderation: true,
    canRemove,
    members: [{ id: 'p-mal', name: 'Mal', role: 'Member', hall: 3, trophies: 120, online: true, you: false, blocked: false }],
  });
  deps.groveSource.removeMember = async (id: string) => {
    removed.push(id);
    return { ok: true };
  };
  const grove = await (hud as unknown as { grove(): Promise<GroveUi | null> }).grove();
  grove!.open('members');
  return removed;
}

const buttons = () => [...document.querySelectorAll<HTMLButtonElement>('.modal-backdrop:not(.out) button')];
const tick = () => new Promise((r) => setTimeout(r, 0));

describe('Alliance leader removes a member (API-1)', () => {
  it('the leader sees Remove, confirms, and the member is removed', async () => {
    const removed = await openMembers(true);
    document.querySelector<HTMLButtonElement>('.chat-more')!.click();
    const remove = buttons().find((b) => b.textContent === 'Remove from Alliance');
    expect(remove).toBeTruthy();
    remove!.click();
    await tick();
    const dialog = [...document.querySelectorAll<HTMLElement>('.modal-backdrop:not(.out)')].pop()!;
    expect(dialog.textContent).toContain(`${ALLIANCE_REMOVED_DAYS} days`);
    [...dialog.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent === 'Remove')!.click();
    await tick();
    await tick();
    expect(removed).toEqual(['p-mal']);
  });

  it('a member who does not lead sees no Remove', async () => {
    await openMembers(false);
    document.querySelector<HTMLButtonElement>('.chat-more')!.click();
    expect(buttons().some((b) => b.textContent === 'Remove from Alliance')).toBe(false);
  });
});
