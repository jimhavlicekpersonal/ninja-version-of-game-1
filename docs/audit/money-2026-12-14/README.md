# Money audit 2026-12-14 (audited commit `33eae66`)

Question asked by the owner: what stops this game from making money, and what should an AI agent fix, in what order.

- [`FIX_PLAN.md`](FIX_PLAN.md): the document an agent follows. Agent prompt in section 0, verdict in section 1,
  owner decisions in section 2, 34 ordered work packages in section 3, the owner-only path in section 4.
- [`evidence/`](evidence/): the four lane reports the plan cites, with file-and-line evidence.
  - `01-monetization.md` (M-01 to M-11): catalogue, Jade supply and sinks, funnel, missing revenue streams.
  - `02-playthrough.md` (P-01 to P-14): a fresh player's first session in headless Chromium; `screens/` holds 20 screenshots.
  - `03-backend-release.md` (B-01 to B-10): payments integrity, exploit paths, deployability, native builds, support tools.
  - `04-progression-retention.md` (G-01 to G-13): pace per Keep, spend moments, battle loop, retention systems, end of content.

It is a snapshot, not a status file: revalidate every item against current code before acting on it. It is not
parsed into `docs/OPEN.md`; closures are recorded in `FIX_PLAN.md` section 6. Nothing in it establishes release
readiness. No real phone, store sandbox, deployed server or real player was involved; pace and retention figures
are model-player results.

`evidence/03-backend-release.md` describes two exploit paths. While the repository is public they are readable by
anyone (owner decision O13 in the plan).
