const P = "https://";
const FB = P + "www.gstatic" + ".com/firebasejs/10.8.0/";
const { initializeApp } = await import(FB + "firebase-app.js");
const { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, onAuthStateChanged } = await import(FB + "firebase-auth.js");
const { getFirestore, doc, setDoc, getDoc, collection, addDoc, getDocs, deleteDoc, serverTimestamp } = await import(FB + "firebase-firestore.js");

const app = initializeApp({
  apiKey: "AIzaSyDV4F2CV4Zf-2BnlI4UJ1yFAaxI4kynWzA",
  authDomain: "my-roleplay-chat.firebaseapp" + ".com",
  projectId: "my-roleplay-chat",
  storageBucket: "my-roleplay-chat.firebasestorage" + ".app",
  messagingSenderId: "389498044106",
  appId: "1:389498044106:web:6ac2664c2b3dd24e8a7e33"
});
const PROXY = P + "gemini-proxy.gdgame202501.workers" + ".dev/";
const auth = getAuth(app), db = getFirestore(app);

const VOICES = {
  auto: { label: "自動還原原作聲線", pitch: 1.0, rate: 1.0, gender: "auto", style: "完全還原該明星、影視或小說人物原本真實的聲線質感、口癖與說話語調" },
  puppy: { label: "黏人小奶狗", pitch: 1.25, rate: 1.08, gender: "male", style: "撒嬌黏人、語氣軟萌熱情" },
  wolf: { label: "年下狼犬系", pitch: 1.05, rate: 1.05, gender: "male", style: "直球熱烈、忠誠護短、帶點占有欲" },
  ceo: { label: "低沉霸道總裁", pitch: 0.78, rate: 0.92, gender: "male", style: "冷靜強勢、惜字如金、充滿掌控欲" },
  cold: { label: "清冷禁慾男神", pitch: 0.9, rate: 0.88, gender: "male", style: "克制疏離、溫潤清冷、暗藏深情" },
  gentle: { label: "溫柔暖男學長", pitch: 0.98, rate: 0.96, gender: "male", style: "溫潤包容、細心體貼、治癒親切" },
  tsundere: { label: "傲嬌大小姐", pitch: 1.28, rate: 1.08, gender: "female", style: "嘴硬心軟、傲嬌可愛、愛面子" },
  sister: { label: "知性溫柔御姐", pitch: 0.95, rate: 0.94, gender: "female", style: "成熟從容、優雅撩人、帶點寵溺" },
  sweet: { label: "元氣活潑甜妹", pitch: 1.32, rate: 1.1, gender: "female", style: "甜美活潑、元氣滿滿、愛撒嬌" }
};

let currentUser = null, currentChar = null, editingCharId = null, userAvatar = "./avatar-female.png";
let chatHistory = [], allCharsCache = [], autoGreetTimer = null;

function compressImg(file) {
  return new Promise((res) => {
    const r = new FileReader();
    r.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement("canvas"); c.width = 160; c.height = 160;
        c.getContext("2d").drawImage(img, 0, 0, 160, 160); res(c.toDataURL("image/jpeg", 0.75));
      };
      img.src = e.target.result;
    };
    r.readAsDataURL(file);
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
function setCharAv(s) { document.getElementById("char-avatar-preview").src = s; document.getElementById("char-avatar-input").value = s; }
function setUserAv(s) { document.getElementById("user-avatar-preview").src = s; document.getElementById("user-avatar-input").value = s; }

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
  const list = document.getElementById("char-list"); list.innerHTML = "";
  const snap = await getDocs(collection(db, "users", currentUser.uid, "characters"));
  allCharsCache = [];
  snap.forEach((d) => allCharsCache.push({ id: d.id, ...d.data() }));
  allCharsCache.sort((a, b) => (b.updatedAt?.toMillis?.() || b.createdAt?.toMillis?.() || 0) - (a.updatedAt?.toMillis?.() || a.createdAt?.toMillis?.() || 0));
  allCharsCache.forEach((c) => {
    const div = document.createElement("div");
    div.className = "char-item" + (currentChar?.id === c.id ? " active" : "");
    div.innerHTML = `<img src="${c.isGroup ? "./logo.png" : (c.avatar || "./avatar-female.png")}" class="char-item-avatar"><span class="char-item-title">${(c.isGroup ? "👥 " : "") + c.name}</span>`;
    div.onclick = () => selectChar(c);
    list.appendChild(div);
  });
}

