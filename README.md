# Frog Rush

[直接遊玩](https://ammosu.github.io/frog-rush/) · [下載單檔離線版](https://github.com/ammosu/frog-rush/releases/latest/download/FrogRush.html)

線上版開啟或重新整理時會檢查最新遊戲，收藏上方「直接遊玩」即可。離線版含全部音效，更新時請重新下載。

從台北出發，沿斑馬線穿越台灣八個雨天街景。每關先跳過人行道，再一跳過一條車道。全程 43 條車道，直走最少 51 跳。背景為取材自台灣的原創場景，並非實際路口測繪。

![基隆關卡的藍色機車從車縫切出](outputs/FrogRush-preview.jpg)

點一下畫面或按空白鍵向前跳。上下左右滑動、拖曳滑鼠或按方向鍵可往四個方向跳。左右各可從中間移動一格，後跳會退回上一排。橫移不會重設停留時間。

上方視窗顯示前方車流，左下角顯示後方車流，黃色箭頭對準青蛙目前的位置。小心騎上人行道的青綠色機車，以及從路邊逆向切出的橘色機車。

每次進關、選關或重試都會重新安排車流。車種在相同大小的車輛中替換，車速在原值上下 3% 內變化，並按車長和車速調整間距，維持各關正常車隊間的安全起跳時間。三寶會在不同時機切入，暫停再繼續會保留同一局。

從花蓮開始，車隊中可能有兩到三輛車緊跟。先看清最後一輛車，再找起跳時機。橘色逆向機車會搶進車流空檔。駕駛遇到切車或跟車時會冒出對話氣泡，對白和事故辯解都用文字呈現。

第一次操作後可聽到 AI 生成的雨聲、汽機車引擎、輪胎排水、喇叭、煞車、碰撞和青蛙起跳、落水、鳴叫的音效。戴耳機可以聽出來車方向。聽到喇叭先別急著回嘴，青蛙偶爾會幫忙。

藍色機車會在同向車流之間加速超車，再從車縫切進斑馬線。撞車後，結算畫面會依照事故情境抽出一句駕駛或騎士的藉口，並另外標出實際碰撞原因。

第 5 關起，藍色機車會以同車道車速的 1.43～1.61 倍鑽進車隊後方。台中、基隆的對岸路邊會有橘色機車迴轉，途中會短暫停在斑馬線上。到嘉義、高雄，兩側路邊都可能遇到迴轉，連續兩批車隊後方也可能都有機車鑽縫。

停在原地太久，紅色機車可能直接衝向青蛙。暫停期間不會計時。

第 1～4 關有起跳提示，紅色機車逼近時會顯示「現在跳」。從第 5 關台中開始，起跳提示與警示色都會關閉。上方視窗仍會顯示即時車流與正常行車方向，記得也看另一側的逆向車。

按右上角暫停或 Esc 可選關。點選城市會從該關起點開始，按「繼續」會回到暫停前的位置。

| 難度 | 關卡 | 跳數 |
| --- | --- | --- |
| 入門 | 台北林森北路、新北淡水老街 | 5、5 |
| 進階 | 花蓮濱海公路、台南廟埕燈雨 | 5、6 |
| 困難 | 台中綠園商圈、基隆漁港驟雨 | 6、7 |
| 挑戰 | 嘉義夜市路口、高雄輕軌大道 | 8、9 |

## 本機開發

使用 Node.js 22 與支援 WebGL 2 的瀏覽器。在儲存庫根目錄執行下列指令。自動測試需要 Google Chrome。

```sh
npm ci --prefix work
node work/build.cjs
node work/directions.mjs
node work/risk.mjs
node work/random-test.mjs
node work/openings.mjs
node work/filter-test.mjs
node work/filter-play.cjs
node work/hazards-test.cjs
node work/audio-test.cjs
node work/entry-test.cjs
node work/check.cjs
node work/road-touch.cjs
node work/four-way.cjs
node work/reverse.cjs
```

建置後可直接開啟 `outputs/FrogRush.html`。GitHub Pages 使用 `main` 分支的 `docs/`。建置會從 `work/entry.html` 複製入口，並產生 `latest.js` 和 `play.js`。`work/sfx/` 使用 24 kHz、16 位元 PCM WAV，標頭長度為 44 位元組。

本遊戲包含 [Three.js](docs/three-LICENSE.txt)。
