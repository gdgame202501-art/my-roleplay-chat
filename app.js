const P = "https://";
const FB_BASE = P + "www.gstatic" + ".com/firebasejs/10.8.0/";
const { initializeApp } = await import(FB_BASE + "firebase-app.js");
const { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, onAuthStateChanged } = await import(FB_BASE + "firebase-auth.js");
const { getFirestore, doc, setDoc, getDoc, collection, addDoc, getDocs, deleteDoc, serverTimestamp } = await import(FB_BASE + "firebase-firestore.js");

const firebaseConfig = {
  apiKey: "AIzaSyDV4F2CV4Zf-2BnlI4UJ1yFAaxI4kynWzA",
  authDomain: "my-roleplay-chat.firebaseapp" + ".com",
  projectId: "my-roleplay-chat",
  storageBucket: "my-roleplay-chat.firebasestorage" + ".app",
  messagingSenderId: "389498044106",
  appId: "1:389498044106:web:6ac2664c2b3dd24e8a7e33"
};
const GEMINI_PROXY_URL = P + "gemini-proxy.gdgame202501.workers" + ".dev/";
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const VOICES = {
  puppy: { label: "黏人小奶狗", pitch: 1.25, rate: 1.08, gender: "male", style: "撒嬌黏人、語氣軟萌熱情、常帶語氣詞" },
  wolf: { label: "年下狼犬系", pitch: 1.05, rate: 1.05, gender: "male", style: "直球熱烈、忠誠護短、帶點占有欲與少年感" },
  ceo: { label: "低沉霸道總裁", pitch: 0.78, rate: 0.92, gender: "male", style: "冷靜強勢、惜字如金、充滿掌控欲與反差寵溺" },
  cold: { label: "清冷禁慾男神", pitch: 0.9, rate: 0.88, gender: "male", style: "克制疏離、溫潤清冷、語氣平淡卻暗藏深情" },
  gentle: { label: "溫柔暖男學長", pitch: 0.98, rate: 0.96, gender: "male", style: "溫潤包容、細心體貼、說話令人安心治癒" },
  tsundere: { label: "傲嬌大小姐", pitch: 1.28, rate: 1.08, gender: "female", style: "嘴硬心軟、傲嬌可愛、愛面子卻處處關心你" },
  sister: { label: "知性溫柔御姐", pitch: 0.95, rate: 0.94, gender: "female", style: "成熟從容、優雅撩人、帶點寵溺與掌控感" },
  sweet: { label: "元氣活潑甜妹", pitch: 1.32, rate: 1.1, gender: "female", style: "甜美活潑、元氣滿滿、愛撒嬌分享日常" }
};

let currentUser = null, currentChar = null, editingCharId = null, userAvatar = "./avatar-female.png";
let chatHistory = [], allCharsCache = [], autoGreetTimer = null;

function compressImg(file) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = 160; canvas.height = 160;
        canvas.getContext("2d").drawImage(img, 0, 0, 160, 160);
        resolve(canvas.toDataURL("image/jpeg", 0.75));
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}
const toEmail = (u) => u.trim().includes("@") ? u.trim().toLowerCase() : u.trim().toLowerCase() + "@myroleplaychat.com";
const showErr = (m) => { document.getElementById("auth-error").textContent = m; alert(m); };

document.getElementById("login-btn").onclick = async () => {
  const u = document.getElementById("username-input").value, p = document.getElementById("password-input").value;
  if (!u || !p) return showErr("請輸入帳號與密碼");
  try { await signInWithEmailAndPassword(auth, toEmail(u), p); } catch (e) { showErr("登入失敗：" + e.code); }
};

document.getElementById("register-btn").onclick = async () => {
  const u = document.getElementById("username-input").value, p = document.getElementById("password-input").value;
  if (!u || !p) return showErr("請輸入帳號與密碼");
  try { await createUserWithEmailAndPassword(auth, toEmail(u), p); } catch (e) { showErr("註冊失敗：" + e.code); }
};

document.getElementById("logout-btn").onclick = () => { if (autoGreetTimer) clearTimeout(autoGreetTimer); signOut(auth); };

