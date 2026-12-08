/**
 * The Alliance and Gang system lines that name a player (`server/core/groves.ts` and `squads.ts` write them).
 * Shared: account deletion removes them on the server (`server/stores/notices.ts`), and the game hides the ones
 * naming a player the reader blocked (blueprint API-1).
 */
import { isolateName } from '../../gameplay/sim/social/names';

/**
 * "<name> founded …!", "<name> joined the Alliance. Say hello!", "<name> left the Alliance.",
 * "<name> is the new leader.", "<name> was removed from the Alliance.", and the Gang's three.
 */
export function nameNoticePatterns(name: string): { exact: string[]; prefixes: string[] } {
  const names = [name, isolateName(name)];
  return {
    exact: names.flatMap((n) => [
      `${n} joined the Alliance. Say hello!`, `${n} left the Alliance.`, `${n} is the new leader.`, `${n} was removed from the Alliance.`,
      `${n} joined the Gang.`, `${n} left the Gang.`, `${n} leads the Gang now.`,
    ]),
    prefixes: names.map((n) => `${n} founded `),
  };
}

export function noticesNaming(name: string): (text: string) => boolean {
  const { exact, prefixes } = nameNoticePatterns(name);
  const matches = new Set(exact);
  return (text) => matches.has(text) || prefixes.some((p) => text.startsWith(p));
}

/**
 * Release audit SEC-14 (2026-12-08): the same notice under a new name, or null when `text` does not name
 * `oldName`. Renames rewrite the lines, so deletion (which looks for the current name) still finds them and a
 * name staff replaced does not live on in "… founded …!".
 */
export function renamedNotice(text: string, oldName: string, newName: string): string | null {
  if (!noticesNaming(oldName)(text)) return null;
  const head = [isolateName(oldName), oldName].find((n) => text.startsWith(n))!;
  return `${isolateName(newName)}${text.slice(head.length)}`;
}
