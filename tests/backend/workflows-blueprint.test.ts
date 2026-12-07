/** Blueprint 2026-11-27 REPO-3, REPO-4, REPO-5, REPO-9: the release workflows, read with a real YAML parser. */
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

type Step = { run?: string; env?: Record<string, string>; name?: string; 'continue-on-error'?: boolean };
type Job = { needs?: string[] | string; env?: Record<string, string>; steps?: Step[]; permissions?: Record<string, string> };
type Workflow = { permissions?: Record<string, string>; jobs: Record<string, Job> };
const wf = (f: string) => parse(readFileSync(new URL(`../../.github/workflows/${f}`, import.meta.url), 'utf8')) as Workflow;
const steps = (j: Job) => j.steps ?? [];

describe('blueprint workflow findings', () => {
  it('REPO-3: the slow suite runs in its own job that the web deploy does not wait for', () => {
    const w = wf('deploy.yml');
    expect(steps(w.jobs.build).some((s) => s.run?.includes('test:slow'))).toBe(false);
    expect(steps(w.jobs.slow).some((s) => s.run?.includes('npm run test:slow'))).toBe(true);
    expect([w.jobs.deploy.needs].flat()).not.toContain('slow');
  });

  it('REPO-9: the runtime audit blocks, and dependency updates are configured', () => {
    const audit = steps(wf('deploy.yml').jobs.build).find((s) => s.run === 'npm audit --omit=dev --audit-level=high');
    expect(audit).toBeDefined();
    expect(audit?.['continue-on-error']).toBeUndefined();
    const dependabot = new URL('../../.github/dependabot.yml', import.meta.url);
    expect(existsSync(dependabot)).toBe(true);
    const ecosystems = (parse(readFileSync(dependabot, 'utf8')) as { updates: { 'package-ecosystem': string }[] }).updates.map((u) => u['package-ecosystem']);
    expect(ecosystems).toEqual(expect.arrayContaining(['npm', 'github-actions', 'gradle']));
  });

  it('REPO-4: a missing backup secret is never a silent success', () => {
    const run = steps(wf('backup.yml').jobs.backup).find((s) => s.name === 'Back up')?.run ?? '';
    expect(run).toMatch(/exit 1/);
    expect(run).toMatch(/GITHUB_STEP_SUMMARY/);
  });

  it('REPO-5: signing secrets reach only the steps that need them, and tokens are read-only', () => {
    const a = wf('android.yml');
    expect(a.permissions).toEqual({ contents: 'read' });
    expect(wf('ios-testflight.yml').permissions).toEqual({ contents: 'read' });
    const secretNames = ['ANDROID_KEYSTORE_PASSWORD', 'ANDROID_KEY_ALIAS', 'ANDROID_KEY_PASSWORD'];
    for (const [name, job] of Object.entries(a.jobs)) {
      for (const k of secretNames) expect(job.env?.[k], `${name}.env.${k}`).toBeUndefined();
      const holders = steps(job).filter((s) => secretNames.some((k) => s.env?.[k]));
      for (const s of holders) expect(['Upload key present?', 'Build signed release AAB'], `${name}: ${s.name ?? s.run}`).toContain(s.name);
      for (const s of steps(job)) if (/npm (ci|test|run)/.test(s.run ?? '')) expect(Object.keys(s.env ?? {}).some((k) => k.startsWith('ANDROID_KEY'))).toBe(false);
    }
    const server = wf('server.yml');
    expect(server.permissions?.packages).toBe('read');
    expect(server.jobs.image.permissions?.packages).toBe('write');
  });
});

describe('blueprint REPO-6: CI runs the built game', () => {
  it('deploy.yml smoke-tests dist/ after the build, with a declared Playwright', () => {
    const build = steps(wf('deploy.yml').jobs.build);
    const at = (pred: (s: Step) => boolean) => build.findIndex(pred);
    const smoke = at((s) => s.run?.includes('npm run smoke:built') ?? false);
    expect(smoke).toBeGreaterThan(at((s) => s.run === 'npm run build'));
    const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as { devDependencies: Record<string, string>; scripts: Record<string, string> };
    expect(pkg.devDependencies.playwright).toMatch(/^\d+\.\d+\.\d+$/);
    expect(pkg.scripts['smoke:built']).toBe('node tools/release/smoke-built.mjs');
  });

  it('a pull request that touches the native build gets the debug APK, never the signed AAB (2026-12-07)', () => {
    const a = parse(readFileSync(new URL('../../.github/workflows/android.yml', import.meta.url), 'utf8')) as Workflow & {
      on: { pull_request?: { paths?: string[] } };
      jobs: Record<string, Job & { if?: string; steps?: (Step & { if?: string })[] }>;
    };
    const paths = a.on.pull_request?.paths ?? [];
    for (const p of ['android/**', 'package.json', 'package-lock.json', 'capacitor.config.json']) expect(paths, p).toContain(p);
    expect(a.jobs.aab.if).toBe("github.event_name != 'pull_request'");
    expect(a.jobs.apk.if).toBeUndefined();
    expect(steps(a.jobs.apk).some((s) => s.run?.includes('assembleDebug'))).toBe(true);
  });
});
