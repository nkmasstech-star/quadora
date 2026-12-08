#!/usr/bin/env python3
"""Win-proof picture for push notifications (1024x512, Android big-picture size).
Usage: python3 tools/win_image.py in.json out.png
in.json = {"when": "Yesterday · Sun, 29 Nov", "wins": [{"game": "magnum", "number": "8805", "result": "8058", "prize": "Consolation"}, ...]}
1 win -> one big card; 2+ wins -> 2x2 cards (first 4), "+N more wins in the app" when more.
Every win is shown, also the same number in more than one prize."""
import json, os, sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONTS = os.path.join(ROOT, 'tools', 'fonts')
IMG = os.path.join(ROOT, 'public', 'img')
W, H = 1024, 512
S = 2  # draw at 2x, then shrink for smooth edges
NAME = {'magnum': 'Magnum 4D', 'toto': 'Sports Toto', 'damacai': 'Da Ma Cai', 'singapore': 'Singapore 4D', 'gdlotto': 'GD Lotto'}
PRIZE = {'1st': ('#F2B636', '#2B1D00'), '2nd': ('#D9DEE8', '#283043'), '3rd': ('#E9C3A0', '#4A2A10'),
         'Special': ('#E4ECFF', '#2457C5'), 'Consolation': ('#E5F6EA', '#17803D')}
GOLD, NAVY, INK, MUTED = '#F2B636', '#151B2C', '#151B2C', '#5A6580'


def font(weight, size):
    return ImageFont.truetype(os.path.join(FONTS, f'Inter-{weight}.otf'), size * S)


def prize_label(p):
    return p if p in ('Special', 'Consolation') else p + ' Prize'


def rounded_img(path, size, radius):
    im = Image.open(path).convert('RGBA').resize((size, size), Image.LANCZOS)
    mask = Image.new('L', (size, size), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, size - 1, size - 1), radius, fill=255)
    im.putalpha(mask)
    return im


def card(base, box, radius):
    x0, y0, x1, y1 = box
    sh = Image.new('RGBA', base.size, (0, 0, 0, 0))
    ImageDraw.Draw(sh).rounded_rectangle((x0, y0 + 8 * S, x1, y1 + 8 * S), radius, fill=(30, 40, 70, 26))
    base.alpha_composite(sh.filter(ImageFilter.GaussianBlur(11 * S)))
    d = ImageDraw.Draw(base)
    d.rounded_rectangle(box, radius, fill='#FFFFFF', outline='#EFE3BE', width=2 * S)


def pill(d, right, cy, text, prize, size):
    f = font('ExtraBold', size)
    bg, fg = PRIZE.get(prize, PRIZE['Consolation'])
    tw = d.textlength(text, font=f)
    padx, h = size * 0.75 * S, size * 1.75 * S
    x0 = right - tw - 2 * padx
    d.rounded_rectangle((x0, cy - h / 2, right, cy + h / 2), h / 2, fill=bg)
    d.text((x0 + padx, cy), text, font=f, fill=fg, anchor='lm')


