/** Blueprint 2026-11-27 REPO-7: the secret files the project's own tools and guides create are never committed. */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const root = new URL('../../', import.meta.url);
const ignored = (path: string) => {
  try {
    execFileSync('git', ['check-ignore', '-q', '--no-index', path], { cwd: root });
    return true;
  } catch {
    return false;
  }
};

describe('blueprint REPO-7: .gitignore covers secret files', () => {
  it.each([
    '.env',
    '.env.local',
    '.env.production.local',
    'AuthKey_ABC123.p8',
    'ios/App/AuthKey_X.p8',
    'release.jks',
    'android/app/upload.keystore',
    'cert.p12',
    'android/app/google-services.json',
    'ios/App/App/GoogleService-Info.plist',
    'android/keystore.properties',
    'backups/kagemura-20261128T000000Z.dump.enc',
    'kagemura-20261128T000000Z.dump',
  ])('%s is ignored', (path) => {
    expect(ignored(path)).toBe(true);
  });

  it('keeps an example env file committable', () => {
    expect(ignored('.env.example')).toBe(false);
  });

  it('the backup tool removes the plain dump even when a step throws', () => {
    const src = readFileSync(new URL('tools/ops/backup.mjs', root), 'utf8');
    expect(src).toMatch(/try \{[\s\S]*pg_dump[\s\S]*\} finally \{\s*rmSync\(plain, \{ force: true \}\);/);
  });
});
