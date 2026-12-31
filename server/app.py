"""網頁伺服器（aiohttp）：

  GET  /                 國英數遊樂園（index.html）
  GET  /common/...、/games/...  遊戲的程式和題庫
  GET  /api/status       狀態：影像來源、模型、每秒幾張、語音辨識、聊天
  GET  /video.mjpg       攝影機畫面（MJPEG 串流）
  GET  /ws               WebSocket：每一張畫面送一則 {"type": "pose", "people": [...], "hands": [...]}；
                         機器人做了什麼送 {"type": "robot", ...}
                         網頁可以送 {"type": "need", "pose": false, "hands": true} 說它現在要哪些辨識（沒送＝全部都要）。
                         沒有人要的就不做：全身骨架最花時間，只看手的遊戲關掉它，手可以跟到攝影機的速度
  POST /api/robot        叫機器人做事 {"action": "say", "text": "..."}（動作白名單在 robot_actions.json）。
                         只開給同一個網址的網頁（http://127.0.0.1:8800），點兩下打開的 index.html 不能叫機器人
  POST /api/chat        跟夥伴聊天：送 {"messages": [...], "page": "答案接球", "audience": "kid", "bot": "熊熊"}，
                         回傳 {"ok": true, "reply": "...", "alert": false}
  POST /api/asr          語音辨識：送 16 kHz 單聲道 WAV（?prompt=這頁可能會聽到的詞），回傳 {"ok": true, "text": "..."}

攝影機、YOLO、手部辨識在背景執行緒跑，網頁伺服器在 asyncio 迴圈跑，用 call_soon_threadsafe 把結果交過來。
"""
import asyncio
import json
import logging
import re
import threading
import time
import webbrowser
from types import SimpleNamespace

import cv2
from aiohttp import web

from . import asr, chat, config, hands, keypoints
from .detector import DemoPose, YoloPose
from .robot import MockRobot, RobotGuard, RobotRefused, make_robot
from .sources import open_source
from .speed import full_speed

log = logging.getLogger("server")
WEB = config.ROOT                            # 遊戲網頁就在專案資料夾（index.html、common/、games/）
CTX = web.AppKey("ctx", SimpleNamespace)     # 伺服器的狀態：影像來源、辨識、hub


class Client:
    """一個 WebSocket 連線。姿勢只留最新的一則（網路慢就跳過舊的），機器人事件一則都不丟"""

    def __init__(self):
        self.pose = None
        self.events = []
        self.wake = asyncio.Event()
        self.need = {}                       # 這個網頁說它要不要某種辨識；沒說的就是要


class Hub:
    def __init__(self):
        self.clients = set()
        self.jpeg = None
        self.fps = 0.0
        self.frame_ready = asyncio.Event()

    def wants(self, key):
        """現在有沒有網頁需要這種辨識（"pose"、"hands"…）。辨識執行緒會呼叫，所以先複製一份再看"""
        return any(c.need.get(key, True) for c in tuple(self.clients))

    def publish_video(self, jpeg):
        """攝影機每來一張就呼叫一次（在 asyncio 迴圈裡執行）。畫面不等辨識，才不會一頓一頓的"""
        self.jpeg = jpeg
        ready, self.frame_ready = self.frame_ready, asyncio.Event()
        ready.set()

    def publish(self, msg):
        """背景執行緒每辨識完一張就呼叫一次（在 asyncio 迴圈裡執行）"""
        self.fps = msg["fps"]
        data = json.dumps(msg, ensure_ascii=False)
        for c in self.clients:
            c.pose = data
            c.wake.set()

    def event(self, msg):
        data = json.dumps(msg, ensure_ascii=False)
        for c in self.clients:
            c.events.append(data)
            c.wake.set()


def capture_loop(stop, source, detector, modules, hub, loop, show_video=True):
    """modules：其他辨識模組 {"hands": 手部}，結果放在訊息裡同名的欄位。要加新的辨識，加在這裡就好

    這個執行緒只讀畫面、送影像（攝影機多快就多快）；辨識在另一個執行緒拿最新的一張來做，做不完的就跳過。
    """
    latest = {"frame": None, "seq": 0}
    cond = threading.Condition()
    threading.Thread(target=detect_loop, daemon=True,
                     args=(stop, latest, cond, detector, modules, hub, loop)).start()
    misses = 0
    while not stop.is_set():
        frame = source.read()
        if frame is None:
            misses += 1
            if misses == 30:
                log.warning("讀不到畫面了（攝影機被拔掉或被別的程式拿走？）")
            time.sleep(0.05)
            continue
        misses = 0
        with cond:
            latest["frame"], latest["seq"] = frame, latest["seq"] + 1
            cond.notify()
        # 隱私模式：影像不編碼、不送出，畫面只留在這台電腦的記憶體裡
        if show_video:
            ok, buf = cv2.imencode(".jpg", frame, [cv2.IMWRITE_JPEG_QUALITY, 70])
            if ok:
                loop.call_soon_threadsafe(hub.publish_video, buf.tobytes())
    with cond:
        cond.notify()


