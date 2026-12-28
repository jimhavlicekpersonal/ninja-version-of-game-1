"""Render the completion checklist (what is left to finish Kagemura) as a text PDF with tick boxes.

    python3 docs/audit/completion-2026-12-28/make_pdf.py docs/audit/completion-2026-12-28/COMPLETION_CHECKLIST.pdf

Needs reportlab and DejaVu Sans. The content is the tables below: a snapshot of 2026-12-28 (`main` at 33eae66)
built from docs/OPEN.md, the ledgers it names, docs/store/OWNER_CHECKLIST.md, docs/store/WORLDWIDE_AUDIT.md and
docs/audit/STATE_OF_THE_GAME.md section 6. docs/OPEN.md stays the source of truth for the ledger rows.
"""
import re
import sys
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.pdfmetrics import registerFontFamily
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (BaseDocTemplate, CondPageBreak, Flowable, Frame, PageTemplate, Paragraph, Spacer,
                                Table, TableStyle)

FONTS = '/usr/share/fonts/truetype/dejavu/'
pdfmetrics.registerFont(TTFont('DV', FONTS + 'DejaVuSans.ttf'))
pdfmetrics.registerFont(TTFont('DVB', FONTS + 'DejaVuSans-Bold.ttf'))
pdfmetrics.registerFont(TTFont('DVM', FONTS + 'DejaVuSansMono.ttf'))
registerFontFamily('DV', normal='DV', bold='DVB', italic='DV', boldItalic='DVB')

INK = colors.HexColor('#1b2230')
MUTED = colors.HexColor('#5a6272')
ACCENT = colors.HexColor('#8a2b2b')
RULE = colors.HexColor('#c9ced8')
HEAD = colors.HexColor('#eef0f4')
SEV = {'Blocker': '#8a2b2b', 'High': '#a8551c', 'Medium': '#5a6272', 'Low': '#7d8594'}

TITLE = 'Kagemura: what is left to finish the game'
SNAPSHOT = '28 December 2026 · main at 33eae66 · version 0.2.0'

TESTS = ('On GitHub, for `main` at 33eae66: "Test, build and deploy" and the Android workflow succeeded; "Server '
         'release" failed (NEW-1). In a 4-core container on 2026-12-28: `npm test` passed 2,935 tests, 6 failed as '
         'expected, 25 were skipped (Postgres and Redis among them), and 4 timed out at the 5-second limit (NEW-3). '
         'Lint, the builds and the slow balance campaigns were not run for this list.')

body = ParagraphStyle('body', fontName='DV', fontSize=9, leading=12.6, textColor=INK, spaceAfter=5)
small = ParagraphStyle('small', parent=body, fontSize=8, leading=11, textColor=MUTED)
note = ParagraphStyle('note', parent=small)
bullet = ParagraphStyle('bullet', parent=body, leftIndent=13, bulletIndent=2, spaceAfter=2.5)
cell = ParagraphStyle('cell', parent=body, fontSize=7.8, leading=10.2, spaceAfter=0)
cellh = ParagraphStyle('cellh', parent=cell, fontName='DVB')
h1 = ParagraphStyle('h1', fontName='DVB', fontSize=20, leading=25, textColor=INK, spaceAfter=3)
h2 = ParagraphStyle('h2', fontName='DVB', fontSize=13.5, leading=17, textColor=ACCENT, spaceBefore=14, spaceAfter=4)
h3 = ParagraphStyle('h3', fontName='DVB', fontSize=10.2, leading=13.5, textColor=INK, spaceBefore=9, spaceAfter=3)


def inline(text):
    out = escape(text)
    out = re.sub(r'`([^`]+)`', lambda m: '<font name="DVM" size="-0.6">' + m.group(1) + '</font>', out)
    return re.sub(r'\*\*([^*]+)\*\*', r'<b>\1</b>', out)


class Box(Flowable):
    """An empty tick box."""

    def wrap(self, *_):
        return 3.4 * mm, 3.4 * mm

    def draw(self):
        self.canv.setStrokeColor(INK)
        self.canv.setLineWidth(0.7)
        self.canv.rect(0, -0.4 * mm, 3.2 * mm, 3.2 * mm)


class Doc(BaseDocTemplate):
    def __init__(self, path):
        super().__init__(path, pagesize=A4, leftMargin=16 * mm, rightMargin=16 * mm, topMargin=15 * mm,
                         bottomMargin=16 * mm, title=TITLE, author='Kagemura integration session',
                         subject='Completion checklist, ' + SNAPSHOT)
        frame = Frame(self.leftMargin, self.bottomMargin, self.width, self.height, id='f', leftPadding=0,
                      rightPadding=0, topPadding=0, bottomPadding=0)
        self.addPageTemplates(PageTemplate(id='p', frames=[frame], onPage=self.page))

    def page(self, canvas, _doc):
        canvas.saveState()
        canvas.setFont('DV', 7.2)
        canvas.setFillColor(MUTED)
        canvas.drawString(self.leftMargin, 9 * mm, TITLE + ' · ' + SNAPSHOT)
        canvas.drawRightString(A4[0] - self.rightMargin, 9 * mm, str(canvas.getPageNumber()))
        canvas.restoreState()

    def afterFlowable(self, flowable):
        if isinstance(flowable, Paragraph) and flowable.style.name in ('h2', 'h3'):
            key = 'b%d' % id(flowable)
            self.canv.bookmarkPage(key)
            self.canv.addOutlineEntry(flowable.getPlainText(), key, 0 if flowable.style.name == 'h2' else 1)


def head(text, style):
    """A heading that starts a new page when little room is left under it."""
    return [CondPageBreak((40 if style is h2 else 32) * mm), Paragraph(text, style)]


