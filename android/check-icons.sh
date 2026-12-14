#!/bin/sh
# Regression guard: Android vector drawables must use android:pathData.
# A plain d="..." attribute (SVG syntax) renders as an invisible icon.
# Also catches: malformed XML, empty pathData, fully transparent
# paint (invisible icon), missing viewport, and R.drawable references
# to icons that do not exist.
# NOTE: CI runs this with working-directory=android, so invoke as
# `sh check-icons.sh` (not android/check-icons.sh).
# Optional arg: drawable dir to check (used by fixture tests).
DIR="${1:-$(dirname "$0")/app/src/main/res/drawable}"
python3 - "$DIR" <<'PYEOF'
import glob, os, re, sys
import xml.etree.ElementTree as ET
d = sys.argv[1]
files = sorted(glob.glob(os.path.join(d, "ic_*.xml")))
if not files:
    print(f"icon check FAILED: no ic_*.xml found in {d}")
    sys.exit(1)
bad = []
NS = "{http://schemas.android.com/apk/res/android}"
for f in files:
    text = open(f, encoding="utf-8", errors="ignore").read()
    if re.search(r'[\s]d="', text):
        bad.append(f"BAD d= attribute (SVG syntax, invisible icon): {f}")
    if "<path" in text and "android:pathData" not in text:
        bad.append(f"MISSING android:pathData: {f}")
    try:
        root = ET.fromstring(text)
    except Exception as e:
        bad.append(f"MALFORMED XML: {f}: {e}")
        continue
    if root.tag != "vector":
        continue
    if not root.get(NS + "viewportWidth") or not root.get(NS + "viewportHeight"):
        bad.append(f"MISSING viewport: {f}")
    paths = root.findall("path")
    if not paths:
        bad.append(f"NO <path>: {f}")
    for p in paths:
        data = (p.get(NS + "pathData") or "").strip()
        if not data:
            bad.append(f"EMPTY android:pathData: {f}")
        elif not re.match(r"^[Mm]", data):
            bad.append(f"pathData must start with moveto: {f}: {data[:24]}")
        fill = (p.get(NS + "fillColor") or "").upper()
        stroke = (p.get(NS + "strokeColor") or "").upper()
        def visible(c):
            # #AARRGGBB with alpha 00, or absent, paints nothing.
            return bool(c) and not (len(c) == 9 and c.startswith("#00"))
        if not visible(fill) and not visible(stroke):
            bad.append(f"INVISIBLE paint (transparent fill+stroke): {f}")

    # Bounds guard (1.9.5): sampled path geometry + half stroke must
    # stay inside the viewport. The circle idiom "M cx,cy m -r,0 a r,r"
    # with cy = bottom instead of centre silently clipped search/+/
    # compass icons; catch that class here.
    import math as _math
    def _arc(x1,y1,rx,ry,phi,laf,sf,x2,y2):
        if rx==0 or ry==0: return [(x2,y2)]
        phi=_math.radians(phi%360); cp,sp=_math.cos(phi),_math.sin(phi)
        dx,dy=(x1-x2)/2,(y1-y2)/2
        x1p=cp*dx+sp*dy; y1p=-sp*dx+cp*dy
        lam=(x1p/rx)**2+(y1p/ry)**2
        if lam>1: rx*=_math.sqrt(lam); ry*=_math.sqrt(lam)
        num=rx**2*ry**2-rx**2*y1p**2-ry**2*x1p**2
        den=rx**2*y1p**2+ry**2*x1p**2
        co=_math.sqrt(max(0,num/den))*(1 if laf!=sf else -1)
        cxp=co*rx*y1p/ry; cyp=-co*ry*x1p/rx
        cx=cp*cxp-sp*cyp+(x1+x2)/2; cy=sp*cxp+cp*cyp+(y1+y2)/2
        def ang(ux,uy,vx,vy):
            a=_math.acos(max(-1,min(1,(ux*vx+uy*vy)/_math.hypot(ux,uy)/_math.hypot(vx,vy))))
            return -a if ux*vy-uy*vx<0 else a
        th=ang(1,0,(x1p-cxp)/rx,(y1p-cyp)/ry)
        dth=ang((x1p-cxp)/rx,(y1p-cyp)/ry,(-x1p-cxp)/rx,(-y1p-cyp)/ry)
        if not sf and dth>0: dth-=2*_math.pi
        if sf and dth<0: dth+=2*_math.pi
        return [(cx+rx*_math.cos(th+dth*i/32)*cp-ry*_math.sin(th+dth*i/32)*sp,
                 cy+rx*_math.cos(th+dth*i/32)*sp+ry*_math.sin(th+dth*i/32)*cp)
                for i in range(33)]
    def _sample(d):
        t=[m.group(1) if m.group(1) else float(m.group(2)) for m in
           re.finditer(r"([MmLlHhVvCcSsQqAaZz])|(-?\d*\.?\d+(?:e[-+]?\d+)?)", d)]
        i=0; pts=[]; x=y=sx=sy=0; cmd=None; pc=None
        while i<len(t):
            if isinstance(t[i],str): cmd=t[i]; i+=1
            rel=cmd.islower(); c=cmd.upper()
            if c=='Z': x,y=sx,sy; pts.append((x,y)); cmd=None; continue
            n={'M':2,'L':2,'H':1,'V':1,'C':6,'S':4,'Q':4,'A':7}[c]
            v=t[i:i+n]; i+=n
            if c=='M':
                x,y=(x+v[0],y+v[1]) if rel else (v[0],v[1]); sx,sy=x,y
                pts.append((x,y)); cmd='l' if rel else 'L'
            elif c=='L':
                x,y=(x+v[0],y+v[1]) if rel else (v[0],v[1]); pts.append((x,y))
            elif c=='H': x=x+v[0] if rel else v[0]; pts.append((x,y))
            elif c=='V': y=y+v[0] if rel else v[0]; pts.append((x,y))
            elif c in 'CS':
                if c=='C': p=[(x+v[j],y+v[j+1]) if rel else (v[j],v[j+1]) for j in (0,2,4)]
                else:
                    q=[(x+v[j],y+v[j+1]) if rel else (v[j],v[j+1]) for j in (0,2)]
                    p=[(2*x-pc[0],2*y-pc[1]) if pc else (x,y),q[0],q[1]]
                for k in range(17):
                    u=k/16; m=1-u
                    pts.append((m**3*x+3*m*m*u*p[0][0]+3*m*u*u*p[1][0]+u**3*p[2][0],
                                m**3*y+3*m*m*u*p[0][1]+3*m*u*u*p[1][1]+u**3*p[2][1]))
                pc=p[1]; x,y=p[2]
            elif c=='Q':
                p=[(x+v[j],y+v[j+1]) if rel else (v[j],v[j+1]) for j in (0,2)]
                for k in range(17):
                    u=k/16; m=1-u
                    pts.append((m*m*x+2*m*u*p[0][0]+u*u*p[1][0],
                                m*m*y+2*m*u*p[0][1]+u*u*p[1][1]))
                pc=None; x,y=p[1]
            elif c=='A':
                nx,ny=(x+v[5],y+v[6]) if rel else (v[5],v[6])
                pts+=_arc(x,y,v[0],v[1],v[2],int(v[3]),int(v[4]),nx,ny)
                pc=None; x,y=nx,ny
        return pts
    try:
        vw=float(root.get(NS+"viewportWidth")); vh=float(root.get(NS+"viewportHeight"))
        for p in paths:
            data=(p.get(NS+"pathData") or "").strip()
            if not data: continue
            half=float(p.get(NS+"strokeWidth") or 0)/2
            for (px,py) in _sample(data):
                if px-half<-0.01 or py-half<-0.01 or px+half>vw+0.01 or py+half>vh+0.01:
                    bad.append(f"OUT OF VIEWPORT (clipped icon): {f} at ({px:.1f},{py:.1f}) viewport {vw}x{vh}")
                    break
    except Exception as e:
        bad.append(f"BOUNDS CHECK ERROR: {f}: {e}")

