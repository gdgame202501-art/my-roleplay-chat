// --------------------------------------------------
// Firebase imports（正確的 CDN）
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-app.js";
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
} from "https://www.gstatic.com/firebasejs/11.0.1/firebase-auth.js";
import {
  getFirestore,
  doc,
  setDoc,
  getDoc,
  collection,
  addDoc,
  getDocs,
  deleteDoc,
  query,
  orderBy,
  serverTimestamp,
  writeBatch,
} from "https://www.gstatic.com/firebasejs/11.0.1/firebase-firestore.js";

// --------------------------------------------------
// Firebase 設定（請自行換成自己的專案）
const firebaseConfig = {
  apiKey: "AIzaSyDV4F2CV4Zf-2BnlI4UJ1yFAaxI4kynWzA",
  authDomain: "my-roleplay-chat.firebaseapp.com",
  projectId: "my-roleplay-chat",
  storageBucket: "my-roleplay-chat.firebasestorage.app",
  messagingSenderId: "389498044106",
  appId: "1:389498044106:web:6ac2664c2b3dd24e8a7e33",
};

let app, auth, db;
try {
  app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
} catch (e) {
  console.error("Firebase init failed:", e);
  alert("Firebase 初始化失敗，請檢查網路或配置。");
}

// --------------------------------------------------
// 全域狀態
let currentUser = null;
let userApiKey = "";
let currentChar = null;
let chatHistory = [];
let currentAudio = null;

// --------------------------------------------------
// UI 主題（可自行調整顏色，保持原有 CSS 不變）
const UI_THEME = {
  background: "#f7f9fc",
  primaryText: "#212529",
  secondaryText: "#6c757d",
  bubbleUser: "#e1ffc7",
  bubbleModel: "#ffffff",
  actionBg: "#fff3cd",
};
function applyTheme() {
  document.documentElement.style.setProperty("--bg", UI_THEME.background);
  document.documentElement.style.setProperty("--text-primary", UI_THEME.primaryText);
  document.documentElement.style.setProperty("--text-secondary", UI_THEME.secondaryText);
  document.documentElement.style.setProperty("--bubble-user", UI_THEME.bubbleUser);
  document.documentElement.style.setProperty("--bubble-model", UI_THEME.bubbleModel);
  document.documentElement.style.setProperty("--action-bg", UI_THEME.actionBg);
}
applyTheme();

// --------------------------------------------------
// Gemini 語音的 voice 映射
const voiceMap = {
  Charon: "en-US-Standard-B",
  Puck: "en-US-Standard-C",
  Fenrir: "en-US-Standard-D",
  Luna: "en-US-Standard-F",
  default: "en-US-Standard-A",
};

