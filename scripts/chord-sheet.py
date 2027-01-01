"""Local A4 chord sheet from supplied chord-over-lyric text; no music inference.

Requires reportlab. Run --help for standalone use. Unsupported chord spellings and
ambiguous column anchors fail rather than silently changing the supplied harmony.
"""
import argparse
import io
import re
from pathlib import Path

from reportlab.lib.pagesizes import A4
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas

CHORD = re.compile(r"([A-G])([#b]?)(maj7|m7|m|7|dim7|aug|sus2|sus4)?$")
ROOTS = dict(C=0, D=2, E=4, F=5, G=7, A=9, B=11)
SHAPES = {"": [0, 2, 2, 1, 0, 0], "m": [0, 2, 2, 0, 0, 0],
          "7": [0, 2, 0, 1, 0, 0], "m7": [0, 2, 0, 0, 0, 0],
          "maj7": [0, 2, 1, 1, 0, 0], "aug": [0, 3, 2, 1, 1, 0],
          "sus2": [0, 2, 4, 4, 0, 0], "sus4": [0, 2, 2, 2, 0, 0]}


def chord_shape(symbol):
    match = CHORD.fullmatch(symbol)
    if not match:
        raise ValueError(f"Unsupported chord {symbol!r}; provide a reviewed diagram first")
    root, accidental, quality = match.groups()
    pitch = (ROOTS[root] + {"": 0, "#": 1, "b": -1}[accidental]) % 12
    if quality == "dim7":
        fret = (pitch - 9) % 12
        return [None, fret, fret + 1, fret + 2, fret + 1, fret + 2]
    fret = (pitch - 4) % 12
    return [n + fret for n in SHAPES[quality or ""]]


def stradella(symbol):
    match = CHORD.fullmatch(symbol)
    if not match:
        raise ValueError(f"Unsupported chord {symbol!r}")
    root, accidental, quality = match.groups()
    button = {None: "M", "m": "m", "7": "7", "dim7": "dim"}.get(quality)
    return f"{root}{accidental} bass + {button}" if button else "No single standard chord button"


def parse_text(text):
    """Return word cells (chords, lyric), retaining the source word anchors."""
    rows = text.expandtabs(4).splitlines()
    result, used = [], []
    i = 0
    while i < len(rows):
        row = rows[i]
        if not row.strip():
            result.append([])
            i += 1
            continue
        tokens = list(re.finditer(r"\S+", row))
        # A row beginning with a chord and containing only chord-like tokens is harmony.
        chord_row = all(re.fullmatch(r"[A-G][#b]?(?:[a-zA-Z0-9+()/]*)", t[0]) for t in tokens)
        if chord_row:
            if i + 1 >= len(rows) or not rows[i + 1].strip():
                raise ValueError("A chord row must be followed by its lyric row")
            lyrics = rows[i + 1]
            anchors = {t.start(): t[0] for t in tokens}
            words = list(re.finditer(r"\S+", lyrics))
            starts = {w.start() for w in words}
            if not set(anchors).issubset(starts):
                raise ValueError("Chord columns must start at lyric word boundaries; review the input spacing")
            for symbol in anchors.values():
                chord_shape(symbol)
                if symbol not in used:
                    used.append(symbol)
            result.append([(anchors.get(w.start(), ""), w[0]) for w in words])
            i += 2
        else:
            result.append([("", w[0]) for w in tokens])
            i += 1
    if not used:
        raise ValueError("No supplied chords found")
    return result, used


def render(text, title, font_path):
    rows, symbols = parse_text(text)
    font = TTFont("Sheet", str(font_path))
    # Do not emit invisible Georgian or accidentals with an unsuitable font.
    required = set(text + title + "Music: Zura Alexandria · zuraalexandria.com")
    missing = [c for c in required if not c.isspace() and ord(c) not in font.face.charToGlyph]
    if missing:
        raise ValueError(f"Font lacks characters: {''.join(sorted(missing))}")
    pdfmetrics.registerFont(font)
    output = io.BytesIO()
    c = canvas.Canvas(output, pagesize=A4)
    c.setTitle(title)
    c.setAuthor("Zura Alexandria")
    width, height = A4
    margin, bottom = 42, 52
    available = width - 2 * margin
    page = 0
    y = 0

    def measure(value, size):
        return pdfmetrics.stringWidth(value, "Sheet", size)

    def new_page():
        nonlocal page, y
        if page:
            c.showPage()
        page += 1
        c.setFont("Sheet", 8)
        c.drawString(margin, 27, "Music: Zura Alexandria · zuraalexandria.com")
        c.drawRightString(width - margin, 27, str(page))
        size = min(19, available / max(1, measure(title, 1)))
        if size < 10:
            raise ValueError("Title is too long; supply a shorter title")
        c.setFont("Sheet", size)
        c.drawString(margin, height - 49, title)
        y = height - 80

    def room(space):
        if y - space < bottom:
            new_page()

    new_page()
    c.setFont("Sheet", 9)
    c.drawString(margin, y, "Guitar: strings E A D G B e. Dots = frets; o = open; x = mute.")
    y -= 18
    c.drawString(margin, y, "Accordion: Stradella bass + chord row. Review before publication.")
    y -= 27
    for start in range(0, len(symbols), 5):
        room(142)
        for index, symbol in enumerate(symbols[start:start + 5]):
            x = margin + index * (available / 5)
            frets = chord_shape(symbol)
            first = max(1, min(f for f in frets if f is not None and f > 0))
            c.setFont("Sheet", 12)
            c.drawString(x, y, symbol)
            top = y - 25
            for string in range(6):
                c.line(x + 14 + string * 11, top, x + 14 + string * 11, top - 60)
            for fret in range(6):
                c.line(x + 14, top - fret * 12, x + 69, top - fret * 12)
            c.setFont("Sheet", 8)
            c.drawString(x, top - 9, str(first))
            for string, fret in enumerate(frets):
                sx = x + 14 + string * 11
                if fret is None or fret == 0:
                    c.drawCentredString(sx, top + 4, "x" if fret is None else "o")
                else:
                    c.circle(sx, top - (fret - first + .5) * 12, 3, fill=1, stroke=0)
            c.setFont("Sheet", 7)
            label = stradella(symbol)
            # The nonstandard-button explanation uses two readable lines.
            if label.startswith("No single"):
                c.drawString(x, top - 77, "No single standard")
                c.drawString(x, top - 87, "chord button")
            else:
                c.drawString(x, top - 77, label)
        y -= 140
    y -= 4
    for row in rows:
        if not row:
            room(12)
            y -= 12
            continue
        x = margin
        room(39)
        for chord, word in row:
            cell = max(measure(word, 11), measure(chord, 10)) + 9
            if cell > available:
                raise ValueError(f"Word too wide for A4: {word}")
            if x + cell > width - margin:
                y -= 38
                room(39)
                x = margin
            c.setFont("Sheet", 10)
            c.drawString(x, y, chord)
            c.setFont("Sheet", 11)
            c.drawString(x, y - 16, word)
            x += cell
        y -= 38
    c.save()
    return output.getvalue()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--title", required=True)
    parser.add_argument("--font", default="C:/Windows/Fonts/sylfaen.ttf", type=Path)
    args = parser.parse_args()
    data = render(args.input.read_text(encoding="utf-8-sig"), args.title, args.font)
    # Exclusive creation preserves corrected and previously reviewed PDFs.
    with args.output.open("xb") as target:
        target.write(data)


if __name__ == "__main__":
    main()