onAuthStateChanged(auth, async (user) => {
  if (user) {
    currentUser = user;
    document.getElementById("auth-screen").classList.remove("active");
    document.getElementById("app-screen").classList.add("active");
    const snap = await getDoc(doc(db, "users", user.uid));
    if (snap.exists() && snap.data().userAvatar) userAvatar = snap.data().userAvatar;
    loadChars();
  } else {
    currentUser = null; currentChar = null;
    document.getElementById("app-screen").classList.remove("active");
    document.getElementById("auth-screen").classList.add("active");
  }
});
function setCharAv(src) { document.getElementById("char-avatar-preview").src = src; document.getElementById("char-avatar-input").value = src; }
function setUserAv(src) { document.getElementById("user-avatar-preview").src = src; document.getElementById("user-avatar-input").value = src; }

document.getElementById("preset-female-btn").onclick = () => setCharAv("./avatar-female.png");
document.getElementById("preset-male-btn").onclick = () => setCharAv("./avatar-male.png");
document.getElementById("upload-char-av-btn").onclick = () => document.getElementById("char-avatar-file").click();
document.getElementById("char-avatar-file").onchange = async (e) => { if (e.target.files[0]) setCharAv(await compressImg(e.target.files[0])); };

document.getElementById("user-preset-female").onclick = () => setUserAv("./avatar-female.png");
document.getElementById("user-preset-male").onclick = () => setUserAv("./avatar-male.png");
document.getElementById("upload-user-av-btn").onclick = () => document.getElementById("user-avatar-file").click();
document.getElementById("user-avatar-file").onchange = async (e) => { if (e.target.files[0]) setUserAv(await compressImg(e.target.files[0])); };