def detect_loop(stop, latest, cond, detector, modules, hub, loop):
    fps, prev = 0.0, time.perf_counter()
    seen = 0
    while not stop.is_set():
        with cond:
            cond.wait_for(lambda: latest["seq"] != seen or stop.is_set(), timeout=0.5)
            if latest["seq"] == seen:
                continue
            frame, seen = latest["frame"], latest["seq"]
        want_pose = hub.wants("pose")
        wanted = {key: module for key, module in modules.items() if hub.wants(key)}
        if not want_pose and not wanted:         # 沒有網頁在看（或都縮到背景）：休息，不佔 CPU
            hub.fps = fps = 0.0
            prev = time.perf_counter()
            continue
        people = []
        if want_pose:
            try:
                people = detector.detect(frame)
            except Exception:
                log.exception("辨識失敗")
        extra = {}
        for key, module in wanted.items():
            try:
                extra[key] = module.detect(frame)
            except Exception:
                log.exception("%s 辨識失敗", module.label)
                extra[key] = []
        now = time.perf_counter()
        fps = 0.9 * fps + 0.1 / max(now - prev, 1e-3) if fps else 1 / max(now - prev, 1e-3)
        prev = now
        h, w = frame.shape[:2]
        msg = {"type": "pose", "t": round(time.time(), 3), "fps": round(fps, 1), "w": w, "h": h,
               "people": people, "hands": [], **extra}
        loop.call_soon_threadsafe(hub.publish, msg)


# ---------------------------------------------------------------- 網頁

@web.middleware
async def no_cache(request, handler):
    """改了遊戲程式或題庫，按重新整理就看得到，不會被瀏覽器快取住"""
    resp = await handler(request)
    if not request.path.startswith(("/video", "/ws")):
        resp.headers["Cache-Control"] = "no-cache"
    return resp


# 用滑鼠點兩下打開的 index.html（來源是 "null"）也可以用語音辨識和聊天。只開給這台電腦上的網頁
CORS_PATHS = ("/api/status", "/api/asr", "/api/chat")
CORS_ORIGIN = re.compile(r"^(null|https?://(localhost|127\.0\.0\.1)(:\d+)?)$")


@web.middleware
async def cors(request, handler):
    origin = request.headers.get("Origin", "")
    allowed = request.path in CORS_PATHS and CORS_ORIGIN.match(origin)
    if allowed and request.method == "OPTIONS":      # 瀏覽器先問一次「可不可以送」
        resp = web.Response(status=204)
        resp.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
        resp.headers["Access-Control-Allow-Headers"] = "Content-Type"
        resp.headers["Access-Control-Max-Age"] = "600"
    else:
        resp = await handler(request)
    if allowed:
        resp.headers["Access-Control-Allow-Origin"] = origin
        resp.headers["Vary"] = "Origin"
    return resp


async def index(request):
    return web.FileResponse(WEB / "index.html")


MY_ICONS = WEB / "我的圖案"


async def my_icon(request):
    """「我的圖案」資料夾裡的圖：只給這個資料夾裡的檔案，其他一律 404"""
    if request.match_info["folder"] != MY_ICONS.name:
        raise web.HTTPNotFound()
    path = (MY_ICONS / request.match_info["name"]).resolve()
    if path.parent != MY_ICONS.resolve() or not path.is_file():
        raise web.HTTPNotFound()
    return web.FileResponse(path)


async def status(request):
    app = request.app[CTX]
    return web.json_response({
        "source": app.source.label, "source_kind": app.source.kind,
        "detector": app.detector.label, "robot": app.robot.label, "robot_mode": app.robot.mode,
        "fps": app.hub.fps, "clients": len(app.hub.clients), "notice": app.notice,
        "modules": {k: m.label for k, m in app.modules.items()},
        "show_video": app.cfg.get("show_video", True),
        "asr": app.asr.label if app.asr else None,
        "chat": app.chat.label if app.chat else None,
    })


async def video(request):
    if not request.app[CTX].cfg.get("show_video", True):
        raise web.HTTPForbidden(text="隱私模式：不送出影像（config.json 的 show_video）")
    hub = request.app[CTX].hub
    resp = web.StreamResponse(headers={"Content-Type": "multipart/x-mixed-replace; boundary=frame",
                                       "Cache-Control": "no-store"})
    await resp.prepare(request)
    try:
        while True:
            await hub.frame_ready.wait()
            if hub.jpeg:
                await resp.write(b"--frame\r\nContent-Type: image/jpeg\r\nContent-Length: %d\r\n\r\n" % len(hub.jpeg)
                                 + hub.jpeg + b"\r\n")
    except (ConnectionResetError, asyncio.CancelledError):
        pass
    return resp


