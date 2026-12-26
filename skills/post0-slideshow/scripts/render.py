#!/usr/bin/env python3
"""Turn slides.json into ready-to-post slide images.

Usage: python3 render.py slides.json out/

Writes out/tall/ (1080x1920, TikTok), out/feed/ (1080x1350, Instagram and
other feeds) and out/preview.jpg, one picture with every slide on it.
Needs Python 3.9+ and Pillow 10+. See SKILL.md for the slides.json format.
"""
import json
import re
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont, ImageOps

FONT = Path(__file__).resolve().parent.parent / "assets" / "Inter.ttf"
WIDTH = 1080

# left, top, right, bottom space that the text stays out of. TikTok covers the
# top, the right side and the bottom of a photo post with its own buttons.
SIZES = {
    "tall": (1920, (90, 300, 180, 460)),
    "feed": (1350, (90, 110, 90, 120)),
}

THEMES = {
    "notes": {"bg": "#ffffff", "text": "#1c1c1e", "soft": "#6b6b70", "accent": "#a86400"},
    "dark": {"bg": "#111113", "text": "#fafafa", "soft": "#a8a8ae", "accent": "#ffd60a"},
    "paper": {"bg": "#f6f0e4", "text": "#2a2521", "soft": "#6f655b", "accent": "#b23a1e"},
}
MAX_TITLE = {"hook": 118, "stat": 92}


class SlideError(Exception):
    pass


def font(path, size, weight):
    face = ImageFont.truetype(str(path), size)
    try:
        axes = face.get_variation_axes()
    except OSError:
        return face  # not a variable font
    values = []
    for axis in axes:
        name = axis["name"]
        name = name.decode() if isinstance(name, bytes) else name
        wanted = weight if "eight" in name else size if "ptical" in name else axis["default"]
        values.append(min(max(wanted, axis["minimum"]), axis["maximum"]))
    face.set_variation_by_axes(values)
    return face


def wrap(text, face, width):
    lines = []
    for paragraph in str(text).split("\n"):
        line = ""
        for word in paragraph.split():
            attempt = f"{line} {word}".strip()
            if face.getlength(attempt) <= width:
                line = attempt
                continue
            if line:
                lines.append(line)
            # A word wider than the slide, or a language without spaces
            while face.getlength(word) > width:
                cut = len(word)
                while cut > 1 and face.getlength(word[:cut]) > width:
                    cut -= 1
                lines.append(word[:cut])
                word = word[cut:]
            line = word
        lines.append(line)
    return lines


def balance(text, face, width):
    """Wrap text so its last line is not one lonely word."""
    lines = wrap(text, face, width)
    narrow = width
    while len(lines) > 1 and narrow > width * 0.6:
        narrow -= 20
        if any(face.getlength(word) > narrow for word in str(text).split()):
            break
        tighter = wrap(text, face, narrow)
        if len(tighter) > len(lines):
            break
        lines = tighter
    return lines


def blocks_for(slide, scale, width, font_path):
    """Lay the slide out at this scale: a list of (kind, lines, face, step, gap, extra)."""
    kind = slide.get("type", "text")
    out = []

    def add(name, text, size, weight, leading, gap, indent=0, marker=None):
        size = max(1, round(size * scale))
        face = font(font_path, size, weight)
        text = str(text).replace("*", "") if name != "title" else str(text)
        out.append((name, balance(text, face, width - indent), face, round(size * leading),
                    round(gap * scale), indent, marker))

    if slide.get("number"):
        add("accent", slide["number"], 230, 850, 1.12, 24)
    if slide.get("title"):
        add("title", slide["title"], MAX_TITLE.get(kind, 84), 800, 1.14, 44)
    if slide.get("body"):
        add("text", slide["body"], 54, 480, 1.4, 40)
    for index, item in enumerate(slide.get("items", []), 1):
        marker = f"{index}." if slide.get("numbered") else "•"
        add("text", item, 54, 520, 1.34, 30, indent=round(80 * scale), marker=marker)
    if slide.get("note"):
        add("soft", slide["note"], 42, 480, 1.4, 0)
    return out


def text_height(blocks):
    total = sum(len(b[1]) * b[3] + b[4] for b in blocks)
    return total - blocks[-1][4]


def word_splits(slide, blocks):
    """True if a word had to be cut to fit, which only looks right in languages without spaces."""
    words = [word for block in blocks for line in block[1] for word in line.split()]
    source = " ".join(str(slide.get(key, "")) for key in ("number", "title", "body", "note"))
    source = (source + " " + " ".join(map(str, slide.get("items", [])))).replace("*", "").split()
    return len(words) > len(source)


def fit(slide, number, width, height, font_path):
    """Use the largest text that fills the slide without going past the safe area."""
    scale = 1.4
    while scale >= 0.74:
        blocks = blocks_for(slide, scale, width, font_path)
        whole = scale < 1 or not word_splits(slide, blocks)
        if whole and text_height(blocks) <= height * (0.8 if scale > 1 else 1):
            return blocks
        scale -= 0.03
    raise SlideError(f"Slide {number} has too much text to read on a phone. Shorten it or split it in two.")