document.getElementById("char-relation-select").onchange = (e) => {
  document.getElementById("char-relation-custom").style.display = e.target.value === "custom" ? "block" : "none";
};
async function loadChars() {
  const list = document.getElementById("char-list");
  list.innerHTML = "";
  const snap = await getDocs(collection(db, "users", currentUser.uid, "characters"));
  allCharsCache = [];
  snap.forEach((d) => allCharsCache.push({ id: d.id, ...d.data() }));
  allCharsCache.sort((a, b) => (b.updatedAt?.toMillis?.() || b.createdAt?.toMillis?.() || 0) - (a.updatedAt?.toMillis?.() || a.createdAt?.toMillis?.() || 0));
  allCharsCache.forEach((c) => {
    const div = document.createElement("div");
    div.className = "char-item" + (currentChar?.id === c.id ? " active" : "");
    const img = document.createElement("img");
    img.src = c.isGroup ? "./logo.png" : (c.avatar || "./avatar-female.png");
    img.className = "char-item-avatar";
    const span = document.createElement("span");
    span.className = "char-item-title";
    span.textContent = (c.isGroup ? "👥 " : "") + c.name;
    div.appendChild(img); div.appendChild(span);
    div.onclick = () => selectChar(c);
    list.appendChild(div);
  });
}
document.getElementById("new-char-btn").onclick = () => {
  editingCharId = null;
  document.getElementById("char-modal-title").textContent = "建立新角色";
  setCharAv("./avatar-female.png");
  document.getElementById("char-name-input").value = "";
  document.getElementById("char-relation-select").value = "至交好友";
  document.getElementById("char-relation-custom").style.display = "none";
  document.getElementById("char-voice-input").value = "puppy";
  document.getElementById("char-prompt-input").value = "";
  document.getElementById("char-greeting-input").value = "";
  document.getElementById("char-modal").classList.add("active");
};
document.getElementById("edit-char-btn").onclick = () => {
  if (!currentChar || currentChar.isGroup) return;
  editingCharId = currentChar.id;
  document.getElementById("char-modal-title").textContent = "修改角色設定";
  setCharAv(currentChar.avatar || "./avatar-female.png");
  document.getElementById("char-name-input").value = currentChar.name;
  const sel = document.getElementById("char-relation-select");
  const isPreset = [...sel.options].some(o => o.value === currentChar.relation && o.value !== "custom");
  sel.value = isPreset ? currentChar.relation : "custom";
  document.getElementById("char-relation-custom").style.display = isPreset ? "none" : "block";
  document.getElementById("char-relation-custom").value = isPreset ? "" : (currentChar.relation || "");
  document.getElementById("char-voice-input").value = currentChar.voice || "puppy";
  document.getElementById("char-prompt-input").value = currentChar.prompt || "";
  document.getElementById("char-greeting-input").value = currentChar.greeting || "";
  document.getElementById("char-modal").classList.add("active");
};
document.getElementById("save-char-btn").onclick = async () => {
  const name = document.getElementById("char-name-input").value.trim();
  const prompt = document.getElementById("char-prompt-input").value.trim();
  if (!name || !prompt) return alert("請填寫名稱與人設");
  const sel = document.getElementById("char-relation-select").value;
  const relation = sel === "custom" ? (document.getElementById("char-relation-custom").value.trim() || "好友") : sel;
  const data = { name, avatar: document.getElementById("char-avatar-input").value, relation, voice: document.getElementById("char-voice-input").value, prompt, greeting: document.getElementById("char-greeting-input").value.trim(), updatedAt: serverTimestamp() };
  if (editingCharId) {
    await setDoc(doc(db, "users", currentUser.uid, "characters", editingCharId), data, { merge: true });
    if (currentChar?.id === editingCharId) { currentChar = { ...currentChar, ...data }; selectChar(currentChar); }
  } else {
    const ref = await addDoc(collection(db, "users", currentUser.uid, "characters"), { ...data, createdAt: serverTimestamp() });
    if (data.greeting) await addDoc(collection(db, "users", currentUser.uid, "characters", ref.id, "messages"), { role: "model", text: data.greeting, createdAt: serverTimestamp() });
  }
  document.getElementById("char-modal").classList.remove("active");
  loadChars();
};
document.getElementById("new-group-btn").onclick = () => {
  const singles = allCharsCache.filter(c => !c.isGroup);
  if (singles.length < 2) return alert("請先建立至少 2 位單獨角色，才能建立群組！");
  const box = document.getElementById("group-members-list");
  box.innerHTML = "";
  singles.forEach((c) => {
    const label = document.createElement("label");
    label.style.cssText = "display:flex;align-items:center;gap:8px;padding:6px 0;cursor:pointer;";
    label.innerHTML = `<input type="checkbox" value="${c.id}"> <span>${c.name}（${c.relation || "好友"}）</span>`;
    box.appendChild(label);
  });
  document.getElementById("group-name-input").value = "";
  document.getElementById("group-modal").classList.add("active");
};
document.getElementById("save-group-btn").onclick = async () => {
  const name = document.getElementById("group-name-input").value.trim();
  const checked = [...document.querySelectorAll("#group-members-list input:checked")].map(i => i.value);
  if (!name || checked.length < 2) return alert("請填寫群組名稱並勾選至少 2 位成員！");
  await addDoc(collection(db, "users", currentUser.uid, "characters"), {
    name, isGroup: true, members: checked, avatar: "./logo.png", createdAt: serverTimestamp(), updatedAt: serverTimestamp()
  });
  document.getElementById("group-modal").classList.remove("active");
  loadChars();
};
async function selectChar(c) {
  currentChar = c;
  const targetId = c.id;
  document.getElementById("sidebar").classList.remove("open");
  const hAv = document.getElementById("header-avatar");
  hAv.src = c.isGroup ? "./logo.png" : (c.avatar || "./avatar-female.png");
  hAv.style.display = "block";
  document.getElementById("current-char-name").textContent = (c.isGroup ? "👥 " : "") + c.name;
  document.getElementById("current-char-desc").textContent = c.isGroup ? `群組成員 ${c.members?.length || 0} 人` : `${c.relation || "好友"}｜${VOICES[c.voice]?.label || ""}`;
  document.getElementById("call-btn").style.display = c.isGroup ? "none" : "block";
  document.getElementById("edit-char-btn").style.display = c.isGroup ? "none" : "block";
  document.getElementById("clear-chat-btn").style.display = "block";
  document.getElementById("chat-form").style.display = "flex";
  loadChars();
  const box = document.getElementById("messages-container");
  box.innerHTML = "";
  chatHistory = [];
  const snap = await getDocs(collection(db, "users", currentUser.uid, "characters", targetId, "messages"));
  if (currentChar?.id !== targetId) return;
  const msgs = [];
  snap.forEach((d) => msgs.push(d.data()));
  msgs.sort((a, b) => (a.createdAt?.toMillis?.() || 0) - (b.createdAt?.toMillis?.() || 0));
  msgs.forEach((m) => {
    const histText = m.senderName ? `[${m.senderName}] ${m.text}` : m.text;
    chatHistory.push({ role: m.role, parts: [{ text: histText }] });
    addMsgUI(m.role, m.text, m.senderName, m.senderAvatar);
  });
  resetAutoChatTimer();
  const lastTime = c.updatedAt?.toMillis?.() || 0;
  if (!c.isGroup && lastTime > 0 && Date.now() - lastTime > 30 * 60 * 1000) triggerProactive("return");
}
function addMsgUI(role, text, senderName = "", senderAvatar = "") {
  const box = document.getElementById("messages-container");
  const row = document.createElement("div");
  row.className = "msg-row " + role;
  const av = document.createElement("img");
  av.className = "msg-avatar";
  av.src = role === "user" ? userAvatar : (senderAvatar || currentChar?.avatar || "./avatar-female.png");
  const stack = document.createElement("div");
  stack.className = "msg-stack";
  if (role === "model" && senderName) {
    const nm = document.createElement("span");
    nm.className = "msg-sender-name";
    nm.textContent = senderName;
    stack.appendChild(nm);
  }
  const parts = role === "user" ? [text] : text.split(/\n+|(?=\*[^*]+\*)|(?<=\*[^*]+\*)/).map(s => s.trim()).filter(Boolean);
  (parts.length ? parts : [text]).forEach((seg) => {
    const bubble = document.createElement("div");
    const isAction = role === "model" && /^\*[^*]+\*$/.test(seg);
    bubble.className = isAction ? "msg-action" : ("msg " + role);
    bubble.textContent = isAction ? seg.replace(/^\*|\*$/g, "") : seg;
    stack.appendChild(bubble);
  });
  row.appendChild(av);
  row.appendChild(stack);
  box.appendChild(row);
  box.scrollTop = box.scrollHeight;
}