document.getElementById("new-char-btn").onclick = () => {
  editingCharId = null; document.getElementById("char-modal-title").textContent = "建立新角色";
  setCharAv("./avatar-female.png"); document.getElementById("char-name-input").value = "";
  document.getElementById("char-relation-select").value = "至交好友"; document.getElementById("char-relation-custom").style.display = "none";
  document.getElementById("char-voice-input").value = "auto"; document.getElementById("char-prompt-input").value = "";
  document.getElementById("char-greeting-input").value = ""; document.getElementById("char-modal").classList.add("active");
};

document.getElementById("edit-char-btn").onclick = () => {
  if (!currentChar || currentChar.isGroup) return;
  editingCharId = currentChar.id; document.getElementById("char-modal-title").textContent = "修改角色設定";
  setCharAv(currentChar.avatar || "./avatar-female.png"); document.getElementById("char-name-input").value = currentChar.name;
  const sel = document.getElementById("char-relation-select");
  const isPreset = [...sel.options].some(o => o.value === currentChar.relation && o.value !== "custom");
  sel.value = isPreset ? currentChar.relation : "custom";
  document.getElementById("char-relation-custom").style.display = isPreset ? "none" : "block";
  document.getElementById("char-relation-custom").value = isPreset ? "" : (currentChar.relation || "");
  document.getElementById("char-voice-input").value = currentChar.voice || "auto";
  document.getElementById("char-prompt-input").value = currentChar.prompt || "";
  document.getElementById("char-greeting-input").value = currentChar.greeting || "";
  document.getElementById("char-modal").classList.add("active");
};

document.getElementById("save-char-btn").onclick = async () => {
  const name = document.getElementById("char-name-input").value.trim(), prompt = document.getElementById("char-prompt-input").value.trim();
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
  document.getElementById("char-modal").classList.remove("active"); loadChars();
};
document.getElementById("new-group-btn").onclick = () => {
  const singles = allCharsCache.filter(c => !c.isGroup);
  if (singles.length < 2) return alert("請先建立至少 2 位單獨角色，才能建立群組！");
  const box = document.getElementById("group-members-list"); box.innerHTML = "";
  singles.forEach((c) => {
    const label = document.createElement("label");
    label.style.cssText = "display:flex;align-items:center;gap:8px;padding:6px 0;cursor:pointer;";
    label.innerHTML = `<input type="checkbox" value="${c.id}"> <span>${c.name}（${c.relation || "好友"}）</span>`;
    box.appendChild(label);
  });
  document.getElementById("group-name-input").value = ""; document.getElementById("group-modal").classList.add("active");
};

