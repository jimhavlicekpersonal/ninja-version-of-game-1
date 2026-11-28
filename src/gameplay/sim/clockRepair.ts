/**
 * TIME-1 (blueprint 2026-11-27): one session with the device date set ahead (typed wrong after a reset, or set ahead
 * for another game), then corrected, froze a device-held village for as long as the error: the daily chest, the
 * calendar and a bought Clan Stipend said "come back tomorrow", the same tasks stayed, collectors produced nothing,
 * the upgrade started in that session kept its builder for a year, and no season rolled over. Elapsed time is
 * clamped at zero everywhere, and nothing compared the save's stamps with the clock.
 *
 * On load (`GameController.load`, before `computeOfflineProgress`) a village last seen later than now by more than the
 * settle slack is brought back to now: what that session wrote as "in the future" is moved back by the same offset
 * (timers it started, collector stamps, a shield it gained), and day, week and season indices are pulled back to
 * today's. Nothing is granted: a reward claimed in that session stays claimed for today. A village seen in the past
 * (the clock set back) needs nothing: it already recovers. Server-held villages run on the server's clock.
 * Pure: mutates the copy it is given.
 */
import { localDayIndex } from './calendar';
import { dayIndex, passSeason } from './pass';
import { seasonOf } from './ranks';
import type { GameData, VillageState } from './types';

const DAY_MS = 86_400_000;

/** How far ahead `lastSeenAt` may be before the village is brought back (the events' settle slack, else 10 min). */
function slackMs(data: GameData): number {
  return (data.events.settleSlackSeconds ?? 600) * 1000;
}

/**
 * Bring a village whose stamps are ahead of `now` back to `now`. Returns the offset removed (0 when nothing was
 * wrong). Mutates `s`.
 */
export function repairClockAhead(s: VillageState, now: number, data: GameData): number {
  const offset = s.lastSeenAt - now;
  if (!(offset > slackMs(data)) || !Number.isFinite(offset)) return 0;
  const seen = s.lastSeenAt;
  // A stamp written in that session (later than now) moves back by the offset, never below now.
  const back = (t: number) => (t > now ? Math.max(now, t - offset) : t);
  // A timer started in that session moves back whole, so it keeps its length.
  const timer = (x: { startedAt: number; endsAt: number }) => {
    if (x.startedAt > now) {
      const d = Math.min(offset, x.startedAt - now);
      x.startedAt -= d;
      x.endsAt -= d;
    }
  };
  for (const b of s.buildings) {
    if (b.upgrade) timer(b.upgrade);
    if (b.collector) b.collector.accrueFrom = back(b.collector.accrueFrom);
  }
  for (const q of s.training) timer(q);
  for (const a of s.research?.active ?? []) timer(a);
  if (s.shieldUntil > seen) s.shieldUntil = now + (s.shieldUntil - seen);
  else s.shieldUntil = back(s.shieldUntil);
  s.raidCheckAt = Math.min(s.raidCheckAt, now);
  if (s.keepReachedAt !== undefined) s.keepReachedAt = Math.min(s.keepReachedAt, now);
  if (s.localTime) s.localTime.setAt = Math.min(s.localTime.setAt, now);
  if (s.pendingBattle) s.pendingBattle = null;
  // Day, week and season indices: today's at most.
  const local = localDayIndex(s, now, data);
  const utc = dayIndex(now, data);
  s.daily.lastDay = Math.min(s.daily.lastDay, s.daily.local ? local : utc);
  if (s.calendar) s.calendar.lastDay = Math.min(s.calendar.lastDay, local);
  if (s.stipend) s.stipend.lastDay = Math.min(s.stipend.lastDay, s.stipend.local ? local : Math.max(utc, local));
  if (s.drill) s.drill.day = Math.min(s.drill.day, local);
  if (s.tasks.day > local) s.tasks.day = local;
  if (s.tasks.week > Math.floor(local / 7)) s.tasks.week = Math.floor(local / 7);
  s.season = Math.min(s.season, seasonOf(now));
  s.pass.season = Math.min(s.pass.season, passSeason(now, data));
  const g = s.grove;
  if (g) {
    g.processedAt = Math.min(g.processedAt, now);
    if (g.joinedAt > now) g.joinedAt = now;
    const raid = data.social.groveRaid;
    const week = Math.floor((now - raid.epoch) / (7 * DAY_MS));
    const end = raid.epoch + week * 7 * DAY_MS + raid.durationHours * 3_600_000;
    const settled = now >= end ? week : week - 1;
    if (g.settledWeek > settled) g.settledWeek = settled;
  }
  s.lastSeenAt = now;
  return offset;
}
