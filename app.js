// Revised app.js – full feature set
// --------------------------------------------------
// Correct Firebase CDN URLs (use www.gstatic.com)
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
} from "https://www.gstatic.com/firebasejs/11.0.1/firebase-firestore.js";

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

// -----------------------------------------------------------------
// Global state
let currentUser = null;
let userApiKey = "";
let currentChar = null;
let chatHistory = [];
let currentAudio = null;

// -----------------------------------------------------------------
// Voice mapping – map UI‑friendly names to Gemini pre‑built voice IDs
const voiceMap = {
  Charon: "en-US-Standard-B", // male
  Puck: "en-US-Standard-C",   // male
  Fenrir: "en-US-Standard-D", // male
  Luna: "en-US-Standard-F",   // female
  default: "en-US-Standard-A",
};

// -----------------------------------------------------------------
// Helper: fetch a short Wikipedia summary (optional character enrichment)
async function fetchWikiSummary(name) {
  const url = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(
    name
  )}`;
  try {
    const resp = await fetch(url);
    if (!resp.ok) return null;
    const data = await resp.json();
    return data.extract || null;
  } catch (_) {
    return null;
  }
}

// -----------------------------------------------------------------
// Email conversion helper
const toEmail = (u) =>
  u.trim().includes("@")
    ? u.trim().toLowerCase()
    : `${u.trim().toLowerCase()}@myroleplaychat.com`;

const showErr = (msg) => {
  document.getElementById("auth-error").textContent = msg;
  alert(msg);
};

// -----------------------------------------------------------------
// UI event bindings -------------------------------------------------
document.getElementById("login-btn").onclick = async () => {
  const u = document.getElementById("username-input").value;
  const p = document.getElementById("password-input").value;
  if (!u || !p) return showErr("請輸入帳號與密碼");
  try {
    await signInWithEmailAndPassword(auth, toEmail(u), p);
  } catch (e) {
    showErr("登入失敗：" + e.code);
  }
};

document.getElementById("register-btn").onclick = async () => {
  const u = document.getElementById("username-input").value;
  const p = document.getElementById("password-input").value;
  if (!u || !p) return showErr("請輸入帳號與密碼");
  try {
    await createUserWithEmailAndPassword(auth, toEmail(u), p);
  } catch (e) {
    showErr("註冊失敗：" + e.code);
  }
};

document.getElementById("logout-btn").onclick = () => signOut(auth);

// -----------------------------------------------------------------
// Auth state listener – load characters, fetch optional profile
onAuthStateChanged(auth, async (user) => {
  if (user) {
    currentUser = user;
    document.getElementById("auth-screen").classList.remove("active");
    document.getElementById("app-screen").classList.add("active");
    const snap = await getDoc(doc(db, "users", user.uid));
    if (snap.exists && snap.data().geminiApiKey) userApiKey = snap.data().geminiApiKey;
    else document.getElementById("settings-modal").classList.add("active");
    await loadChars();
  } else {
    currentUser = null;
    document.getElementById("app-screen").classList.remove("active");
    document.getElementById("auth-screen").classList.add("active");
  }
});

// -----------------------------------------------------------------
// Settings – save Gemini API key
document.getElementById("save-key-btn").onclick = async () => {
  const k = document.getElementById("api-key-input").value.trim();
  if (!k) return alert("請輸入 API Key");
  await setDoc(doc(db, "users", currentUser.uid), { geminiApiKey: k }, { merge: true });
  userApiKey = k;
  document.getElementById("settings-modal").classList.remove("active");
  alert("設定已同步！");
};

// -----------------------------------------------------------------
// Load character list (adds Wikipedia tooltip & delete button)
async function loadChars() {
  const list = document.getElementById("char-list");
  list.innerHTML = "";
  const q = query(collection(db, "users", currentUser.uid, "characters"), orderBy("createdAt", "desc"));
  const snap = await getDocs(q);
  for (const d of snap.docs) {
    const c = { id: d.id, ...d.data() };
    if (!c.wikiSummary) {
      c.wikiSummary = await fetchWikiSummary(c.name);
    }
    const div = document.createElement("div");
    div.className = "char-item" + (currentChar?.id === c.id ? " active" : "");
    const titleSpan = document.createElement("span");
    titleSpan.className = "char-item-title";
    titleSpan.textContent = c.name;
    div.appendChild(titleSpan);
    // Tooltip with Wikipedia summary
    if (c.wikiSummary) div.title = c.wikiSummary;
    // Delete button
    const delBtn = document.createElement("button");
    delBtn.className = "del-char-btn";
    delBtn.textContent = "✕";
    delBtn.title = "刪除角色";
    delBtn.onclick = async (e) => {
      e.stopPropagation();
      if (confirm(`確定刪除角色「${c.name}」？此動作無法復原。`)) {
        await deleteChar(c.id);
      }
    };
    div.appendChild(delBtn);
    div.onclick = () => selectChar(c);
    list.appendChild(div);
  }
}

// -----------------------------------------------------------------
// Delete a character + its sub‑collection (messages)
async function deleteChar(id) {
  // Delete all messages under this character
  const msgs = await getDocs(collection(db, "users", currentUser.uid, "characters", id, "messages"));
  for (const m of msgs.docs) await deleteDoc(m.ref);
  // Delete the character document itself
  await deleteDoc(doc(db, "users", currentUser.uid, "characters", id));
  // If the deleted character was the current one, clear UI
  if (currentChar?.id === id) {
    currentChar = null;
    document.getElementById("messages-container").innerHTML = "";
    document.getElementById("current-char-name").textContent = "";
    document.getElementById("current-char-desc").textContent = "";
  }
  await loadChars();
}

// -----------------------------------------------------------------
// Save new character (unchanged logic, only UI clear)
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
  if (greeting)
    await addDoc(collection(db, "users", currentUser.uid, "characters", ref.id, "messages"), {
      role: "model",
      text: greeting,
      createdAt: serverTimestamp(),
    });
  // Reset UI fields
  document.getElementById("char-name-input").value = "";
  if (styleEl) styleEl.value = "";
  document.getElementById("char-prompt-input").value = "";
  document.getElementById("char-greeting-input").value = "";
  document.getElementById("char-modal").classList.remove("active");
  await loadChars();
};

// -----------------------------------------------------------------
// Select a character – load history, cache wiki summary
async function selectChar(c) {
  currentChar = c;
  document.getElementById("sidebar").classList.remove("open");
  document.getElementById("current-char-name").textContent = c.name;
  document.getElementById("current-char-desc").textContent = c.prompt;
  document.getElementById("clear-chat-btn").style.display = "block";
  document.getElementById("chat-form").style.display = "flex";
  await loadChars(); // refresh active UI state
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

// -----------------------------------------------------------------
// Audio helpers ----------------------------------------------------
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

// -----------------------------------------------------------------
// Play dramatic voice (supports optional YouTube‑derived voice sample)
async function playDramaticVoice(text, btn) {
  if (!userApiKey) return alert("請先設定 Gemini API Key");
  if (currentAudio) {
    currentAudio.pause();
    currentAudio = null;
  }
  const origLabel = btn.textContent;
  btn.textContent = "⏳ 配音生成中...";
  btn.disabled = true;

  try {
    // Resolve voice ID (fallback to default)
    const requested = currentChar?.voice || "default";
    const voiceName = voiceMap[requested] || voiceMap["default"];

    // Build style guide & optional wiki info
    const styleGuide = currentChar?.voiceStyle
      ? `請嚴格模仿以下聲線與說話神韻：「${currentChar.voiceStyle}」。`
      : "請以電視劇專業配音員的口吻，充滿感情與自然停頓。";

    const wikiInfo = currentChar?.wikiSummary
      ? `以下是關於「${currentChar.name}」的簡要背景資訊：${currentChar.wikiSummary}`
      : "";

    const genderHint = ["Charon", "Puck", "Fenrir"].includes(currentChar?.voice)
      ? "【重要：你現在是男性角色，請務必使用低沉、有磁性的成年男性嗓音說話】"
      : "【重要：你現在是女性角色，請使用溫柔細膩的女性嗓音說話】";

    const dramaPrompt = `${genderHint}${styleGuide}${wikiInfo}請以電視劇演員的專業情感與自然停頓演繹以下台詞（括號或星號內的動作請轉化為語氣情緒，不要念出符號）：\n${text}`;

    // Optional: if you have a YouTube‑derived voice sample (base64 PCM) stored in `userVoiceSampleB64`,
    // attach it to the request as a `voiceSamples` entry.
    const voiceSamples = window.userVoiceSampleB64
      ? [{ mimeType: "audio/wav", data: window.userVoiceSampleB64 }]
      : [];

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-pro:generateContent?key=${userApiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: dramaPrompt }] }],
          generationConfig: {
            responseModalities: ["AUDIO"],
            speechConfig: {
              voiceConfig: { prebuiltVoiceConfig: { voiceName } },
              // Attach sample if present
              voiceSamples: voiceSamples,
            },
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
      btn.textContent = origLabel;
      btn.disabled = false;
    };
    await currentAudio.play();
  } catch (err) {
    alert("語音播放失敗：" + err.message);
    btn.textContent = origLabel;
    btn.disabled = false;
  }
}

// -----------------------------------------------------------------
// UI 渲染 – 支援動作文字分離 (【動作】或 *動作*)
function renderMessage(role, raw) {
  const actionRegex = /(?:【([^】]+)】|\*([^*]+)\*)/g;
  let text = raw;
  const actions = [];
  let match;
  while ((match = actionRegex.exec(raw))) {
    actions.push(match[1] || match[2]);
    text = text.replace(match[0], "");
  }
  const box = document.getElementById("messages-container");
  const div = document.createElement("div");
  div.className = `msg ${role}`;
  const span = document.createElement("div");
  span.textContent = text.trim();
  div.appendChild(span);
  // 動作背景（淡字）
  actions.forEach((a) => {
    const bg = document.createElement("div");
    bg.className = "msg-action";
    bg.textContent = `*${a.trim()}*`;
    div.appendChild(bg);
  });
  if (role === "model") {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = "🔊 戲劇配音";
    btn.onclick = () => playDramaticVoice(raw, btn);
    div.appendChild(btn);
  }
  box.appendChild(div);
  box.scrollTop = box.scrollHeight;
}
function addMsgUI(role, text) {
  renderMessage(role, text);
}

// -----------------------------------------------------------------
// Chat submit ------------------------------------------------------
document.getElementById("chat-form").onsubmit = async (e) => {
  e.preventDefault();
  if (!userApiKey) return document.getElementById("settings-modal").classList.add("active");
  const inp = document.getElementById("message-input");
  const text = inp.value.trim();
  if (!text || !currentChar) return;
  inp.value = "";
  addMsgUI("user", text);
  const col = collection(db, "users", currentUser.uid, "characters", currentChar.id, "messages");
  await addDoc(col, { role: "user", text, createdAt: serverTimestamp() });
  chatHistory.push({ role: "user", parts: [{ text }] });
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
    addMsgUI("model", `⚠️ 錯誤：${err.message}`);
  }
};

// -----------------------------------------------------------------
// Misc UI actions ---------------------------------------------------
document.getElementById("clear-chat-btn").onclick = async () => {
  if (!confirm("確定清空對話？")) return;
  const snap = await getDocs(
    collection(db, "users", currentUser.uid, "characters", currentChar.id, "messages")
  );
  for (const d of snap.docs) await deleteDoc(d.ref);
  await selectChar(currentChar);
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

// -----------------------------------------------------------------
// Sticker (image) handling – UI only, stored as Base64 in Firestore
document.getElementById("sticker-btn").onclick = () =>
  document.getElementById("sticker-input").click();

document.getElementById("sticker-input").onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async () => {
    const base64 = reader.result; // data:image/png;base64,...
    // UI
    addMsgUI("user", `<img class="sticker" src="${base64}" />`);
    // Firestore (optional – you can store the base64 string)
    const col = collection(db, "users", currentUser.uid, "characters", currentChar.id, "messages");
    await addDoc(col, { role: "user", sticker: base64, createdAt: serverTimestamp() });
  };
  reader.readAsDataURL(file);
};

// End of revised app.js
