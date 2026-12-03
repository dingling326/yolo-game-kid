# 熊熊需要的兩個檔案（給 yolo-game-kit 用）

會說話的夥伴「熊熊」的大腦和語音辨識，是在 **yolo-game-kit** 的辨識服務裡跑的。
原本的 yolo-game-kit 只有給長輩用的「小寶」，要換上這裡的兩個檔案，熊熊才能用：

| 檔案 | 改了什麼 |
|---|---|
| `pose_service/chat.py` | 多了小朋友版的說話規則（`SYSTEM_KID`）：稱呼「小朋友」、答題時只給提示、提醒對象改成老師或家長。長輩版的小寶沒有變 |
| `pose_service/server.py` | 讓「用滑鼠點兩下打開的網頁」也能連到語音辨識和聊天（只開放給這台電腦上的網頁，機器人控制沒有開放） |

> **現在不用自己蓋了。** 這兩個檔案已經放進 yolo-game-kit 的 GitHub（`3d51c6f` 之後的版本），
> 下載最新的 yolo-game-kit 就是熊熊版。這個資料夾只留著當備份。

## 怎麼用（只有拿到舊版 yolo-game-kit 時才需要）

1. 下載 yolo-game-kit，照它的說明裝好。
2. 把這個資料夾裡的 `pose_service/chat.py`、`pose_service/server.py` 複製過去，**蓋掉** yolo-game-kit 的 `pose_service/` 裡同名的兩個檔案。
3. 在 yolo-game-kit 按 **F5** 啟動辨識服務，再打開國英數遊樂園的 `index.html`。

這兩個檔案是從 yolo-game-kit 的 `fd8b6dd` 這一版改的。yolo-game-kit 之後如果更新了這兩個檔案，直接蓋掉可能會把新功能蓋掉，要重新比對一次。