def grid(rows, widths, header=True):
    table = Table(rows, colWidths=widths, repeatRows=1 if header else 0)
    style = [('VALIGN', (0, 0), (-1, -1), 'TOP'), ('LINEBELOW', (0, 0), (-1, -1), 0.4, RULE),
             ('LEFTPADDING', (0, 0), (-1, -1), 3.5), ('RIGHTPADDING', (0, 0), (-1, -1), 3.5),
             ('TOPPADDING', (0, 0), (-1, -1), 3.2), ('BOTTOMPADDING', (0, 0), (-1, -1), 3.6)]
    if header:
        style += [('BACKGROUND', (0, 0), (-1, 0), HEAD), ('LINEABOVE', (0, 0), (-1, 0), 0.6, RULE)]
    table.setStyle(TableStyle(style))
    return table


def checklist(rows, heads=('ID', 'What is left', 'Done when'), widths=(22, 96, 54.6)):
    """rows: (id, severity or '', what, done when)."""
    out = [['', *[Paragraph(h, cellh) for h in heads]]]
    for ident, sev, what, done in rows:
        tag = inline(ident)
        if sev:
            tag += '<br/><font size="6.6" color="%s">%s</font>' % (SEV[sev.split(',')[0]], escape(sev))
        out.append([Box(), Paragraph(tag, cellh), Paragraph(inline(what), cell), Paragraph(inline(done), cell)])
    return grid(out, [5.4 * mm] + [w * mm for w in widths])


def plain(rows, heads, widths):
    out = [[Paragraph(h, cellh) for h in heads]]
    out += [[Paragraph(inline(c), cellh if i == 0 else cell) for i, c in enumerate(r)] for r in rows]
    return grid(out, [w * mm for w in widths])


# ---------------------------------------------------------------- content

A_PIPELINE = [
    ('NEW-1', 'High', 'The "Server release" workflow is red on `main` (33eae66, since 2026-12-07). One Postgres test '
     'fails: `tests/backend/server/stats-restore.test.ts`, "DB-7: a watermark from the old database is reset, and '
     'new events are summarized" (one install summary where two are expected); 3,141 others pass. The image, staging '
     'and production jobs are skipped while it is red. Not in any ledger.',
     'Reproduced with `TEST_DATABASE_URL`; the rollup or the test fixed; Server release green on `main`.'),
    ('NEW-2', 'Low', 'Three open Dependabot pull requests: 22 (`upload-pages-artifact` 5.0.1), 25 (7 development '
     'dependencies), 26 (10 runtime dependencies, Capacitor, Fastify and Phaser among them).',
     'Each merged with every check green, or closed with a reason.'),
    ('NEW-3', 'Low', 'Four tests run close to the 5-second limit and timed out on a 4-core machine (5.2 to 7.6 '
     'seconds): `matchmaking.test.ts` P2-11, `defense-loot.test.ts` DEF-01, `phase4.test.ts` P4-01, '
     '`digits.test.ts`. All four pass with a longer limit, and they pass on GitHub.',
     'A stated time limit on each, or the work made smaller.'),
    ('LEDGER-16', 'Medium', '22 open rows sit in a ledger that `docs/OPEN.md` does not read: 17 in '
     '`docs/audit/understand-2026-11-16/PROGRESS.md` and five review rows (R3-12, R3-15, SCR-02, SCR-05, SCR-09). '
     'Several appear below under their P-numbers.', '`docs/OPEN.md` lists every open row of every ledger.'),
    ('X-4', 'Medium', 'Every sentence lives in 50 locale files, so two branches that touch text collide. Needs a text '
     'workflow (for example English only on branches, the other 49 synced at integration).',
     'Workflow decided and written into `locales/CLAUDE.md`; two text branches merge cleanly.'),
]

A_ONLINE = [
    ('P2-12', 'High', '**Not built: online, defense does nothing.** With a server, a village is raided only when a '
     'real player attacks it (`botRaids: !serverUrl` in `src/main.ts`). Shields, exhaustion, the defense log and '
     '"Settle the score" stay idle in the build that ships until a server job runs labelled simulated raids on '
     'server-held villages. Design: `docs/backend/REQUESTS.md`.',
     'A held village receives simulated raids under the device rules; a real raid always wins the slot; tests on the '
     'memory and Postgres adapters; `regular_online` campaign re-run.'),
    ('API-1', 'High', 'Alliance leaders cannot remove a member: it needs a ban list per Alliance and its screen. '
     'System chat lines that name a blocked player still show.',
     'A leader removes a member who then cannot rejoin; test on both adapters; text in 50 languages.'),
    ('API-3', 'Medium', 'A report still counts towards hiding a chat message when the reporter\'s earlier reports '
     'were dismissed by staff.', 'Dismissed reporters are discounted; test.'),
    ('API-6', 'Medium', 'Staff queues have no bulk action and no alert on queue length; the complaint queue is still '
     'ordered oldest first.', 'Bulk actions in `/admin`; an alert rule with a runbook section.'),
    ('REQ-B', 'Medium', 'The Gauntlet board (P5-02). A queue played offline in which one timer command depends on an '
     'earlier timer finishing is refused and dropped on reconnect, which weakens offline play (risk R01).',
     'Board live and translated; a dependent offline queue is replayed in full; contract test.'),
    ('GT-11', 'Medium', 'The staff report has no rows for the new `loot_banked` and `defense_seen` statistics, so '
     'live play cannot be compared with the campaign bands.',
     'Rows in `GET /admin/v1/stats/battles`; then real-player numbers (Part F).'),
    ('RT-L2', 'Low', 'Referral Jade from alternate accounts is only delayed 14 days. Paying only for a progressed, '
     'server-held recruit needs new rule text in 50 languages or a higher `REFERRAL_KEEP` (a growth number: owner).',
     'Rule chosen; the shown text is true; test.'),
    ('RT-2', 'Low', 'The command-log size metric `tk_command_log_bytes_total` has no alert rule (the item itself is '
     'closed).', 'Alert rule labelled with a runbook section.'),
    ('R3-15, P7-19', 'Low', 'Server asks left open: a per-achievement baseline (a counter one step under a tier pays '
     'once after a move, at most 840 Jade per account); `trials.best` is not part of the economy a correction '
     'carries; `keepalive` on the last send before the app is killed.', 'Each built with a test, or declined in '
     '`docs/DECISIONS.md`.'),
]

