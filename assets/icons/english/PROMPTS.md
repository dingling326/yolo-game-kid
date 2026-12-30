# 英文單字圖卡：生圖提示詞

單字來源：`games/english.js`（圖卡配對＋聽音辨字），共 90 張圖。

## 怎麼用

1. 打開 ChatGPT、Gemini 等生圖工具，**每次都先貼「共用風格」**，再把 `{SUBJECT}` 換成下面表格的英文描述。
   - 同一個對話裡連續生圖，風格比較一致。第一張滿意後，可以把它當參考圖附上，並寫「same style as the reference image」。
   - 有人物的圖（動作、心情）要**另外加上「角色設定」**，這樣每張都是同一個小朋友。
2. 存成表格裡的檔名，例如 `apple.png`（也可以用中文 `蘋果.png`，名字查「我的圖案/圖案清單.html」）。
3. 放進遊戲：
   - **已經是透明背景**（例如用小畫家「移除背景」處理過）：直接放進專案的 `我的圖案/` 資料夾。
   - **白色背景**：放進 `icons_raw/`，在專案資料夾執行下面這行，會自動去背、縮成 256×256 透明 PNG 放進 `我的圖案/`：
     ```
     .venv\Scripts\python.exe tools\make_icons.py
     ```
4. 打開 `我的圖案/圖案清單.html` 檢查（換好的會變綠框），重新整理遊戲就會換上新圖。
   - 某張去背不乾淨：重新生成那張，或試試 `make_icons.py --ai`（要先 `pip install rembg`）。
   - 不想用某張：把 `我的圖案/` 裡那張刪掉。

## 共用風格（每張都貼）

```
A cute children's picture-book sticker illustration of {SUBJECT}.
Single subject, centered, filling about 80% of a square frame with even empty padding on all sides.
Thick, clean dark-brown outlines, flat bright colors with soft simple cel shading, rounded friendly shapes, warm and cheerful mood.
Easy to recognize at a small size, for young children and elderly learners.
Plain pure white background, no ground shadow, no text, no letters, no watermark, no border.
Square 1:1 image.
```

## 角色設定（有小朋友的圖才加）

```
The character is the same kid in every image: a round-faced 7-year-old child with short black hair,
rosy cheeks and big friendly eyes, wearing a yellow T-shirt and blue shorts.
```

## 注意：同一個 emoji 會全遊戲一起換

`map.js` 是照 emoji 換圖，所以下面這些圖在**別的地方也會跟著變**。生圖時要選兩邊都適合的畫法，或乾脆不換：

| emoji | 英文單字 | 也出現在 |
|---|---|---|
| 📖 | book、read（兩個字共用一張） | 國語的科目圖示 |
| 🐘 | elephant、big（共用） | — |
| 🐜 | ant、small（共用） | — |
| 🌳 | tree | 「高年級」圖示 |
| ⭐ | star | 所有星星分數 |
| 🏠 | house | 左上角回首頁鍵、連連看的形狀 |
| 🐻 | bear | 熊熊聊天夥伴 |
| 🐟 🌙 💧 | fish、moon、water | 連連看形狀／闖關塔 |
| 💪 😀 | strong、happy | 體感遊戲的回饋 |

如果之後想讓 book 和 read 用不同的圖，要改 `english.js`，改成照單字（不是照 emoji）找圖。需要時再跟我說。

---

## 顏色（9）

| emoji | 檔名 | {SUBJECT} |
|---|---|---|
| 🔴 | red.png | a big round blob of glossy red paint, like a thick paint splash |
| 🔵 | blue.png | a big round blob of glossy blue paint, like a thick paint splash |
| 🟢 | green.png | a big round blob of glossy green paint, like a thick paint splash |
| 🟡 | yellow.png | a big round blob of glossy yellow paint, like a thick paint splash |
| 🟣 | purple.png | a big round blob of glossy purple paint, like a thick paint splash |
| 🟠 | orange-color.png | a big round blob of glossy orange paint, like a thick paint splash |
| ⚫ | black.png | a big round blob of glossy black paint, like a thick paint splash, with a soft white highlight |
| ⚪ | white.png | a big round blob of glossy white paint, like a thick paint splash, with light grey shading so it stands out on white |
| 🟤 | brown.png | a big round blob of glossy brown paint, like a thick paint splash |

## 動物（20）

| emoji | 檔名 | {SUBJECT} |
|---|---|---|
| 🐶 | dog.png | a happy brown-and-white puppy sitting and wagging its tail, full body |
| 🐱 | cat.png | a cute orange tabby cat sitting, full body |
| 🐷 | pig.png | a chubby pink pig standing, full body, side view |
| 🐟 | fish.png | a round blue-and-orange fish swimming, side view |
| 🐦 | bird.png | a small round bluebird perched, full body, side view |
| 🐻 | bear.png | a friendly brown bear standing on four legs, full body |
| 🐰 | rabbit.png | a white rabbit with long ears sitting, full body |
| 🐵 | monkey.png | a cheerful brown monkey sitting with a curly tail, full body |
| 🐯 | tiger.png | a friendly orange tiger with black stripes standing, full body |
| 🦁 | lion.png | a friendly lion with a big golden mane sitting, full body |
| 🦆 | duck.png | a yellow duck standing, full body, side view |
| 🐮 | cow.png | a black-and-white dairy cow standing, full body, side view |
| 🐴 | horse.png | a brown horse standing, full body, side view |
| 🐑 | sheep.png | a fluffy white sheep standing, full body, side view |
| 🐸 | frog.png | a green frog sitting, full body, front view |
| 🐘 | elephant.png | a very large grey elephant standing, full body, side view, looking big and heavy (also used for "big") |
| 🐜 | ant.png | a tiny black ant, full body, side view, drawn small in the middle of the frame with lots of empty space around it so it looks small (also used for "small") |
| 🦊 | fox.png | an orange fox with a bushy white-tipped tail sitting, full body |
| 🐔 | chicken.png | a white hen with a red comb standing, full body, side view |
| 🦒 | tall.png | a giraffe standing very tall, long neck stretched up, full body filling the frame top to bottom |

