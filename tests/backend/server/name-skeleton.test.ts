/** Beast Mode 2026-11-21 SEC-06 (S5 open part): look-alike names in other scripts passed the uniqueness check. */
import { describe, expect, it } from 'vitest';
import { isReservedName, nameSkeleton, RESERVED_BY_LANGUAGE } from '../../../src/backend/net/names';
import languages from '../../../locales/languages.json';
import { world } from './harness';

describe('SEC-06: name skeletons', () => {
  it('a Cyrillic look-alike shares a skeleton with the Latin name; Indic and CJK names keep their marks', () => {
    expect(nameSkeleton('Јоhn')).toBe(nameSkeleton('John'));
    expect(nameSkeleton('J0hn')).toBe(nameSkeleton('John'));
    expect(nameSkeleton('कमल')).not.toBe(nameSkeleton('कमला'));
    expect(nameSkeleton('किरण')).not.toBe(nameSkeleton('करण'));
    expect(nameSkeleton('山田')).toBe('山田');
  });

  it('a rename to the Cyrillic look-alike of a taken name is refused; a distinct Indic name is allowed', async () => {
    const w = world();
    const pop = await w.player('Popeye');
    expect((await w.repo.getPlayer(pop.id))!.name).toBe('Popeye');
    const other = await w.player('Someone Else');
    w.advance(30 * 86_400_000);
    // Wholly Cyrillic: Р о р е у е.
    await expect(other.rename('\u0420\u043e\u0440\u0435\u0443\u0435')).rejects.toMatchObject({ code: 'name_taken' });
    await expect(other.rename('किरण')).resolves.toMatchObject({ name: 'किरण' });
  });

  it('a released name holds its look-alikes too, for the hold; the owner may take either back', async () => {
    const w = world();
    const pop = await w.player('Popeye');
    w.advance(30 * 86_400_000);
    await pop.rename('Sailor Man');
    const other = await w.player('Someone Else');
    w.advance(30 * 86_400_000);
    await expect(other.rename('Popeye')).rejects.toMatchObject({ code: 'name_taken' });
    await expect(other.rename('\u0420\u043e\u0440\u0435\u0443\u0435')).rejects.toMatchObject({ code: 'name_taken' });
    await expect(pop.rename('\u0420\u043e\u0440\u0435\u0443\u0435')).resolves.toMatchObject({ name: '\u0420\u043e\u0440\u0435\u0443\u0435' });
  });

  it('staff can list look-alike names that existed before the check', async () => {
    const w = world();
    const a = await w.player('Popeye');
    const b = await w.player('Someone Else');
    // A clash from before SEC-06: written straight to storage, past the check.
    await w.repo.updatePlayer(b.id, { name: '\u0420\u043e\u0440\u0435\u0443\u0435', nameKey: '\u0440\u043e\u0440\u0435\u0443\u0435' });
    const groups = await w.repo.skeletonClashes(10);
    expect(groups).toHaveLength(1);
    expect(groups[0].players.map((p) => p.id).sort()).toEqual([a.id, b.id].sort());
  });
});

/** Release audit 2026-12-06 SEC-06: staff and brand words in every shipped language. */
describe('SEC-06: reserved words per language', () => {
  it('every language the game ships has its own reserved words', async () => {
    const langs = languages.languages.map((l) => l.code);
    for (const code of langs) expect(RESERVED_BY_LANGUAGE[code]?.length ?? 0, code).toBeGreaterThan(0);
  });

  it('refuses staff and brand words in scripts that had no cover', () => {
    const reserved = [
      'مشرف القرية', 'الدعم', 'एडमिन राज', 'मॉडरेटर', 'แอดมิน', 'ฝ่ายสนับสนุน', 'צוות תמיכה', 'Διαχειριστής', 'Υποστήριξη',
      'মডারেটর', 'سپورٹ', 'አስተዳዳሪ', 'Modérateur', 'Officiel', 'Assistenza', 'Podpora', 'Podrška', 'Yönetici', 'Quản trị viên',
      'Ylläpitäjä', 'Hivatalos', 'Wsparcie', 'Підтримка', 'அட்மின்', 'ಅಡ್ಮಿನ್', 'అడ్మిన్', 'Kundendienst',
    ];
    for (const n of reserved) expect(isReservedName(n), n).toBe(true);
    for (const n of ['أحمد', 'राहुल', 'สมชาย', 'דוד', 'Νίκος', 'রাহুল', 'Mehmet', 'Nguyễn Văn An', 'Väinö', 'Erasmus', 'Ìyẹn kò ṣiṣẹ́'])
      expect(isReservedName(n), n).toBe(false);
  });
});
