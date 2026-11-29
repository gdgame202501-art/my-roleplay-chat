// Revised app.js – fixes and enhancements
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
  writeBatch,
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

// --------------------------------------------------
// Global state
let currentUser = null;
let userApiKey = "";
let currentChar = null;
let chatHistory = [];
let currentAudio = null;

// --------------------------------------------------
// UI theme (customizable)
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
  document.documentElement.style.setProperty(
    "--text-primary",
    UI_THEME.primaryText
  );
  document.documentElement.style.setProperty(
    "--text-secondary",
    UI_THEME.secondaryText
  );
  document.documentElement.style.setProperty(
    "--bubble-user",
    UI_THEME.bubbleUser
  );
  document.documentElement.style.setProperty(
    "--bubble-model",
    UI_THEME.bubbleModel
  );
  document.documentElement.style.setProperty(
    "--action-bg",
    UI_THEME.actionBg
  );
}
applyTheme();

// --------------------------------------------------
// Voice map for Gemini Audio
const voiceMap = {
  Charon: "en-US-Standard-B",
  Puck: "en-US-Standard-C",
  Fenrir: "en-US-Standard-D",
  Luna: "en-US-Standard-F",
  default: "en-US-Standard-A",
};

// --------------------------------------------------
// Optional Wikipedia summary helper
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

// --------------------------------------------------
// Helper for UI error display
const showErr = (m) => {
  document.getElementById("auth-error").textContent = m;
  alert(m);
};

// --------------------------------------------------
// For now we keep the email‑conversion helper but you can replace it
// with a raw username if you prefer.
const toEmail = (u) =>
  u.trim().includes("@")
    ? u.trim().toLowerCase()
    : u.trim().toLowerCase() + "@myroleplaychat.com";

// --------------------------------------------------
// UI event bindings
// Login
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

// Register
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

// Logout
document.getElementById("logout-btn").onclick = () => signOut(auth);

// --------------------------------------------------
// Auth state listener – load characters & settings
onAuthStateChanged(auth, async (user) => {
  if (user) {
    currentUser = user;
    document.getElementById("auth-screen").classList.remove("active");
    document.getElementById("app-screen").classList.add("active");
    const snap = await getDoc(doc(db, "users", user.uid));
    if (snap.exists() && snap.data().geminiApiKey) userApiKey = snap.data().geminiApiKey;
    else document.getElementById("settings-modal").classList.add("active");
    await loadChars();
  } else {
    currentUser = null;
    document.getElementById("app-screen").classList.remove("active");
    document.getElementById("auth-screen").classList.add("active");
  }
});

// --------------------------------------------------
// Save Gemini API key
document.getElementById("save-key-btn").onclick = async () => {
  const k = document.getElementById("api-key-input").value.trim();
  if (!k) return alert("請輸入 API Key");
  await setDoc(doc(db, "users", currentUser.uid), { geminiApiKey: k }, { merge: true });
  userApiKey = k;
  document.getElementById("settings-modal").classList.remove("active");
  alert("設定已同步！");
};

// --------------------------------------------------
// Load character list (with optional wiki tooltip)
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
    const titleSpan = document.createElement("span");
    titleSpan.className = "char-item-title";
    titleSpan.textContent = c.name;
    div.appendChild(titleSpan);
    if (c.wikiSummary) div.title = c.wikiSummary;
    div.onclick = () => selectChar(c);
    list.appendChild(div);
  }
}

// --------------------------------------------------
// Save new character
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
  // clear UI
  document.getElementById("char-name-input").value = "";
  if (styleEl) styleEl.value = "";
  document.getElementById("char-prompt-input").value = "";
