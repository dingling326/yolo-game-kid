"""測試：python -m unittest discover -s tests -v（VS Code：Tasks →「3. 跑測試」）。不需要攝影機。"""
import json
import math
import sys
import time
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from server import config as config_mod                       # noqa: E402
from server import hands as hands_mod                         # noqa: E402
from server import robot as robot_mod                         # noqa: E402
from server.app import build_app                              # noqa: E402
from server.detector import DemoPose, YoloPose                # noqa: E402
from server.sources import DemoSource, read_image             # noqa: E402

try:
    import mediapipe  # noqa: F401
    HAS_MEDIAPIPE = True
except ImportError:
    HAS_MEDIAPIPE = False

HERE = Path(__file__).resolve().parent
MODEL = ROOT / "models" / "yolo11n-pose.onnx"


class YoloTest(unittest.TestCase):
    def test_bus_matches_ultralytics(self):
        """bus.jpg 的結果要跟官方 ultralytics 套件一樣（bus_expected.json 是用官方套件跑出來的）"""
        det = YoloPose(MODEL)
        img = read_image(HERE / "bus.jpg")
        h, w = img.shape[:2]
        expected = json.loads((HERE / "bus_expected.json").read_text())
        people = det.detect(img)
        json.dumps(people)                      # 要能直接轉成 JSON（numpy 的 float32 不行）
        self.assertEqual(len(people), len(expected))
        for p in people:
            box = [p["box"][0] * w, p["box"][1] * h, p["box"][2] * w, p["box"][3] * h]
            ref = min(expected, key=lambda r: abs(r["box"][0] - box[0]))
            for a, b in zip(box, ref["box"]):
                self.assertAlmostEqual(a, b, delta=2.0)


class SpeedTest(unittest.TestCase):
    def test_full_speed(self):
        """Windows 要能解除背景限速；其他系統什麼都不做"""
        from server.speed import full_speed
        self.assertEqual(full_speed(), sys.platform == "win32")


class DemoTest(unittest.TestCase):
    def test_demo_raises_left_hand(self):
        demo = DemoPose()
        demo.t0 = time.time() - 4.5           # 第 3～6 秒是舉左手，第 4.5 秒舉到最高
        p = demo.detect(None)[0]
        self.assertEqual(len(p["kp"]), 17)
        self.assertLess(p["kp"][9][1], p["kp"][5][1] - 0.05)


class HandsTest(unittest.TestCase):
    @unittest.skipUnless(HAS_MEDIAPIPE, "沒有安裝 mediapipe")
    def test_real_photo_matches_yolo_sides(self):
        """真的照片：兩隻手；left／right 要跟 YOLO Pose 的手腕一致（遊戲用手指碰答案靠這個）"""
        img = read_image(HERE / "hands.jpg")
        found = hands_mod.HandDetector().detect(img)
        json.dumps(found)
        self.assertEqual(len(found), 2)
        person = YoloPose(MODEL).detect(img)[0]
        for h in found:
            wrist = h["kp"][0]
            nearest = min(("left", 9), ("right", 10), key=lambda s: math.dist(wrist, person["kp"][s[1]][:2]))[0]
            self.assertEqual(h["side"], nearest)


class RobotTest(unittest.TestCase):
    def test_rules_file_has_what_robot_js_uses(self):
        """robot.js 會用到的手勢和表情，robot_actions.json 都要允許，不然機器人會拒絕"""
        rules = robot_mod.load_rules()
        for skill in ("gesture.nod", "gesture.wave", "gesture.shake", "flow.bow"):
            self.assertIn(skill, rules["skills"])
        for face in ("default", "happy", "expecting"):
            self.assertIn(face, rules["expressions"])

    def test_guard(self):
        g = robot_mod.RobotGuard(robot_mod.MockRobot())
        self.assertIn("你好", g.run("say", text="你好"))
        with self.assertRaises(robot_mod.RobotRefused):
            g.run("say", text="又一次")            # 太頻繁
        with self.assertRaises(robot_mod.RobotRefused):
            g.run("move")                          # 不在白名單
        with self.assertRaises(robot_mod.RobotRefused):
            g.run("skill", name="flow.dance")      # 不在技能清單

    def test_config_robot_section(self):
        cfg = config_mod.load(["--config", str(ROOT / "config.json")])
        self.assertEqual(cfg["robot"]["mode"], "mock")
        self.assertIn("token", cfg["robot"])
        self.assertEqual(config_mod.DEFAULTS["robot"].get("token"), None, "不能改到預設值")
        self.assertEqual(config_mod.load(["--robot", "platform"])["robot"]["mode"], "platform")