document.getElementById("save-group-btn").onclick = async () => {
  const name = document.getElementById("group-name-input").value.trim();
  const checked = [...document.querySelectorAll("#group-members-list input:checked")].map(i => i.value);
  if (!name || checked.length < 2) return alert("請填寫群組名稱並勾選至少 2 位成員！");
  await addDoc(collection(db, "users", currentUser.uid, "characters"), { name, isGroup: true, members: checked, avatar: "./logo.png", createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  document.getElementById("group-modal").classList.remove("active"); loadChars();
};

async function selectChar(c) {
  currentChar = c; const targetId = c.id;
  document.getElementById("sidebar").classList.remove("open");
  const hAv = document.getElementById("header-avatar");
  hAv.src = c.isGroup ? "./logo.png" : (c.avatar || "./avatar-female.png"); hAv.style.display = "block";
  document.getElementById("current-char-name").textContent = (c.isGroup ? "👥 " : "") + c.name;
  document.getElementById("current-char-desc").textContent = c.isGroup ? `群組成員 ${c.members?.length || 0} 人` : `${c.relation || "好友"}｜${VOICES[c.voice]?.label || ""}`;
  document.getElementById("call-btn").style.display = c.isGroup ? "none" : "block";
  document.getElementById("edit-char-btn").style.display = c.isGroup ? "none" : "block";
  document.getElementById("clear-chat-btn").style.display = "block";
  document.getElementById("chat-form").style.display = "flex";
  loadChars();
  const box = document.getElementById("messages-container"); box.innerHTML = ""; chatHistory = [];
  const snap = await getDocs(collection(db, "users", currentUser.uid, "characters", targetId, "messages"));
  if (currentChar?.id !== targetId) return;
  const msgs = []; snap.forEach((d) => msgs.push(d.data()));
  msgs.sort((a, b) => (a.createdAt?.toMillis?.() || 0) - (b.createdAt?.toMillis?.() || 0));
  msgs.forEach((m) => {
    chatHistory.push({ role: m.role, parts: [{ text: m.senderName ? `[${m.senderName}] ${m.text}` : m.text }] });
    addMsgUI(m.role, m.text, m.senderName, m.senderAvatar);
  });
  resetAutoChatTimer();
  const lastTime = c.updatedAt?.toMillis?.() || 0;
  if (!c.isGroup && lastTime > 0 && Date.now() - lastTime > 30 * 60 * 1000) triggerProactive("return");
}
function addMsgUI(role, text, senderName = "", senderAvatar = "") {
  const box = document.getElementById("messages-container"), row = document.createElement("div");
  row.className = "msg-row " + role;
  const av = document.createElement("img"); av.className = "msg-avatar";
  av.src = role === "user" ? userAvatar : (senderAvatar || currentChar?.avatar || "./avatar-female.png");
  const stack = document.createElement("div"); stack.className = "msg-stack";
  if (role === "model" && senderName) {
    const nm = document.createElement("span"); nm.className = "msg-sender-name"; nm.textContent = senderName; stack.appendChild(nm);
  }
  const parts = role === "user" ? [text] : text.split(/\n+|(?=\*[^*]+\*)|(?<=\*[^*]+\*)/).map(s => s.trim()).filter(Boolean);
  (parts.length ? parts : [text]).forEach((seg) => {
    const b = document.createElement("div"), isAct = role === "model" && /^\*[^*]+\*$/.test(seg);
    b.className = isAct ? "msg-action" : ("msg " + role); b.textContent = isAct ? seg.replace(/^\*|\*$/g, "") : seg;
    stack.appendChild(b);
  });
  row.appendChild(av); row.appendChild(stack); box.appendChild(row); box.scrollTop = box.scrollHeight;
}

function showLoadingPlane() {
  const box = document.getElementById("messages-container"), div = document.createElement("div");
  div.id = "loading-plane-indicator"; div.className = "loading-plane-row";
  div.innerHTML = `<img src="./loading-plane.png" class="loading-plane-img" alt="載入中"><span>正在傳送訊息...</span>`;
  box.appendChild(div); box.scrollTop = box.scrollHeight;
}
function hideLoadingPlane() { const el = document.getElementById("loading-plane-indicator"); if (el) el.remove(); }

function buildCharSystemPrompt(c) {
  const v = VOICES[c.voice] || VOICES.auto;
  const voiceRule = (!c.voice || c.voice === "auto")
    ? "完全依照該現實明星、電視劇、動漫或小說人物在原作中的真實聲線、說話節奏、語氣詞與習慣口癖來表現，無需套用其他模板"
    : `聲線氣質設定為「${v.label}（${v.style}）」`;
  return `你正在進行深度角色扮演：名字「${c.name}」、與對方關係「${c.relation || "至交好友"}」、背景與設定「${c.prompt}」。規範：1.${voiceRule}，高度還原人物靈魂絕不OOC；2.禁止小作文，像真人用通訊軟體聊天每次僅1~3句；3.動作神態用*星號*包起，說話台詞寫在下一行分開呈現。`;
}


async function callGemini(sysText, contents) {
  for (let i = 0; i < 3; i++) {
    const r = await fetch(PROXY, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ system_instruction: { parts: [{ text: sysText }] }, contents }) });
    const d = await r.json();
    if (!d.error) return d.candidates[0].content.parts.map(p => p.text || "").join("");
    if (i < 2 && /high demand|overloaded|503|429/i.test(d.error.message || "")) await new Promise(res => setTimeout(res, 1200));
    else throw new Error(d.error.message || JSON.stringify(d.error));
  }
}
  const r = await fetch(PROXY, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ system_instruction: { parts: [{ text: sysText }] }, contents }) });
  const d = await r.json();
  if (d.error) throw new Error(d.error.message || JSON.stringify(d.error));
  return d.candidates[0].content.parts.map(p => p.text || "").join("");
}