# Launcher-icon design guard: the chosen bubble-spark design -- flat
# blue background (#0660BA), white bubble foreground, blue spark.
# The resource is named aipro_launcher (never ic_launcher): launchers
# cached the old white-card icon under the ic_launcher name and kept
# showing it after the resources changed. Any ic_launcher* file, a
# monochrome/themed layer, or a non-blue-dominant legacy PNG fails CI
# so that icon can never come back.
_res = os.path.dirname(os.path.abspath(d))
for _root, _dirs, _files in os.walk(_res):
    for _f in _files:
        if _f.startswith("ic_launcher"):
            bad.append(f"OLD launcher icon resource must not exist: "
                       f"{os.path.join(_root, _f)}")
_colors = os.path.join(_res, "values", "colors.xml")
_fg = os.path.join(d, "aipro_launcher_foreground.xml")
if not os.path.isfile(_fg):
    bad.append("aipro_launcher_foreground.xml missing")
elif os.path.isfile(_colors):
    _m = re.search(r'aipro_launcher_background">#([0-9A-Fa-f]{6})<',
                   open(_colors, encoding="utf-8", errors="ignore").read())
    if not _m:
        bad.append("aipro_launcher_background color missing")
    elif _m.group(1).upper() != "0660BA":
        bad.append("aipro_launcher_background must be flat blue #0660BA "
                   "(chosen bubble-spark design)")
    _fgtext = open(_fg, encoding="utf-8", errors="ignore").read()
    if "#FFFFFF" not in _fgtext:
        bad.append("aipro_launcher_foreground lost the white bubble (#FFFFFF)")
    if "#0660BA" not in _fgtext:
        bad.append("aipro_launcher_foreground lost the blue spark (#0660BA)")
