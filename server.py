"""POE2 เช็กราคา - เซิร์ฟเวอร์ในเครื่อง (ใช้ Python อย่างเดียว ไม่ต้องลงอะไรเพิ่ม)

/api/leagues           ลีกทั้งหมด
/api/prices?league=X   ราคาทุกหมวด (&since=<updated> ถ้ายังไม่มีของใหม่ ตอบสั้น ๆ)
/api/classes           ความนิยมของแต่ละสาย
/api/craft             ฐาน + mod สำหรับจำลองคราฟ (RePoE)
/api/plan              Passive Tree + คลาส + Gem สำหรับวางแผน Build (RePoE)
/api/text              ข้อความเกมภาษาไทย (RePoE)
/api/items, /api/skills   ฐานข้อมูลไอเทม / สกิลทั้งเกม (dbdata.py)
/api/tradestats        รหัส mod ของเว็บเทรด ใช้ทำลิงก์ค้นหา (trade.py)
/api/history (POST)    ประวัติราคา {league, keys}
/api/pairs   (POST)    ราคาตรงแยกตามเงินที่รับ {league, keys} (pairs.py)
/api/shot    (POST)    รับภาพ {png} -> {id}; GET /api/shot/<id> ได้ภาพคืน
/api/scan-names, /api/scan-pictures (POST {id})   ชื่อ / รูปไอเทมที่เจอในภาพ (scan.py)
/api/scan-rate (POST {id})   อัตราตลาดบนหน้าค้าเงินตราในเกม (rate.py)
/api/show    (POST)    เรียกหน้าต่างแอปที่เปิดอยู่ขึ้นมา
/api/update            เวอร์ชันแอป + มีตัวใหม่ไหม; POST = ดาวน์โหลดแล้วอัปเดต (update.py)
/api/quit    (POST)    ปิดแอป
/api/pob   (POST)      ถอด PoB code / ลิงก์ pobb.in
"""
import json
import os
import sys
import threading
import urllib.parse
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import dbdata
import gametext
import guaranteed
import pairs
import plandata
import pob
import trade
import update
from gamedata import GameData
from history import History
from ninja import REFRESH, Ninja
from scan import Scanner, from_browser

ROOT = Path(__file__).resolve().parent
PORT = next((int(a[7:]) for a in sys.argv if a.startswith("--port=")), 8772)     # ตอนแก้โค้ดใช้พอร์ตอื่น จะได้ไม่ชนแอปที่เปิดอยู่
URL = f"http://localhost:{PORT}/"
HOSTS = {f"localhost:{PORT}", f"127.0.0.1:{PORT}"}
TYPES = {".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml"}
# ตัว .exe เก็บข้อมูลไว้นอกโฟลเดอร์โปรแกรม build ใหม่แล้วไม่หาย
USER = Path(os.environ["LOCALAPPDATA"]) / "POE2NinjaTH" if getattr(sys, "frozen", False) else ROOT / "userdata"
history = History(USER / "history")
scanner = Scanner(USER / "icons")


def on_prices(league, items):
    scanner.warm(league, items)
    history.record(league, items)


ninja = Ninja(USER / "cache", on_prices)
game = GameData(USER)
plan = GameData(USER, "plan", 1, plandata.SOURCES, plandata.compact)
thai = GameData(USER, "thai", 3, gametext.SOURCES, gametext.compact, gametext.OPTIONAL)
items_db = GameData(USER, "items", 1, dbdata.ITEM_SOURCES, dbdata.compact_items)
skills_db = GameData(USER, "skills", 1, dbdata.SKILL_SOURCES, dbdata.compact_skills)
extra = guaranteed.Extra(USER / "newcraft.json", ROOT / "js")
money = pairs.Pairs()
stats = trade.Trade(USER / "tradestats.json")
on_quit = []          # app.py ใส่ฟังก์ชันปิดโปรแกรม (ตัวติดตั้งเรียกก่อนลงทับ)
updater = update.Updater(update.installed(), lambda: [f() for f in on_quit])
on_show = []          # app.py ใส่ฟังก์ชันเปิดหน้าต่างไว้ที่นี่


