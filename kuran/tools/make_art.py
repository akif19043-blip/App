#!/usr/bin/env python3
"""
make_art.py -- draw the Iznik tile panel and the app icon as SVG.

    python3 kuran/tools/make_art.py

The panel is mirrored about its centre line, so only the right half of the
bouquet is described here.
"""

import math
import os

IMG = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'img')
COBALT, DEEP, TURQ, RED, WHITE, PALE = '#1c4596', '#12306e', '#149aa0', '#cf3d22', '#fbfdfd', '#dceaf4'


def g(body, x, y, rot=0, s=1):
    return '<g transform="translate(%s %s) rotate(%s) scale(%s)">%s</g>' % (x, y, rot, s, body)


def tulip():
    return ('<path fill="%s" d="M0 0C-30-6-36-52-17-112C-14-78-6-60 0-46C6-60 14-78 17-112C36-52 30-6 0 0Z"/>'
            '<path fill="%s" d="M0-2C-15-22-13-62 0-100C13-62 15-22 0-2Z"/>'
            '<path fill="%s" d="M0-12C-6-26-5-48 0-66C5-48 6-26 0-12Z"/>'
            '<path fill="none" stroke="%s" stroke-width="2" d="M-20-26C-24-46-22-66-18-82M20-26C24-46 22-66 18-82"/>'
            '<path fill="%s" d="M-11 2C-9-8 9-8 11 2C6 9-6 9-11 2Z"/>') % (RED, COBALT, WHITE, WHITE, TURQ)


def carnation(petals=9, r=66):
    """A fan of toothed petals over a green-blue calyx."""
    out, spread = [], 168
    for i in range(petals):
        a = math.radians(-90 - spread / 2 + spread * i / (petals - 1))
        w = math.radians(spread / (petals - 1) * .62)
        rr = r * (1 + .16 * math.sin(math.pi * i / (petals - 1)))
        pts = []
        for t in range(7):
            b = a - w + 2 * w * t / 6
            q = rr * (1 if t % 2 else .88)
            pts.append('%.1f %.1f' % (q * math.cos(b), q * math.sin(b)))
        out.append('<path fill="%s" stroke="%s" stroke-width="2.5" d="M0 0L%sZ"/>' % (RED, WHITE, 'L'.join(pts)))
        m = rr * .55
        out.append('<circle cx="%.1f" cy="%.1f" r="4" fill="%s"/>' % (m * math.cos(a), m * math.sin(a), WHITE))
    out.append('<path fill="%s" d="M-17-13C-10-24 10-24 17-13L8 20C4 27-4 27-8 20Z"/>' % TURQ)
    out.append('<path fill="none" stroke="%s" stroke-width="2" d="M-6-14L-3 18M6-14L3 18"/>' % WHITE)
    return ''.join(out)


def rosette(r, n, fill, eye):
    p = ''.join('<ellipse cx="0" cy="%.1f" rx="%.1f" ry="%.1f" transform="rotate(%.1f)"/>'
                % (-r * .62, r * .3, r * .4, 360 * i / n) for i in range(n))
    return '<g fill="%s">%s</g><circle r="%.1f" fill="%s"/>' % (fill, p, r * .3, eye)


def leaf(l=150):
    """A long serrated saz leaf, curling to the right."""
    top = 'M0 0C%d-%d %d-%d %d-%d' % (l * .1, l * .34, l * .3, l * .62, l * .62, l * .86)
    teeth = ''.join('L%.0f %.0f' % p for p in [
        (l * .56, -l * .66), (l * .6, -l * .6), (l * .47, -l * .5), (l * .5, -l * .43),
        (l * .36, -l * .34), (l * .37, -l * .26), (l * .22, -l * .18), (l * .2, -l * .1)])
    return ('<path fill="%s" d="%s%sZ"/><path fill="none" stroke="%s" stroke-width="2.5" '
            'd="M%.0f-%.0fC%.0f-%.0f %.0f-%.0f %.0f-%.0f"/>') % (
        TURQ, top, teeth, WHITE, l * .07, l * .1, l * .18, l * .36, l * .33, l * .56, l * .55, l * .76)