for _name in ("aipro_launcher.xml", "aipro_launcher_round.xml"):
    _p = os.path.join(_res, "mipmap-anydpi-v26", _name)
    if not os.path.isfile(_p):
        bad.append(f"adaptive icon missing: {_p}")
        continue
    _t = open(_p, encoding="utf-8", errors="ignore").read()
    if "<monochrome" in _t:
        bad.append(f"adaptive icon must not declare a monochrome/themed "
                   f"layer (launcher substitution): {_p}")
    if "@color/aipro_launcher_background" not in _t or \
            "@drawable/aipro_launcher_foreground" not in _t:
        bad.append(f"adaptive icon must use aipro_launcher bg+fg: {_p}")
# Legacy PNGs must be the blue bubble: flat-blue is the dominant
# opaque colour in every density, white card can never pass.
import struct as _st, zlib as _zl
def _png_pixels(path):
    data = open(path, "rb").read()
    if data[:8] != b"\x89PNG\r\n\x1a\n":
        return None
    pos, idat, w, h, depth, ctype = 8, b"", 0, 0, 8, 6
    while pos < len(data):
        ln = _st.unpack(">I", data[pos:pos+4])[0]
        typ = data[pos+4:pos+8]
        chunk = data[pos+8:pos+8+ln]
        if typ == b"IHDR":
            w, h, depth, ctype = _st.unpack(">IIBB", chunk[:10])
        elif typ == b"IDAT":
            idat += chunk
        pos += 12 + ln
    if depth != 8 or ctype not in (2, 6):
        return None
    bpp = 4 if ctype == 6 else 3
    raw = _zl.decompress(idat)
    stride = w * bpp
    out, prev, i = [], bytearray(stride), 0
    for _y in range(h):
        f = raw[i]; i += 1
        line = bytearray(raw[i:i+stride]); i += stride
        for x in range(stride):
            a = line[x-bpp] if x >= bpp else 0
            b = prev[x]
            c = prev[x-bpp] if x >= bpp else 0
            if f == 1: line[x] = (line[x] + a) & 255
            elif f == 2: line[x] = (line[x] + b) & 255
            elif f == 3: line[x] = (line[x] + (a + b) // 2) & 255
            elif f == 4:
                p = a + b - c
                pa, pb, pc = abs(p-a), abs(p-b), abs(p-c)
                pr = a if (pa <= pb and pa <= pc) else (b if pb <= pc else c)
                line[x] = (line[x] + pr) & 255
        out.append(bytes(line)); prev = line
    return w, h, bpp, out
for _dpi in ("mdpi", "hdpi", "xhdpi", "xxhdpi", "xxxhdpi"):
    for _name in ("aipro_launcher.png", "aipro_launcher_round.png"):
        _p = os.path.join(_res, f"mipmap-{_dpi}", _name)
        if not os.path.isfile(_p):
            bad.append(f"legacy launcher PNG missing: {_p}")
            continue
        _px = _png_pixels(_p)
        if not _px:
            bad.append(f"legacy launcher PNG unreadable: {_p}")
            continue
        _w, _h, _bpp, _rows = _px
        _blue = _white = _opaque = 0
        for _row in _rows:
            for _x in range(_w):
                _r, _g, _b = _row[_x*_bpp:_x*_bpp+3]
                _a = _row[_x*_bpp+3] if _bpp == 4 else 255
                if _a < 200: continue
                _opaque += 1
                if abs(_r-6) < 40 and abs(_g-96) < 50 and abs(_b-186) < 50:
                    _blue += 1
                elif _r > 240 and _g > 240 and _b > 240:
                    _white += 1
        if not _opaque or _blue < _opaque * 0.4 or _blue <= _white:
            bad.append(f"legacy launcher PNG is not the blue bubble "
                       f"(blue={_blue} white={_white} opaque={_opaque}): {_p}")

# Referenced icons must exist (only when run inside the repo layout;
# fixture dirs passed as $1 skip this).
java_root = os.path.join(os.path.dirname(os.path.abspath(d)), "..", "java")
if os.path.isdir(java_root):
    have = {os.path.splitext(os.path.basename(f))[0] for f in files}
    have |= {os.path.splitext(os.path.basename(f))[0]
             for f in glob.glob(os.path.join(d, "*.xml"))}
    for jf in glob.glob(os.path.join(java_root, "**", "*.java"), recursive=True):
        src = open(jf, encoding="utf-8", errors="ignore").read()
        for ref in re.findall(r"(?<!android\.)R\.drawable\.([a-z0-9_]+)", src):
            if ref not in have:
                bad.append(f"MISSING drawable R.drawable.{ref} referenced in {jf}")
    # Bundled platform icons: every PLATFORM_IDS entry needs a real
    # assets/platform-icons/<id>.png. The add-account grid used to
    # fetch favicons at runtime and showed blank gray tiles for
    # ChatGPT/Gemini/Grok/DeepSeek/豆包/通义千问/文心一言 when the
    # fetch failed; a missing/blank bundled asset reopens that bug.
    import struct as _struct
    _main = os.path.join(java_root, "cc", "musedesk", "android",
                         "MainActivity.java")
    _assets = os.path.join(os.path.dirname(os.path.abspath(d)), "..",
                           "assets", "platform-icons")
    if os.path.isfile(_main):
        _src = open(_main, encoding="utf-8", errors="ignore").read()
        _m = re.search(r"PLATFORM_IDS\s*=\s*\{([^}]*)\}", _src)
        _ids = re.findall(r'"([a-z0-9]+)"', _m.group(1)) if _m else []
        if not _ids:
            bad.append("PLATFORM_IDS not found in MainActivity.java")
        for _pid in _ids:
            _p = os.path.join(_assets, _pid + ".png")
            if not os.path.isfile(_p):
                bad.append(f"MISSING bundled platform icon: {_p}")
                continue
            _data = open(_p, "rb").read()
            if len(_data) < 300 or _data[:8] != b"\x89PNG\r\n\x1a\n":
                bad.append(f"BLANK/invalid platform icon: {_p} "
                           f"({len(_data)} bytes)")
                continue
            _w, _h = _struct.unpack(">II", _data[16:24])
            if _w < 96 or _h < 96:
                bad.append(f"TOO SMALL platform icon: {_p} ({_w}x{_h})")
if bad:
    print("icon check FAILED:")
    print("\n".join(sorted(set(bad))))
    sys.exit(1)
print(f"icon check OK ({len(files)} icons in {d})")
PYEOF
