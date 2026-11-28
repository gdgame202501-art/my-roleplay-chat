import { initializeApp } from "https://gstatic.com";
import { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, onAuthStateChanged } from "https://gstatic.com";
import { getFirestore, doc, setDoc, getDoc, collection, addDoc, getDocs, deleteDoc, query, orderBy, serverTimestamp } from "https://gstatic.com";

const firebaseConfig = {
  apiKey: "AIzaSyDV4F2CV4Zf-2BnlI4UJ1yFAaxI4kynWzA",
  authDomain: "my-roleplay-chat.firebaseapp.com",
  projectId: "my-roleplay-chat",
  storageBucket: "my-roleplay-chat.firebasestorage.app",
  messagingSenderId: "389498044106",
  appId: "1:389498044106:web:6ac2664c2b3dd24e8a7e33",
  measurementId: "G-HDH6YK03MJ"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

let currentUser = null;
let userApiKey = "";
let currentChar = null;
let chatHistory = [];

// DOM 元素
const authScreen = document.getElementById("auth-screen");
const appScreen = document.getElementById("app-screen");
const authError = document.getElementById("auth-error");
const charListEl = document.getElementById("char-list");
const messagesContainer = document.getElementById("messages-container");
const chatForm = document.getElementById("chat-form");
const messageInput = document.getElementById("message-input");
const sidebar = document.getElementById("sidebar");

// 登入與註冊
document.getElementById("login-btn").onclick = async () => {
  const email = document.getElementById("email-input").value.trim();
  const pass = document.getElementById("password-input").value;
  try {
    authError.textContent = "";
    await signInWithEmailAndPassword(auth, email, pass);
  } catch (err) {
    authError.textContent = "登入失敗：" + err.message;
  }
};

document.getElementById("register-btn").onclick = async () => {
  const email = document.getElementById("email-input").value.trim();
  const pass = document.getElementById("password-input").value;
  try {
    authError.textContent = "";
    await createUserWithEmailAndPassword(auth, email, pass);
  } catch (err) {
    authError.textContent = "註冊失敗：" + err.message;
  }
};

document.getElementById("logout-btn").onclick = () => signOut(auth);

// 監聽登入狀態
onAuthStateChanged(auth, async (user) => {
  if (user) {
    currentUser = user;
    authScreen.classList.remove("active");
    appScreen.classList.add("active");
    await loadUserSettings();
    await loadCharacters();
  } else {
    currentUser = null;
    appScreen.classList.remove("active");
    authScreen.classList.add("active");
  }
});

// 讀取雲端 API Key
async function loadUserSettings() {
  const userDoc = await getDoc(doc(db, "users", currentUser.uid));
  if (userDoc.exists() && userDoc.data().geminiApiKey) {
    userApiKey = userDoc.data().geminiApiKey;
  } else {
    document.getElementById("settings-modal").classList.add("active");
  }
}

// 儲存 API Key 到雲端
document.getElementById("save-key-btn").onclick = async () => {
  const key = document.getElementById("api-key-input").value.trim();
  if (!key) return alert("請輸入 Gemini API Key");
  await setDoc(doc(db, "users", currentUser.uid), { geminiApiKey: key }, { merge: true });
  userApiKey = key;
  document.getElementById("settings-modal").classList.remove("active");
  alert("API Key 已安全儲存並同步至你的帳號！");
};

// 讀取角色列表
async function loadCharacters() {
  charListEl.innerHTML = "";
  const q = query(collection(db, "users", currentUser.uid, "characters"), orderBy("createdAt", "desc"));
  const snapshot = await getDocs(q);
  snapshot.forEach((docSnap) => {
    const char = { id: docSnap.id, ...docSnap.data() };
    const div = document.createElement("div");
    div.className = "char-item" + (currentChar?.id === char.id ? " active" : "");
    div.innerHTML = `<span class="char-item-title">${char.name}</span>`;
    div.onclick = () => selectCharacter(char);
    charListEl.appendChild(div);
  });
}

// 建立新角色
document.getElementById("save-char-btn").onclick = async () => {
  const name = document.getElementById("char-name-input").value.trim();
  const prompt = document.getElementById("char-prompt-input").value.trim();
  const greeting = document.getElementById("char-greeting-input").value.trim();
  if (!name || !prompt) return alert("請填寫角色名稱與人設！");

  const charRef = await addDoc(collection(db, "users", currentUser.uid, "characters"), {
    name, prompt, greeting, createdAt: serverTimestamp()
  });

  if (greeting) {
    await addDoc(collection(db, "users", currentUser.uid, "characters", charRef.id, "messages"), {
      role: "model", text: greeting, createdAt: serverTimestamp()
    });
  }

  document.getElementById("char-name-input").value = "";
  document.getElementById("char-prompt-input").value = "";
  document.getElementById("char-greeting-input").value = "";
  document.getElementById("char-modal").classList.remove("active");
  await loadCharacters();
};

// 選擇角色並載入歷史對話
async function selectCharacter(char) {
  currentChar = char;
  sidebar.classList.remove("open");
  document.getElementById("current-char-name").textContent = char.name;
  document.getElementById("current-char-desc").textContent = char.prompt;
  document.getElementById("clear-chat-btn").style.display = "block";
  chatForm.style.display = "flex";
  await loadCharacters();
  await loadMessages();
}

async function loadMessages() {
  messagesContainer.innerHTML = "";
  chatHistory = [];
  const q = query(collection(db, "users", currentUser.uid, "characters", currentChar.id, "messages"), orderBy("createdAt", "asc"));
  const snapshot = await getDocs(q);
  snapshot.forEach((docSnap) => {
    const msg = docSnap.data();
    chatHistory.push({ role: msg.role, parts: [{ text: msg.text }] });
    appendMessageUI(msg.role, msg.text);
  });
  messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

function appendMessageUI(role, text) {
  const div = document.createElement("div");
  div.className = `msg ${role}`;
  div.textContent = text;
  messagesContainer.appendChild(div);
  messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

// 發送訊息與呼叫 Gemini API
chatForm.onsubmit = async (e) => {
  e.preventDefault();
  if (!userApiKey) {
    document.getElementById("settings-modal").classList.add("active");
    return alert("請先設定你的 Gemini API Key！");
  }
  const text = messageInput.value.trim();
  if (!text || !currentChar) return;

  messageInput.value = "";
  appendMessageUI("user", text);

  const msgCol = collection(db, "users", currentUser.uid, "characters", currentChar.id, "messages");
  await addDoc(msgCol, { role: "user", text, createdAt: serverTimestamp() });
  chatHistory.push({ role: "user", parts: [{ text }] });

  try {
    const res = await fetch(`https://googleapis.com{userApiKey}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: `請完全沉浸在以下角色設定中進行角色扮演對話，切勿跳出角色：\n${currentChar.prompt}` }] },
        contents: chatHistory
      })
    });
    const data = await res.json();
    if (data.error) throw new Error(data.error.message);

    const reply = data.candidates[0].content.parts[0].text;
    appendMessageUI("model", reply);
    await addDoc(msgCol, { role: "model", text: reply, createdAt: serverTimestamp() });
    chatHistory.push({ role: "model", parts: [{ text: reply }] });
  } catch (err) {
    appendMessageUI("model", "⚠️ 發生錯誤：" + err.message);
  }
};

// 清空對話紀錄
document.getElementById("clear-chat-btn").onclick = async () => {
  if (!confirm("確定要清空與此角色的所有對話紀錄嗎？")) return;
  const msgCol = collection(db, "users", currentUser.uid, "characters", currentChar.id, "messages");
  const snapshot = await getDocs(msgCol);
  for (const d of snapshot.docs) await deleteDoc(d.ref);
  await loadMessages();
};

// 彈窗與手機側邊欄控制
document.getElementById("new-char-btn").onclick = () => document.getElementById("char-modal").classList.add("active");
document.getElementById("cancel-char-btn").onclick = () => document.getElementById("char-modal").classList.remove("active");
document.getElementById("settings-btn").onclick = () => {
  document.getElementById("api-key-input").value = userApiKey;
  document.getElementById("settings-modal").classList.add("active");
};
document.getElementById("cancel-key-btn").onclick = () => document.getElementById("settings-modal").classList.remove("active");
document.getElementById("open-sidebar-btn").onclick = () => sidebar.classList.add("open");
document.getElementById("close-sidebar-btn").onclick = () => sidebar.classList.remove("open");