document.getElementById("chat-form").onsubmit = async (e) => {
  e.preventDefault();
  const inp = document.getElementById("message-input"), text = inp.value.trim();
  if (!text || !currentChar) return;
  const targetId = currentChar.id, targetChar = { ...currentChar };
  inp.value = ""; addMsgUI("user", text);
  const col = collection(db, "users", currentUser.uid, "characters", targetId, "messages");
  await addDoc(col, { role: "user", text, createdAt: serverTimestamp() });
  chatHistory.push({ role: "user", parts: [{ text }] }); showLoadingPlane();
  try {
    if (targetChar.isGroup) {
      const members = allCharsCache.filter(c => !c.isGroup && targetChar.members?.includes(c.id));
      const info = members.map(m => `- ${m.name}（${m.relation || "好友"}）：${m.prompt}`).join("\n");
      const raw = await callGemini(`多人LINE群組「${targetChar.name}」。成員：\n${info}\n安排1~3位成員簡短接話（每人1~2句）。嚴格只回傳JSON陣列：[{"name":"成員名字","text":"發言內容"}]`, chatHistory);
      hideLoadingPlane();
      const list = JSON.parse(raw.replace(/```json|```/g, "").trim());
      for (const item of list) {
        const m = members.find(x => x.name === item.name) || members[0];
        if (currentChar?.id === targetId) addMsgUI("model", item.text, m.name, m.avatar);
        await addDoc(col, { role: "model", text: item.text, senderName: m.name, senderAvatar: m.avatar || "./avatar-female.png", createdAt: serverTimestamp() });
        chatHistory.push({ role: "model", parts: [{ text: `[${m.name}] ${item.text}` }] });
      }
    } else {
      const reply = await callGemini(buildCharSystemPrompt(targetChar), chatHistory);
      hideLoadingPlane();
      if (currentChar?.id === targetId) addMsgUI("model", reply);
      await addDoc(col, { role: "model", text: reply, createdAt: serverTimestamp() });
      chatHistory.push({ role: "model", parts: [{ text: reply }] });
    }
    await setDoc(doc(db, "users", currentUser.uid, "characters", targetId), { updatedAt: serverTimestamp() }, { merge: true });
    loadChars();
  } catch (err) {
    hideLoadingPlane();
    if (currentChar?.id === targetId) addMsgUI("model", "⚠️ 錯誤：" + err.message);
  } finally { resetAutoChatTimer(); }
};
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
const callPlayer = new Audio();
const SILENT_WAV = "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";
const callPlayer = new Audio();
const SILENT_WAV = "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";

function speakCall(text) {
  if (!isCalling) return;
  const clean = text.replace(/\*[^*]+\*/g, "").trim();
  if (!clean) { startListen(); return; }
  document.getElementById("call-status").textContent = "🔊 對方說話中...";
  document.getElementById("call-subtitle").textContent = clean;
  let done = false;
  const finish = () => { if (!done) { done = true; if (isCalling) startListen(); } };

  const playNative = () => {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(clean);
    u.lang = "zh-TW";
    u.volume = 1.0;
    u.rate = 0.98;
    const vs = window.speechSynthesis.getVoices().filter(x => /zh|cmn|yue/i.test(x.lang));
    if (vs.length) u.voice = vs[0];
    u.onend = finish;
    u.onerror = finish;
    window.speechSynthesis.speak(u);
  };

  callPlayer.src = "https://google.com" + encodeURIComponent(clean.slice(0, 150));
  callPlayer.onended = finish;
  callPlayer.onerror = playNative;
  callPlayer.play().catch(playNative);
  setTimeout(finish, Math.max(4000, clean.length * 420));
}
 {
  if (!isCalling) return;
  const clean = text.replace(/\*[^*]+\*/g, "").trim();
  if (!clean) { startListen(); return; }
  document.getElementById("call-status").textContent = "🔊 對方說話中...";
  document.getElementById("call-subtitle").textContent = clean;
  let done = false;
  const finish = () => { if (!done) { done = true; if (isCalling) startListen(); } };

  const ttsUrl = "https://youdao.com" + encodeURIComponent(clean.slice(0, 150)) + "&le=zh";
  callPlayer.src = ttsUrl;
  callPlayer.onended = finish;
  callPlayer.onerror = () => {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(clean);
    u.lang = "zh-TW"; u.volume = 1.0; u.onend = finish; u.onerror = finish;
    window.speechSynthesis.speak(u);
  };
  callPlayer.play().catch(callPlayer.onerror);
  setTimeout(finish, Math.max(4000, clean.length * 420));
}