// --------------------------------------------------
// 取得 Wikipedia 摘要（可選）
async function fetchWikiSummary(name) {
  const url = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(name)}`;
  try {
    const resp = await fetch(url);
    if (!resp.ok) return null;
    const data = await resp.json();
    return data.extract || null;
  } catch (_) {
    return null;
  }
}

// --------------------------------------------------
// 錯誤顯示輔助函式
const showErr = (msg) => {
  const el = document.getElementById("auth-error");
  if (el) el.textContent = msg;
  alert(msg);
};

// --------------------------------------------------
// 這個 helper 已不再被使用（保留只是在舊程式碼裡被呼叫）
// 若想完全移除，可直接刪除以下兩行
const toEmail = (u) =>
  u.trim().includes("@")
    ? u.trim().toLowerCase()
    : u.trim().toLowerCase() + "@myroleplaychat.com";

// --------------------------------------------------
// ------------ UI 事件綁定（登入／註冊／登出） ------------
document.getElementById("login-btn").onclick = async () => {
  const u = document.getElementById("username-input").value.trim();
  const p = document.getElementById("password-input").value.trim();
  if (!u || !p) return showErr("請輸入帳號與密碼");
  try {
    // 直接使用原始字串當作 email（Firebase 只要不是空字串即可）
    await signInWithEmailAndPassword(auth, u, p);
  } catch (e) {
    showErr("登入失敗：" + e.code);
  }
};

document.getElementById("register-btn").onclick = async () => {
  const u = document.getElementById("username-input").value.trim();
  const p = document.getElementById("password-input").value.trim();
  if (!u || !p) return showErr("請輸入帳號與密碼");
  try {
    await createUserWithEmailAndPassword(auth, u, p);
  } catch (e) {
    showErr("註冊失敗：" + e.code);
  }
};

document.getElementById("logout-btn").onclick = () => signOut(auth);

// --------------------------------------------------
// Auth 狀態監聽 – 登入成功後跳轉至主畫面、載入角色清單
onAuthStateChanged(auth, async (user) => {
  if (user) {
    currentUser = user;
    document.getElementById("auth-screen").classList.remove("active");
    document.getElementById("app-screen").classList.add("active");
    const snap = await getDoc(doc(db, "users", user.uid));
    if (snap.exists() && snap.data().geminiApiKey) {
      userApiKey = snap.data().geminiApiKey;
    } else {
      document.getElementById("settings-modal").classList.add("active");
    }
    await loadChars();
  } else {
    currentUser = null;
    document.getElementById("app-screen").classList.remove("active");
    document.getElementById("auth-screen").classList.add("active");
  }
});

// --------------------------------------------------
// 儲存 Gemini API Key
document.getElementById("save-key-btn").onclick = async () => {
  const k = document.getElementById("api-key-input").value.trim();
  if (!k) return alert("請輸入 API Key");
  await setDoc(doc(db, "users", currentUser.uid), { geminiApiKey: k }, { merge: true });
  userApiKey = k;
  document.getElementById("settings-modal").classList.remove("active");
  alert("設定已同步！");
};

// --------------------------------------------------
// 載入角色清單 – 包含 Wikipedia Tooltip（若有）
async function loadChars() {
  const list = document.getElementById("char-list");
  list.innerHTML = "";
  const q = query(
    collection(db, "users", currentUser.uid, "characters"),
    orderBy("createdAt", "desc")
  );
  const snap = await getDocs(q);
  for (const d of snap.docs) {
    const c = { id: d.id, ...d.data() };
    if (!c.wikiSummary) c.wikiSummary = await fetchWikiSummary(c.name);
    const div = document.createElement("div");
    div.className = "char-item" + (currentChar?.id === c.id ? " active" : "");
    const title = document.createElement("span");
    title.className = "char-item-title";
    title.textContent = c.name;
    div.appendChild(title);
    if (c.wikiSummary) div.title = c.wikiSummary;
    div.onclick = () => selectChar(c);
    list.appendChild(div);
  }
}

// --------------------------------------------------
// 新增角色（保持原有 UI）
document.getElementById("save-char-btn").onclick = async () => {
  const name = document.getElementById("char-name-input").value.trim();
  const voiceEl = document.getElementById("char-voice-input");
  const voice = voiceEl ? voiceEl.value : "Charon";
  const styleEl = document.getElementById("char-voice-style-input");
  const voiceStyle = styleEl ? styleEl.value.trim() : "";
  const prompt = document.getElementById("char-prompt-input").value.trim();
  const greeting = document.getElementById("char-greeting-input").value.trim();
  if (!name || !prompt) return alert("請填寫名稱與人設");
  const ref = await addDoc(collection(db, "users", currentUser.uid, "characters"), {
    name,
    voice,
    voiceStyle,
    prompt,
    greeting,
    createdAt: serverTimestamp(),
  });
  if (greeting) {
    await addDoc(collection(db, "users", currentUser.uid, "characters", ref.id, "messages"), {
      role: "model",
      text: greeting,
      createdAt: serverTimestamp(),
    });
  }
  // 清空表單
  document.getElementById("char-name-input").value = "";
  if (styleEl) styleEl.value = "";
  document.getElementById("char-prompt-input").value = "";
  document.getElementById("char-greeting-input").value = "";
  document.getElementById("char-modal").classList.remove("active");
  loadChars();
};

// --------------------------------------------------
// 選擇角色 → 讀取聊天歷史
async function selectChar(c) {
  currentChar = c;
  document.getElementById("sidebar").classList.remove("open");
  document.getElementById("current-char-name").textContent = c.name;
  document.getElementById("current-char-desc").textContent = c.prompt;
  document.getElementById("clear-chat-btn").style.display = "block";
  document.getElementById("chat-form").style.display = "flex";

  // 重新整理側邊欄的 active 標記
  loadChars();

  const box = document.getElementById("messages-container");
  box.innerHTML = "";
  chatHistory = [];

  const q = query(
    collection(db, "users", currentUser.uid, "characters", c.id, "messages"),
    orderBy("createdAt", "asc")
  );
  const snap = await getDocs(q);
  snap.forEach((d) => {
    const m = d.data();
    chatHistory.push({ role: m.role, parts: [{ text: m.text }] });
    addMsgUI(m.role, m.text);
  });
}

// --------------------------------------------------
// UI 訊息顯示（支援 action、sticker、配音按鈕）
function addMsgUI(role, text) {
  const container = role === "action" ? document.getElementById("action-container") : document.getElementById("messages-container");
  const div = document.createElement("div");
  div.className = role === "action" ? "action-msg" : "msg " + role;
  const span = document.createElement("div");
  span.textContent = text;
  div.appendChild(span);

  // model 訊息加上配音按鈕
  if (role === "model") {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = "🔊 戲劇配音";
    btn.style.cssText =
      "margin-top:8px;padding:4px 10px;font-size:0.8rem;border-radius:6px;background:#e2e9f0;color:#2c3e50;border:1px solid #cfdbe6;cursor:pointer;";
    btn.onclick = () => playDramaticVoice(text, btn);
    div.appendChild(btn);
  }

  // sticker（data‑URL）顯示
  if (role === "sticker") {
    const img = document.createElement("img");
    img.src = text;
    img.style.maxWidth = "180px";
    img.style.borderRadius = "8px";
    div.appendChild(img);
  }

  container.appendChild(div);
  container.scrollTop = container.scrollHeight;
}

// --------------------------------------------------
// 貼圖上傳處理（data‑URL → Firestore）
const stickerInput = document.getElementById("sticker-input");
const stickerBtn = document.getElementById("sticker-send-btn");
if (stickerBtn && stickerInput) {
  stickerBtn.onclick = async () => {
    if (!stickerInput.files[0]) return alert("請選擇一張貼圖");
    const file = stickerInput.files[0];
    const reader = new FileReader();
    reader.onload = async (e) => {
      const dataUrl = e.target.result;
      addMsgUI("sticker", dataUrl);
      const col = collection(db, "users", currentUser.uid, "characters", currentChar.id, "messages");
      await addDoc(col, { role: "sticker", text: dataUrl, createdAt: serverTimestamp() });
      chatHistory.push({ role: "sticker", parts: [{ text: dataUrl }] });
    };
    reader.readAsDataURL(file);
  };
}

// --------------------------------------------------
// PCM → WAV 轉換（Gemini 語音回傳的是 PCM）
function pcmToWavBlob(base64Pcm, sampleRate = 24000) {
  const bin = atob(base64Pcm);
  const pcmBytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) pcmBytes[i] = bin.charCodeAt(i);
  const buffer = new ArrayBuffer(44 + pcmBytes.length);
  const view = new DataView(buffer);
  const writeStr = (off, s) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + pcmBytes.length, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, pcmBytes.length, true);
  new Uint8Array(buffer, 44).set(pcmBytes);
  return new Blob([buffer], { type: "audio/wav" });
}

// --------------------------------------------------
// 播放 Gemini 產生的語音（可自行擴充 YouTube 片段功能）
async function playDramaticVoice(text, btn) {
  if (!userApiKey) return alert("請先設定 Gemini API Key");
  if (currentAudio) {
    currentAudio.pause();
    currentAudio = null;
  }
  const original = btn.textContent;
  btn.textContent = "⏳ 配音生成中...";
  btn.disabled = true;
  try {
    const voiceName = voiceMap[currentChar?.voice] || voiceMap.default;
    const prompt = `請以電視劇配音員的口吻朗讀以下文字（不讀出括號或星號）：\n${text}`;
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-pro:generateContent?key=${userApiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            responseModalities: ["AUDIO"],
            speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName } } },
          },
        }),
      }
    );
    const data = await res.json();
    if (data.error) throw new Error(data.error.message);
    const b64 = data.candidates[0].content.parts[0].inlineData.data;
    const wavBlob = pcmToWavBlob(b64, 24000);
    const url = URL.createObjectURL(wavBlob);
    currentAudio = new Audio(url);
    btn.textContent = "🔊 播放中...";
    currentAudio.onended = () => {
      btn.textContent = original;
      btn.disabled = false;
    };
    await currentAudio.play();
  } catch (err) {
    alert("語音播放失敗：" + err.message);
    btn.textContent = original;
    btn.disabled = false;
  }
}

// --------------------------------------------------
// 送出聊天訊息（支援簡易 /action 前綴，其他訊息走 Gemini）
document.getElementById("chat-form").onsubmit = async (e) => {
  e.preventDefault();
  if (!userApiKey) return document.getElementById("settings-modal").classList.add("active");
  const inp = document.getElementById("message-input");
  const raw = inp.value.trim();
  if (!raw || !currentChar) return;
  inp.value = "";

  // 判斷是否為 Action 訊息
  let role = "user";
  let text = raw;
  if (raw.startsWith("/action ")) {
    role = "action";
    text = raw.replace(/^\/action\s+/, "");
  }

  // 本地顯示
  addMsgUI(role, text);
  const col = collection(db, "users", currentUser.uid, "characters", currentChar.id, "messages");
  await addDoc(col, { role, text, createdAt: serverTimestamp() });
  chatHistory.push({ role, parts: [{ text }] });

  // Action 不再呼叫 Gemini
  if (role !== "user") return;

  // 呼叫 Gemini 取得回覆
  try {
    const system = `請完全沉浸在以下角色設定中進行角色扮演對話：\n${currentChar.prompt}`;
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-pro:generateContent?key=${userApiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: chatHistory,
        }),
      }
    );
    const data = await res.json();
    if (data.error) throw new Error(data.error.message);
    const reply = data.candidates[0].content.parts[0].text;
    addMsgUI("model", reply);
    await addDoc(col, { role: "model", text: reply, createdAt: serverTimestamp() });
    chatHistory.push({ role: "model", parts: [{ text: reply }] });
  } catch (err) {
    addMsgUI("model", "⚠️ 錯誤：" + err.message);
  }
};

// --------------------------------------------------
// 其他 UI 控制（清空、側邊欄開關、設定彈窗等）
document.getElementById("clear-chat-btn").onclick = async () => {
  if (!confirm("確定清空對話？")) return;
  const snap = await getDocs(
    collection(db, "users", currentUser.uid, "characters", currentChar.id, "messages")
  );
  for (const d of snap.docs) await deleteDoc(d.ref);
  selectChar(currentChar);
};

document.getElementById("new-char-btn").onclick = () =>
  document.getElementById("char-modal").classList.add("active");
document.getElementById("cancel-char-btn").onclick = () =>
  document.getElementById("char-modal").classList.remove("active");

document.getElementById("settings-btn").onclick = () => {
  document.getElementById("api-key-input").value = userApiKey;
  document.getElementById("settings-modal").classList.add("active");
};
document.getElementById("cancel-key-btn").onclick = () =>
  document.getElementById("settings-modal").classList.remove("active");

document.getElementById("open-sidebar-btn").onclick = () =>
  document.getElementById("sidebar").classList.add("open");
document.getElementById("close-sidebar-btn").onclick = () =>
  document.getElementById("sidebar").classList.remove("open");

// End of app.js
