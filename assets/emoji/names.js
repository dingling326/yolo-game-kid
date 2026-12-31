// 格式：['代碼', '中文名 英文名']；['#', '標題'] 是清單頁的分類標題。
// 每個 emoji 在「我的圖案」資料夾裡可以用的檔名（不含副檔名）。中文、英文都可以，也可以用最後的代碼。
// 例如 🍎 → 我的圖案/蘋果.png 或 我的圖案/apple.png 或 我的圖案/1f34e.png
// 新的 emoji 沒寫在這裡也沒關係：用代碼當檔名就好（代碼可以在「我的圖案/圖案清單.html」查）。
window.KID_EMOJI_NAMES = [
  ['#', '英文單字'],  // （英文名和 assets/icons/english/PROMPTS.md 一樣）
  ['1f534', '紅色 red'], ['1f535', '藍色 blue'], ['1f7e2', '綠色 green'], ['1f7e1', '黃色 yellow'], ['1f7e3', '紫色 purple'],
  ['1f7e0', '橘色 orange-color'], ['26ab', '黑色 black'], ['26aa', '白色 white'], ['1f7e4', '咖啡色 brown'],
  ['1f436', '狗 dog'], ['1f431', '貓 cat'], ['1f437', '豬 pig'], ['1f41f', '魚 fish'], ['1f426', '鳥 bird'], ['1f43b', '熊 bear'],
  ['1f430', '兔子 rabbit'], ['1f435', '猴子 monkey'], ['1f42f', '老虎 tiger'], ['1f981', '獅子 lion'], ['1f986', '鴨子 duck'],
  ['1f42e', '牛 cow'], ['1f434', '馬 horse'], ['1f411', '綿羊 sheep'], ['1f438', '青蛙 frog'], ['1f418', '大象 elephant'],
  ['1f41c', '螞蟻 ant'], ['1f98a', '狐狸 fox'], ['1f414', '雞 chicken'], ['1f992', '長頸鹿 tall'],
  ['1f34e', '蘋果 apple'], ['1f34c', '香蕉 banana'], ['1f34a', '柳橙 orange'], ['1f95b', '牛奶 milk'], ['1f95a', '蛋 egg'],
  ['1f370', '蛋糕 cake'], ['1f35e', '麵包 bread'], ['1f382', '生日蛋糕 birthday'], ['1f4d6', '書 book'], ['270f', '鉛筆 pencil'],
  ['1f58a', '原子筆 pen'], ['1fa91', '椅子 chair'], ['1f6cf', '床 bed'], ['23f0', '鬧鐘 clock'], ['2615', '杯子 cup'],
  ['1f4e6', '箱子 box'], ['1f3a9', '帽子 hat'], ['1f45f', '鞋子 shoe'], ['2602', '雨傘 umbrella'], ['26bd', '足球 ball'],
  ['1f3b8', '吉他 guitar'], ['1f697', '汽車 car'], ['1f68c', '公車 bus'], ['1f6b2', '腳踏車 bicycle'], ['1f3e0', '房子 house'],
  ['1f3eb', '學校 school'], ['2600', '太陽 sun'], ['1f319', '月亮 moon'], ['2b50', '星星 star'], ['1f333', '樹 tree'],
  ['1f338', '花 flower'], ['1f4a7', '水滴 water'],
  ['1f3c3', '跑步 run'], ['1f3ca', '游泳 swim'], ['1f634', '睡覺 sleep'], ['1f37d', '吃飯 eat'], ['1f964', '喝飲料 drink'],
  ['1f3a4', '唱歌 sing'], ['1f483', '跳舞 dance'], ['270d', '寫字 write'], ['1f373', '煮飯 cook'], ['1f3a8', '畫畫 draw'],
  ['1f6b6', '走路 walk'], ['1f9fc', '洗手 wash'], ['1f62d', '大哭 cry'], ['1f602', '大笑 laugh'],
  ['1f600', '開心 happy'], ['1f622', '難過 sad'], ['1f620', '生氣 angry'], ['1f975', '熱 hot'], ['1f976', '冷 cold'],
  ['1f971', '想睡 sleepy'], ['1f924', '肚子餓 hungry'], ['1f912', '生病 sick'], ['1f4aa', '強壯 strong'], ['1f680', '火箭 fast'],
  ['1f422', '烏龜 slow'], ['1f339', '玫瑰 beautiful'],
  ['1f469-200d-1f3eb', '老師 teacher'], ['1f9d1-200d-2695-fe0f', '醫生 doctor'], ['1f468-200d-1f469-200d-1f467', '家人 family'],

  ['#', '科目、年級、選單'],
  ['1f524', '英文字母 abc'], ['1f522', '數字 numbers'], ['1f938', '體操 gymnastics'], ['1f9d8', '瑜珈 yoga'],
  ['1f331', '幼苗 sprout'], ['1f33f', '枝葉 herb'], ['1f525', '火 fire'], ['1f5bc', '圖畫 picture'], ['1f3a7', '耳機 headphones'],
  ['1f57a', '舞者 dancer'], ['1f528', '槌子 hammer'], ['1f682', '火車 train'], ['1f3ef', '城堡 castle'], ['1fae7', '泡泡 bubbles'],
  ['1f517', '連結 link'], ['2194', '左右箭頭 leftright'], ['2699', '設定 settings'], ['1f50a', '喇叭 speaker'],
  ['1f590', '手掌 palm'], ['270a', '拳頭 fist'], ['1f5b1', '滑鼠 mouse'], ['1f4f7', '相機 camera'], ['1f4dd', '筆記 memo'],
  ['1f501', '重複 repeat'], ['1f504', '重來 again'], ['23ed', '跳過 skip'], ['25b6', '播放 play'], ['2b06', '上箭頭 up'],
  ['27a1', '右箭頭 right'], ['2b05', '左箭頭 left'], ['1f3c5', '獎牌 medal'], ['1f3c6', '獎盃 trophy'],

  ['#', '回饋、表情'],
  ['1f389', '拉炮 party'], ['2705', '打勾 check'], ['2714', '勾勾 tick'], ['274c', '叉叉 wrong'], ['1f44d', '讚 thumbsup'],
  ['1f60a', '微笑 smile'], ['1f60e', '酷 cool'], ['1f61c', '調皮 silly'], ['1f929', '好棒 starstruck'], ['1f92b', '安靜 shh'],
  ['1f442', '耳朵 ear'], ['1f5e3', '說話 speak'], ['1f44b', '揮手 hello'], ['1f4ac', '對話框 chat'],
  ['2764', '愛心 heart'], ['1f90d', '白色愛心 whiteheart'], ['1f494', '心碎 brokenheart'], ['1f9d7', '攀岩 climb'], ['2702', '剪刀 scissors'],

  ['#', '連連看的形狀'],
  ['1f53a', '三角形 triangle'], ['1f7e9', '正方形 square'], ['1f537', '菱形 rhombus'], ['1f48e', '鑽石 diamond'],
  ['26f5', '帆船 sailboat'], ['1f451', '皇冠 crown'], ['26f0', '高山 mountain'], ['2b55', '圓圈 circle'], ['2601', '雲 cloud'],
  ['1f30a', '波浪 wave'], ['1f343', '葉子 leaf'], ['1f366', '冰淇淋 icecream'], ['1f344', '蘑菇 mushroom'], ['1f308', '彩虹 rainbow'],
  ['1f514', '鈴鐺 bell'],
];
