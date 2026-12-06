"""Render the release audit's Markdown source to a text PDF (no images, real selectable text, outline entries).

    python3 docs/audit/release-2026-12-06/make_pdf.py docs/prompts/RELEASE_AUDIT_2026-12-06.md \
        docs/audit/release-2026-12-06/RELEASE_AUDIT_2026-12-06.pdf

Needs reportlab and DejaVu Sans. Supports the subset the source uses: # headings, paragraphs, - and 1. lists,
pipe tables, fenced code, **bold** and `code`.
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
from reportlab.platypus import BaseDocTemplate, Frame, PageTemplate, Paragraph, Preformatted, Spacer, Table, TableStyle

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

body = ParagraphStyle('body', fontName='DV', fontSize=8.8, leading=12.2, textColor=INK, spaceAfter=4)
bullet = ParagraphStyle('bullet', parent=body, leftIndent=12, bulletIndent=2, spaceAfter=2)
cell = ParagraphStyle('cell', parent=body, fontSize=7.6, leading=9.8, spaceAfter=0)
cellh = ParagraphStyle('cellh', parent=cell, fontName='DVB')
code = ParagraphStyle('code', fontName='DVM', fontSize=7.4, leading=9.6, textColor=INK, leftIndent=6, spaceAfter=5)
H = {
    1: ParagraphStyle('h1', fontName='DVB', fontSize=19, leading=24, textColor=INK, spaceAfter=6),
    2: ParagraphStyle('h2', fontName='DVB', fontSize=13.5, leading=17, textColor=ACCENT, spaceBefore=12, spaceAfter=4),
    3: ParagraphStyle('h3', fontName='DVB', fontSize=10.4, leading=13.5, textColor=INK, spaceBefore=9, spaceAfter=3),
    4: ParagraphStyle('h4', fontName='DVB', fontSize=9.2, leading=12, textColor=MUTED, spaceBefore=6, spaceAfter=2),
}


def inline(text):
    out = escape(text)
    out = re.sub(r'`([^`]+)`', lambda m: '<font name="DVM" size="-0.6">' + m.group(1) + '</font>', out)
    out = re.sub(r'\*\*([^*]+)\*\*', r'<b>\1</b>', out)
    return out


class Doc(BaseDocTemplate):
    def __init__(self, path, title):
        super().__init__(path, pagesize=A4, leftMargin=16 * mm, rightMargin=16 * mm, topMargin=15 * mm,
                         bottomMargin=16 * mm, title=title, author='Release audit session', subject='Release audit')
        frame = Frame(self.leftMargin, self.bottomMargin, self.width, self.height, id='f', leftPadding=0,
                      rightPadding=0, topPadding=0, bottomPadding=0)
        self.footer = title
        self.addPageTemplates(PageTemplate(id='p', frames=[frame], onPage=self.decorate))
        self.hseq = 0

    def decorate(self, canvas, _doc):
        canvas.saveState()
        canvas.setFont('DV', 7)
        canvas.setFillColor(MUTED)
        canvas.drawString(self.leftMargin, 9 * mm, self.footer)
        canvas.drawRightString(A4[0] - self.rightMargin, 9 * mm, 'Page %d' % canvas.getPageNumber())
        canvas.restoreState()

    def afterFlowable(self, flowable):
        level = getattr(flowable, 'outline', None)
        if level is None:
            return
        self.hseq += 1
        key = 'h%d' % self.hseq
        self.canv.bookmarkPage(key)
        self.canv.addOutlineEntry(flowable.getPlainText(), key, level=level - 1, closed=level >= 2)


def table(rows, width):
    cols = len(rows[0])
    rows = [r + [''] * (cols - len(r)) for r in rows]
    longest = [max(len(r[c]) for r in rows) for c in range(cols)]
    words = [max(max((len(w) for w in re.split(r'[\s/]', r[c])), default=1) for r in rows) for c in range(cols)]
    weight = [min(max(longest[c], 6), 70) for c in range(cols)]
    total = float(sum(weight))
    widths = [max(width * w / total, min(words[c], 16) * 4.3 + 8) for c, w in enumerate(weight)]
    scale = width / sum(widths)
    widths = [w * scale for w in widths]
    data = [[Paragraph(inline(c), cellh if i == 0 else cell) for c in r] for i, r in enumerate(rows)]
    t = Table(data, colWidths=widths, repeatRows=1, splitByRow=1)
    t.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), HEAD),
        ('GRID', (0, 0), (-1, -1), 0.4, RULE),
        ('VALIGN', (0, 0), (-1, -1), 'TOP'),
        ('LEFTPADDING', (0, 0), (-1, -1), 3), ('RIGHTPADDING', (0, 0), (-1, -1), 3),
        ('TOPPADDING', (0, 0), (-1, -1), 2), ('BOTTOMPADDING', (0, 0), (-1, -1), 2.5),
    ]))
    return t


def build(src, dst):
    lines = open(src, encoding='utf-8').read().split('\n')
    title = next((l[2:].strip() for l in lines if l.startswith('# ')), 'Audit')
    doc = Doc(dst, title)
    story = []
    i = 0
    para = []

    def flush():
        if para:
            story.append(Paragraph(inline(' '.join(para)), body))
            para.clear()

    while i < len(lines):
        line = lines[i]
        if line.startswith('```'):
            flush()
            i += 1
            block = []
            while i < len(lines) and not lines[i].startswith('```'):
                block.append(lines[i])
                i += 1
            story.append(Preformatted('\n'.join(block), code))
        elif re.match(r'^#{1,4} ', line):
            flush()
            level = len(line.split(' ')[0])
            p = Paragraph(inline(line[level + 1:].strip()), H[level])
            p.outline = level
            p.keepWithNext = True
            story.append(p)
        elif line.startswith('|'):
            flush()
            rows = []
            while i < len(lines) and lines[i].startswith('|'):
                cells = [c.strip() for c in lines[i].strip().strip('|').split('|')]
                if not all(re.fullmatch(r':?-{2,}:?', c) for c in cells):
                    rows.append(cells)
                i += 1
            story.append(table(rows, doc.width))
            story.append(Spacer(1, 5))
            continue
        elif re.match(r'^(\s*)(- |\d+\. )', line):
            flush()
            m = re.match(r'^(\s*)(- |\d+\. )(.*)$', line)
            text = m.group(3)
            while i + 1 < len(lines) and lines[i + 1].startswith('  ') and not re.match(r'^\s*(- |\d+\. )', lines[i + 1]):
                i += 1
                text += ' ' + lines[i].strip()
            mark = '•' if m.group(2) == '- ' else m.group(2).strip()
            style = bullet if not m.group(1) else ParagraphStyle('b2', parent=bullet, leftIndent=24, bulletIndent=14)
            story.append(Paragraph(inline(text), style, bulletText=mark))
        elif not line.strip():
            flush()
        else:
            para.append(line.strip())
        i += 1
    flush()
    doc.build(story)


if __name__ == '__main__':
    build(sys.argv[1], sys.argv[2])
