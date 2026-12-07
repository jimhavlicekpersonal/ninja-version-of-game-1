/**
 * Beast Mode SAV-05 (test added by the release audit 2026-12-06): the server counts a started raid whose report has
 * not arrived as a loss at the next match, so no match is asked for while an attack report is still waiting on this
 * device. Kept out of `app.ts` (which needs Phaser) so the rule has a unit test: `tests/app/scout-guard.test.ts`.
 */

/** The part of `Connection` the guard reads. */
export interface ReportGateConnection {
  readonly online: boolean;
  readonly port: unknown;
  outbox(): readonly { kind: string }[];
  sendReportsBeforeMatch(): Promise<void>;
}

const attackWaiting = (c: ReportGateConnection) => c.outbox().some((i) => i.kind === 'attack');

/**
 * Before scouting an online raid: send any waiting attack report first. Returns `null` when a match may be asked
 * for, or the message key to show when a report is still waiting (practice and Trials stay available).
 */
export async function reportsBeforeMatch(conn: ReportGateConnection): Promise<'raid.reportPending' | null> {
  if (!conn.online || !conn.port || !attackWaiting(conn)) return null;
  await conn.sendReportsBeforeMatch();
  return attackWaiting(conn) ? 'raid.reportPending' : null;
}
