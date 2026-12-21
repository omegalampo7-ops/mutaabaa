#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
متابعة — بيبني data.json من مصادر عامة:
  * RSS بتاع يوتيوب لكل قناة (والفيديوهات المنشورة بس)
  * صفحات التطبيقات على GitHub Pages (الإصدار + لينك التحميل + آخر تحديث)
  * فحص كل لينك تحميل إنه شغال فعلًا
  * work.json / waiting.json / scheduled.json: اللي بيتكتب بالإيد
مفيش أي مفتاح API ولا سر في الملف ده.
"""
import html
import json
import os
import re
import sys
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone
from xml.etree import ElementTree as ET

ROOT = os.path.dirname(os.path.abspath(__file__))
UA = "Mozilla/5.0 (compatible; MutaabaaBot/1.0; +https://omegalampo7-ops.github.io/mutaabaa/)"
PER_CHANNEL = 8
AR_DIGITS = str.maketrans("٠١٢٣٤٥٦٧٨٩", "0123456789")
AR_MONTHS = {
    "يناير": 1, "فبراير": 2, "مارس": 3, "أبريل": 4, "ابريل": 4, "مايو": 5, "يونيو": 6,
    "يوليو": 7, "أغسطس": 8, "اغسطس": 8, "سبتمبر": 9, "أكتوبر": 10, "اكتوبر": 10,
    "نوفمبر": 11, "ديسمبر": 12,
}


def log(*a):
    print(*a, file=sys.stderr)


def get(url, timeout=25):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Language": "ar,en;q=0.8"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


def get_text(url, timeout=25):
    return get(url, timeout).decode("utf-8", "replace")


def head_ok(url, timeout=20):
    """True لو اللينك بيرجّع ملف فعلًا."""
    for method in ("HEAD", "GET"):
        try:
            req = urllib.request.Request(url, method=method, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=timeout) as r:
                if 200 <= r.status < 400:
                    if method == "HEAD":
                        return True
                    return True
        except urllib.error.HTTPError as e:
            if e.code in (405, 403, 400) and method == "HEAD":
                continue
            return False
        except Exception:
            if method == "HEAD":
                continue
            return False
    return False


# ---------------------------------------------------------------- YouTube
def feed_videos(url):
    """فيديو من فيد يوتيوب (قناة أو قائمة تشغيل). بيرجع [] لو الفيد شغال بس فاضي."""
    try:
        raw = get(url)
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return []
        raise
    root = ET.fromstring(raw)
    ns = {
        "a": "http://www.w3.org/2005/Atom",
        "yt": "http://www.youtube.com/xml/schemas/2015",
    }
    out = []
    for e in root.findall("a:entry", ns):
        vid = e.findtext("yt:videoId", default="", namespaces=ns)
        title = e.findtext("a:title", default="", namespaces=ns)
        pub = e.findtext("a:published", default="", namespaces=ns)
        if not vid or not pub:
            continue
        out.append({"id": vid, "title": title.strip(), "at": pub})
    return out


def channel_videos(cfg):
    """فيد القناة، ولو فاضي فيد قائمة الرفع (UU...) — بعض القنوات بتقفل فيد القناة."""
    cid = cfg["channel_id"]
    vids = feed_videos("https://www.youtube.com/feeds/videos.xml?channel_id=" + cid)
    if vids:
        return vids
    uploads = "UU" + cid[2:]
    return feed_videos("https://www.youtube.com/feeds/videos.xml?playlist_id=" + uploads)


# ---------------------------------------------------------------- Apps
APP_CARD = re.compile(r'<div class="app">(.*?)</div>', re.S)
APP_H2 = re.compile(r"<h2>(.*?)</h2>", re.S)
APP_LINK = re.compile(r'<a class="dl" href="([^"]+)"[^>]*>(.*?)</a>', re.S)
APP_DATE = re.compile(r"آخر تحديث\s*([^\s<]+)\s+([^\s<]+)\s+([0-9٠-٩]{4})")


def clean(s):
    return html.unescape(re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", s))).strip()


def parse_app_date(text):
    """«٢١ ديسمبر ٢٠٢٦» -> ISO (توقيت القاهرة UTC+2 في الشتا)."""
    m = APP_DATE.search(text)
    if not m:
        return None
    day = int(m.group(1).translate(AR_DIGITS))
    month = AR_MONTHS.get(m.group(2))
    year = int(m.group(3).translate(AR_DIGITS))
    if not month:
        return None
    return "%04d-%02d-%02d" % (year, month, day)


def parse_apps(notes):
    page = get_text("https://omegalampo7-ops.github.io/lampo-apps/apps/")
    items = []
    for card in APP_CARD.findall(page):
        h2 = APP_H2.search(card)
        link = APP_LINK.search(card)
        if not h2 or not link:
            continue
        name = clean(h2.group(1))
        url = html.unescape(link.group(1))
        label = clean(link.group(2))
        vm = re.search(r"الإصدار\s*([^\s·]+)", label)
        version = vm.group(1).translate(AR_DIGITS) if vm else ""
        items.append({
            "name": name,
            "version": version,
            "url": url,
            "live": head_ok(url),
            "note": notes.get(name, ""),
            "updated_at": None,
        })
    # تاريخ «آخر تحديث» من صفحة التطبيق نفسها (لو لها صفحة)
    for it in items:
        m = re.search(r"/([a-z0-9-]+?)-\d+(?:\.\d+)*\.apk$", it["url"])
        if not m:
            continue
        slug = m.group(1)
        try:
            page2 = get_text("https://omegalampo7-ops.github.io/lampo-apps/apps/%s.html" % slug)
            it["updated_at"] = parse_app_date(clean(page2))
        except Exception as e:
            log("app page skipped", it["name"], e)
    return items


# ---------------------------------------------------------------- main
def load_json(name, default):
    p = os.path.join(ROOT, name)
    if not os.path.exists(p):
        return default
    with open(p, encoding="utf-8") as f:
        return json.load(f)


def main():
    now = datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")
    prev = load_json("data.json", {}) or {}
    cfg = load_json("channels.json", {"channels": []})
    work = load_json("work.json", {"items": []})
    waiting = load_json("waiting.json", {"items": []})
    scheduled = load_json("scheduled.json", {"items": []})
    app_notes = load_json("apps-notes.json", {})

    problems = []

    # ---- فيديوهات
    prev_channels = {c["key"]: c for c in (prev.get("videos", {}) or {}).get("channels", [])}
    channels_out = []
    any_stale = False
    for c in cfg["channels"]:
        vids, failed = [], False
        try:
            vids = channel_videos(c)
        except Exception as e:
            log("channel failed", c["key"], e)
            failed = True

        if failed:
            old = prev_channels.get(c["key"])
            if old:
                old = dict(old)
                old["stale"] = True
                channels_out.append(old)
            else:
                channels_out.append({
                    "key": c["key"], "name": c["name"], "url": c["url"],
                    "videos": [], "note": "مش قادرين نجيب فيديوهات القناة دلوقتى",
                    "stale": True,
                })
            any_stale = True
            problems.append(c["key"])
            continue

        rows = [{"id": v["id"], "title": v["title"], "at": v["at"], "state": "pub",
                 "url": "https://www.youtube.com/watch?v=" + v["id"]} for v in vids]

        # المجدول اللي اتأكدنا منه بالإيد
        horizon = (datetime.now(timezone.utc) - timedelta(hours=3)).isoformat()
        for s2 in scheduled.get("items", []):
            if s2.get("channel") != c["key"]:
                continue
            if s2.get("at", "") < horizon:
                continue  # وقته عدى: يا اتنشر وظهر في الفيد، يا اتلغى
            if any(r["id"] == s2.get("id") for r in rows):
                continue
            rows.append({"id": s2.get("id", ""), "title": s2.get("title", ""), "at": s2["at"],
                         "state": "sch", "url": "https://www.youtube.com/watch?v=" + s2.get("id", "")})

        rows.sort(key=lambda r: r["at"], reverse=True)
        pub = [r for r in rows if r["state"] == "pub"][:PER_CHANNEL]
        sch = [r for r in rows if r["state"] == "sch"]
        channels_out.append({
            "key": c["key"], "name": c["name"], "url": c["url"],
            "videos": (sch + pub)[:PER_CHANNEL + 2],
            "note": c.get("note", "") if not rows else "",
            "stale": False,
        })

    videos_checked = now if not any_stale else (prev.get("videos", {}) or {}).get("checked_at", now)

    # ---- تطبيقات
    try:
        apps = parse_apps(app_notes)
        apps_checked, apps_stale = now, False
    except Exception as e:
        log("apps failed", e)
        prev_apps = (prev.get("apps", {}) or {})
        apps = prev_apps.get("items", [])
        apps_checked = prev_apps.get("checked_at", now)
        apps_stale = True
        problems.append("apps")

    # ---- الشغال دلوقتى (بيتكتب بالإيد + تواريخ حقيقية من المصادر)
    ch_index = {c["key"]: c for c in channels_out}
    app_updated = [a["updated_at"] for a in apps if a.get("updated_at")]
    work_items = []
    for it in work.get("items", []):
        row = {
            "title": it["title"],
            "line": it["line"],
            "url": it.get("url", ""),
            "source": it.get("source", ""),
            "updated_at": it.get("updated_at"),
        }
        auto = it.get("auto_channel")
        if auto and auto in ch_index:
            vids = [v for v in ch_index[auto]["videos"] if v["state"] == "pub"]
            if vids:
                row["updated_at"] = vids[0]["at"]
        if it.get("auto_apps") and app_updated:
            row["updated_at"] = max(app_updated)
        if it.get("auto_app"):
            want = it["auto_app"].lower()
            for a in apps:
                if want in a["name"].lower() and a.get("updated_at"):
                    row["updated_at"] = a["updated_at"]
                    break
        work_items.append(row)

    # ---- آخر تحديث: آخر ٥ حاجات اتحركت (فيديوهات نزلت + نسخ تطبيقات)
    updates = []
    for c in channels_out:
        for v in c["videos"]:
            if v["state"] != "pub":
                continue
            updates.append({"kind": "فيديو جديد", "title": v["title"], "at": v["at"],
                            "sort": v["at"], "url": v["url"], "where": c["name"]})
    for a in apps:
        if not a.get("updated_at"):
            continue
        updates.append({"kind": "نسخة جديدة", "title": a["name"],
                        "at": a["updated_at"], "sort": a["updated_at"] + "T12:00:00+02:00",
                        "url": a["url"], "where": "الإصدار " + a.get("version", "")})
    def _ts(v):
        try:
            return datetime.fromisoformat(v.replace("Z", "+00:00")).astimezone(timezone.utc)
        except Exception:
            return datetime(1970, 1, 1, tzinfo=timezone.utc)

    updates.sort(key=lambda u: _ts(u["sort"]), reverse=True)
    updates = updates[:5]

    data = {
        "built_at": now,
        "updates": {"checked_at": now, "items": updates},
        "work": {"checked_at": now, "items": work_items},
        "videos": {"checked_at": videos_checked, "channels": channels_out, "stale": any_stale},
        "apps": {"checked_at": apps_checked, "items": apps, "stale": apps_stale},
        "waiting": {"checked_at": now, "items": waiting.get("items", [])},
        "problems": problems,
    }

    out = os.path.join(ROOT, "data.json")
    with open(out, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
    log("wrote data.json:", len(work_items), "work,", sum(len(c["videos"]) for c in channels_out),
        "videos,", len(apps), "apps, problems:", problems)


if __name__ == "__main__":
    main()
