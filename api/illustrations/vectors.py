"""Deterministic rendering shared by every subject. Only path geometry is model-generated."""
import hashlib
import math
import re
from xml.sax.saxutils import escape
# Match ui/src/app/shared/palette.ts.
PALETTE = ("#008fd5", "#fc4f30", "#e5ae38", "#6d904f", "#810f7c")
INK = "#1a1a1a"
WASH = ("M15.5 15.3C24.8 5.9 42.4 5.4 50.9 15.2c9 10.4 3.7 29.1-8.6 35.9"
        "-12.9 7.1-29.5 1.2-35-10.3-4.5-9.4 1.3-18.3 8.2-25.5z")
PAINTS = ("accent", "paper", "ink", "line", "shade", "tint", "white", "flat")
SAFE_PATH = re.compile(r"[MmLlHhVvQqTtCcSsAaZz0-9.,+\- \t\r\n]+")


def keyhash(key):
    # Profile identifiers use only ASCII, just like the JS code unit sequence here.
    x = 0
    for c in key:
        x = (31*x + ord(c)) & 0xffffffff
    return abs(x - 0x100000000 if x >= 0x80000000 else x)


def accent(key):
    return PALETTE[keyhash(key) % len(PALETTE)]


def mix(a, b, weight):
    return "#" + "".join(f"{round(int(a[i:i+2],16)*weight + int(b[i:i+2],16)*(1-weight)):02x}"
                         for i in (1, 3, 5))


def number(x):
    if not math.isfinite(x) or abs(x)>500:
        raise ValueError("Out-of-range coordinate")
    return f"{x:.4f}".rstrip("0").rstrip(".") or "0"


def decode(data):
    """Parse restricted path data and serialize geometry from drawing operations only."""
    from fontTools.pens.boundsPen import BoundsPen
    from fontTools.pens.svgPathPen import SVGPathPen
    from fontTools.pens.teePen import TeePen
    from fontTools.svgLib.path import parse_path

    if not isinstance(data,dict) or set(data) != {"layers"} or type(data["layers"]) is not list or not 1 <= len(data["layers"]) <= 40:
        raise ValueError("Invalid vector layers")
    paths = []
    box = BoundsPen(None)
    for layer in data["layers"]:
        if set(layer) != {"paint", "d"} or layer["paint"] not in PAINTS:
            raise ValueError("Invalid paint")
        d = layer["d"].strip()
        if not 2 <= len(d) <= 4500 or d[0] not in "Mm" or not SAFE_PATH.fullmatch(d):
            raise ValueError("Invalid path")
        pen = SVGPathPen(None, ntos=number)
        parse_path(d, TeePen(box,pen))
        clean = pen.getCommands()
        if not clean or not SAFE_PATH.fullmatch(clean):
            raise ValueError("Invalid geometry")
        paths.append((layer["paint"],clean))
    if not box.bounds or "accent" not in {p for p,_ in paths}:
        raise ValueError("No colored glyph")
    x1,y1,x2,y2 = box.bounds
    if min(x1,y1)<-8 or max(x2,y2)>56 or min(x2-x1,y2-y1)<8:
        raise ValueError("Glyph bounds outside the design grid")
    return paths,box.bounds


def svg(item, data):
    paths, (x1,y1,x2,y2) = decode(data)
    color = accent(item['id'])
    # Fit the foreground to the filled Material symbol's optical area, then shift 2px down.
    scale = 29.5 / max(x2-x1, y2-y1)
    tx,ty = 32-(x1+x2)*scale/2, 34-(y1+y2)*scale/2
    filt = "wash-" + hashlib.sha256(f"{item['kind']}-{item['id']}".encode()).hexdigest()[:14]
    paints = {"accent":(color, 1.35), "paper":("#ffffff", 1.35), "ink":(INK,0),
              "line":("none",1.18), "shade":(mix(color,INK,.73),0),
              "tint":(mix(color,"#ffffff",.36),0),"white":("#ffffff",0),"flat":(color,0)}
    lines = ['<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64" role="img">',
             f'  <title>{escape(item["name"])}</title>',
             f'  <defs><filter id="{filt}" x="-18%" y="-18%" width="136%" height="136%">',
             f'    <feTurbulence type="fractalNoise" baseFrequency="0.085 0.12" numOctaves="2" seed="{keyhash(item["id"])%17+3}" result="noise"/>',
             '    <feDisplacementMap in="SourceGraphic" in2="noise" scale="0.42" xChannelSelector="R" yChannelSelector="G"/>',
             '  </filter></defs>',
             f'  <path fill="{mix(color,"#ffffff",.18)}" opacity=".74" filter="url(#{filt})" d="{WASH}"/>',
             f'  <g transform="translate({number(tx)} {number(ty)}) scale({number(scale)})" stroke-linecap="round" stroke-linejoin="round" fill-rule="evenodd">']
    for token, path in paths:
        fill, width = paints[token]
        stroke = f' stroke="{INK}" stroke-width="{number(width/scale)}"' if width else ""
        lines.append(f'    <path fill="{fill}"{stroke} d="{path}"/>')
    return "\n".join(lines + ["  </g>", "</svg>", ""])