function showLoadingPlane() {
  const box = document.getElementById("messages-container");
  const div = document.createElement("div");
  div.id = "loading-plane-indicator";
  div.className = "loading-plane-row";
  div.innerHTML = `<img src="./loading-plane.png" class="loading-plane-img" alt="載入中"><span>正在傳送訊息...</span>`;
  box.appendChild(div);
  box.scrollTop = box.scrollHeight;
}
function hideLoadingPlane() {
  const el = document.getElementById("loading-plane-indicator");
  if (el) el.remove();
}

function buildCharSystemPrompt(c) {
  const v = VOICES[c.voice] || VOICES.puppy;
  return `你現在正在進行角色扮演，請完全沉浸在角色中回覆：
- 你的名字：${c.name}
- 你與對方的關係：${c.relation || "至交好友"}
- 你的聲線與說話氣質：${v.label}（${v.style}）
- 角色設定與背景：${c.prompt}
【重要對話規範】
1. 若角色設定或名字涉及知名小說、電視劇、動漫或明星，請務必高度貼合原作的人物性格、說話口吻、經典習慣與背景關係，絕不崩人設（OOC）。
2. 禁止一次輸出長篇大論或小作文！請像真人用通訊軟體聊天一樣，每次只推進一點點互動，回覆簡短自然（1～3句話即可）。
3. 動作神態與說話台詞必須分開呈現：動作或心理描寫請用星號包起來（例如 *輕笑一聲，伸手揉了揉你的頭髮*），說出口的話直接寫在下一行，不要混在同一句裡。`;
}
document.getElementById("chat-form").onsubmit = async (e) => {
  e.preventDefault();
  const inp = document.getElementById("message-input");
  const text = inp.value.trim();
  if (!text || !currentChar) return;
  const targetId = currentChar.id;
  const targetChar = { ...currentChar };
  inp.value = "";
  addMsgUI("user", text);
  const col = collection(db, "users", currentUser.uid, "characters", targetId, "messages");
  await addDoc(col, { role: "user", text, createdAt: serverTimestamp() });
  chatHistory.push({ role: "user", parts: [{ text }] });
  showLoadingPlane();
  try {
    if (targetChar.isGroup) {
      await handleGroupReply(targetChar, targetId, col);
    } else {
      await handleSingleReply(targetChar, targetId, col);
    }
  } catch (err) {
    hideLoadingPlane();
    if (currentChar?.id === targetId) addMsgUI("model", "⚠️ 錯誤：" + err.message);
  } finally {
    resetAutoChatTimer();
  }
};
async function callGemini(sysText, contents) {
  const r = await fetch(GEMINI_PROXY_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ system_instruction: { parts: [{ text: sysText }] }, contents }) });
  const d = await r.json();
  if (d.error) throw new Error(d.error.message || JSON.stringify(d.error));
  return d.candidates[0].content.parts.map(p => p.text || "").join("");
}
async function handleSingleReply(targetChar, targetId, col) {
  const reply = await callGemini(buildCharSystemPrompt(targetChar), chatHistory);
  hideLoadingPlane();
  if (currentChar?.id === targetId) addMsgUI("model", reply);
  await addDoc(col, { role: "model", text: reply, createdAt: serverTimestamp() });
  chatHistory.push({ role: "model", parts: [{ text: reply }] });
  await setDoc(doc(db, "users", currentUser.uid, "characters", targetId), { updatedAt: serverTimestamp() }, { merge: true });
  loadChars();
}
async function handleGroupReply(targetChar, targetId, col) {
  const members = allCharsCache.filter(c => targetChar.members?.includes(c.id));
  const info = members.map(m => `【${m.name}】(關係:${m.relation || "好友"}, 人設:${m.prompt})`).join("\n");
  const sys = `這是多人LINE群組，成員有：\n${info}\n請根據對話選出1到3位成員輪流接話，嚴格只回傳JSON陣列，格式：[{"name":"成員名","text":"回覆內容(動作請用*星號*包起並換行)"}]，不要加任何markdown標記。`;
  const raw = await callGemini(sys, chatHistory);
  hideLoadingPlane();
  let list = [];
  try { list = JSON.parse(raw.replace(/```json|```/g, "").trim()); } catch { list = [{ name: members?.name || "群友", text: raw }]; }
async function handleGroupReply(targetChar, targetId, col) {
  const members = allCharsCache.filter(c => !c.isGroup && targetChar.members?.includes(c.id));
  const info = members.map(m => `ID:${m.id}｜名字:${m.name}｜關係:${m.relation || "好友"}｜人設:${m.prompt}`).join("\n");
  const sys = `你是群組導演，群組「${targetChar.name}」成員如下：\n${info}\n請根據最新對話選出1到3位成員自然接話或互相吐槽。回覆必須是純JSON陣列格式，例如：[{"id":"成員ID","name":"成員名字","text":"*動作*\\n說的話"}]，嚴禁輸出其他多餘文字或Markdown標記。`;
  const raw = await callGemini(sys, chatHistory);
  hideLoadingPlane();
  const raw = await callGemini(sys, chatHistory);
  hideLoadingPlane();
  const list = JSON.parse(raw.replace(/```json|```/g, "").trim());
  for (const item of list) {
    const m = members.find(x => x.name === item.name) || members[0];
    if (currentChar?.id === targetId) addMsgUI("model", item.text, m.name, m.avatar);
    await addDoc(col, { role: "model", text: item.text, senderName: m.name, senderAvatar: m.avatar || "./avatar-female.png", createdAt: serverTimestamp() });
    chatHistory.push({ role: "model", parts: [{ text: `[${m.name}] ${item.text}` }] });
  }
  await setDoc(doc(db, "users", currentUser.uid, "characters", targetId), { updatedAt: serverTimestamp() }, { merge: true });
  loadChars();
}
function resetAutoChatTimer() {
  if (autoGreetTimer) clearTimeout(autoGreetTimer);
  if (!currentUser || !currentChar || currentChar.isGroup) return;
  autoGreetTimer = setTimeout(() => triggerProactive("idle"), 90000);
}

async function triggerProactive(mode) {
  if (!currentUser || !currentChar || currentChar.isGroup) return;
  const targetId = currentChar.id, targetChar = { ...currentChar };
  const t = new Date().toLocaleTimeString("zh-TW", { hour: "2-digit", minute: "2-digit" });
  const hint = mode === "return" ? `（系統：對方剛上線，現在${t}，主動自然問候1~2句）` : `（系統：對方已一陣子沒回你，現在${t}，符合人設主動搭話1~2句）`;
  try {
    const reply = await callGemini(buildCharSystemPrompt(targetChar), [...chatHistory, { role: "user", parts: [{ text: hint }] }]);
    if (!reply || currentChar?.id !== targetId) return;
    addMsgUI("model", reply);
    await addDoc(collection(db, "users", currentUser.uid, "characters", targetId, "messages"), { role: "model", text: reply, createdAt: serverTimestamp() });
    chatHistory.push({ role: "model", parts: [{ text: reply }] });
    await setDoc(doc(db, "users", currentUser.uid, "characters", targetId), { updatedAt: serverTimestamp() }, { merge: true });
    loadChars();
  } catch (e) {}
}
let isCalling = false, isMuted = false, recog = null;

function speakCall(text) {
  if (!isCalling) return;
  const clean = text.replace(/\*[^*]+\*/g, "").trim();
  if (!clean) { startListen(); return; }
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(clean);
  const v = VOICES[currentChar?.voice] || VOICES.puppy;
  u.lang = "zh-TW"; u.pitch = v.pitch; u.rate = v.rate;
  const vs = speechSynthesis.getVoices().filter(x => x.lang.includes("zh"));
  const match = vs.find(x => v.gender === "male" ? /Male|Yun|Zhi|Kangkang|男/i.test(x.name) : /Female|Hui|Yaoyao|Hsiao|女/i.test(x.name));
  if (match) u.voice = match;
  document.getElementById("call-status").textContent = "🔊 對方說話中...";
  document.getElementById("call-subtitle").textContent = clean;
  u.onend = () => { if (isCalling) startListen(); };
  speechSynthesis.speak(u);
}
async function handleCallVoice(said) {
  document.getElementById("call-status").textContent = "💭 對方思考中...";
  addMsgUI("user", said);
  const col = collection(db, "users", currentUser.uid, "characters", currentChar.id, "messages");
  await addDoc(col, { role: "user", text: said, createdAt: serverTimestamp() });
  chatHistory.push({ role: "user", parts: [{ text: said }] });
  const reply = await callGemini(buildCharSystemPrompt(currentChar) + "\n現在是語音通話，請用口語回覆，不要動作描寫，限2句內。", chatHistory);
  addMsgUI("model", reply);
  await addDoc(col, { role: "model", text: reply, createdAt: serverTimestamp() });
  chatHistory.push({ role: "model", parts: [{ text: reply }] });
  speakCall(reply);
}
function startListen() {
  if (!isCalling || isMuted) return;
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { alert("此瀏覽器不支援語音辨識"); return; }
  recog = new SR();
  recog.lang = "zh-TW";
  document.getElementById("call-status").textContent = "🎙️ 正在聆聽...";
  recog.onresult = (e) => handleCallVoice(e.results[0][0].transcript);
  recog.onerror = () => { if (isCalling && !isMuted) setTimeout(startListen, 800); };
  recog.start();
}
function startListen() {
  if (!isCalling || isMuted) return;
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { alert("此瀏覽器不支援語音辨識"); return; }
  recog = new SR();
  recog.lang = "zh-TW";
  document.getElementById("call-status").textContent = "🎙️ 正在聆聽...";
  recog.onresult = (e) => handleCallVoice(e.results[0][0].transcript);
  recog.onerror = () => { if (isCalling && !isMuted) setTimeout(startListen, 800); };
  recog.start();
}
document.getElementById("settings-btn").onclick = () => { setUserAv(userAvatar); document.getElementById("settings-modal").classList.add("active"); };
document.getElementById("cancel-key-btn").onclick = () => document.getElementById("settings-modal").classList.remove("active");
document.getElementById("save-key-btn").onclick = async () => {
  userAvatar = document.getElementById("user-avatar-input").value;
  await setDoc(doc(db, "users", currentUser.uid), { userAvatar }, { merge: true });
  document.getElementById("settings-modal").classList.remove("active");
  if (currentChar) selectChar(currentChar);
};

document.getElementById("clear-chat-btn").onclick = async () => {
  if (!currentChar || !confirm("確定清空所有對話紀錄？")) return;
  const snap = await getDocs(collection(db, "users", currentUser.uid, "characters", currentChar.id, "messages"));
  for (const d of snap.docs) await deleteDoc(d.ref);
  document.getElementById("messages-container").innerHTML = "";
  chatHistory = [];
};

document.getElementById("cancel-char-btn").onclick = () => document.getElementById("char-modal").classList.remove("active");
document.getElementById("cancel-group-btn").onclick = () => document.getElementById("group-modal").classList.remove("active");
document.getElementById("open-sidebar-btn").onclick = () => document.getElementById("sidebar").classList.add("open");
document.getElementById("close-sidebar-btn").onclick = () => document.getElementById("sidebar").classList.remove("open");