class ServerTest(unittest.IsolatedAsyncioTestCase):
    async def test_icon_files(self):
        """Twemoji 圖檔和「我的圖案」資料夾要讀得到，資料夾外面的檔案不能讀"""
        from urllib.parse import quote
        from aiohttp.test_utils import TestClient, TestServer
        app = build_app({}, DemoSource(), DemoPose())
        async with TestClient(TestServer(app)) as client:
            self.assertEqual((await client.get("/assets/emoji/2b50.svg")).status, 200)
            self.assertEqual((await client.get("/" + quote("我的圖案/說明.txt"))).status, 200)
            self.assertEqual((await client.get("/" + quote("我的圖案/沒有這張.png"))).status, 404)
            self.assertEqual((await client.get("/" + quote("我的圖案/..%2Fconfig.json", safe="/%"))).status, 404)
            self.assertEqual((await client.get("/server/config.py")).status, 404)
            self.assertEqual((await client.get("/api/status")).status, 200)

    async def test_robot_api(self):
        from aiohttp.test_utils import TestClient, TestServer
        rules = {"cooldown_s": 0.0, "max_say_length": 100, "skills": ["gesture.wave"], "expressions": ["happy"]}
        app = build_app({}, DemoSource(), DemoPose(), robot_rules=rules)
        async with TestClient(TestServer(app)) as client:
            status = await (await client.get("/api/status")).json()
            self.assertEqual(status["robot_mode"], "mock")
            ws = await client.ws_connect("/ws")
            self.assertEqual((await ws.receive_json(timeout=5))["robot_mode"], "mock")
            r = await (await client.post("/api/robot", json={"action": "say", "text": "我們來玩答案接球"})).json()
            self.assertTrue(r["ok"])
            self.assertEqual(r["robot_mode"], "mock")
            for _ in range(30):                    # 機器人事件夾在姿勢訊息中間
                msg = await ws.receive_json(timeout=5)
                if msg["type"] == "robot":
                    break
            self.assertEqual(msg["type"], "robot")
            self.assertIn("答案接球", msg["result"])
            self.assertTrue((await (await client.post("/api/robot", json={"action": "skill", "name": "gesture.wave"})).json())["ok"])
            self.assertTrue((await (await client.post("/api/robot", json={"action": "expression", "name": "happy"})).json())["ok"])
            self.assertFalse((await (await client.post("/api/robot", json={"action": "skill", "name": "flow.dance"})).json())["ok"])
            # 點兩下打開的網頁（Origin: null）不能叫機器人：沒有 CORS 標頭，瀏覽器會擋
            r = await client.post("/api/robot", json={"action": "nod"}, headers={"Origin": "null"})
            self.assertIsNone(r.headers.get("Access-Control-Allow-Origin"))
            await ws.close()

    async def test_game_pages_and_websocket(self):
        from aiohttp.test_utils import TestClient, TestServer
        app = build_app({}, DemoSource(), DemoPose(), modules={"hands": hands_mod.DemoHands()})
        async with TestClient(TestServer(app)) as client:
            # 遊戲網頁本身由服務提供：index.html 用到的每一個檔案都要拿得到
            page = await client.get("/")
            self.assertEqual(page.status, 200)
            html = await page.text()
            self.assertIn("國英數遊樂園", html)
            import re
            for src in re.findall(r'(?:src|href)="((?:common|games)/[^"]+)"', html):
                self.assertEqual((await client.get("/" + src)).status, 200, src)

            ws = await client.ws_connect("/ws")
            hello = await ws.receive_json(timeout=5)
            self.assertEqual(hello["type"], "hello")
            self.assertEqual(len(hello["names"]), 17)
            self.assertEqual(set(hello["modules"]), {"hands"})
            pose = await ws.receive_json(timeout=5)
            self.assertEqual(pose["type"], "pose")
            self.assertEqual(len(pose["people"][0]["kp"]), 17)
            self.assertIn("hands", pose)
            await ws.close()

            # 沒開的功能要回清楚的錯誤，不能當掉
            r = await (await client.post("/api/chat", json={"messages": []})).json()
            self.assertFalse(r["ok"])
            r = await (await client.post("/api/asr", data=b"x")).json()
            self.assertFalse(r["ok"])

    async def test_need_skips_unused_detectors(self):
        """只看手的遊戲說不要全身骨架，就不能再跑；沒有網頁連著就都不跑；別的網頁還要骨架時要照跑"""
        import asyncio
        from aiohttp.test_utils import TestClient, TestServer

        class CountingPose(DemoPose):
            calls = 0

            def detect(self, frame):
                self.calls += 1
                return super().detect(frame)

        async def until(ws, ok):
            for _ in range(60):
                msg = await ws.receive_json(timeout=5)
                if msg["type"] == "pose" and ok(msg):
                    return
            self.fail("等不到想要的辨識結果")

        det = CountingPose()
        app = build_app({}, DemoSource(), det, modules={"hands": hands_mod.DemoHands()})
        async with TestClient(TestServer(app)) as client:
            await asyncio.sleep(0.3)
            self.assertEqual(det.calls, 0)                       # 沒有人連線
            ws = await client.ws_connect("/ws")
            await until(ws, lambda m: m["people"])               # 沒說就是全部都要
            await ws.send_str("不是 JSON")                        # 亂送不能斷線
            await ws.send_json({"type": "need", "pose": False, "hands": True})
            await until(ws, lambda m: not m["people"])
            calls = det.calls
            await until(ws, lambda m: m["hands"])
            self.assertEqual(det.calls, calls)
            other = await client.ws_connect("/ws")               # 另一個網頁要骨架
            await until(other, lambda m: m["people"])
            await other.close()
            await ws.close()

    async def test_cors_for_double_clicked_page(self):
        """用滑鼠點兩下打開的 index.html（Origin: null）可以用聊天和狀態；別的網站不行"""
        from aiohttp.test_utils import TestClient, TestServer
        app = build_app({}, DemoSource(), DemoPose())
        async with TestClient(TestServer(app)) as client:
            ok = await client.get("/api/status", headers={"Origin": "null"})
            self.assertEqual(ok.headers.get("Access-Control-Allow-Origin"), "null")
            pre = await client.options("/api/chat", headers={"Origin": "null", "Access-Control-Request-Method": "POST"})
            self.assertEqual(pre.status, 204)
            bad = await client.get("/api/status", headers={"Origin": "https://evil.example"})
            self.assertIsNone(bad.headers.get("Access-Control-Allow-Origin"))

    async def test_privacy_mode(self):
        """show_video: false：影像串流直接拒絕，但骨架照樣送"""
        from aiohttp.test_utils import TestClient, TestServer
        app = build_app({"show_video": False}, DemoSource(), DemoPose())
        async with TestClient(TestServer(app)) as client:
            self.assertEqual((await client.get("/video.mjpg")).status, 403)
            self.assertFalse((await (await client.get("/api/status")).json())["show_video"])
            ws = await client.ws_connect("/ws")
            self.assertFalse((await ws.receive_json(timeout=5))["show_video"])
            await ws.close()


if __name__ == "__main__":
    unittest.main()
