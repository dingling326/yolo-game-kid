"""國英數遊樂園的辨識服務：攝影機 → YOLO 關節＋手部 → WebSocket 送給遊戲網頁；另外有語音辨識和夥伴「熊熊」的聊天。

啟動：VS Code 按 F5，或 .venv\\Scripts\\python.exe -m server（會順便打開遊戲網頁 http://127.0.0.1:8800）

檔案：
  config.py     讀 config.json 和命令列參數
  app.py        網頁、影像串流、WebSocket、語音辨識和聊天的 API
  keypoints.py  17 個關節的名稱與骨架連線（COCO 格式）
  sources.py    影像來源：攝影機、影片檔、示範模式
  detector.py   YOLO Pose（ONNX）推論；示範模式的假骨架
  hands.py      手部辨識（MediaPipe，21 個點、手指、手勢）；示範模式的假手
  asr.py        語音辨識（Whisper，在這台電腦上跑）
  chat.py       夥伴的「大腦」：本機模型（Ollama）或 Claude API。小朋友版的說話規則是 SYSTEM_KID

asr.py、chat.py、detector.py、hands.py、keypoints.py、sources.py 是從 yolo-game-kit 的 pose_service 原封不動搬過來的，
那邊更新了可以直接複製過來蓋掉。
"""