def render(data, out):
    wins = data.get('wins') or []
    base = Image.new('RGBA', (W * S, H * S), '#FFFFFF')
    # soft background: warm top-left fading to light grey
    bg = Image.new('RGBA', (W * S, H * S), '#F4F6FB')
    glow = Image.new('L', (W * S, H * S), 0)
    ImageDraw.Draw(glow).ellipse((-300 * S, -360 * S, 900 * S, 520 * S), fill=255)
    glow = glow.filter(ImageFilter.GaussianBlur(160 * S))
    base = Image.composite(Image.new('RGBA', base.size, '#FFF7E2'), bg, glow)
    d = ImageDraw.Draw(base)

    # left navy band
    band = Image.new('RGBA', (300 * S, H * S))
    bd = ImageDraw.Draw(band)
    for y in range(H * S):
        t = y / (H * S)
        c = tuple(int(a + (b - a) * t) for a, b in zip((0x1C, 0x24, 0x38), (0x0B, 0x10, 0x20)))
        bd.line([(0, y), (300 * S, y)], fill=c)
    base.alpha_composite(band)
    d = ImageDraw.Draw(base)
    logo = os.path.join(IMG, 'logo.png')
    if os.path.exists(logo):
        base.alpha_composite(rounded_img(logo, 74 * S, 18 * S), (30 * S, 34 * S))
    d.text((30 * S, 124 * S), 'Q Spot ', font=font('ExtraBold', 30), fill='#FFFFFF')
    d.text((30 * S + d.textlength('Q Spot ', font=font('ExtraBold', 30)), 124 * S), '4D', font=font('ExtraBold', 30), fill=GOLD)
    d.text((30 * S, 164 * S), 'Nehroopa 4D Predictions', font=font('Medium', 15), fill='#AEB8D0')
    big = ['WE', 'WON!'] if len(wins) == 1 else [str(len(wins)), 'WINS!']
    d.text((30 * S, 360 * S), big[0], font=font('Black', 44), fill=GOLD)
    d.text((30 * S, 404 * S), big[1], font=font('Black', 44), fill=GOLD)
    d.text((30 * S, 458 * S), data.get('when', ''), font=font('SemiBold', 18), fill='#DCE3F3')

    # confetti
    for (x, y, w, h, c, r) in [(320, 18, 10, 4, GOLD, 30), (980, 40, 12, 5, '#2457C5', -20), (760, 470, 12, 4, '#17803D', 40)]:
        piece = Image.new('RGBA', (w * S, h * S), c).rotate(r, expand=True)
        base.alpha_composite(piece, (x * S, y * S))
    for (x, y, c) in [(700, 16, '#E0456B'), (430, 496, GOLD)]:
        d.ellipse(((x - 4) * S, (y - 4) * S, (x + 4) * S, (y + 4) * S), fill=c)

    L, R = 330 * S, (W - 30) * S
    if len(wins) == 1:
        w = wins[0]
        box = (L, 160 * S, R, 352 * S)
        card(base, box, 20 * S)
        d = ImageDraw.Draw(base)
        gp = os.path.join(IMG, f"{w['game']}.jpg")
        if os.path.exists(gp):
            base.alpha_composite(rounded_img(gp, 96 * S, 22 * S), (L + 28 * S, 208 * S))
        tx = L + 144 * S
        d.text((tx, 200 * S), NAME.get(w['game'], w['game']), font=font('Bold', 22), fill=MUTED, anchor='lm')
        d.text((tx, 256 * S), w['number'], font=font('Black', 72), fill=INK, anchor='lm')
        d.text((tx, 313 * S), f"Result: {w['result']}", font=font('Medium', 19), fill='#6B7590', anchor='lm')
        pill(d, R - 28 * S, 256 * S, prize_label(w['prize']), w['prize'], 24)
    elif wins:
        show = wins[:4]
        gap = 16 * S
        cw = (R - L - gap) // 2
        ch = 156 * S
        rows = (len(show) + 1) // 2
        top = (H * S - (rows * ch + (rows - 1) * gap)) // 2 - (8 * S if len(wins) > 4 else 0)
        for i, w in enumerate(show):
            x0 = L + (i % 2) * (cw + gap)
            y0 = top + (i // 2) * (ch + gap)
            card(base, (x0, y0, x0 + cw, y0 + ch), 18 * S)
            d = ImageDraw.Draw(base)
            gp = os.path.join(IMG, f"{w['game']}.jpg")
            if os.path.exists(gp):
                base.alpha_composite(rounded_img(gp, 40 * S, 10 * S), (x0 + 18 * S, y0 + 18 * S))
            d.text((x0 + 68 * S, y0 + 38 * S), NAME.get(w['game'], w['game']), font=font('Bold', 18), fill=MUTED, anchor='lm')
            pill(d, x0 + cw - 18 * S, y0 + 38 * S, prize_label(w['prize']), w['prize'], 15)
            d.text((x0 + 18 * S, y0 + 92 * S), w['number'], font=font('Black', 40), fill=INK, anchor='lm')
            d.text((x0 + 18 * S, y0 + 132 * S), f"Result: {w['result']}", font=font('Medium', 15), fill='#6B7590', anchor='lm')
        if len(wins) > 4:
            d.text((R, top + rows * ch + (rows - 1) * gap + 22 * S), f'+{len(wins) - 4} more wins in the app',
                   font=font('Bold', 16), fill='#6B7590', anchor='rm')

    d.text((R, 492 * S), 'Our app predictions vs official results · any digit order', font=font('Medium', 13), fill='#98A1B6', anchor='rm')
    base.convert('RGB').resize((W, H), Image.LANCZOS).save(out, 'PNG', optimize=True)


if __name__ == '__main__':
    with open(sys.argv[1], encoding='utf-8') as f:
        render(json.load(f), sys.argv[2])