A_BALANCE = [
    ('GT-02', 'High', 'First-week and mid-game dips: the Keeps 3 to 7 lower bound fails at Keep 7 for the explorer '
     '(0.48) and hires (0.42) model players; explorer Keeps 8 to 9 sit at 0.53 of 0.55. Casual Keep 4\'s three '
     'misses are explicit expected failures that wait for decision D13.',
     '`campaign-gates.test.ts` passes with no expected failure for these rows.'),
    ('GT-03', 'High', 'Air armies: against anti-air at Keep 12 they stay under 40 % destruction while the mixed army '
     'reaches 69 to 85 %; lone air armies needed their own trims.', 'Army lab within the band at every Keep 6 to 15.'),
    ('GT-05', 'High', 'A regular online player\'s Keep 15 raids average 1.38 to 1.41 stars against the 1.4 target '
     '(expected failure; the 1.2 gate passes). The rest of the item is P2-12.',
     'Target met on the pooled campaign after P2-12.'),
    ('GT-09', 'Medium, rules bump', 'Shadow Trials ladder: the largest step between tiers is 52 points against a '
     '15-point target; tiers 30 and 44 cannot be cleared on their own fortress (a switch to the alternate works).',
     '`trial-ladder.test.ts` has no expected failure; `OWN_BELOW` is empty.'),
    ('GT-10', 'Medium, rules bump', 'Stakes (optional remainder): `deploySpread` unchanged, no partial pay at two '
     'stars, no slow luck probe.', 'Built, or declined in `docs/DECISIONS.md`.'),
    ('GT-08', 'Medium', 'Top-Keep matchmaking bias stays at 0.5: every gate passes since 2026-11-23; the row waits '
     'for the owner to accept the trade-off.', 'Acceptance recorded; row closed.'),
    ('ECO-03', 'Medium', 'No Jade supply-and-sink model for paying players: model players buy nothing, so the '
     'lifetime table only shows free Jade.', 'A payer model in the campaign with gates on what Jade can skip.'),
    ('P3-01, P3-02, P3-05', 'Medium', 'Pacing gates last recorded red (2026-11-18, older rules): casual Keep 6 to 7 '
     'took 23.7 days against a 21-day gate; casual Keep 10 three-starred 54.5 % of raids against a 50 % farming '
     'gate.', 'Re-measured on rules 12; gates pass or the targets are changed by decision.'),
    ('P3-11', 'Medium', 'The scripted first session (three raids, zero storage overflow) was never run; Keep 1 and 2 '
     'storage was not raised.', 'Scripted session recorded with no overflow.'),
    ('P4-01, P4-05, P4-09, P2-07', 'Low', 'Known kit gaps: support kits still score below kit-off at tier 7; 17 kits '
     'and 13 tier pairs are listed as gaps in the slow test; explorer wins per raid 0.80 against 0.9; a three-star '
     'rematch at Keep 5 pays 0.76 to 0.81 of a normal raid.', 'Each gap closed or accepted, list by list.'),
    ('P6-18', 'Low', 'The Codex names 5 of 18 counter pairs; the other 13 never triggered in one-warrior armies. Run '
     'the mixed-army check (`tools/balance/run-counter-check.mjs`).',
     '`src/gameplay/data/codex.json` lists every confirmed pair.'),
    ('REQ-G, P4-11', 'Low', 'Design asks not built: Alliance perks; Ember/Jade league naming; Rally once per battle; '
     'the defender choosing which two approaches of the base are closed (today a hash of the layout).',
     'Built behind the usual gates, or declined.'),
]

A_CONTENT = [
    ('GT-15', 'Low, rules bump', '**12 buildings are built but not live** (sandbox `?preview` only): Whirling Blade '
     'Tower, Rain Barrel Tower, Listening Jars, Living Bamboo Wall, Straw Scarecrow, Sand Bucket Post, Discipline '
     'Banner, Spotter\'s Perch, Sleep Dart Tower, Rolling Log Chute, Moonlit Gravel Garden, Ink Seal Post. Their '
     'numbers are provisional.', 'Each passes the go-live gate, moves into the live data, `npm run rules:snapshot` '
     'then the `SIM_RULES` bump, balance suite and campaign re-run.'),
    ('Hero 4', 'Low, rules bump', 'The fourth hero, Grand Sensei, is built but not live (3 of 4 heroes are).',
     'Same gate as the buildings.'),
    ('Catalog', 'Low', '**13 buildings exist only as catalog entries** (named and translated, no implementation): '
     'Scroll Library, Shadow Ink Well, Shadow Ink Vault, Reinforced Gate, Sky Net, Alarm Bell Tower, Clan Forge, Wind '
     'Chime Wire, Repeating Crossbow Bastion, Flame Trench, Thunder Spire, Ninja Watch Post, Great Dragon Cannon. Not '
     'needed for a first release.', 'Owner decides per building: build after launch, or drop from the catalog.'),
    ('Runway', 'Medium', 'Content after Keep 15: the campaign model puts a regular player at Keep 15 on about day 104 '
     '(about 44 hours of play); after that only the endless Shadow Trials, events and leagues remain.',
     'A written plan for what a Keep 15 player does in months 4 to 12, checked with players.'),
]

A_SCREENS = [
    ('A11Y-2', 'Medium', 'Keyboard-only play stops at the map: selecting buildings, choosing placement tiles and '
     'deploying in battle have no key handling.', 'A village can be built and a raid played with a keyboard; DOM '
     'tests.'),
    ('RUN-2', 'Medium', 'Tutorial step 6: the speech bubble covering the Army panel header was never measured again '
     'at 360x640.', 'Screenshot at 320 and 360 px wide with the header visible.'),
    ('UX-08', 'Medium', 'The Text size setting works (100/115/130 %), but the game does not read Android font scale '
     'or iOS Larger Text.', 'Native text-size reading, or the limit accepted; device check either way.'),
    ('P6-16', 'Low', 'About 24 title-only help texts in village panels were not reviewed one by one.',
     'Each reachable by touch and keyboard.'),
    ('P7-17', 'Low', 'No accessibility statement page (waits for the European Accessibility Act decision).',
     'Page built in 50 languages, or the exemption recorded.'),
    ('REQ-A', 'Low', 'Art asks: a notification icon and a character-led app icon (art session).',
     'Icons registered in `public/art/manifest.json`.'),
]