async def websocket(request):
    app = request.app[CTX]
    ws = web.WebSocketResponse(heartbeat=20)
    await ws.prepare(request)
    client = Client()
    app.hub.clients.add(client)
    await ws.send_json({"type": "hello", "names": keypoints.NAMES, "skeleton": keypoints.SKELETON,
                        "source": app.source.label, "source_kind": app.source.kind,
                        "detector": app.detector.label, "robot": app.robot.label, "robot_mode": app.robot.mode,
                        "modules": {k: m.label for k, m in app.modules.items()},
                        "hand_connections": hands.CONNECTIONS, "show_video": app.cfg.get("show_video", True),
                        "asr": app.asr.label if app.asr else None},
                       dumps=lambda o: json.dumps(o, ensure_ascii=False))

    async def sender():
        while not ws.closed:
            await client.wake.wait()
            client.wake.clear()
            events, client.events = client.events, []
            for data in events:
                await ws.send_str(data)
            if client.pose:
                data, client.pose = client.pose, None
                await ws.send_str(data)

    task = asyncio.create_task(sender())
    try:
        async for m in ws:      # 網頁只會送「我要哪些辨識」；其他的忽略
            if m.type != web.WSMsgType.TEXT:
                continue
            try:
                body = json.loads(m.data)
            except ValueError:
                continue
            if isinstance(body, dict) and body.get("type") == "need":
                client.need = {k: bool(v) for k, v in body.items() if k != "type"}
    finally:
        task.cancel()
        app.hub.clients.discard(client)
    return ws


async def robot_api(request):
    app = request.app[CTX]
    try:
        body = await request.json()
    except ValueError:
        return web.json_response({"ok": False, "error": "要送 JSON"}, status=400)
    action, text, name = body.get("action"), body.get("text", ""), body.get("name", "")
    try:
        # 接平台時要等網路，放到執行緒做，不卡住影像串流
        result = await asyncio.get_running_loop().run_in_executor(None, app.guard.run, action, text, name)
    except RobotRefused as e:
        app.hub.event({"type": "robot", "ok": False, "action": action, "error": str(e)})
        return web.json_response({"ok": False, "error": str(e)})
    app.hub.event({"type": "robot", "ok": True, "action": action, "result": result,
                   "text": text if action == "say" else "", "robot_mode": app.robot.mode})
    return web.json_response({"ok": True, "result": result, "robot_mode": app.robot.mode})


async def asr_api(request):
    app = request.app[CTX]
    if app.asr is None:
        return web.json_response({"ok": False, "error": "語音辨識沒有開（config.json 的 asr）"})
    data = await request.read()
    if not data or len(data) > 5_000_000:
        return web.json_response({"ok": False, "error": "聲音太長或是空的"}, status=400)
    prompt = request.query.get("prompt", "")[:300]
    try:
        # 辨識要幾百毫秒，放到執行緒做，不卡住影像串流
        out = await asyncio.get_running_loop().run_in_executor(None, app.asr.transcribe, data, prompt)
    except asr.AsrUnavailable as e:
        return web.json_response({"ok": False, "error": str(e)})
    except Exception as e:
        log.exception("語音辨識失敗")
        return web.json_response({"ok": False, "error": f"語音辨識失敗：{e}"})
    return web.json_response({"ok": True, **out})


async def chat_api(request):
    app = request.app[CTX]
    if app.chat is None:
        return web.json_response({"ok": False, "error": "聊天功能沒有開（config.json 的 chat）"})
    try:
        body = await request.json()
    except ValueError:
        return web.json_response({"ok": False, "error": "要送 JSON"}, status=400)
    try:
        # 等模型回答要幾秒，放到執行緒做，不卡住影像串流。對話內容不寫進紀錄
        out = await asyncio.get_running_loop().run_in_executor(
            None, app.chat.reply, body.get("messages") or [], str(body.get("name") or ""), str(body.get("page") or ""),
            str(body.get("audience") or "kid"), str(body.get("bot") or ""))
    except chat.ChatUnavailable as e:
        return web.json_response({"ok": False, "error": str(e)})
    except ValueError as e:
        return web.json_response({"ok": False, "error": str(e)}, status=400)
    except Exception as e:
        log.exception("聊天失敗")
        return web.json_response({"ok": False, "error": f"聊天失敗：{e}"})
    return web.json_response({"ok": True, **out})


