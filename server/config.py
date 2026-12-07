"""設定：config.json 的值，再用命令列參數覆蓋。"""
import argparse
import json
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

DEFAULTS = {
    "host": "127.0.0.1",
    "port": 8800,
    "open_browser": True,      # 啟動後自動打開遊戲網頁
    "source": "auto",          # auto：有攝影機就用，沒有就示範模式；camera；demo；或影片檔路徑
    "camera_index": 0,
    "width": 640,
    "height": 480,
    "model": "models/yolo11n-pose.onnx",
    "conf": 0.5,               # 人的信心分數低於這個就不算
    "max_people": 3,
    "device": "auto",          # auto：有顯示卡就用；cpu：強制用 CPU
    "hands": True,             # 手部辨識（手指）。關掉每秒可以多跑幾張，碰答案改用手腕
    "max_hands": 2,
    "asr": True,               # 語音辨識（用說的操作、跟熊熊說話）。不需要時改 false，就不會載入模型
    "asr_model": "small",      # Whisper 模型：tiny／base／small／medium。只有 CPU 的電腦建議 base
    "asr_device": "auto",      # auto：有 NVIDIA 顯示卡就用；cpu：只用 CPU
    "chat": True,              # 夥伴「熊熊」的聊天。不需要時改 false
    "chat_provider": "local",  # local：本機模型（Ollama，不用金鑰）；claude：Claude API（要設定 ANTHROPIC_API_KEY）
    "local_model": "qwen2.5:7b",
    "ollama_url": "http://127.0.0.1:11434",
    "chat_model": "claude-opus-5-5",
    "chat_effort": "low",      # 想多久：low 回得最快，聊天夠用；medium／high 比較深入但比較慢
    "show_video": True,        # false：隱私模式，網頁只看得到骨架，伺服器不送出影像
    # 機器人：mock＝模擬（網頁上畫一個機器人，不需要真機）；platform＝經過平台的 Gateway 接真的機器人
    # 接真機的 token 不寫在檔案裡，放在環境變數 ROBOT_TOKEN（或 .env）
    "robot": {"mode": "mock", "gateway": "http://127.0.0.1:8080", "robot_id": "zenbo-01"},
}


def load_dotenv(path=ROOT / ".env"):
    """讀專案資料夾的 .env（例如 ANTHROPIC_API_KEY=...）。.env 不會上傳 GitHub；已經有的環境變數不會被蓋掉"""
    if not path.exists():
        return
    for line in path.read_text(encoding="utf-8-sig").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        key, value = key.strip(), value.strip().strip('"').strip("'")
        if key and value and not os.environ.get(key):
            os.environ[key] = value


def load(argv=None):
    p = argparse.ArgumentParser(prog="python -m server", description="國英數遊樂園的辨識服務")
    p.add_argument("--config", default=str(ROOT / "config.json"))
    p.add_argument("--source", help="auto／camera／demo／影片檔路徑")
    p.add_argument("--camera", type=int, dest="camera_index", help="攝影機編號（筆電內建通常是 0）")
    p.add_argument("--port", type=int)
    p.add_argument("--robot", dest="robot_mode", choices=["mock", "platform"], help="機器人：模擬或接平台")
    p.add_argument("--hide-video", action="store_true", help="隱私模式：不送出影像，只送骨架")
    p.add_argument("--no-browser", action="store_true", help="啟動後不要自動打開網頁")
    args = p.parse_args(argv)
    load_dotenv()

    cfg = json.loads(json.dumps(DEFAULTS))     # 深複製：robot 是一層 dict，不能跟 DEFAULTS 共用
    path = Path(args.config)
    if path.exists():
        with open(path, encoding="utf-8") as f:
            user = json.load(f)
        robot = user.pop("robot", None) or {}
        cfg.update(user)
        cfg["robot"].update(robot)
    for key in ("source", "camera_index", "port"):
        if getattr(args, key) is not None:
            cfg[key] = getattr(args, key)
    if args.robot_mode:
        cfg["robot"]["mode"] = args.robot_mode
    cfg["robot"]["token"] = os.environ.get("ROBOT_TOKEN", "")
    if args.hide_video:
        cfg["show_video"] = False
    if args.no_browser:
        cfg["open_browser"] = False
    model = Path(cfg["model"])
    cfg["model"] = str(model if model.is_absolute() else ROOT / model)
    return cfg
