#!/usr/bin/env python3
"""Render an approximate UI preview (发现/我/聊天＋面板) from the current
design tokens + vector drawables, for visual density/icon checks without a
device. NOT a screenshot: layout values mirror MainActivity (56dp cells,
8dp grooves, 16dp margins, 26dp cell icons, 56dp grid tiles).
Usage: ui_preview.py [out.png]"""
import math, os, re, sys
import xml.etree.ElementTree as ET
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.join(os.path.dirname(__file__), "..")
DRAW = os.path.join(ROOT, "app/src/main/res/drawable")
S = 2  # px per dp
FONT = "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc"
if not os.path.exists(FONT):
    FONT = "/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc"
def font(sp): return ImageFont.truetype(FONT, int(sp * S))
def C(h): return tuple(int(h[i:i+2], 16) for i in (1, 3, 5))

# --- tiny SVG path parser (subset used by our drawables) ---
def parse_path(d):
    toks = re.findall(r"[MLHVCZASQmlhvczasq]|-?\d*\.?\d+", d)
    pts, i, cmd, cur, start = [], 0, None, (0, 0), (0, 0)
    def num():
        nonlocal i; v = float(toks[i]); i += 1; return v
    while i < len(toks):
        if re.match(r"[A-Za-z]", toks[i]):
            cmd = toks[i]; i += 1
            if cmd in "Zz":
                pts.append(start); cur = start; continue
        rel = cmd.islower(); c = cmd.upper()
        if c == "M":
            x, y = num(), num()
            cur = (cur[0]+x, cur[1]+y) if rel else (x, y); start = cur
            pts.append(None); pts.append(cur); cmd = "l" if rel else "L"
        elif c == "L":
            x, y = num(), num()
            cur = (cur[0]+x, cur[1]+y) if rel else (x, y); pts.append(cur)
        elif c == "H":
            x = num(); cur = (cur[0]+x if rel else x, cur[1]); pts.append(cur)
        elif c == "V":
            y = num(); cur = (cur[0], cur[1]+y if rel else y); pts.append(cur)
        elif c == "C":
            p = [(num(), num()) for _ in range(3)]
            if rel: p = [(cur[0]+x, cur[1]+y) for x, y in p]
            for t in [j/16 for j in range(1, 17)]:
                mt = 1-t
                pts.append((mt**3*cur[0]+3*mt*mt*t*p[0][0]+3*mt*t*t*p[1][0]+t**3*p[2][0],
                            mt**3*cur[1]+3*mt*mt*t*p[0][1]+3*mt*t*t*p[1][1]+t**3*p[2][1]))
            cur = p[2]
        elif c in "SQ":
            if c == "S":
                p2 = (num(), num()); p3 = (num(), num())
                if rel: p2 = (cur[0]+p2[0], cur[1]+p2[1]); p3 = (cur[0]+p3[0], cur[1]+p3[1])
                p = [cur, p2, p3]
            else:
                q = (num(), num()); p3 = (num(), num())
                if rel: q = (cur[0]+q[0], cur[1]+q[1]); p3 = (cur[0]+p3[0], cur[1]+p3[1])
                p = [(cur[0]+2/3*(q[0]-cur[0]), cur[1]+2/3*(q[1]-cur[1])),
                     (p3[0]+2/3*(q[0]-p3[0]), p3[1]+2/3*(q[1]-p3[1])), p3]
            for t in [j/16 for j in range(1, 17)]:
                mt = 1-t
                pts.append((mt**3*cur[0]+3*mt*mt*t*p[0][0]+3*mt*t*t*p[1][0]+t**3*p[2][0],
                            mt**3*cur[1]+3*mt*mt*t*p[0][1]+3*mt*t*t*p[1][1]+t**3*p[2][1]))
            cur = p[2]
        elif c == "A":
            rx, ry, _rot, laf, sf, x, y = (num() for _ in range(7))
            end = (cur[0]+x, cur[1]+y) if rel else (x, y)
            # endpoint -> center (no rotation in our icons)
            dx, dy = (cur[0]-end[0])/2, (cur[1]-end[1])/2
            lam = dx*dx/(rx*rx) + dy*dy/(ry*ry)
            if lam > 1: rx *= math.sqrt(lam); ry *= math.sqrt(lam)
            co = math.sqrt(max(0, (rx*rx*ry*ry - rx*rx*dy*dy - ry*ry*dx*dx) /
                               (rx*rx*dy*dy + ry*ry*dx*dx))) if (rx*rx*dy*dy+ry*ry*dx*dx) else 0
            if laf == sf: co = -co
            cx = co*rx*dy/ry + (cur[0]+end[0])/2
            cy = -co*ry*dx/rx + (cur[1]+end[1])/2
            a1 = math.atan2((cur[1]-cy)/ry, (cur[0]-cx)/rx)
            a2 = math.atan2((end[1]-cy)/ry, (end[0]-cx)/rx)
            da = a2 - a1
            if sf and da < 0: da += 2*math.pi
            if not sf and da > 0: da -= 2*math.pi
            for j in range(1, 25):
                a = a1 + da*j/24
                pts.append((cx+rx*math.cos(a), cy+ry*math.sin(a)))
            cur = end
        else:
            i += 1
    return pts

