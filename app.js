import { initializeApp } from "https://gstatic.com";
import { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, onAuthStateChanged } from "https://gstatic.com";
import { getFirestore, doc, setDoc, getDoc, collection, addDoc, getDocs, deleteDoc, query, orderBy, serverTimestamp } from "https://gstatic.com";

// 這裡必須放 Firebase 專案自己的設定（負責會員登入與資料庫）
const firebaseConfig = {
  apiKey: "貼上你的Firebase_Web_API_Key",
  authDomain: "my-roleplay-chat.firebaseapp.com",
  projectId: "my-roleplay-chat",
  storageBucket: "my-roleplay-chat.firebasestorage.app",
  messagingSenderId: "389498044106",
  appId: "1:389498044106:web:6ac2664c2b3dd24e8a7e33"
};

// 這裡才是放你的 Cloudflare 後端代理網址（負責角色上網搜尋與 AI 對話）
const GEMINI_PROXY_URL = "https://gemini-proxy.gdgame202501.workers.dev/";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

let currentUser = null;
let userApiKey = "";
let currentChar = null;
let chatHistory = [];

// 已補回反引號 ` ` 修復第 19 行的語法錯誤
const toEmail = (u) => u.trim().includes("@") ? u.trim().toLowerCase() : `${u.trim().toLowerCase()}@myroleplaychat.com`;
const showErr = (m) => { document.getElementById("auth-error").textContent = m; alert(m); };

document.getElementById("login-btn").onclick = async () => {
  const u = document.getElementById("username-input").value;
  const p = document.getElementById("password-input").value;
  if (!u || !p) return showErr("請輸入帳號與密碼");
  try { await signInWithEmailAndPassword(auth, toEmail(u), p); } catch (e) { showErr("登入失敗：" + e.code); }
};

document.getElementById("register-btn").onclick = async () => {
  const u = document.getElementById("username-input").value;
  const p = document.getElementById("password-input").value;
  if (!u || !p) return showErr("請輸入帳號與密碼");
  try { await createUserWithEmailAndPassword(auth, toEmail(u), p); } catch (e) { showErr("註冊失敗：" + e.code); }
};

document.getElementById("logout-btn").onclick = () => signOut(auth);