function startListen() {
  if (!isCalling || isMuted) return;
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return alert("此瀏覽器不支援語音辨識，請使用 Chrome 或 Safari");
  let fullSaid = "", pauseTimer = null, submitted = false;
  recog = new SR();
  recog.lang = "zh-TW";
  recog.continuous = true;
  recog.interimResults = true;
  document.getElementById("call-status").textContent = "🎙️ 正在聆聽...（停頓約3秒自動送出）";

  const sendVoiceTurn = async () => {
    const said = fullSaid.trim();
    if (!said || submitted || !isCalling) return;
    submitted = true;
    try { recog.stop(); } catch (e) {}
    document.getElementById("call-status").textContent = "💭 對方思考中...";
    document.getElementById("call-subtitle").textContent = "你：" + said;
    try {
      addMsgUI("user", said);
      const col = collection(db, "users", currentUser.uid, "characters", currentChar.id, "messages");
      await addDoc(col, { role: "user", text: said, createdAt: serverTimestamp() });
      chatHistory.push({ role: "user", parts: [{ text: said }] });
      const reply = await callGemini(buildCharSystemPrompt(currentChar) + "\n現在是語音通話，請用自然口語回覆，不要動作描寫，限2句內。", chatHistory);
      if (!isCalling) return;
      addMsgUI("model", reply);
      await addDoc(col, { role: "model", text: reply, createdAt: serverTimestamp() });
      chatHistory.push({ role: "model", parts: [{ text: reply }] });
      speakCall(reply);
    } catch (err) {
      document.getElementById("call-status").textContent = "⚠️ 連線失敗，請再說一次";
      document.getElementById("call-subtitle").textContent = err.message;
      setTimeout(() => { if (isCalling) startListen(); }, 2500);
    }
  };

  recog.onresult = (e) => {
    if (pauseTimer) clearTimeout(pauseTimer);
    let finalPart = "", interimPart = "";
    for (let i = 0; i < e.results.length; i++) {
      if (e.results[i].isFinal) finalPart += e.results[i].transcript;
      else interimPart += e.results[i].transcript;
    }
    fullSaid = finalPart || interimPart;
    document.getElementById("call-subtitle").textContent = "🎙️ " + (finalPart + interimPart);
    pauseTimer = setTimeout(sendVoiceTurn, 2800);
  };

  recog.onerror = () => { if (isCalling && !isMuted && !submitted) setTimeout(startListen, 800); };
  recog.onend = () => { if (isCalling && !isMuted && !submitted) { if (fullSaid.trim()) sendVoiceTurn(); else setTimeout(startListen, 400); } };
  try { recog.start(); } catch (err) {}
}


document.getElementById("call-btn").onclick = () => {
  if (!currentChar || currentChar.isGroup) return;
  isCalling = true; isMuted = false;
  callPlayer.src = SILENT_WAV;
  callPlayer.play().catch(() => {});
  window.speechSynthesis.cancel();
  const unlock = new SpeechSynthesisUtterance("喂");
  unlock.lang = "zh-TW";
  unlock.volume = 0.01;
  window.speechSynthesis.speak(unlock);
  document.getElementById("call-avatar").src = currentChar.avatar || "./avatar-female.png";
  document.getElementById("call-char-name").textContent = currentChar.name;
  document.getElementById("call-subtitle").textContent = "";
  document.getElementById("call-overlay").style.display = "flex";
  startListen();
};
 
document.getElementById("call-mute-btn").onclick = () => {
  isMuted = !isMuted;
  document.getElementById("call-mute-btn").textContent = isMuted ? "🔇 已靜音" : "🎙️ 麥克風開啟";
  if (isMuted && recog) recog.stop(); else startListen();
};
document.getElementById("call-hangup-btn").onclick = () => {
  isCalling = false; isMuted = false;
  callPlayer.pause(); window.speechSynthesis.cancel();
  if (recog) { try { recog.abort(); } catch (e) {} }
  document.getElementById("call-overlay").style.display = "none";
};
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
  document.getElementById("messages-container").innerHTML = ""; chatHistory = [];
};
document.getElementById("cancel-char-btn").onclick = () => document.getElementById("char-modal").classList.remove("active");
document.getElementById("cancel-group-btn").onclick = () => document.getElementById("group-modal").classList.remove("active");
document.getElementById("open-sidebar-btn").onclick = () => document.getElementById("sidebar").classList.add("open");
document.getElementById("close-sidebar-btn").onclick = () => document.getElementById("sidebar").classList.remove("open");