B_EVIDENCE = [
    ('SEC-01', 'Blocker', 'Ranked play still trusts device-held villages until `REQUIRE_SERVER_VILLAGE` is on. Code '
     'is done.', 'Decision D8 (when to switch on) and a recorded Postgres run of the held-only boards test.'),
    ('OPS-01, SAV-08', 'High', 'Version guard is built; `tools/release/last-release.json` still says '
     '`released: false`.', 'Version bumped for the first store release with its release notes, the first `v*` tag '
     '(OWN-32), the `MIN_CLIENT_BUILD` contract test run against two builds.'),
    ('OPS-02, STB-02', 'High', 'Source maps upload and are deleted from shipped builds.', 'A forced staging error '
     'shows TypeScript lines in Sentry; the live site answers 404 for `.map`; an AAB listing without maps.'),
    ('OPS-03, STB-04', 'High', 'Renderer-crash recovery on Android and iOS is written; the Java and Swift were '
     'never compiled in a session.', 'A renderer kill on a phone restarts the game and reports once.'),
    ('STB-01', 'High', 'Push is off on Android unless Firebase is configured.', '10 launches of a debug APK without '
     'Firebase, no crash.'),
    ('OPS-04', 'Medium', 'Staging and production build targets exist.', 'A TestFlight staging build checked on a '
     'phone.'),
    ('OPS-05, SEC-09', 'Medium', 'Rollback workflows exist.', 'Web rollback, server image rollback and a hotfix '
     'rehearsed on staging, times in `docs/store/RELEASE.md` (OWN-31).'),
    ('OPS-07', 'Medium', 'Runbook and alert rules exist (17 alerts).', 'A test alert reaches a real pager; rota '
     'published (OWN-18).'),
    ('OPS-09', 'Medium', 'Kill switches for products and features exist.', 'A drill on staging.'),
    ('OPS-10', 'Medium', 'iOS privacy manifest is in the App target.', 'Xcode\'s privacy report lists it (OWN-13).'),
    ('OPS-11, OPS-13', 'Medium', 'Soft-launch plan, device matrix, playtest protocol, launch-day and sunset documents '
     'exist with empty owner cells.', 'Markets, dates, thresholds, names and times filled in (OWN-21, 24, 25).'),
    ('SEC-08', 'Medium', 'Load tool has the held-village mix.', 'Staging run at 10 times the target, recorded '
     '(OWN-16).'),
    ('STB-05', 'Medium', 'Crash sessions are reported for opted-in players.', 'Sentry release health shows a '
     'crash-free rate.'),
    ('UX-05, STB-09', 'Medium', 'Audio resumes after an interruption; timers pause in the background.',
     'Checked on an iPhone (a call, Control Center) and an Android phone.'),
    ('SEC-13, SEC-14', 'Low', 'Join caps and account deletion are transaction-safe.', 'Their Postgres variants cited '
     'from a green Server release run; one full-text search of a real database after a deletion.'),
    ('SEC-10', 'Low', 'A Content Security Policy is written into the build.', 'Google and Apple sign-in work under it '
     'on the web and in both app WebViews.'),
    ('SEC-11', 'Low', 'iOS tokens live in the Keychain, this device only.', 'An iCloud backup restored to a second '
     'iPhone is not signed in.'),
    ('ECO-09', 'Low', 'Receipt certificate dates are checked at signing time.', 'StoreKit behaviour for unfinished '
     'transactions checked on a device.'),
    ('SAV-11', 'Low', 'A late raid report is explained once.', 'The 72-hour offline promise stated in the help text '
     'and the store listing.'),
    ('SAV-14', 'Low', 'Saves are coalesced.', 'Frame time measured on a cheap Android.'),
    ('SAV-09', 'Medium', 'Real save fixtures exist for versions 21 to 24 only.', 'Limit accepted: versions 1 to 20 '
     'keep synthetic fixtures (this repository\'s history starts at 21).'),
    ('ECO-06, ECO-07, SEC-12', 'Low', 'Promo purchases and the sandbox credit cap are handled in code.', 'Owner sets '
     '`SANDBOX_CREDIT_DAILY_CAP_USD` and decides D6.'),
]

C_DECISIONS = [
    ('D1', 'How far back a time-window claim may be dated while idle (keep 12 hours, or per-device evidence)',
     'SAV-12, SEC-05, RT-5', '12 hours'),
    ('D2', 'Honor: should a lost defense cost honor; should wins against generated bases earn it', 'GT-01, GT-12',
     'unchanged'),
    ('D3', 'How much of their loot casual players may lose to raids', 'GT-06, ECO-04', 'unchanged'),
    ('D4', 'A duplicate Season Scroll receipt: refund it, or credit the next season', 'ECO-01', 'refused, support '
     'refunds'),
    ('D5', 'Certificate pinning: yes or no, and on which hosts', 'SEC-16', 'no pinning'),
    ('D6', 'Under-18 cap in local money from the store\'s price', 'ECO-06', 'USD with fixed rates'),
    ('D7', 'Crash reports: opt-in, or ask at first launch; Sentry project, region, alert routing', 'STB-12, OPS-02',
     'opt-in, off'),
    ('D8', '`REQUIRE_SERVER_VILLAGE`: on at launch, or after a migration window', 'SEC-01 (blocker)', 'off'),
    ('D9 to D11', 'Confirm in writing what the 2026-12-06 integration did: wreck chains stayed rules 10, the music '
     'branch merged within a raised download budget, Rampage kept only fires, bursts and glow', 'INT-01, X-1',
     'as merged'),
    ('D12', 'Repository public or private; a licence and copyright statement', 'INT-11, REPO-2, REPO-12',
     'public, no licence'),
    ('D13', 'Casual Keep 4 dip: accept it with the 24-seed evidence, or fix it', 'R10-1, GT-02', 'expected failures'),
    ('Jade army', 'Branch `claude/festive-hopper-hlr27f` ("buy warriors ready with Jade"): a new money surface, '
     'never audited. Merge after a money-and-minors review, or drop', 'branch clean-up', 'not merged'),
    ('Legal', 'Under-13 position (`UNDER13_MODE`); Jade shown with real-money value in the EU (`EU_JADE_VALUE`); '
     'European Accessibility Act position; Apple `CONSUMPTION_REQUEST` answer; what counts as a significant update',
     'OWN-05, P7-17', 'safe defaults'),
    ('Product', 'The offline promise (OWN-33); the web build\'s role (demo capped at a Keep, or full game); whether a '
     'preview URL for unfinished content may exist; keeping the name "Jade"; `REFERRAL_KEEP`; local-day statistics '
     '(`VITE_STATS_TZ`)', 'R01, R02, RT-L2', 'as built'),
]