_cache = {}
def draw_icon(dr, name, x, y, size_dp, color):
    if name not in _cache:
        root = ET.parse(os.path.join(DRAW, name + ".xml")).getroot()
        ns = "{http://schemas.android.com/apk/res/android}"
        _cache[name] = [(p.get(ns+"pathData") or p.get("d"), p.get(ns+"fillColor")) for p in root]
    k = size_dp * S / 24
    for d, fill in _cache[name]:
        pts = parse_path(d)
        seg = []
        for p in pts + [None]:
            if p is None:
                if len(seg) > 1:
                    if fill and fill not in ("#00000000",):
                        dr.polygon(seg, fill=color)
                    else:
                        dr.line(seg, fill=color, width=max(2, int(1.8*k)), joint="curve")
                seg = []
            else:
                seg.append((x + p[0]*k, y + p[1]*k))

def rr(dr, box, r, **kw): dr.rounded_rectangle(box, radius=r*S, **kw)

def cell(dr, x, y, w, icon, color, title, value, th):
    dr.rectangle([x, y, x+w, y+56*S], fill=th["page"])
    draw_icon(dr, icon, x+19*S, y+15*S, 26, color)  # 16 margin + centered in 32
    dr.text((x+64*S, y+28*S), title, font=font(17), fill=th["ink"], anchor="lm")
    if value and value.startswith("!"):
        rr(dr, [x+w-56*S, y+18*S, x+w-36*S, y+38*S], 10, fill=C("#FA5151"))
        dr.text((x+w-46*S, y+28*S), value[1:], font=font(12),
                fill=(255, 255, 255), anchor="mm")
    elif value:
        dr.text((x+w-36*S, y+28*S), value, font=font(14), fill=th["tert"], anchor="rm")
    draw_icon(dr, "ic_chevron_right", x+w-32*S, y+18*S, 20, th["tert"])
    return y + 56*S

def group(dr, x, y, w, cells, th):
    y += 8*S
    for i, c in enumerate(cells):
        y = cell(dr, x, y, w, *c, th)
        if i < len(cells)-1:
            dr.line([x+64*S, y, x+w, y], fill=th["hair"], width=1)
    return y

DARK = dict(canvas=C("#111111"), page=C("#191919"), ink=C("#EDEDED"),
            sec=C("#A6A6A6"), tert=C("#8A8A8A"), hair=C("#262626"),
            accent=C("#5EA8FF"), teal=C("#5EC8BC"), coral=C("#F0A184"),
            amber=C("#E0A526"), tab=C("#1E1E1E"))
LIGHT = dict(canvas=C("#EDEDED"), page=C("#FFFFFF"), ink=C("#1A1A1A"),
             sec=C("#595959"), tert=C("#767676"), hair=C("#E6E6E6"),
             accent=C("#1677FF"), teal=C("#0F766E"), coral=C("#B85A42"),
             amber=C("#B96A1B"), tab=C("#F7F7F7"))

