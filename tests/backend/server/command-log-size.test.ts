/**
 * Release audit 2026-12-06 RT-2: an accepted command was logged with its whole client body. A no-op `scout` carrying
 * ~8 KB of junk was accepted every time, about 250 KB per request, about 10 GB a day per account at the commands rule.
 * The server now replays and logs a command with only its type's fields (`strippedCommand`, `COMMAND_FIELDS`).
 */
import { join } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { MAX_COMMAND_BYTES } from '../../../server/core/village';
import { COMMAND_FIELDS, PLAYER_COMMANDS, RECORD_FIELDS, strippedCommand } from '../../../src/gameplay/sim/serverEconomy';
import type { Command } from '../../../src/gameplay/sim/village';
import { emulator, placeType } from './economyHarness';
import { world } from './harness';
import { repoFactories } from './pg';

for (const [label, makeRepo] of repoFactories) {
  describe(`junk fields never reach command_log (${label})`, () => {
    it('100 commands with 8 KB of junk store under 20 KB in total, and the village agrees with the game', async () => {
      const w = world({ repo: await makeRepo() });
      const ann = await w.player('Ann');
      const game = emulator((await ann.startVillage()).file, w.data);
      placeType(game, w.data, 'burrow_barracks', w.now());
      expect((await ann.sendCommands(game.batch())).corrections).toBeUndefined();
      const junk = 'x'.repeat(MAX_COMMAND_BYTES - 400);
      let seq = 1000;
      let ok = 0;
      for (let b = 0; b < 4; b++) {
        const commands = Array.from({ length: 25 }, () => ({ seq: ++seq, t: w.now(), command: { type: 'scout', paid: false, junk } }));
        const r = await ann.sendCommands({ device: 'device-junk-1', stateHash: '', commands } as never);
        ok += r.results.filter((x: { ok: boolean }) => x.ok).length;
      }
      const rows = await w.repo.commandsOf(ann.id, 0, 1000);
      const junkRows = rows.filter((r) => r.type === 'scout');
      expect(junkRows.length).toBe(100);
      const stored = junkRows.reduce((n, r) => n + JSON.stringify(r.command).length, 0);
      expect(stored).toBeLessThan(20 * 1024);
      for (const r of junkRows) expect(r.command).not.toHaveProperty('junk');
      void ok;
    });
  });
}

describe('strippedCommand (RT-2)', () => {
  it('keeps every field of a command, its record and its top-up action, and drops the rest', () => {
    const rec = { at: 5, opponentName: 'x', setup: { seed: 1 }, deployments: [], endTick: 9, junk: 'y' };
    expect(strippedCommand({ type: 'trialEnd', tier: 3, record: rec, junk: 1 } as unknown as Command)).toEqual({ type: 'trialEnd', tier: 3, record: { at: 5, opponentName: 'x', setup: { seed: 1 }, deployments: [], endTick: 9 } });
    expect(strippedCommand({ type: 'topUp', then: { type: 'train', troop: 'a', count: 2, junk: 1 }, junk: 2 } as unknown as Command)).toEqual({ type: 'topUp', then: { type: 'train', troop: 'a', count: 2 } });
    expect(strippedCommand({ type: 'scout', paid: false } as Command)).toEqual({ type: 'scout', paid: false });
    expect(strippedCommand({ type: 'nope', junk: 1 } as unknown as Command)).toEqual({ type: 'nope', junk: 1 });
  });

  it('the field table is the Command type: every player command, every field it declares, nothing else', () => {
    const file = join(process.cwd(), 'src/gameplay/sim/village.ts');
    const prog = ts.createProgram([file], { strict: true, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, resolveJsonModule: true, noEmit: true });
    const chk = prog.getTypeChecker();
    const sf = prog.getSourceFile(file)!;
    let cmd: ts.Type | undefined;
    ts.forEachChild(sf, (n) => { if (ts.isTypeAliasDeclaration(n) && n.name.text === 'Command') cmd = chk.getTypeAtLocation(n.name); });
    const fields: Record<string, string[]> = {};
    for (const t of (cmd as ts.UnionType).types) {
      const tt = chk.getTypeOfSymbolAtLocation(t.getProperty('type')!, sf);
      const names = tt.isUnion() ? tt.types.map((x) => (x as ts.StringLiteralType).value) : [(tt as ts.StringLiteralType).value];
      for (const nm of names) fields[nm] = t.getProperties().map((p) => p.name).filter((p) => p !== 'type' && p !== 'known').sort();
    }
    for (const type of PLAYER_COMMANDS) expect({ type, fields: [...(COMMAND_FIELDS[type] ?? [])].sort() }).toEqual({ type, fields: fields[type] });
    const types = prog.getSourceFile(join(process.cwd(), 'src/gameplay/sim/battle/types.ts'))!;
    let rec: ts.Type | undefined;
    ts.forEachChild(types, (n) => { if (ts.isInterfaceDeclaration(n) && n.name.text === 'BattleRecord') rec = chk.getTypeAtLocation(n.name); });
    expect([...RECORD_FIELDS].sort()).toEqual(rec!.getProperties().map((p) => p.name).sort());
  }, 60_000);
});