D_REPO = [
    ('INT-10, REPO-1', 'High', 'Protect `main`: a ruleset with required checks and pull requests (it was red 43 % of '
     'the time in the blueprint audit, and is red now).', 'Ruleset active in GitHub settings.'),
    ('INT-11, REPO-2, REPO-12', 'High', 'The repository is public with no licence: the exploit catalogues, open '
     'security items and anti-cheat code are readable by anyone. Decide D12 and act on it; add the Google Play '
     'library notices.', 'Visibility set; licence or copyright statement committed.'),
    ('INT-01, X-1', 'Blocker', 'Confirm D9 to D11 in `docs/DECISIONS.md`.', 'Written confirmation; rows closed.'),
    ('Branches', 'Low', '66 branches remain; the branch review found all superseded except the Jade army branch and '
     'the dependency pull requests. No release tag exists.', 'Stale branches deleted.'),
]

D_IDENTITY = [
    ('OWN-01', 'High', 'Choose the publisher (individual or company); bank and tax in both stores; Apple Small '
     'Business Program; EU trader declaration.', 'Payee accepted in both consoles.'),
    ('OWN-02', 'High', 'Trademark and store-name search for "Kagemura" (USPTO, EUIPO, JPO; classes 9 and 41); pick a '
     'fallback name.', 'Search report filed.'),
    ('OWN-03', 'High', 'Final bundle id and Android package name (Play never lets it change; today it is still '
     '`com.toadstoolkingdoms.app`).', '`npm run release:preflight` shows no App id row.'),
    ('OWN-04', 'High', 'Fill every publisher fact in `public/legal-config.js`; date the terms after legal review. '
     'Appoint the UK, Brazil and India contacts the pages name.', 'Live pages show no draft text.'),
    ('OWN-05', 'High', 'Lawyer review per market (GDPR, CCPA, German Impressum, UK Children\'s Code, Brazil, India, '
     'Japan) and the legal decisions in Part C.', 'Decisions in `docs/legal/MARKETS.md`.'),
    ('OWN-06', 'High', 'Domain; hosting and crash-report regions; `api.<domain>` with IPv4 and IPv6; HSTS.',
     '`tools/ops/check-domain.mjs` passes.'),
    ('OWN-28', 'High', 'Territories: exclude mainland China, Vietnam, Indonesia before registration, sanctioned '
     'markets.', 'Territory list saved in both consoles.'),
]

D_STORES = [
    ('OWN-07', 'High', 'Apple: App ID capabilities, keys (Sign in with Apple, App Store Server API, APNs), '
     'notification URLs, privacy label.', 'A TestFlight build processes.'),
    ('OWN-08', 'High', 'Google Play: Data safety, target audience 13+, IARC, Age Signals access, deletion URL, '
     'service account and real-time notifications, license testers.', 'Every App content form "Completed".'),
    ('OWN-09', 'High', 'Both age-rating questionnaires (answers prepared in `docs/store/PRIVACY.md`).',
     'Ratings shown in both consoles.'),
    ('OWN-10', 'High', 'Create the 13 in-app products with the `store.json` ids and regional prices.',
     'Screenshots of store sheet against in-game confirm in three currencies (also closes GLOBAL-007).'),
    ('OWN-11, OWN-12', 'High', 'Upload keystore, the four `ANDROID_KEYSTORE_*` secrets, Play App Signing; first '
     'signed AAB to internal testing.', 'Run log and a Play Console screenshot (closes GLOBAL-001 and GLOBAL-017 '
     'with the purchase checks).'),
    ('OWN-13', 'High', 'Apple signing secrets; the first run ever of the iPhone release workflow; archive validates.',
     'TestFlight build with no SDK warning.'),
    ('OWN-14', 'High', 'Google OAuth clients; reinstall and second-device recovery.', 'Test log with date, build and '
     'phones (closes GLOBAL-008).'),
    ('OWN-29', 'High', '`VITE_PUBLIC_URL`, App Links and Universal Links files.', 'A friend link opens the app on '
     'both platforms (risk R09).'),
    ('OWN-27', 'High', 'Store screenshots at every size from a store-configured build; feature graphic.',
     'Uploaded.'),
    ('OWN-32', 'High', 'Tag every store release `v<version>` and update `tools/release/last-release.json`.',
     'The tag exists; the previous-client contract runs.'),
    ('OWN-35', 'Low', 'Yearly: Play target API and Billing deadlines, Apple minimum SDK, key rotation, Apple '
     'membership.', 'Calendar entries exist.'),
]

