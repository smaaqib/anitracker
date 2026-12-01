#!/usr/bin/env python3
"""Deterministic generator for the Anime Tracker logo assets.

The mark: a cream bookmark (your saved place) pierced by a play disc
(the episode) on a deep forest-green rounded tile — "your place in the
episode". Authored in a 1024-unit design space, symmetric about x=512,
every corner a true circular arc, 4x supersampled then downsampled.
"""
from PIL import Image, ImageDraw
import math, os

SS = 4          # supersample factor (4096^2 internally)
D = 1024        # design space units
S = D * SS

BG    = (22, 54, 43)     # #16362B deep forest green
CREAM = (242, 238, 226)  # #F2EEE2
SAGE  = (143, 208, 162)  # #8FD0A2

TILE_MARGIN = 64
TILE_RADIUS = 208

RB_CX, RB_W = 512, 440
RB_TOP, RB_BOTTOM, RB_TIP_R, NOTCH_APEX = 140, 856, 28, 676

RING_CY, RING_R, RING_W = 482, 170, 33
DISC_R = RING_R - RING_W
PLAY_HH, PLAY_HALFW, PLAY_R, PLAY_SHIFT = 84, 69, 23, 23

def sc(v):
    return int(round(v * SS))

def arc_pts(cx, cy, r, a0, a1, n=36):
    return [(cx + r * math.cos(math.radians(a0 + (a1 - a0) * i / n)),
             cy + r * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]

def ribbon_outline():
    x0, x1 = RB_CX - RB_W / 2, RB_CX + RB_W / 2
    r_top = RB_W / 2
    pts = [(x0, RB_BOTTOM - RB_TIP_R)]
    pts += arc_pts(RB_CX, RB_TOP + r_top, r_top, 180, 360)   # capsule top
    pts.append((x1, RB_BOTTOM - RB_TIP_R))
    pts += arc_pts(x1 - RB_TIP_R, RB_BOTTOM - RB_TIP_R, RB_TIP_R, 0, 90)
    pts.append((RB_CX, NOTCH_APEX))                          # sharp reflex apex
    pts.append((x0 + RB_TIP_R, RB_BOTTOM))
    pts += arc_pts(x0 + RB_TIP_R, RB_BOTTOM - RB_TIP_R, RB_TIP_R, 90, 180)
    return pts

def mask_ribbon():
    m = Image.new('L', (S, S), 0)
    ImageDraw.Draw(m).polygon([(sc(x), sc(y)) for x, y in ribbon_outline()], fill=255)
    return m

def mask_disc():
    m = Image.new('L', (S, S), 0)
    ImageDraw.Draw(m).ellipse([sc(RB_CX - DISC_R), sc(RING_CY - DISC_R), sc(RB_CX + DISC_R), sc(RING_CY + DISC_R)], fill=255)
    return m

def mask_ring():
    m = Image.new('L', (S, S), 0)
    d = ImageDraw.Draw(m)
    d.ellipse([sc(RB_CX - RING_R), sc(RING_CY - RING_R), sc(RB_CX + RING_R), sc(RING_CY + RING_R)], fill=255)
    d.ellipse([sc(RB_CX - DISC_R), sc(RING_CY - DISC_R), sc(RB_CX + DISC_R), sc(RING_CY + DISC_R)], fill=0)
    return m

def mask_play():
    m = Image.new('L', (S, S), 0)
    d = ImageDraw.Draw(m)
    ax = RB_CX - PLAY_HALFW + PLAY_SHIFT
    bx = RB_CX - PLAY_HALFW + PLAY_SHIFT
    apex = RB_CX + PLAY_HALFW + PLAY_SHIFT
    P = [(sc(ax), sc(RING_CY - PLAY_HH)), (sc(bx), sc(RING_CY + PLAY_HH)), (sc(apex), sc(RING_CY))]
    r = sc(PLAY_R)
    d.polygon(P, fill=255)
    for i in range(3):
        d.line([P[i], P[(i + 1) % 3]], fill=255, width=2 * r)
        d.ellipse([P[i][0] - r, P[i][1] - r, P[i][0] + r, P[i][1] + r], fill=255)
    return m

def mask_tile(margin, radius):
    m = Image.new('L', (S, S), 0)
    ImageDraw.Draw(m).rounded_rectangle([sc(margin), sc(margin), sc(D - margin) - 1, sc(D - margin) - 1],
                                        radius=sc(radius), fill=255)
    return m

def colored(mask, rgb):
    img = Image.new('RGBA', (S, S), rgb + (0,))
    img.putalpha(mask)
    return img

def build_master(with_tile=True, transparent_disc=False, size=1024):
    img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    if with_tile:
        img = Image.composite(colored(mask_tile(TILE_MARGIN, TILE_RADIUS), BG), img, mask_tile(TILE_MARGIN, TILE_RADIUS))
    img = Image.composite(colored(mask_ribbon(), CREAM), img, mask_ribbon())
    if transparent_disc:
        hole = mask_disc()
        img.putalpha(Image.composite(Image.new('L', (S, S), 0), img.getchannel('A'), hole))
    else:
        img = Image.composite(colored(mask_disc(), BG), img, mask_disc())
    img = Image.composite(colored(mask_ring(), SAGE), img, mask_ring())
    img = Image.composite(colored(mask_play(), CREAM), img, mask_play())
    return img.resize((size, size), Image.LANCZOS)

def build_mark_only(size, scale_to):
    img = build_master(with_tile=False, transparent_disc=True, size=D)  # 1024, disc knocked out
    bbox = img.getbbox()
    art = img.crop(bbox)
    s = scale_to / art.height
    art = art.resize((round(art.width * s), round(art.height * s)), Image.LANCZOS)
    out = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    out.paste(art, ((size - art.width) // 2, (size - art.height) // 2), art)
    return out

def build_mono(size, scale_to):
    S_ = S
    mask = Image.new('L', (S_, S_), 0)
    d = ImageDraw.Draw(mask)
    d.polygon([(sc(x), sc(y)) for x, y in ribbon_outline()], fill=255)
    d.ellipse([sc(RB_CX - RING_R), sc(RING_CY - RING_R), sc(RB_CX + RING_R), sc(RING_CY + RING_R)], fill=0)
    mask = Image.composite(Image.new('L', (S_, S_), 255), mask, mask_play())
    bbox = mask.getbbox()
    art = mask.crop(bbox)
    s = scale_to / art.height
    art = art.resize((round(art.width * s), round(art.height * s)), Image.LANCZOS)
    out = Image.new('RGBA', (size, size), (255, 255, 255, 0))
    white = Image.new('RGBA', art.size, (255, 255, 255, 255))
    white.putalpha(art)
    out.paste(white, ((size - art.width) // 2, (size - art.height) // 2), white)
    return out

def main():
    os.makedirs('design/android-icon', exist_ok=True)
    os.makedirs('public', exist_ok=True)

    master = build_master(size=1024)
    master.save('design/logo-master.png')
    master.save('design/logo-tile.png')
    master.resize((512, 512), Image.LANCZOS).save('design/logo-512.png')

    # round legacy artwork: full art clipped to a circle
    art_sq = master.resize((S, S), Image.LANCZOS)
    circle = Image.new('L', (S, S), 0)
    ImageDraw.Draw(circle).ellipse([0, 0, S - 1, S - 1], fill=255)
    art_round = art_sq.copy()
    art_round.putalpha(circle)

    dens = {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}
    for d, sz in dens.items():
        os.makedirs(f'design/android-icon/mipmap-{d}', exist_ok=True)
        art_sq.resize((sz, sz), Image.LANCZOS).save(f'design/android-icon/mipmap-{d}/ic_launcher.png')
        art_round.resize((sz, sz), Image.LANCZOS).save(f'design/android-icon/mipmap-{d}/ic_launcher_round.png')

    # Adaptive + mono layers fill the circle inscribed in the canvas (radius 216px):
    # mark extremes sit 420 design units from centre, so height 345px keeps everything
    # inside radius 202px — invisible to any real launcher mask, fills the circle boldly.
    build_mark_only(432, 345).save('design/android-icon/ic_launcher_foreground.png')
    build_mono(432, 330).save('design/android-icon/ic_launcher_monochrome.png')

    master.resize((64, 64), Image.LANCZOS).save('public/favicon.png')
    opaque = Image.new('RGB', (1024, 1024), BG)
    opaque.paste(master, (0, 0), master)
    opaque.resize((180, 180), Image.LANCZOS).save('public/apple-touch-icon.png')
    print('logo assets generated')

if __name__ == '__main__':
    main()