def hyacinth(n=7):
    out = '<path fill="none" stroke="%s" stroke-width="3" d="M0 0V-%d"/>' % (COBALT, n * 15)
    for i in range(n):
        y, w = -14 - i * 15, 15 - i * 1.5
        for x in (-w, w):
            out += g(rosette(9 - i * .5, 5, COBALT, WHITE), round(x, 1), y)
    return out + g(rosette(6, 5, COBALT, WHITE), 0, -16 - n * 15)


def stem(d, w=4):
    return '<path fill="none" stroke="%s" stroke-width="%s" stroke-linecap="round" d="%s"/>' % (COBALT, w, d)


def panel():
    W, H = 640, 760
    arch = 'M56 %d V330C56 214 160 190 214 130C262 92 300 74 320 28C340 74 378 92 426 130C480 190 584 214 584 330V%d Z' % (H, H)
    half = (
        stem('M320 742C356 640 430 610 436 470')
        + stem('M320 742C400 690 520 660 502 540')
        + stem('M320 742C352 660 384 560 382 372', 3.5)
        + stem('M320 742C420 734 500 726 536 690', 3.5)
        + g(leaf(190), 352, 668, 8) + g(leaf(120), 330, 560, -14)
        + g(leaf(120), 452, 700, 34)
        + g(tulip(), 436, 474, 10, 1.12)
        + g(carnation(9, 50), 505, 530, 20)
        + g(hyacinth(7), 382, 376, 5)
        + g(rosette(22, 8, RED, WHITE), 538, 686)
        + g(rosette(13, 6, COBALT, RED), 474, 636)
        + g(rosette(11, 6, COBALT, RED), 400, 616)
    )
    # Cloud scrolls and blossoms on the cobalt spandrels.
    spandrel = (
        '<path fill="none" stroke="%s" stroke-width="5" stroke-linecap="round" d="M366 40C420 60 462 26 520 44C580 62 606 116 596 176C590 214 560 206 562 180"/>' % TURQ
        + g(rosette(34, 10, WHITE, RED), 520, 96)
        + g(rosette(17, 7, WHITE, RED), 432, 52) + g(rosette(17, 7, WHITE, RED), 598, 214)
        + g(rosette(12, 6, TURQ, WHITE), 588, 44)
    )
    centre = (stem('M320 742V230', 5) + g(carnation(11, 88), 320, 250) + g(rosette(30, 10, COBALT, RED), 320, 440)
              + g(tulip(), 320, 640, 0, 1.0)
              + '<path fill="%s" d="M262 760C268 726 292 716 320 716C348 716 372 726 378 760Z"/>' % COBALT)
    mirror = '<g transform="matrix(-1 0 0 1 %d 0)">%%s</g>' % W
    seams = ''.join('<path d="M%d 0V%d"/>' % (x, H) for x in (160, 320, 480)) + ''.join(
        '<path d="M0 %dH%d"/>' % (y, W) for y in (160, 320, 480, 640))
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %d %d">'
        '<path fill="%s" d="M0 0H%dV%dH0Z"/>%s%s'
        '<path fill="%s" stroke="%s" stroke-width="14" d="%s"/><path fill="none" stroke="%s" stroke-width="4" d="%s"/>'
        '%s%s%s<g fill="none" stroke="%s" stroke-opacity=".16" stroke-width="1.5">%s</g></svg>'
    ) % (W, H, COBALT, W, H, spandrel, mirror % spandrel, WHITE, TURQ, arch, DEEP, arch,
         half, mirror % half, centre, DEEP, seams)


def icon():
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><path fill="%s" d="M0 0H512V512H0Z"/>'
            '<path fill="%s" d="M96 512V262C96 176 178 164 222 116C240 98 250 84 256 58C262 84 272 98 290 116C334 164 416 176 416 262V512Z"/>'
            '%s%s%s%s</svg>') % (COBALT, WHITE, stem('M256 512V400', 9), g(leaf(120), 262, 500, 14),
                                 '<g transform="matrix(-1 0 0 1 512 0)">%s</g>' % g(leaf(120), 262, 500, 14),
                                 g(tulip(), 256, 404, 0, 2.05))


os.makedirs(IMG, exist_ok=True)
for name, svg in (('cini.svg', panel()), ('icon.svg', icon())):
    with open(os.path.join(IMG, name), 'w') as f:
        f.write(svg + '\n')