D_HOSTING = [
    ('OWN-15', 'High', 'Staging and production servers (Postgres with point-in-time recovery, Redis, two API '
     'instances), GitHub environments, every secret. **Deploy the server before every game release.**',
     'Staging contract tests ran; production `/readyz` green.'),
    ('OWN-16', 'High', 'Load test on staging at 10 times the target; size instances and workers.',
     'Run recorded; pass criteria met.'),
    ('OWN-17', 'High', 'Sentry projects for game and server; IP storage off; alerts to the pager.',
     'A staging test crash shows TypeScript lines.'),
    ('OWN-18', 'High', 'Scrape `/metrics`, load the alert rules, pager route, uptime check, status page.',
     'A test alert reaches the pager.'),
    ('OWN-19, OWN-20', 'High', 'On-call rota; moderators for reports and deletions; support mailbox; refund, '
     'chargeback and ban policies; a staffed community channel.', 'Rota published; mailbox answers; known-issues '
     'post pinned.'),
    ('OWN-30', 'High', 'Backups to an owned bucket; one real restore.', 'Drill date and duration recorded.'),
    ('OWN-31', 'High', 'Rehearse a web rollback, a server rollback and a hotfix on staging.', 'Times recorded.'),
    ('OWN-34', 'High', 'Turn off the old Toadstool Kingdoms site on the same web origin.', 'Old URL answers 404.'),
    ('GLOBAL-015', 'High', 'Publish the privacy, support, deletion and community-rules pages and check their links '
     'in the submitted build.', 'Live URLs open from Settings in a store build.'),
]

E_DEVICES = [
    ('OWN-21, STB-11', 'High', 'Run the device matrix (`docs/store/DEVICE_MATRIX.md`) on a release build: a 2 GB '
     'Android Go phone, a common 3 to 4 GB Android, a 2019-class iPhone, current flagships. Cold start 50 times, '
     'memory over 30 minutes, battle frame rate, heat, battery, 12 hours in the background, renderer kill, the Canvas '
     'fallback.', 'Results table filled; quality thresholds set from the numbers (risk R03).'),
    ('OWN-22, ECO-05', 'High', 'Signed-build store tests on both stores: purchase, pending, cancel, repeat, restore, '
     'refund and reversal, Ask to Buy; prices in three or more storefronts; sign-in recovery; push and quiet hours; '
     'Android Back; update over the previous build; age signals.', 'Each line of `docs/store/TESTING.md` dated with '
     'build and phone (risk R08).'),
    ('SAV-16', 'Low', 'Save durability and network handoff under 500 ms latency and 5 to 20 % loss.',
     'Link-conditioner run recorded.'),
    ('SAV-15', 'Low', 'Reinstall, storage eviction and restore paths; whether to prompt for account linking.',
     'Device runs and the decision recorded.'),
    ('UX-11', 'Low', 'Control Center, notification shade and an incoming call during play.', 'Device run; code only '
     'if it fails.'),
    ('OWN-33', 'High', 'Long outages after first connection, against the offline promise (risks R01, R02).',
     'Outage test log.'),
    ('Sound', 'Medium', 'Nobody has listened to the sound and music on a phone speaker or headphones; music start on '
     'first tap is unchecked on a phone.', 'Listening notes on two phones.'),
    ('Access', 'Medium', 'Large text, screen reader, reduced motion and pinch-zoom on real devices (risk R10).',
     'Notes per platform.'),
]

F_PLAYERS = [
    ('OWN-24', 'High', 'Silent first-time playtest (`docs/store/PLAYTEST.md`): no stranger has played the game, and '
     'there is no Day-1 number.', 'Notes table filled.'),
    ('OWN-23', 'High', 'Closed testing: TestFlight external group; Play closed track with at least 12 testers for 14 '
     'days (required for production access on new personal accounts).', 'Play grants production access.'),
    ('OWN-25', 'High', 'Soft launch: markets, dates, targets and kill lines signed off; then run it and read '
     'tutorial completion, first raid, D1/D7/D30, payer conversion, crash-free sessions.',
     'Plan signed before any market opens; KPIs pass before spending more.'),
    ('Numbers', 'High', 'Every balance number rests on model players. Playtest what the passes changed: Scroll '
     'bonus, task targets, Trial growth, defense rewards, the casual Keep 4 dip, loot lost to raids.',
     'Playtest notes; gates retuned from players.'),
    ('GT-11, GT-14, GT-17', 'Low', 'Telemetry questions only players can answer: do live results sit inside the '
     'campaign bands; do ratings converge in a sparse launch population; does the per-pair loot cap hold.',
     'Staff report numbers from the opted-in sample.'),
    ('R06', 'High', 'Moderation at worldwide scale is unproven: word lists, staffing and response times per '
     'language.', 'Soft-launch report volumes handled inside the stated times.'),
]

G_ART = [
    ('Artist', 'High', 'Commission: four to six hero and warrior faces (the mentor, a playable hero, three rival '
     'leaders) for icon, splash, store and result screens; ground and environment painting; key poses for the ten '
     'warrior roles; a concept pass for the Keep, Dojo and Courtyard; a look for damaged buildings; a character-led '
     'icon with variants. Seasonal looks are two colours and a name today.', 'Art delivered and registered.'),
    ('Music', 'High', 'Two 60 to 90 second tracks (village, battle) plus stingers; today everything is synthesised.',
     'Tracks in the build inside the download budget.'),
    ('Writing', 'Medium', 'A story premise; two-line bios for the heroes and rival leaders; named rival clans; event '
     'names for a 12-month calendar.', 'Text in `src/gameplay/data`, extracted and translated.'),
    ('OWN-26', 'High', 'Native-speaker review of the 49 machine-translated languages (3,723 catalog entries), of the '
     'chat word lists and of the store listings. All 50 languages are complete but unreviewed.',
     'Reviews recorded in `docs/localization/`.'),
    ('Culture', 'Medium', 'A native Japanese speaker\'s review of names, crests, buildings and the mentor.',
     'Review recorded; changes applied.'),
    ('Type', 'Medium', 'Typography review for Japanese, Chinese, Korean, Arabic, Thai and Hindi; right-to-left '
     'screens on a phone.', 'Screens signed off per script.'),
    ('Word lists', 'High', 'Per-language profanity, slur and grooming/contact blocklists with native speakers.',
     'Lists recorded in each `WORD_LISTS.md`.'),
]

