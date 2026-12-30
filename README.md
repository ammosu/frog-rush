# Frog Rush

[直接遊玩](https://ammosu.github.io/frog-rush/) · [下載單檔離線版](https://github.com/ammosu/frog-rush/releases/latest/download/FrogRush.html)

雨夜裡，帶青蛙沿著斑馬線穿過台北、東京、曼谷與紐約的 22 條車道。街景為創作場景，車流與跳躍動作由 Three.js 即時繪製。

![台北關卡的人行道機車](outputs/FrogRush-preview.jpg)

每關從人行道內側起跳，留意偶爾騎上人行道的青綠色機車。第一跳先到兩根護柱之間的路緣，四座城市合計 26 跳。上方視窗的黃色箭頭標出過街位置。看準車流空檔，點擊畫面或按空白鍵跳過一條車道。台北和紐約靠右行駛，東京和曼谷靠左行駛。第一道和最後一道要留意沿路緣逆向騎來的橘色機車，騎士會突然斜切進斑馬線。按 Esc 暫停或繼續。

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