class Handler(BaseHTTPRequestHandler):
    def send(self, code, body, ctype="application/json"):
        if not isinstance(body, bytes):
            body = json.dumps(body, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", ctype + "; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def allowed(self):
        """รับเฉพาะหน้าเว็บของโปรแกรมนี้ กันเว็บอื่นแอบเรียก"""
        origin = self.headers.get("Origin")
        if self.headers.get("Host") in HOSTS and (not origin or origin.split("//")[-1] in HOSTS):
            return True
        self.send(403, {"error": "errServer"})
        return False

    def do_GET(self):
        if not self.allowed():
            return
        u = urllib.parse.urlparse(self.path)
        q = {k: v[0] for k, v in urllib.parse.parse_qs(u.query).items()}
        try:
            if u.path == "/api/leagues":
                return self.send(200, ninja.leagues())
            if u.path == "/api/classes":
                return self.send(200, ninja.classes())
            if u.path == "/api/craft":
                d = game.get()
                return self.send(200, {**d, "extra": extra.get(d["items"])})
            if u.path.startswith("/api/shot/"):
                shot = scanner.shots.get(u.path[10:])
                return self.send(200, shot["png"], "image/png") if shot else self.send(404, {"error": "errScan"})
            if u.path == "/api/update":
                return self.send(200, updater.info())
            if u.path == "/api/tradestats":
                return self.send(200, stats.get())
            if u.path == "/api/text":
                return self.send(200, thai.get())
            if u.path == "/api/plan":
                return self.send(200, plan.get())
            if u.path == "/api/items":
                return self.send(200, items_db.get())
            if u.path == "/api/skills":
                return self.send(200, skills_db.get())
            if u.path == "/api/prices":
                return self.prices(q)
        except (ConnectionError, BrokenPipeError):
            return None
        except Exception as e:  # noqa: BLE001
            print("request failed:", ascii(e))
            return self.send(502, {"error": "errCraft" if u.path in ("/api/craft", "/api/plan", "/api/text", "/api/items", "/api/skills") else "errNinja"})
        return self.static(u.path)

    def prices(self, q):
        league = q.get("league", "")
        if league not in {l["name"] for l in ninja.leagues()}:
            return self.send(400, {"error": "errLeague"})
        s = ninja.prices(league)
        head = {k: s[k] for k in ("league", "updated", "checked", "rates", "failed")}
        head["refresh"] = REFRESH
        head["names"] = {c[0]: c[2] for c in ninja.menu.list}
        if not s["cats"]:
            return self.send(502, {"error": "errNinja"})
        if q.get("since") == str(s["updated"]):
            return self.send(200, {**head, "same": True})
        return self.send(200, {**head, "items": [i for c in s["cats"].values() for i in c]})

    def static(self, path):
        f = (ROOT / urllib.parse.unquote(path).lstrip("/")).resolve() if path != "/" else ROOT / "index.html"
        ok = f == ROOT / "index.html" or f.parent in (ROOT / "js", ROOT / "css")
        if not ok or f.suffix not in TYPES or not f.is_file():
            return self.send(404, {"error": "errServer"})
        return self.send(200, f.read_bytes(), TYPES[f.suffix])

    def do_POST(self):
        if not self.allowed():
            return
        if self.path == "/api/update":
            updater.start()
            return self.send(200, updater.info())
        if self.path in ("/api/show", "/api/quit"):
            for f in on_show if self.path == "/api/show" else on_quit:
                f()
            return self.send(200, {})
        if self.path.startswith(("/api/shot", "/api/scan-")):
            return self.scan()
        if self.path not in ("/api/pob", "/api/history", "/api/pairs"):
            return self.send(404, {"error": "errServer"})
        try:
            size = int(self.headers.get("Content-Length") or 0)
            if not 0 < size < 3_000_000:
                raise pob.PobError("errPobBig" if size else "errPobCode")
            body = json.loads(self.rfile.read(size))
            if self.path == "/api/history":
                return self.send(200, history.get(str(body["league"]), [str(k) for k in body["keys"]]))
            if self.path == "/api/pairs":
                s = ninja.data.get(str(body["league"])) or {"cats": {}}
                known = {i["k"] for c in s["cats"].values() for i in c if "vol" in i}
                return self.send(200, money.get(str(body["league"]), [str(k) for k in body["keys"]], known))
            return self.send(200, pob.load(body["text"]))
        except pob.PobError as e:
            return self.send(400, {"error": str(e)})
        except (ValueError, KeyError, TypeError):
            return self.send(400, {"error": "errPobCode"})

    def scan(self):
        try:
            size = int(self.headers.get("Content-Length") or 0)
            if not 0 < size < 40_000_000:
                raise ValueError("size")
            body = json.loads(self.rfile.read(size))
            if self.path == "/api/shot":
                return self.send(200, {"id": scanner.add(*from_browser(body))})
            if self.path == "/api/scan-names":
                return self.send(200, scanner.names(str(body["id"])))
            if self.path == "/api/scan-pictures":
                return self.send(200, scanner.pictures(str(body["id"]), lambda: [i for s in list(ninja.data.values()) for c in s["cats"].values() for i in c]))
            if self.path == "/api/scan-rate":
                return self.send(200, scanner.rate(str(body["id"])))
            return self.send(404, {"error": "errServer"})
        except Exception as e:  # noqa: BLE001 - ภาพเสีย หรือเครื่องไม่มี OCR
            print("scan failed:", ascii(e))
            return self.send(400, {"error": "errScan"})

    def log_message(self, *a):
        pass


class Server(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = False     # Windows: กันเปิดซ้อนสองตัวบนพอร์ตเดียว


def main():
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    show = "--no-browser" not in sys.argv
    try:
        srv = Server(("127.0.0.1", PORT), Handler)
    except OSError:
        print("โปรแกรมเปิดอยู่แล้ว")
        if show:
            webbrowser.open(URL)
        return
    threading.Thread(target=ninja.loop, daemon=True).start()
    print(f"POE2 เช็กราคา: {URL}\nปิดหน้าต่างนี้เพื่อปิดโปรแกรม", flush=True)
    if show:
        webbrowser.open(URL)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