def build_app(cfg, source, detector, notice=None, modules=None, asr_engine=None, chat_bot=None, robot=None,
              robot_rules=None):
    """modules：其他辨識模組 {"hands": ...}（沒給＝只認姿勢）；robot：沒給就用模擬機器人"""
    modules = modules or {}
    robot = robot or MockRobot()
    app = web.Application(middlewares=[cors, no_cache])
    ctx = app[CTX] = SimpleNamespace(cfg=cfg, source=source, detector=detector, notice=notice, hub=None,
                                     modules=modules, asr=asr_engine, chat=chat_bot,
                                     robot=robot, guard=RobotGuard(robot, robot_rules))
    app.router.add_get("/", index)
    app.router.add_get("/index.html", index)
    app.router.add_get("/api/status", status)
    app.router.add_get("/video.mjpg", video)
    app.router.add_get("/ws", websocket)
    app.router.add_post("/api/robot", robot_api)
    app.router.add_post("/api/asr", asr_api)
    app.router.add_post("/api/chat", chat_api)
    app.router.add_static("/common", WEB / "common")
    app.router.add_static("/games", WEB / "games")
    app.router.add_static("/assets", WEB / "assets")                    # Twemoji 圖檔
    # 自己換的圖案（aiohttp 的固定路徑不認中文，所以用參數接，再檢查資料夾名稱；要放最後）
    app.router.add_get("/{folder}/{name}", my_icon)

    async def start(_app):
        ctx.hub = Hub()
        ctx.stop = threading.Event()
        ctx.thread = threading.Thread(target=capture_loop, daemon=True, args=(
            ctx.stop, source, detector, modules, ctx.hub, asyncio.get_running_loop(), cfg.get("show_video", True)))
        ctx.thread.start()

    async def cleanup(_app):
        ctx.stop.set()
        ctx.thread.join(timeout=2)
        source.close()

    app.on_startup.append(start)
    app.on_cleanup.append(cleanup)
    return app


def main(argv=None):
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(message)s", datefmt="%H:%M:%S")
    logging.getLogger("aiohttp.access").setLevel(logging.WARNING)
    for noisy in ("faster_whisper", "httpx", "huggingface_hub"):      # 語音辨識每一句都會印，太吵
        logging.getLogger(noisy).setLevel(logging.WARNING)
    cfg = config.load(argv)
    full_speed()

    source, notice = open_source(cfg)
    demo = source.kind == "demo"
    if demo:
        detector = DemoPose()
    else:
        try:
            detector = YoloPose(cfg["model"], conf=cfg["conf"], max_people=cfg["max_people"], device=cfg["device"])
        except Exception as e:
            source.close()
            raise SystemExit(f"載入模型失敗：{e}\n模型檔：{cfg['model']}")
    modules = {}
    if cfg["hands"]:
        try:
            modules["hands"] = hands.DemoHands() if demo else hands.HandDetector(max_hands=cfg["max_hands"])
        except hands.HandsUnavailable as e:
            notice = (notice + "；" if notice else "") + f"手部辨識關閉：{e}"
    asr_engine = None
    if cfg.get("asr"):
        try:
            asr_engine = asr.WhisperASR(cfg["asr_model"], cfg["asr_device"])
        except asr.AsrUnavailable as e:
            notice = (notice + "；" if notice else "") + f"語音辨識關閉：{e}"
    chat_bot = None
    if cfg.get("chat"):
        try:
            chat_bot = chat.make_bot(cfg)
        except chat.ChatUnavailable as e:
            notice = (notice + "；" if notice else "") + f"聊天功能關閉：{e}"
    try:
        robot = make_robot(cfg)
    except Exception as e:
        log.warning("接不上平台的機器人（%s），改用模擬機器人", e)
        robot = MockRobot()
        notice = (notice + "；" if notice else "") + f"接不上平台的機器人，改用模擬：{e}"

    if notice:
        log.warning(notice)
    log.info("影像：%s｜辨識：%s｜機器人：%s", source.label,
             "、".join([detector.label] + [m.label for m in modules.values()]), robot.label)
    if not cfg["show_video"]:
        log.info("隱私模式：網頁只看得到骨架，不送出影像")
    url = f"http://{'127.0.0.1' if cfg['host'] in ('0.0.0.0', '127.0.0.1') else cfg['host']}:{cfg['port']}"
    print(f"\n  國英數遊樂園：{url}\n  要停止請按 Ctrl+C（或 VS Code 的紅色方塊）\n", flush=True)

    app = build_app(cfg, source, detector, notice, modules, asr_engine, chat_bot, robot)
    if cfg.get("open_browser", True):
        async def open_page(_app):
            asyncio.get_running_loop().call_later(0.5, webbrowser.open, url)
        app.on_startup.append(open_page)
    web.run_app(app, host=cfg["host"], port=cfg["port"], print=None, access_log=None)
    return 0