## 東西、食物（32）

| emoji | 檔名 | {SUBJECT} |
|---|---|---|
| 🍎 | apple.png | a shiny red apple with one green leaf |
| 🍌 | banana.png | one ripe yellow banana |
| 🍊 | orange.png | a round orange fruit with a green leaf |
| 🥛 | milk.png | a clear glass full of white milk |
| 🥚 | egg.png | one white egg, standing upright |
| 🍰 | cake.png | a slice of strawberry cream cake on a small plate |
| 🍞 | bread.png | a loaf of golden-brown bread |
| 🎂 | birthday.png | a round birthday cake with lit candles |
| 📖 | book.png | an open book with blank pages (also used for the verb "read") |
| ✏️ | pencil.png | a yellow wooden pencil with a pink eraser, diagonal |
| 🖊️ | pen.png | a blue ballpoint pen, diagonal |
| 🪑 | chair.png | a wooden chair, three-quarter view |
| 🛏️ | bed.png | a single bed with a pillow and blue blanket, three-quarter view |
| ⏰ | clock.png | a red twin-bell alarm clock |
| ☕ | cup.png | a white cup with a handle on a saucer |
| 📦 | box.png | a closed brown cardboard box |
| 🎩 | hat.png | a black top hat |
| 👟 | shoe.png | one colorful sneaker, side view |
| ☂️ | umbrella.png | an open red umbrella |
| ⚽ | ball.png | a classic black-and-white soccer ball |
| 🎸 | guitar.png | an acoustic guitar, diagonal |
| 🚗 | car.png | a small red car, side view |
| 🚌 | bus.png | a yellow city bus, side view |
| 🚲 | bicycle.png | a blue bicycle, side view |
| 🏠 | house.png | a small house with a red roof, a door and two windows |
| 🏫 | school.png | a school building with a clock on the front and a flag |
| ☀️ | sun.png | a smiling bright yellow sun with short rays |
| 🌙 | moon.png | a yellow crescent moon |
| ⭐ | star.png | a plump five-pointed yellow star |
| 🌳 | tree.png | a round green leafy tree with a brown trunk |
| 🌸 | flower.png | a pink cherry blossom flower with five petals |
| 💧 | water.png | a single clear blue water drop |

## 動作（14，人物圖要加「角色設定」）

| emoji | 檔名 | {SUBJECT} |
|---|---|---|
| 🏃 | run.png | the kid running fast, full body, side view, motion lines behind |
| 🏊 | swim.png | the kid swimming in a little patch of blue water, wearing goggles |
| 😴 | sleep.png | the kid sleeping peacefully on a pillow, eyes closed, small "z" shapes floating above |
| 🍽️ | eat.png | the kid eating rice from a bowl with a spoon, happy face, upper body |
| 🥤 | drink.png | the kid drinking from a cup with a straw, upper body |
| 🎤 | sing.png | the kid singing into a microphone, mouth open, music notes floating around |
| 💃 | dance.png | the kid dancing joyfully, arms up, one leg lifted, full body |
| ✍️ | write.png | the kid writing in a notebook with a pencil at a small desk, upper body |
| 🍳 | cook.png | the kid wearing an apron, frying an egg in a pan, upper body |
| 🎨 | draw.png | the kid painting on a small easel with a brush, upper body |
| 🚶 | walk.png | the kid walking calmly, full body, side view |
| 🧼 | wash.png | the kid washing hands with soap bubbles at a sink, upper body |
| 😭 | cry.png | the kid crying with big tears, face and shoulders |
| 😂 | laugh.png | the kid laughing out loud with tears of joy, face and shoulders |

## 心情、樣子（12，人物圖要加「角色設定」）

| emoji | 檔名 | {SUBJECT} |
|---|---|---|
| 😀 | happy.png | the kid with a big happy smile, face and shoulders |
| 😢 | sad.png | the kid looking sad with one small tear, face and shoulders |
| 😠 | angry.png | the kid looking angry with a red face and furrowed brows, face and shoulders |
| 🥵 | hot.png | the kid feeling very hot, red face, sweating, fanning with one hand, face and shoulders |
| 🥶 | cold.png | the kid shivering with a blue-tinted face, wrapped in a scarf, face and shoulders |
| 🥱 | sleepy.png | the kid yawning with half-closed eyes, face and shoulders |
| 🤤 | hungry.png | the kid drooling and holding the tummy, looking at food, face and shoulders |
| 🤒 | sick.png | the kid sick with a thermometer in the mouth, pale face, face and shoulders |
| 💪 | strong.png | the kid flexing an arm muscle proudly, upper body |
| 🚀 | fast.png | a small red-and-white rocket flying upward with a flame trail |
| 🐢 | slow.png | a green turtle walking slowly, full body, side view |
| 🌹 | beautiful.png | one red rose with green leaves |

## 人物（3）

| emoji | 檔名 | {SUBJECT} |
|---|---|---|
| 👩‍🏫 | teacher.png | a friendly female teacher pointing at a small chalkboard, upper body |
| 🧑‍⚕️ | doctor.png | a friendly doctor in a white coat with a stethoscope, upper body |
| 👨‍👩‍👧 | family.png | a happy family of three: a father, a mother and the kid in the middle, holding hands, full body |

> 注意：「teacher」「doctor」「family」不必加「角色設定」，只有 family 裡的小孩要是同一個角色。
