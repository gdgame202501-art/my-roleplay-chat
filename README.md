# My Roleplay Chat

## 主要功能
- 使用 Firebase 進行帳號與資料同步
- 角色自訂、背景、聲線、語音播報（Gemini Audio）
- 支援貼圖、動作文字分離、角色刪除
- PWA → 可在 iOS Safari 中「加入主畫面」成為原生 App

## 如何在 iOS 裝置安裝
1. 用 Safari 開啟 `https://your‑domain/index.html`  
2. 點擊底部的分享按鈕 → **加入主畫面**  
3. iOS 會使用 `manifest.json`、`apple-mobile-web-app-capable` 等 meta 自動產生圖示與全螢幕模式。

## 取得自訂聲線（YouTube 片段）

> **注意**：以下步驟需要在桌面電腦或雲端環境執行，無法在瀏覽器內直接完成。

1. **安裝 yt‑dlp & ffmpeg**（Windows 示例）  
   ```powershell
   choco install yt-dlp ffmpeg
   ```

2. **下載音訊並轉成 PCM**（24kHz、16‑bit、單聲道）  
   ```powershell
   yt-dlp -f bestaudio -x --audio-format wav -o "temp.wav" "https://www.youtube.com/watch?v=VIDEO_ID"
   ffmpeg -i temp.wav -ar 24000 -ac 1 -sample_fmt s16 clipped.wav