def discover(dr, x, w):
    th = DARK
    dr.rectangle([x, 0, x+w, 800*S], fill=th["canvas"])
    dr.text((x+w/2, 28*S), "发现", font=font(17), fill=th["ink"], anchor="mm")
    draw_icon(dr, "ic_plus_circle", x+w-48*S, 4*S, 48, th["ink"])
    y = 56*S
    y = group(dr, x, y, w, [
        ("ic_template", th["accent"], "Prompt 模板库", "4"),
        ("ic_smile", th["teal"], "快捷短语", "6"),
        ("ic_star", th["amber"], "收藏夹", "3"),
        ("ic_note", th["coral"], "全局笔记本", None)], th)
    y = group(dr, x, y, w, [
        ("ic_broadcast", th["accent"], "群发提问", None),
        ("ic_switch", th["teal"], "智能切号", None),
        ("ic_overview", th["coral"], "账号总览", "5"),
        ("ic_health", th["accent"], "账号健康中心", None)], th)
    y = group(dr, x, y, w, [
        ("ic_search", th["teal"], "全局搜索", None),
        ("ic_clipboard", th["coral"], "剪贴板历史", "12"),
        ("ic_bell", th["accent"], "通知中心", "!2"),
        ("ic_history", th["teal"], "最近文件", "4")], th)
    y = group(dr, x, y, w, [
        ("ic_chart", th["coral"], "使用统计", None),
        ("ic_wifi", th["teal"], "网络诊断", None),
        ("ic_theater", th["accent"], "双账号剧场", None),
        ("ic_puzzle", th["coral"], "技能 · MCP 共享中心", None)], th)
    tabbar(dr, x, w, 2, th, dot=True)

def me(dr, x, w):
    th = LIGHT
    dr.rectangle([x, 0, x+w, 800*S], fill=th["canvas"])
    dr.rectangle([x, 0, x+w, 128*S], fill=th["page"])
    rr(dr, [x+16*S, 40*S, x+80*S, 104*S], 6, fill=C("#B85A42"))
    dr.text((x+48*S, 72*S), "M", font=font(27), fill=(255,255,255), anchor="mm")
    dr.text((x+96*S, 52*S), "Muse 主账号", font=font(20), fill=th["ink"], anchor="lm")
    dr.text((x+96*S, 76*S), "Muse · claude.ai", font=font(14), fill=th["sec"], anchor="lm")
    rr(dr, [x+96*S, 90*S, x+96*S+76*S, 90*S+28*S], 14, fill=C("#DBEAFE"))
    dr.text((x+96*S+38*S, 104*S), "隔离生效", font=font(12), fill=C("#0F66E0"), anchor="mm")
    draw_icon(dr, "ic_chevron_right", x+w-36*S, 62*S, 20, th["tert"])
    y = 128*S
    y = group(dr, x, y, w, [
        ("ic_person", th["accent"], "账号管理", None),
        ("ic_shield", th["teal"], "账号隔离状态", None),
        ("ic_folder", th["coral"], "加密备份与恢复", None)], th)
    y = group(dr, x, y, w, [
        ("ic_moon", th["accent"], "深色模式", "跟随系统"),
        ("ic_text_size", th["teal"], "字体大小", "标准"),
        ("ic_bell", th["coral"], "同步完成提醒", None)], th)
    y = group(dr, x, y, w, [
        ("ic_storage", th["accent"], "缓存与数据占用", "128 MB"),
        ("ic_share", th["accent"], "配置导出 / 导入", None),
        ("ic_history", th["coral"], "备份提醒", "2 天前"),
        ("ic_health", th["teal"], "诊断信息", None)], th)
    tabbar(dr, x, w, 3, th)

