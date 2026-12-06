# Release audit 2026-12-06 (audited commit `d4ba626`)

`RELEASE_AUDIT_2026-12-06.pdf` is rendered from `docs/prompts/RELEASE_AUDIT_2026-12-06.md`, which is the
canonical, machine-readable form (agent prompt in its section 0, one-line index in its section 11).

It is a snapshot, not a status file: revalidate every item against current code before acting on it.
Nothing in it establishes release readiness.

`evidence/` holds the three lane reports (rules-10 delta, revalidation of carried items, red-team pass) and the
red-team reproducers as `.txt` (copy one into `tests/` as `.test.ts` to run it).

Regenerate the PDF (needs Python with reportlab and DejaVu Sans):

    python3 docs/audit/release-2026-12-06/make_pdf.py docs/prompts/RELEASE_AUDIT_2026-12-06.md \
        docs/audit/release-2026-12-06/RELEASE_AUDIT_2026-12-06.pdf