onAuthStateChanged(auth, async (user) => {
  if (user) {
    currentUser = user;
    document.getElementById("auth-screen").classList.remove("active");
    document.getElementById("app-screen").classList.add("active");
    const snap = await getDoc(doc(db, "users", user.uid));
    if (snap.exists() && snap.data().geminiApiKey) userApiKey = snap.data().geminiApiKey;
import { initializeApp } from "https://gstatic.com";
import { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, onAuthStateChanged } from "https://gstatic.com";
import { getFirestore, doc, setDoc, getDoc, collection, addDoc, getDocs, deleteDoc, query, orderBy, serverTimestamp } from "https://gstatic.com";

const firebaseConfig = {
  apiKey: "貼上你的Firebase_Web_API_Key",
  authDomain: "://firebaseapp.com",
  projectId: "my-roleplay-chat",
  storageBucket: "my-roleplay-chat.firebasestorage.app",
  messagingSenderId: "389498044106",
  appId: "1:389498044106:web:6ac2664c2b3dd24e8a7e33"
};

// 你的 Cloudflare 後端代理網址（已內建 Google 搜尋與 Gemini API Key）
const GEMINI_PROXY_URL = "https://workers.dev";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

let currentUser = null;
let currentChar = null;
let chatHistory = [];

const toEmail = (u) => u.trim().includes("@") ? u.trim().toLowerCase() : `${u.trim().toLowerCase()}@myroleplaychat.com`;
const showErr = (m) => { document.getElementById("auth-error").textContent = m; alert(m); };

document.getElementById("login-btn").onclick = async () => {
  const u = document.getElementById("username-input").value;
  const p = document.getElementById("password-input").value;
  if (!u || !p) return showErr("請輸入帳號與密碼");
  try { await signInWithEmailAndPassword(auth, toEmail(u), p); } catch (e) { showErr("登入失敗：" + e.code); }
};

document.getElementById("register-btn").onclick = async () => {
  const u = document.getElementById("username-input").value;
  const p = document.getElementById("password-input").value;
  if (!u || !p) return showErr("請輸入帳號與密碼");
  try { await createUserWithEmailAndPassword(auth, toEmail(u), p); } catch (e) { showErr("註冊失敗：" + e.code); }
};

document.getElementById("logout-btn").onclick = () => signOut(auth);

onAuthStateChanged(auth, async (user) => {
  if (user) {
    currentUser = user;
    document.getElementById("auth-screen").classList.remove("active");
    document.getElementById("app-screen").classList.add("active");
    loadChars();
  } else {
    currentUser = null;
    document.getElementById("app-screen").classList.remove("active");
    document.getElementById("auth-screen").classList.add("active");
  }
});

// 保留設定按鈕功能，提示已透過雲端代理連線
const saveKeyBtn = document.getElementById("save-key-btn");
if (saveKeyBtn) {
  saveKeyBtn.onclick = () => {
    document.getElementById("settings-modal").classList.remove("active");
    alert("目前已啟用雲端代理模式，無需手動輸入 API Key！");
  };
}

async function loadChars() {
  const list = document.getElementById("char-list");
  list.innerHTML = "";
  const q = query(collection(db, "users", currentUser.uid, "characters"), orderBy("createdAt", "desc"));
  const snap = await getDocs(q);
  snap.forEach((d) => {
    const c = { id: d.id, ...d.data() };
    const div = document.createElement("div");
    div.className = "char-item" + (currentChar?.id === c.id ? " active" : "");
    div.innerHTML = `<span class="char-item-title">${c.name}</span>`;
    div.onclick = () => selectChar(c);
    list.appendChild(div);
  });
}

document.getElementById("save-char-btn").onclick = async () => {
  const name = document.getElementById("char-name-input").value.trim();
  const prompt = document.getElementById("char-prompt-input").value.trim();
  const greeting = document.getElementById("char-greeting-input").value.trim();
  if (!name || !prompt) return alert("請填寫名稱與人設");
  const ref = await addDoc(collection(db, "users", currentUser.uid, "characters"), { name, prompt, greeting, createdAt: serverTimestamp() });
  if (greeting) await addDoc(collection(db, "users", currentUser.uid, "characters", ref.id, "messages"), { role: "model", text: greeting, createdAt: serverTimestamp() });
  document.getElementById("char-name-input").value = "";
  document.getElementById("char-prompt-input").value = "";
  document.getElementById("char-greeting-input").value = "";
  document.getElementById("char-modal").classList.remove("active");
  loadChars();
};

async function selectChar(c) {
  currentChar = c;
  document.getElementById("sidebar").classList.remove("open");
  document.getElementById("current-char-name").textContent = c.name;
  document.getElementById("current-char-desc").textContent = c.prompt;
  document.getElementById("clear-chat-btn").style.display = "block";
  document.getElementById("chat-form").style.display = "flex";
  loadChars();
  const box = document.getElementById("messages-container");
  box.innerHTML = "";
  chatHistory = [];
  const q = query(collection(db, "users", currentUser.uid, "characters", c.id, "messages"), orderBy("createdAt", "asc"));
  const snap = await getDocs(q);
  snap.forEach((d) => {
    const m = d.data();
    chatHistory.push({ role: m.role, parts: [{ text: m.text }] });
    addMsgUI(m.role, m.text);
  });
}

function addMsgUI(role, text) {
  const box = document.getElementById("messages-container");
  const div = document.createElement("div");
  div.className = `msg ${role}`;
  div.textContent = text;
  box.appendChild(div);
  box.scrollTop = box.scrollHeight;
}

document.getElementById("chat-form").onsubmit = async (e) => {
  e.preventDefault();
  const inp = document.getElementById("message-input");
  const text = inp.value.trim();
  if (!text || !currentChar) return;
  inp.value = "";
  addMsgUI("user", text);
  const col = collection(db, "users", currentUser.uid, "characters", currentChar.id, "messages");
  await addDoc(col, { role: "user", text, createdAt: serverTimestamp() });
  chatHistory.push({ role: "user", parts: [{ text }] });

  try {
    const res = await fetch(GEMINI_PROXY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        system_instruction: {
          parts: [{
            text: `請完全沉浸在以下角色設定中進行角色扮演對話；若涉及指定小說或電視劇的人物背景、關係、台詞與劇情設定，請主動透過搜尋確認原作資料後再符合人設回覆：\n${currentChar.prompt}`
          }]
        },
        contents: chatHistory
      })
    });
    const data = await res.json();
    if (data.error) throw new Error(data.error.message || JSON.stringify(data.error));
    const reply = data.candidates[0].content.parts.map(p => p.text || "").join("");
    addMsgUI("model", reply);
    await addDoc(col, { role: "model", text: reply, createdAt: serverTimestamp() });
    chatHistory.push({ role: "model", parts: [{ text: reply }] });
  } catch (err) {
    addMsgUI("model", "⚠️ 錯誤：" + err.message);
  }
};

document.getElementById("clear-chat-btn").onclick = async () => {
  if (!confirm("確定清空對話？")) return;
  const snap = await getDocs(collection(db, "users", currentUser.uid, "characters", currentChar.id, "messages"));
  for (const d of snap.docs) await deleteDoc(d.ref);
  selectChar(currentChar);
};

document.getElementById("new-char-btn").onclick = () => document.getElementById("char-modal").classList.add("active");
document.getElementById("cancel-char-btn").onclick = () => document.getElementById("char-modal").classList.remove("active");

const settingsBtn = document.getElementById("settings-btn");
if (settingsBtn) {
  settingsBtn.onclick = () => document.getElementById("settings-modal").classList.add("active");
}
const cancelKeyBtn = document.getElementById("cancel-key-btn");
if (cancelKeyBtn) {
  cancelKeyBtn.onclick = () => document.getElementById("settings-modal").classList.remove("active");
}

document.getElementById("open-sidebar-btn").onclick = () => document.getElementById("sidebar").classList.add("open");
document.getElementById("close-sidebar-btn").onclick = () => document.getElementById("sidebar").classList.remove("open");
