/* 只保留最基本的 Firebase 初始化與 UI 切換 */
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-auth.js";

const firebaseConfig = {
  apiKey: "AIzaSyDV4F2CV4Zf-2BnlI4UJ1yFAaxI4kynWzA",
  authDomain: "my-roleplay-chat.firebaseapp.com",
  projectId: "my-roleplay-chat",
  storageBucket: "my-roleplay-chat.firebasestorage.app",
  messagingSenderId: "389498044106",
  appId: "1:389498044106:web:6ac2664c2b3dd24e8a7e33"
};

let app, auth;
try {
  app = initializeApp(firebaseConfig);
  auth = getAuth(app);
} catch (e) {
  console.error("Firebase init failed:", e);
  alert("Firebase 初始化失敗，請檢查網路或設定。");
}

/* ---------- UI 切換 ---------- */
const showScreen = (id) => {
  document.querySelectorAll(".screen").forEach(s => s.classList.remove("active"));
  document.getElementById(id).classList.add("active");
};

/* 登入 */
document.getElementById("login-btn").onclick = async () => {
  const u = document.getElementById("username-input").value;
  const p = document.getElementById("password-input").value;
  if (!u || !p) return alert("請輸入帳號與密碼");
  try {
    await signInWithEmailAndPassword(auth, u.trim() + "@myroleplaychat.com", p);
  } catch (e) {
    alert("登入失敗：" + e.code);
  }
};

/* 註冊 */
document.getElementById("register-btn").onclick = async () => {
  const u = document.getElementById("username-input").value;
  const p = document.getElementById("password-input").value;
  if (!u || !p) return alert("請輸入帳號與密碼");
  try {
    await createUserWithEmailAndPassword(auth, u.trim() + "@myroleplaychat.com", p);
  } catch (e) {
    alert("註冊失敗：" + e.code);
  }
};

/* 登出 */
document.getElementById("logout-btn").onclick = () => signOut(auth);

/* 監聽登入狀態 */
onAuthStateChanged(auth, (user) => {
  if (user) {
    showScreen("app-screen");
  } else {
    showScreen("auth-screen");
  }
});
