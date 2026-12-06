// npm run status: rewrite docs/STATUS.md from the code (tools/status/status.ts) and docs/OPEN.md from the ledgers
// (tools/status/open.ts).
import { writeFileSync } from 'node:fs';
import { createServer } from 'vite';

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
try {
  const { statusMarkdown } = await server.ssrLoadModule('/tools/status/status.ts');
  writeFileSync('docs/STATUS.md', statusMarkdown());
  console.log('Wrote docs/STATUS.md');
  // Blueprint REPO-8: the one list of what is still open.
  const { openMarkdown } = await server.ssrLoadModule('/tools/status/open.ts');
  writeFileSync('docs/OPEN.md', openMarkdown());
  console.log('Wrote docs/OPEN.md');
} finally {
  await server.close();
}