H_MARKETING = [
    ('Landing', 'Medium', 'A landing page (features, screenshots, store badges, privacy link, play in browser).',
     'Live on the domain.'),
    ('Store copy', 'High', 'Per launch language: title, subtitle, descriptions, keywords (decide on words that name '
     'things the game lacks, such as "samurai" and "castle"), six to eight captioned screenshots, a 15 to 30 second '
     'preview video.', 'Listings complete in both consoles.'),
    ('Pre-launch', 'Medium', 'Play pre-registration with a non-random reward and Apple pre-order, three to six weeks '
     'ahead.', 'Pages live.'),
    ('Community', 'Medium', 'Discord, a subreddit, one short-video channel, staffed and linked from the support '
     'page.', 'Links live.'),
    ('Budget', 'High', 'Soft-launch acquisition budget and creative (the state-of-the-game report suggests roughly '
     '15 to 40 thousand dollars plus 5 to 10 thousand for creative; vendor benchmarks, unverified).',
     'Budget and written pause-and-fix thresholds agreed.'),
    ('Reviews', 'Low', 'Answer store reviews within 48 hours; an in-app review prompt only after a win.',
     'Process and owner named.'),
]

RISKS = [
    ('R01', 'Moving a village online reduces what works offline', 'Offline promise defined (OWN-33); long-outage '
     'test'),
    ('R02', 'A long outage can turn a finished raid into practice with no loot', 'Outage test; clear message; the '
     '72-hour promise stated'),
    ('R03', 'Rendering cost on cheap phones', 'Device matrix numbers'),
    ('R04', 'Alliance chat polls every 4 seconds', 'Measured data use and server cost; adaptive polling if needed'),
    ('R05', 'English-centred text and names', 'Largely addressed in code (50 languages, Unicode names); native '
     'review open'),
    ('R06', 'Worldwide moderation unproven', 'Word lists, moderators, response times'),
    ('R07', 'Child protections', 'Under-13 decision and lawyer review per market (also GLOBAL-006)'),
    ('R08', 'Native store behaviour unverified', 'Signed-build tests on both stores'),
    ('R09', 'Friend links into the apps', '`VITE_PUBLIC_URL`, App Links, Universal Links (OWN-29)'),
    ('R10', 'Accessibility limits reach', 'Device checks; keyboard play (A11Y-2); the statement decision'),
]

ORDER = [
    '**Make `main` green and protect it.** Fix NEW-1, add the ruleset (INT-10), settle the dependency pull requests.',
    '**Record the decisions in Part C.** Thirteen numbered decisions and a handful of legal and product ones block '
    'about ten code items and the blocker SEC-01. Most need a sentence, not research.',
    '**Fix the things that can never change later:** publisher, name search, bundle id, domain (OWN-01 to 03, 06).',
    '**Finish the code that changes what players experience:** server-side simulated raids (P2-12), the moderation '
    'remainders (API-1, 3, 6), the balance gates, and all combat changes together under one rules bump.',
    '**Stand up staging and production** (OWN-15 to 18, 30, 31). Deploy the server before the game, always.',
    '**Store accounts, products, signing** (OWN-07 to 14), the first signed Android bundle and TestFlight build, the '
    'first release tag.',
    '**Phones:** the device matrix and the signed-build store tests (Part E).',
    '**Legal:** lawyer review, live legal pages, age ratings, data forms (OWN-04, 05, 08, 09).',
    '**Art, music, native-language review, store assets** (Part G, H). These decide whether the game can compete, '
    'and none of them is code.',
    '**Players:** silent playtest, closed testing, soft launch with kill lines, then the wider release (Part F).',
]