def chat_panel(dr, x, w):
    th = DARK
    dr.rectangle([x, 0, x+w, 800*S], fill=th["page"])
    dr.rectangle([x, 0, x+w, 56*S], fill=th["canvas"])
    draw_icon(dr, "ic_back", x+4*S, 4*S, 48, th["ink"])
    rr(dr, [x+52*S, 12*S, x+84*S, 44*S], 6, fill=C("#B85A42"))
    dr.text((x+68*S, 28*S), "M", font=font(13), fill=(255,255,255), anchor="mm")
    dr.text((x+96*S, 28*S), "Muse 主账号", font=font(17), fill=th["ink"], anchor="lm")
    draw_icon(dr, "ic_more", x+w-48*S, 4*S, 48, th["ink"])
    dr.rectangle([x, 56*S, x+w, 58*S], fill=th["accent"])  # loading bar
    dr.text((x+w/2, 300*S), "（网页对话区）", font=font(14), fill=th["tert"], anchor="mm")
    # bottom hint bar
    by = 800*S - 64*S - 392*S
    dr.rectangle([x, by, x+w, by+64*S], fill=th["tab"])
    rr(dr, [x+18*S, by+12*S, x+w-66*S, by+52*S], 6, fill=C("#2C2C2C"))
    dr.text((x+30*S, by+32*S), "在上方页面输入框中发消息，＋ 可上传…",
            font=font(14), fill=th["tert"], anchor="lm")
    draw_icon(dr, "ic_plus_circle", x+w-60*S, by+8*S, 48, th["sec"])
    # grid panel
    py = by + 64*S
    dr.rectangle([x, py, x+w, 800*S], fill=th["tab"])
    rr(dr, [x+w/2-18*S, py+8*S, x+w/2+18*S, py+12*S], 2, fill=th["tert"])
    items = [("ic_image","相册"),("ic_camera","拍摄"),("ic_folder","文件"),("ic_refresh","刷新"),
             ("ic_template","模板"),("ic_smile","短语"),("ic_search","页内查找"),("ic_book","阅读模式"),
             ("ic_screenshot","截图"),("ic_share","导出对话"),("ic_summary","总结本页"),("ic_translate","翻译选中"),
             ("ic_minus_circle","缩小"),("ic_plus_circle","放大"),("ic_star","收藏本页"),("ic_list","返回列表")]
    cw = (w - 32*S) / 4
    for i, (icon, label) in enumerate(items):
        cx = x + 16*S + cw*(i % 4) + cw/2
        cy = py + 28*S + (i//4) * 94*S
        rr(dr, [cx-28*S, cy, cx+28*S, cy+56*S], 12, fill=C("#2C2C2C"))
        draw_icon(dr, icon, cx-14*S, cy+14*S, 28, th["sec"])
        dr.text((cx, cy+56*S+6*S), label, font=font(12), fill=th["sec"], anchor="mt")

def tabbar(dr, x, w, active, th, dot=False):
    y = 800*S - 60*S
    dr.rectangle([x, y, x+w, 800*S], fill=th["tab"])
    dr.line([x, y, x+w, y], fill=th["hair"], width=1)
    names = ["消息", "通讯录", "发现", "我"]
    icons = ["ic_tab_message", "ic_tab_contacts", "ic_tab_discover", "ic_tab_me"]
    for i in range(4):
        cx = x + w*(i+0.5)/4
        col = th["accent"] if i == active else th["sec"]
        name = icons[i] if i == active else icons[i] + "_outline"
        draw_icon(dr, name, cx-14*S, y+4*S, 28, col)
        if dot and i == 2:
            dr.ellipse([cx+10*S, y+2*S, cx+18*S, y+10*S], fill=C("#FA5151"))
        dr.text((cx, y+36*S), names[i], font=font(10), fill=col, anchor="mt")

def main():
    W, H = 360*S, 800*S
    img = Image.new("RGB", (W*3 + 16*S, H), (40, 40, 40))
    dr = ImageDraw.Draw(img)
    discover(dr, 0, W)
    me(dr, W + 8*S, W)
    chat_panel(dr, 2*W + 16*S, W)
    out = sys.argv[1] if len(sys.argv) > 1 else "/tmp/ui-preview-android-1.8.1.png"
    img.save(out)
    print(out)

if __name__ == "__main__":
    main()
