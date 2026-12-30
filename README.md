# Frog Rush

[直接遊玩](https://ammosu.github.io/frog-rush/) · [下載單檔離線版](https://github.com/ammosu/frog-rush/releases/latest/download/FrogRush.html)

從台北出發，沿斑馬線穿越台灣八個雨天街景。每關先跳過人行道，再一跳過一條車道。全程 43 條車道，共 51 跳。背景為取材自台灣的原創場景，並非實際路口測繪。

![高雄輕軌大道](outputs/FrogRush-preview.jpg)

點擊畫面或按空白鍵跳躍。上方視窗的黃色箭頭標出過街位置。小心騎上人行道的青綠色機車，以及從路邊逆向切出的橘色機車。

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
node work/check.cjs
node work/road-touch.cjs
node work/reverse.cjs
```

建置後可直接開啟 `outputs/FrogRush.html`。GitHub Pages 使用 `main` 分支的 `docs/index.html`。

本遊戲包含 [Three.js](docs/three-LICENSE.txt)。