def background(slide, theme, size, base):
    if not slide.get("image"):
        return Image.new("RGB", size, theme["bg"]), theme
    path = base / slide["image"]
    if not path.is_file():
        raise SlideError(f"Image not found: {path}")
    photo = ImageOps.exif_transpose(Image.open(path)).convert("RGB")
    photo = ImageOps.fit(photo, size, Image.Resampling.LANCZOS)
    # Darken the photo so white text stays readable on any picture
    shade = Image.new("RGB", size, "#000000")
    return Image.blend(photo, shade, 0.55), {**THEMES["dark"], "accent": theme["accent_on_photo"]}


def render(slide, number, count, deck, layout, theme, font_path, base):
    height, (left, top, right, bottom) = SIZES[layout]
    canvas, colors = background(slide, theme, (WIDTH, height), base)
    draw = ImageDraw.Draw(canvas)
    small = font(font_path, 36, 600)
    header = 90
    draw.text((left, top), deck.get("handle", ""), font=small, fill=colors["soft"])
    page = f"{number}/{count}"
    draw.text((WIDTH - right - small.getlength(page), top), page, font=small, fill=colors["soft"])

    room = height - top - header - bottom
    blocks = fit(slide, number, WIDTH - left - right, room, font_path)
    y = top + header + (room - text_height(blocks)) // 2
    for name, lines, face, step, gap, indent, marker in blocks:
        starred = False
        if marker:
            draw.text((left, y), marker, font=face, fill=colors["accent"])
        color = colors["text"] if name == "title" else colors[name]
        for line in lines:
            x = left + indent
            # *Words between stars* in a title use the accent color
            for part in re.split(r"(\*)", line) if name == "title" else [line]:
                if part == "*":
                    starred = not starred
                    continue
                draw.text((x, y), part, font=face, fill=colors["accent"] if starred else color)
                x += face.getlength(part)
            y += step
        y += gap
    return canvas


def check_text(deck, font_path):
    """Stop on characters the font cannot draw, which would come out as empty boxes."""
    face = font(font_path, 40, 500)
    missing = face.getmask("\U0010ffff").getbbox(), bytes(face.getmask("\U0010ffff"))
    parts = [deck.get("handle", "")]
    for slide in deck["slides"]:
        parts += [str(slide.get(key, "")) for key in ("number", "title", "body", "note")]
        parts += [str(item) for item in slide.get("items", [])]
    bad = sorted({c for c in "".join(parts) if not c.isspace()
                  and (face.getmask(c).getbbox(), bytes(face.getmask(c))) == missing})
    if bad:
        raise SlideError(f"The font cannot draw: {' '.join(bad)}. Remove emoji, or set \"font\" in "
                         "slides.json to a .ttf or .otf file that supports this language.")


def main():
    if len(sys.argv) != 3:
        raise SlideError("Usage: python3 render.py slides.json out/")
    source, out = Path(sys.argv[1]), Path(sys.argv[2])
    deck = json.loads(source.read_text(encoding="utf-8"))
    slides = deck.get("slides", [])
    if not 2 <= len(slides) <= 10:
        raise SlideError("Use 2 to 10 slides. Instagram takes at most 10.")
    for number, slide in enumerate(slides, 1):
        if not any(slide.get(key) for key in ("number", "title", "body", "items", "note")):
            raise SlideError(f"Slide {number} has no text.")
    name = deck.get("theme", "notes")
    if name not in THEMES:
        raise SlideError(f"Unknown theme \"{name}\". Use one of: {', '.join(THEMES)}.")
    theme = {**THEMES[name], "accent_on_photo": deck.get("accent", THEMES["dark"]["accent"])}
    if deck.get("accent"):
        theme["accent"] = deck["accent"]
    font_path = source.parent / deck["font"] if deck.get("font") else FONT
    check_text(deck, font_path)

    tall = []
    for layout in SIZES:
        folder = out / layout
        folder.mkdir(parents=True, exist_ok=True)
        for old in folder.glob("slide-*.jpg"):
            old.unlink()
        for number, slide in enumerate(slides, 1):
            image = render(slide, number, len(slides), deck, layout, theme, font_path, source.parent)
            image.save(folder / f"slide-{number:02}.jpg", quality=92)
            if layout == "tall":
                tall.append(image)

    columns = min(len(tall), 5)
    rows = -(-len(tall) // columns)
    preview = Image.new("RGB", (columns * 380 + 20, rows * 660 + 20), "#8a8a8f")
    for index, image in enumerate(tall):
        spot = (20 + index % columns * 380, 20 + index // columns * 660)
        preview.paste(image.resize((360, 640), Image.Resampling.LANCZOS), spot)
    preview.save(out / "preview.jpg", quality=90)
    print(f"{len(slides)} slides saved in {out}/tall and {out}/feed. Check {out}/preview.jpg.")


if __name__ == "__main__":
    try:
        main()
    except (SlideError, json.JSONDecodeError, OSError) as error:
        sys.exit(f"Error: {error}")