def build(path, tests_line):
    parts = [('A', 'Code still to build', [A_PIPELINE, A_ONLINE, A_BALANCE, A_CONTENT, A_SCREENS]),
             ('B', 'Code written, evidence missing', [B_EVIDENCE]),
             ('C', 'Owner decisions', [C_DECISIONS]),
             ('D', 'Owner tasks: repository, identity, legal, stores, hosting', [D_REPO, D_IDENTITY, D_STORES,
                                                                              D_HOSTING]),
             ('E', 'Phones and signed builds', [E_DEVICES]),
             ('F', 'Real players', [F_PLAYERS]),
             ('G', 'Art, music, writing, language review', [G_ART]),
             ('H', 'Marketing and launch', [H_MARKETING])]
    who = {'A': 'AI coding sessions', 'B': 'Owner, a phone, or a staging server', 'C': 'Owner',
           'D': 'Owner (accounts, contracts, money)', 'E': 'Owner with phones', 'F': 'Owner with testers',
           'G': 'Hired artist, composer, reviewers', 'H': 'Owner'}
    total = sum(len(g) for _, _, groups in parts for g in groups)

    s = [Paragraph(TITLE, h1), Paragraph('Completion checklist · ' + SNAPSHOT, small), Spacer(1, 5)]
    s.append(Paragraph(inline(
        'The game is largely **built**: 50 warriors, 3 heroes, 29 live buildings, 15 Keep levels, a server that '
        're-simulates every battle, 13 store products and 50 complete languages. It is not **finished**, and most of '
        'what is missing is not code. The ledgers record no signed build uploaded to a store, no measurement on a '
        'real phone, no playtest by a stranger, no production server, and no review by a lawyer or a native '
        'speaker. This list has **%d lines**; fewer than a third can be closed by writing code.' % total), body))
    s.append(plain([[p, name, str(sum(len(g) for g in groups)), who[p]] for p, name, groups in parts],
                   ('Part', 'What', 'Lines', 'Who can close it'), (12, 82, 14, 70)))
    s.append(Spacer(1, 6))
    s.append(Paragraph(inline(
        '**Where the numbers come from.** `docs/OPEN.md` (generated from the ledgers) counts 80 open findings: 44 '
        'code, 4 code that needs a battle-rules bump, 28 owner, 4 device. Several of its rows are bundles (OWN-01 to '
        '35 is one row), and it does not read the older ledgers, so this list is longer. Lines marked NEW were found '
        'while writing it and are in no ledger.'), body))
    s.append(Paragraph(inline('**State of the code today.** ' + tests_line), body))

    s += head('The order to do it in', h2)
    for i, line in enumerate(ORDER, 1):
        s.append(Paragraph(inline(line), bullet, bulletText='%d.' % i))

    s += head('Part A. Code still to build', h2)
    s.append(Paragraph(inline(
        'Work an AI session can start now, one session per compartment (`AGENTS.md`). Severity is the ledger\'s.'),
        body))
    for title, rows in (('A1. Pipeline and ledgers (integration)', A_PIPELINE),
                        ('A2. Online play and the server (backend)', A_ONLINE),
                        ('A3. Balance and design (game theory)', A_BALANCE),
                        ('A4. Content', A_CONTENT),
                        ('A5. Screens, accessibility, art asks', A_SCREENS)):
        s += [CondPageBreak(52 * mm)] if rows is A_BALANCE else []
        s += head(title, h3)
        if rows is A_BALANCE:
            s.append(Paragraph(inline(
                'Combat changes share one `SIM_RULES` bump: run `npm run rules:snapshot` before it, deploy the '
                'server before the game, then `npm run test:slow`, `balance:armies` and `balance:campaign`. Every '
                'figure here comes from model players, not people.'), note))
        s.append(checklist(rows))

    s += head('Part B. Code written, evidence missing', h2)
    s.append(Paragraph(inline(
        'These rows stay open in the ledger although their code is merged and tested. Each needs one observation '
        'that a container cannot make.'), body))
    s.append(checklist(B_EVIDENCE, heads=('ID', 'What the code already does', 'Evidence that closes it'),
                       widths=(26, 62, 84.6)))

    s += head('Part C. Owner decisions', h2)
    s.append(Paragraph(inline('None of D1 to D8 is recorded in `docs/DECISIONS.md`. The code runs on the default '
                              'in the last column until each is.'), body))
    out = [['', *[Paragraph(h, cellh) for h in ('#', 'Decision', 'Blocks', 'Default today')]]]
    out += [[Box(), Paragraph(inline(a), cellh), Paragraph(inline(b), cell), Paragraph(inline(c), cell),
             Paragraph(inline(d), cell)] for a, b, c, d in C_DECISIONS]
    s.append(grid(out, [5.4 * mm, 20 * mm, 94 * mm, 32 * mm, 26.6 * mm]))

    s += head('Part D. Owner tasks', h2)
    s.append(Paragraph(inline(
        'No code can do these: each needs a person, an account, a contract or money. Full wording and the code side '
        'already prepared: `docs/store/OWNER_CHECKLIST.md` section 6. None of OWN-01 to OWN-35 is done.'), body))
    for title, rows in (('D1. Repository', D_REPO), ('D2. Identity and legal', D_IDENTITY),
                        ('D3. Store accounts, products, signing', D_STORES),
                        ('D4. Hosting, operations, staff', D_HOSTING)):
        s += head(title, h3)
        s.append(checklist(rows, heads=('ID', 'What to do', 'Done when')))

    s += head('Part E. Phones and signed builds', h2)
    s.append(Paragraph(inline('Everything measured so far ran in Chromium emulation. Emulation is not a phone.'), body))
    s.append(checklist(E_DEVICES, heads=('ID', 'What to run', 'Done when')))

    s += head('Part F. Real players', h2)
    s.append(checklist(F_PLAYERS, heads=('ID', 'What to do', 'Done when')))

    s += head('Part G. Art, music, writing, language review', h2)
    s.append(Paragraph(inline('All art is procedural and all sound is synthesised. That is enough to play, and thin '
                              'for a store page next to hand-painted competitors.'), body))
    s.append(checklist(G_ART, heads=('Item', 'What to do', 'Done when')))

    s += head('Part H. Marketing and launch', h2)
    s.append(checklist(H_MARKETING, heads=('Item', 'What to do', 'Done when')))

    s += head('Standing risks', h2)
    s.append(Paragraph(inline('R01 to R10 of `docs/store/WORLDWIDE_AUDIT.md` stay open until their evidence exists. '
                              'They are closed by lines above, not by separate work.'), body))
    s.append(plain(RISKS, ('Risk', 'What it is', 'Closed by'), (14, 80, 84)))

    s += head('How this list was built, and its limits', h2)
    for line in (
        'Sources: `docs/OPEN.md` and its three ledgers, `docs/audit/understand-2026-11-16/PROGRESS.md`, '
        '`docs/store/OWNER_CHECKLIST.md`, `docs/store/WORLDWIDE_AUDIT.md`, `docs/audit/STATE_OF_THE_GAME.md` section '
        '6, the three `REQUESTS.md` files, `docs/STATUS.md`, `src/gameplay/data/planned.json`, and GitHub (checks on '
        '`main`, open pull requests, branches, tags) on 2026-12-28.',
        'Spot-checked against the code: `botRaids: !serverUrl` (P2-12), the planned and catalog-only buildings, the '
        'failing Server release job and its log. The other rows repeat what their ledger says and were not '
        're-measured.',
        'Pacing and kit figures from the 2026-11-18 ledger predate battle rules 12 and must be re-measured before '
        'anyone tunes against them.',
        'Not looked at: Postgres and Redis tests locally, any phone, any store console, any deployed server. Time and '
        'cost are not estimated; the owner tasks depend on store review and legal turnaround.',
        'A row is closed in its ledger with the fixing commit, the test and its limits, then `npm run status` '
        'regenerates `docs/OPEN.md`. This document is a snapshot and does not replace the ledgers.',
    ):
        s.append(Paragraph(inline(line), bullet, bulletText='•'))

    Doc(path).build(s)
    return total


if __name__ == '__main__':
    target = sys.argv[1]
    tests = sys.argv[2] if len(sys.argv) > 2 else TESTS
    print(build(target, tests), 'lines')
