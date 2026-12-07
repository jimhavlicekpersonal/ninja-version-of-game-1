/**
 * Archived battle-rule engines (roadmap step 73): read-only snapshots of
 * released versions, kept so old app builds still get correct results.
 *
 * Managed by `npm run rules:snapshot` (tools/release/rules-snapshot.mjs): run it
 * BEFORE bumping SIM_RULES; it copies today's src/gameplay/sim and
 * src/gameplay/data to server/rules/v<N>/ and adds a line below. Remove a line
 * (and its folder) only after that version is retired (docs/SHIPPING.md,
 * "Releasing a balance change"). Never edit a snapshot by hand.
 */
import type { RulesEngine } from './registry';

import { engine as v3 } from './v3/engine';
import { engine as v4 } from './v4/engine';
import { engine as v5 } from './v5/engine';
import { engine as v6 } from './v6/engine';
import { engine as v7 } from './v7/engine';
import { engine as v8 } from './v8/engine';
import { engine as v9 } from './v9/engine';
import { engine as v10 } from './v10/engine';
import { engine as v11 } from './v11/engine';
// rules-snapshot: imports (keep this marker)

export const ARCHIVED_ENGINES: (() => RulesEngine)[] = [
  v3,
  v4,
  v5,
  v6,
  v7,
  v8,
  v9,
  v10,
  v11,
  // rules-snapshot: engines (keep this marker)
];
