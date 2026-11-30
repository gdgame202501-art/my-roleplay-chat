import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  getDocs,
  addDoc,
  setDoc,
  deleteDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// ==========================================
// 1. 基本設定與常數
// ==========================================
const firebaseConfig = window.FIREBASE_CONFIG || {
  apiKey: "",
  authDomain: "",
  projectId: "my-roleplay-chat",
  storageBucket: "",
  messagingSenderId: "",
  appId: ""
};

const PROXY = window.GEMINI_PROXY_URL || "https://gemini-proxy.your-subdomain.workers.dev/";
const MAX_CONTEXT_MESSAGES = 24;

const VOICES = {
  auto: { label: "自動搭配", gender: "auto", pitch: 1.0, rate: 1.0, style: "自然親切、語氣隨情境變化" },
  male_warm: { label: "溫柔男聲", gender: "male", pitch: 0.92, rate: 0.98, style: "溫柔沉穩、帶點關心的男聲" },
  male_deep: { label: "低沉男聲", gender: "male", pitch: 0.82, rate: 0.94, style: "低沉磁性、冷靜克制的男聲" },
  female_sweet: { label: "甜美女聲", gender: "female", pitch: 1.15, rate: 1.04, style: "活潑甜美、語尾略帶俏皮的女聲" },
  female_gentle: { label: "知性女聲", gender: "female", pitch: 1.04, rate: 0.98, style: "柔和知性、清晰溫潤的女聲" }
};

const USER_SEND_MODES = [
  { key: "speech", label: "💬 說話" },
  { key: "action", label: "🎭 動作" },
  { key: "thought", label: "💭 心聲" }
];

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const provider = new GoogleAuthProvider();

let currentUser = null;
let currentChar = null;
let editingCharId = null;
let editingGroupId = null;
let allCharsCache = [];
let catalogVoices = [];
let chatHistory = [];
let userSendModeIndex = 0;
let autoChatTimer = null;
let activeReadBtn = null;
let isCallActive = false;
let callRecognition = null;
let callTranscriptText = "";
let callSilenceTimer = null;
let mediaRecorder = null;
let recordedChunks = [];
let recordedSampleBlob = null;

// ==========================================
// 2. 輔助工具與防呆提示
// ==========================================
function notifyStatus(msg, isError = false) {
  let toast = document.getElementById("app-status-toast");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "app-status-toast";
    toast.style.cssText = [
      "position:fixed",
      "bottom:84px",
      "left:50%",
      "transform:translateX(-50%)",
      "z-index:9999",
      "padding:8px 14px",
      "border-radius:10px",
      "font-size:13px",
      "max-width:88vw",
      "text-align:center",
      "box-shadow:0 6px 20px rgba(0,0,0,0.22)",
      "transition:opacity 0.25s ease",
      "pointer-events:none",
      "opacity:0"
    ].join(";");
    document.body.appendChild(toast);
  }
  toast.textContent = msg;
  toast.style.background = isError ? "#8e2430" : "#2c3e50";
  toast.style.color = "#ffffff";
  toast.style.opacity = "1";

  clearTimeout(toast._hideTimer);
  toast._hideTimer = setTimeout(() => {
    toast.style.opacity = "0";
  }, isError ? 4200 : 2400);
}

async function safeAddDoc(colRef, payload, failLabel = "雲端訊息儲存失敗") {
  try {
    return await addDoc(colRef, payload);
  } catch (err) {
    console.error(failLabel, err);
    notifyStatus(`⚠️ ${failLabel}：${err.message || "請檢查網路或權限"}`, true);
    return null;
  }
}

async function safeSetDoc(docRef, payload, failLabel = "雲端設定儲存失敗") {
  try {
    await setDoc(docRef, payload, { merge: true });
    return true;
  } catch (err) {
    console.error(failLabel, err);
    notifyStatus(`⚠️ ${failLabel}：${err.message || "請檢查網路或權限"}`, true);
    return false;
  }
}

function showLoadingPlane() {
  const el = document.getElementById("loading-indicator");
  if (el) el.style.display = "flex";
}

function hideLoadingPlane() {
  const el = document.getElementById("loading-indicator");
  if (el) el.style.display = "none";
}

function cleanTextForSpeech(raw = "") {
  return String(raw)
    .replace(/```[\s\S]*?```/g, "")
    .replace(/\*[^*]+\*/g, "")
    .replace(/（[^）]*）/g, "")
    .replace(/\([^)]*\)/g, "")
    .replace(/[✨💬🎭💭🔊⏹🎙️📞🔴]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

// ==========================================
// 3. 聲線目錄與自訂聲音設定
// ==========================================
async function loadVoiceCatalog() {
  try {
    const res = await fetch("./voices.json", { cache: "no-store" });
    if (!res.ok) return;
    const data = await res.json();
    if (Array.isArray(data)) {
      catalogVoices = data;
      const sel = document.getElementById("char-catalog-voice");
      if (sel) {
        const firstOpt = sel.querySelector("option[value='']") || new Option("— 不指定目錄聲線 —", "");
        sel.innerHTML = "";
        sel.appendChild(firstOpt);
        data.forEach((v) => {
          const opt = new Option(v.label || v.name || v.id, v.id);
          sel.appendChild(opt);
        });
      }
    }
  } catch (e) {
    console.warn("未載入 voices.json:", e);
  }
}

function getVoicePreset(charObj = {}) {
  const base = VOICES[charObj.voice] || VOICES.auto;
  const matchedCatalog = catalogVoices.find((v) => v.id === charObj.catalogVoiceId);
  const custom = charObj.custom_voice || {};

  return {
    gender: custom.gender || matchedCatalog?.gender || base.gender,
    lang: custom.lang || matchedCatalog?.lang || charObj.voiceLang || "zh-TW",
    pitch: Number(custom.pitch ?? matchedCatalog?.pitch ?? charObj.voicePitch ?? base.pitch),
    rate: Number(custom.rate ?? matchedCatalog?.rate ?? charObj.voiceRate ?? base.rate),
    style: custom.style || matchedCatalog?.style || base.style
  };
}

function applyCharacterAccent(charObj) {
  if (!charObj || charObj.isGroup) {
    document.documentElement.style.removeProperty("--char-accent");
    return;
  }
  if (charObj.accentColor) {
    document.documentElement.style.setProperty("--char-accent", charObj.accentColor);
  } else {
    document.documentElement.style.removeProperty("--char-accent");
  }
}

// ==========================================
// 4. 對話紀錄與上下文管理（防呆強化）
// ==========================================
function normalizeHistoryItem(role, text, opts = {}) {
  const { senderName = "", msgType = "speech", isCall = false } = opts;
  const clean = String(text || "").trim();
  if (!clean) return null;

  if (role === "user") {
    if (msgType === "thought") {
      return { role: "user", parts: [{ text: `${isCall ? "[通話中] " : ""}(使用者心想：${clean})` }] };
    }
    if (msgType === "action") {
      return { role: "user", parts: [{ text: `${isCall ? "[通話中] " : ""}(使用者動作：*${clean}*)` }] };
    }
    return { role: "user", parts: [{ text: `${isCall ? "[通話中] " : ""}${clean}` }] };
  }

  const prefix = senderName ? `[${senderName}] ` : "";
  return {
    role: "model",
    parts: [{ text: `${isCall ? "[通話中] " : ""}${prefix}${clean}` }]
  };
}

function pushChatHistory(role, text, opts = {}) {
  const item = normalizeHistoryItem(role, text, opts);
  if (!item) return;
  chatHistory.push(item);
  if (chatHistory.length > MAX_CONTEXT_MESSAGES) {
    chatHistory = chatHistory.slice(-MAX_CONTEXT_MESSAGES);
  }
}

function addMsgUI(role, text, senderName = "", senderAvatar = "", opts = {}) {
  const box = document.getElementById("messages-container");
  if (!box) return;

  const emptyEl = box.querySelector(".empty-state");
  if (emptyEl) emptyEl.remove();

  const row = document.createElement("div");
  row.className = `msg-row ${role === "user" ? "user" : "model"}`;

  if (role !== "user") {
    const av = document.createElement("img");
    av.className = "msg-avatar";
    av.src = senderAvatar || opts.charObj?.avatar || "./avatar-female.png";
    av.onerror = () => { av.src = "./avatar-female.png"; };
    row.appendChild(av);
  }

  const col = document.createElement("div");
  col.className = "msg-col";

  if (role !== "user" && senderName) {
    const nameTag = document.createElement("div");
    nameTag.className = "msg-sender-name";
    nameTag.textContent = senderName;
    col.appendChild(nameTag);
  }

  const bubble = document.createElement("div");
  bubble.className = "msg-bubble";
  if (opts.msgType === "action") bubble.classList.add("msg-action");
  if (opts.msgType === "thought") bubble.classList.add("msg-thought");
  if (opts.isCall) bubble.classList.add("msg-call");
  bubble.textContent = text || "";
  col.appendChild(bubble);

  if (role !== "user" && text) {
    const readBtn = document.createElement("button");
    readBtn.type = "button";
    readBtn.className = "read-aloud-btn";
    readBtn.dataset.speaking = "0";
    readBtn.textContent = "🔊 朗讀";
    readBtn.onclick = () => toggleChatReadAloud(text, opts.charObj || currentChar, readBtn);
    col.appendChild(readBtn);
  }

  row.appendChild(col);
  box.appendChild(row);
  box.scrollTop = box.scrollHeight;
}

function stopChatReadAloud() {
  if ("speechSynthesis" in window) {
    try { window.speechSynthesis.cancel(); } catch (e) {}
  }
  if (activeReadBtn) {
    activeReadBtn.textContent = "🔊 朗讀";
    activeReadBtn.dataset.speaking = "0";
    activeReadBtn = null;
  }
}

function toggleChatReadAloud(rawText, charObj, btnEl) {
  if (!("speechSynthesis" in window)) return;
  const isSpeaking = btnEl?.dataset?.speaking === "1";
  stopChatReadAloud();
  if (isSpeaking) return;

  const clean = cleanTextForSpeech(rawText);
  if (!clean) return;

  const preset = getVoicePreset(charObj || currentChar || {});
  const utter = new SpeechSynthesisUtterance(clean);
  utter.lang = preset.lang || "zh-TW";
  utter.pitch = preset.pitch || 1.0;
  utter.rate = preset.rate || 1.0;

  const voices = window.speechSynthesis.getVoices();
  const matchedVoice = voices.find((v) => v.lang && v.lang.toLowerCase().includes("zh"));
  if (matchedVoice) utter.voice = matchedVoice;

  activeReadBtn = btnEl;
  btnEl.dataset.speaking = "1";
  btnEl.textContent = "⏹ 停止";

  utter.onend = () => {
    if (activeReadBtn === btnEl) {
      btnEl.textContent = "🔊 朗讀";
      btnEl.dataset.speaking = "0";
      activeReadBtn = null;
    }
  };
  utter.onerror = () => {
    if (activeReadBtn === btnEl) {
      btnEl.textContent = "🔊 朗讀";
      btnEl.dataset.speaking = "0";
      activeReadBtn = null;
    }
  };

  window.speechSynthesis.speak(utter);
}

// ==========================================
// 5. Gemini 呼叫與群聊多角色解析
// ==========================================
function buildCharSystemPrompt(charObj, isCall = false) {
  const preset = getVoicePreset(charObj);
  const directorNote = charObj.voiceDirector ? `口吻細節：${charObj.voiceDirector}。` : "";
  const callNote = isCall ? "目前處於即時語音通話模式，請用自然、口語、精簡的句子回答，避免生硬書面語或表情符號。" : "";

  return `你正在進行角色扮演聊天。
你的名字：${charObj.name}
你與使用者的關係：${charObj.relation || "好友"}
你的性格與背景設定：${charObj.prompt || "自然、真實、有溫度地與使用者互動"}
你的說話風格與語調：${preset.style}。${directorNote}
${callNote}
請始終維持角色身分與語氣，不要跳出角色。`;
}

function buildGroupSystemPrompt(groupChar, members) {
  const memberProfiles = members.map((m, idx) => {
    const preset = getVoicePreset(m);
    const styleDesc = m.voiceDirector ? `${preset.style}；${m.voiceDirector}` : preset.style;
    return `${idx + 1}. 名字：「${m.name}」｜與使用者關係：「${m.relation || "好友"}」｜語氣風格：「${styleDesc}」｜人設背景：「${m.prompt || "個性鮮明"}」`;
  }).join("\n");

  const worldSetting = groupChar.groupPrompt
    ? `\n群組共同背景與互動設定：${groupChar.groupPrompt}\n`
    : "";

  return `你正在主持一個多人角色扮演群組聊天室，群組名稱為「${groupChar.name}」。${worldSetting}
群組成員設定如下（僅限以下成員可發言）：
${memberProfiles}

群聊規則：
1. 根據使用者最新發言與上下文，自然挑選 1～3 位最適合接話的群組成員輪流發言（每人 1～2 句，簡短自然）。
2. 每位成員必須嚴格符合自己的名字、關係與人設語氣，不可混淆身分或替其他成員代答。
3. 嚴格只回傳合法的 JSON 陣列，不要在前後加說明文字或 Markdown 標記。格式如下：
[{"name":"成員名字","text":"該成員說的話"}]`;
}

function parseGroupReplies(rawText, members) {
  const fallbackName = members[0]?.name || "成員";
  const cleaned = String(rawText || "").replace(/```json|```/gi, "").trim();
  const arrayMatch = cleaned.match(/\[[\s\S]*\]/);
  const jsonCandidate = arrayMatch ? arrayMatch[0] : cleaned;

  try {
    const parsed = JSON.parse(jsonCandidate);
    if (Array.isArray(parsed) && parsed.length > 0) {
      const valid = parsed
        .map((item) => ({
          name: String(item?.name || fallbackName).trim(),
          text: String(item?.text || "").trim()
        }))
        .filter((x) => x.text);
      if (valid.length > 0) return valid;
    }
  } catch (e) {}

  const lines = cleaned.split(/\n+/).map((l) => l.trim()).filter(Boolean);
  const result = [];
  for (const line of lines) {
    const matched = members.find((m) =>
      line.startsWith(`${m.name}：`) ||
      line.startsWith(`${m.name}:`) ||
      line.startsWith(`[${m.name}]`)
    );
    if (matched) {
      const speech = line
        .replace(new RegExp(`^(\\[${matched.name}\\]|${matched.name}[:：])\\s*`), "")
        .trim();
      if (speech) result.push({ name: matched.name, text: speech });
    } else if (result.length > 0) {
      result[result.length - 1].text += "\n" + line;
    } else if (members.length > 0) {
      result.push({ name: members[0].name, text: line });
    }
  }

  return result.length
    ? result.slice(0, 3)
    : [{ name: fallbackName, text: cleaned || "（大家一時不知道怎麼接話，看著你笑了一下）" }];
}

async function callGemini(systemInstruction, historyItems) {
  const payload = {
    system_instruction: { parts: [{ text: systemInstruction }] },
    contents: historyItems.length
      ? historyItems
      : [{ role: "user", parts: [{ text: "你好" }] }]
  };

  const res = await fetch(PROXY, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`API 請求失敗 (${res.status})：${errText.slice(0, 120)}`);
  }

  const data = await res.json();
  const replyText = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
  if (!replyText.trim()) {
    throw new Error("模型未回傳有效文字");
  }
  return replyText.trim();
}

// ==========================================
// 6. 角色與群組列表載入、防呆載入紀錄
// ==========================================
async function loadChars() {
  if (!currentUser) return;
  const list = document.getElementById("char-list");
  if (!list) return;

  try {
    const snap = await getDocs(collection(db, "users", currentUser.uid, "characters"));
    const fetched = [];
    snap.forEach((d) => fetched.push({ id: d.id, ...d.data() }));

    fetched.sort((a, b) => {
      const tb = b.updatedAt?.toMillis?.() || b.createdAt?.toMillis?.() || 0;
      const ta = a.updatedAt?.toMillis?.() || a.createdAt?.toMillis?.() || 0;
      return tb - ta;
    });

    allCharsCache = fetched;
    list.innerHTML = "";

    allCharsCache.forEach((c) => {
      const div = document.createElement("div");
      div.className = "char-item" + (currentChar?.id === c.id ? " active" : "");

      const av = document.createElement("img");
      av.src = c.isGroup ? "./logo.png" : (c.avatar || "./avatar-female.png");
      av.className = "char-item-avatar";
      av.onerror = () => { av.src = "./avatar-female.png"; };

      const title = document.createElement("span");
      title.className = "char-item-title";
      title.textContent = (c.isGroup ? "👥 " : "") + (c.name || "未命名角色");

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "delete-char-btn";
      delBtn.title = "刪除";
      delBtn.textContent = "🗑️";
      delBtn.onclick = (e) => {
        e.stopPropagation();
        deleteCharacterItem(c);
      };

      div.appendChild(av);
      div.appendChild(title);
      div.appendChild(delBtn);
      div.onclick = () => selectChar(c);
      list.appendChild(div);
    });
  } catch (err) {
    console.error("載入角色列表失敗:", err);
    notifyStatus("⚠️ 無法讀取角色列表，請檢查網路連線", true);
  }
}

async function deleteCharacterItem(c) {
  if (!currentUser || !c?.id) return;
  const label = c.isGroup ? `群組「${c.name}」` : `角色「${c.name}」及相關對話紀錄`;
  if (!confirm(`確定要刪除${label}嗎？`)) return;

  try {
    await deleteDoc(doc(db, "users", currentUser.uid, "characters", c.id));
    if (currentChar?.id === c.id) {
      currentChar = null;
      chatHistory = [];
      document.getElementById("messages-container").innerHTML = `<div class="empty-state">請從左側選擇或建立一位角色開始聊天</div>`;
      document.getElementById("current-char-name").textContent = "選擇角色開始聊天";
      document.getElementById("current-char-desc").textContent = "";
      document.getElementById("call-btn").style.display = "none";
      document.getElementById("edit-char-btn").style.display = "none";
      document.getElementById("clear-chat-btn").style.display = "none";
      document.getElementById("chat-form").style.display = "none";
    }
    await loadChars();
    notifyStatus(`已刪除「${c.name}」`);
  } catch (err) {
    console.error("刪除失敗:", err);
    notifyStatus(`⚠️ 刪除失敗：${err.message}`, true);
  }
}

async function selectChar(c) {
  if (!c || !currentUser) return;
  try { stopChatReadAloud(); } catch (e) {}

  currentChar = c;
  const targetId = c.id;

  try { applyCharacterAccent(c); } catch (e) {}
  document.getElementById("sidebar")?.classList.remove("open");

  const hAv = document.getElementById("header-avatar");
  if (hAv) {
    hAv.src = c.isGroup ? "./logo.png" : (c.avatar || "./avatar-female.png");
    hAv.onerror = () => { hAv.src = "./avatar-female.png"; };
    hAv.style.display = "block";
  }

  const nameEl = document.getElementById("current-char-name");
  const descEl = document.getElementById("current-char-desc");
  if (nameEl) nameEl.textContent = (c.isGroup ? "👥 " : "") + (c.name || "未命名");
  if (descEl) {
    descEl.textContent = c.isGroup
      ? `群組成員 ${c.members?.length || 0} 人`
      : `${c.relation || "好友"}｜${VOICES[c.voice]?.label || "自訂聲線"}`;
  }

  document.getElementById("call-btn").style.display = c.isGroup ? "none" : "block";
  document.getElementById("edit-char-btn").style.display = "block";
  document.getElementById("clear-chat-btn").style.display = "block";
  document.getElementById("chat-form").style.display = "flex";

  // 同步更新側邊欄高亮
  document.querySelectorAll("#char-list .char-item").forEach((el, idx) => {
    el.classList.toggle("active", allCharsCache[idx]?.id === targetId);
  });

  const box = document.getElementById("messages-container");
  if (!box) return;
  box.innerHTML = `<div class="empty-state">⏳ 正在載入雲端對話紀錄...</div>`;
  chatHistory = [];

  try {
    const snap = await getDocs(collection(db, "users", currentUser.uid, "characters", targetId, "messages"));
    // 若使用者在讀取期間又點了別的角色，中止舊請求渲染
    if (currentChar?.id !== targetId) return;

    const msgs = [];
    snap.forEach((d) => msgs.push({ id: d.id, ...d.data() }));
    msgs.sort((a, b) => {
      const ta = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
      const tb = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
      return ta - tb;
    });

    box.innerHTML = "";
    let renderedCount = 0;

    for (const m of msgs) {
      if (currentChar?.id !== targetId) return;
      try {
        if (!m || !m.text) continue;
        pushChatHistory(m.role || "model", m.text, {
          senderName: m.senderName || "",
          msgType: m.msgType || "speech",
          isCall: !!m.isCall
        });
        addMsgUI(m.role || "model", m.text, m.senderName || "", m.senderAvatar || "", {
          isCall: !!m.isCall,
          msgType: m.msgType || "speech",
          charObj: c
        });
        renderedCount++;
      } catch (rowErr) {
        console.warn("略過單筆異常訊息:", rowErr, m);
      }
    }

    if (renderedCount === 0) {
      if (!c.isGroup && c.greeting) {
        addMsgUI("model", c.greeting, "", "", { charObj: c });
        pushChatHistory("model", c.greeting);
        await safeAddDoc(
          collection(db, "users", currentUser.uid, "characters", targetId, "messages"),
          { role: "model", text: c.greeting, createdAt: serverTimestamp() },
          "開場白寫入失敗"
        );
      } else {
        box.innerHTML = `<div class="empty-state">目前尚無對話紀錄，傳一句話開始吧！</div>`;
      }
    }
  } catch (err) {
    console.error("讀取對話紀錄失敗:", err);
    if (currentChar?.id === targetId) {
      box.innerHTML = `<div class="empty-state">⚠️ 讀取雲端紀錄失敗：${err.message || "網路異常"}</div>`;
      notifyStatus("⚠️ 讀取對話紀錄失敗，請稍後再試", true);
    }
  }

  resetAutoChatTimer();
}

// ==========================================
// 7. 訊息送出（防呆寫入＋群組／單人回覆）
// ==========================================
document.getElementById("chat-form").onsubmit = async (e) => {
  e.preventDefault();
  const inp = document.getElementById("message-input");
  const text = inp.value.trim();
  if (!text || !currentChar || !currentUser) return;

  const sendMode = USER_SEND_MODES[userSendModeIndex]?.key || "speech";
  const targetId = currentChar.id;
  const targetChar = { ...currentChar };
  inp.value = "";

  addMsgUI("user", text, "", "", { msgType: sendMode });
  pushChatHistory("user", text, { msgType: sendMode });

  const col = collection(db, "users", currentUser.uid, "characters", targetId, "messages");
  const savedUserMsg = await safeAddDoc(
    col,
    { role: "user", text, msgType: sendMode, createdAt: serverTimestamp() },
    "你的訊息尚未寫入雲端"
  );

  showLoadingPlane();

  try {
    if (targetChar.isGroup) {
      const members = allCharsCache.filter((c) => !c.isGroup && targetChar.members?.includes(c.id));
      if (!members.length) {
        hideLoadingPlane();
        if (currentChar?.id === targetId) {
          addMsgUI("model", "⚠️ 這個群組目前沒有可用的成員，請點擊右上角 ✏️ 新增成員。");
        }
        return;
      }

      const raw = await callGemini(buildGroupSystemPrompt(targetChar, members), chatHistory);
      hideLoadingPlane();

      const replies = parseGroupReplies(raw, members);
      for (const item of replies) {
        const m = members.find((x) => x.name === item.name)
          || members.find((x) => item.name.includes(x.name) || x.name.includes(item.name))
          || members[0];
        const avatar = m.avatar || "./avatar-female.png";

        if (currentChar?.id === targetId) {
          addMsgUI("model", item.text, m.name, avatar, { charObj: m });
        }
        pushChatHistory("model", item.text, { senderName: m.name });

        await safeAddDoc(
          col,
          {
            role: "model",
            text: item.text,
            senderName: m.name,
            senderAvatar: avatar,
            createdAt: serverTimestamp()
          },
          `${m.name} 的回覆寫入雲端失敗`
        );
      }
    } else {
      const reply = await callGemini(buildCharSystemPrompt(targetChar, false), chatHistory);
      hideLoadingPlane();

      if (currentChar?.id === targetId) {
        addMsgUI("model", reply, "", "", { charObj: targetChar });
      }
      pushChatHistory("model", reply);

      await safeAddDoc(
        col,
        { role: "model", text: reply, createdAt: serverTimestamp() },
        "角色回覆寫入雲端失敗"
      );
    }

    await safeSetDoc(
      doc(db, "users", currentUser.uid, "characters", targetId),
      { updatedAt: serverTimestamp() },
      "更新最近對話時間失敗"
    );

    if (!savedUserMsg) {
      notifyStatus("⚠️ 注意：剛才部分訊息可能未成功存進雲端，請確認網路狀態", true);
    }
    await loadChars();
  } catch (err) {
    hideLoadingPlane();
    console.error("對話產生失敗:", err);
    if (currentChar?.id === targetId) {
      addMsgUI("model", "⚠️ 回覆失敗：" + (err.message || "連線異常"));
    }
    notifyStatus("⚠️ AI 回覆失敗，請稍後再試", true);
  } finally {
    resetAutoChatTimer();
  }
};

// ==========================================
// 8. 角色建立／編輯與群組建立／編輯
// ==========================================
function openCharModal(charObj = null) {
  editingCharId = charObj?.id || null;
  document.getElementById("char-modal-title").textContent = editingCharId ? "✏️ 修改角色設定" : "➕ 新增角色";
  document.getElementById("char-name-input").value = charObj?.name || "";
  document.getElementById("char-relation-input").value = charObj?.relation || "";
  document.getElementById("char-prompt-input").value = charObj?.prompt || "";
  document.getElementById("char-greeting-input").value = charObj?.greeting || "";
  document.getElementById("char-voice-select").value = charObj?.voice || "auto";
  if (document.getElementById("char-catalog-voice")) {
    document.getElementById("char-catalog-voice").value = charObj?.catalogVoiceId || "";
  }
  if (document.getElementById("char-voice-director-input")) {
    document.getElementById("char-voice-director-input").value = charObj?.voiceDirector || "";
  }
  if (document.getElementById("char-accent-color")) {
    document.getElementById("char-accent-color").value = charObj?.accentColor || "#5b7c99";
  }
  document.getElementById("char-modal").classList.add("active");
}

document.getElementById("new-char-btn").onclick = () => openCharModal(null);

document.getElementById("edit-char-btn").onclick = () => {
  if (!currentChar) return;
  if (currentChar.isGroup) {
    openGroupModal(currentChar);
    return;
  }
  openCharModal(currentChar);
};

document.getElementById("cancel-char-btn").onclick = () => {
  editingCharId = null;
  document.getElementById("char-modal").classList.remove("active");
};

document.getElementById("save-char-btn").onclick = async () => {
  if (!currentUser) return;
  const name = document.getElementById("char-name-input").value.trim();
  const relation = document.getElementById("char-relation-input").value.trim();
  const prompt = document.getElementById("char-prompt-input").value.trim();
  const greeting = document.getElementById("char-greeting-input").value.trim();
  const voice = document.getElementById("char-voice-select").value;
  const catalogVoiceId = document.getElementById("char-catalog-voice")?.value || "";
  const voiceDirector = document.getElementById("char-voice-director-input")?.value.trim() || "";
  const accentColor = document.getElementById("char-accent-color")?.value || "";

  if (!name) return alert("請輸入角色名稱！");

  const colRef = collection(db, "users", currentUser.uid, "characters");
  const payload = {
    name,
    relation,
    prompt,
    greeting,
    voice,
    catalogVoiceId,
    voiceDirector,
    accentColor,
    isGroup: false,
    updatedAt: serverTimestamp()
  };

  if (editingCharId) {
    const ok = await safeSetDoc(doc(db, "users", currentUser.uid, "characters", editingCharId), payload, "儲存角色設定失敗");
    if (!ok) return;
    document.getElementById("char-modal").classList.remove("active");
    await loadChars();
    const updated = allCharsCache.find((x) => x.id === editingCharId);
    if (updated && currentChar?.id === editingCharId) {
      await selectChar(updated);
    }
    notifyStatus("已更新角色設定");
  } else {
    payload.avatar = voice.startsWith("male") ? "./avatar-male.png" : "./avatar-female.png";
    payload.createdAt = serverTimestamp();
    const ref = await safeAddDoc(colRef, payload, "建立角色失敗");
    if (!ref) return;

    if (greeting) {
      await safeAddDoc(
        collection(db, "users", currentUser.uid, "characters", ref.id, "messages"),
        { role: "model", text: greeting, createdAt: serverTimestamp() },
        "寫入開場白失敗"
      );
    }

    document.getElementById("char-modal").classList.remove("active");
    await loadChars();
    const created = allCharsCache.find((x) => x.id === ref.id) || { id: ref.id, ...payload };
    await selectChar(created);
    notifyStatus(`已建立角色「${name}」`);
  }
};

function openGroupModal(groupObj = null) {
  const singles = allCharsCache.filter((c) => !c.isGroup);
  if (singles.length < 2) {
    return alert("請先建立至少 2 位單獨角色，才能建立或管理群組！");
  }

  editingGroupId = groupObj?.id || null;
  const titleEl = document.getElementById("group-modal-title");
  if (titleEl) titleEl.textContent = editingGroupId ? "👥 修改群組設定與成員" : "👥 建立群組聊天室";

  document.getElementById("group-name-input").value = groupObj?.name || "";
  if (document.getElementById("group-prompt-input")) {
    document.getElementById("group-prompt-input").value = groupObj?.groupPrompt || "";
  }

  const currentMembers = new Set(groupObj?.members || []);
  const box = document.getElementById("group-members-list");
  box.innerHTML = "";

  singles.forEach((c) => {
    const label = document.createElement("label");
    label.style.cssText = "display:flex;align-items:center;gap:8px;padding:6px 0;cursor:pointer;";
    const checked = currentMembers.has(c.id) ? "checked" : "";
    label.innerHTML = `<input type="checkbox" value="${c.id}" ${checked}> <span>${c.name}（${c.relation || "好友"}）</span>`;
    box.appendChild(label);
  });

  document.getElementById("group-modal").classList.add("active");
}

document.getElementById("new-group-btn").onclick = () => openGroupModal(null);

document.getElementById("cancel-group-btn").onclick = () => {
  editingGroupId = null;
  document.getElementById("group-modal").classList.remove("active");
};

document.getElementById("save-group-btn").onclick = async () => {
  if (!currentUser) return;
  const name = document.getElementById("group-name-input").value.trim();
  const groupPrompt = document.getElementById("group-prompt-input")?.value.trim() || "";
  const checked = [...document.querySelectorAll("#group-members-list input:checked")].map((i) => i.value);

  if (!name || checked.length < 2) {
    return alert("請填寫群組名稱並勾選至少 2 位成員！");
  }

  const colRef = collection(db, "users", currentUser.uid, "characters");

  if (editingGroupId) {
    const prevMembers = currentChar?.id === editingGroupId ? (currentChar.members || []) : [];
    const addedIds = checked.filter((id) => !prevMembers.includes(id));
    const removedIds = prevMembers.filter((id) => !checked.includes(id));

    const updatedData = {
      name,
      groupPrompt,
      isGroup: true,
      members: checked,
      avatar: "./logo.png",
      updatedAt: serverTimestamp()
    };

    const ok = await safeSetDoc(doc(db, "users", currentUser.uid, "characters", editingGroupId), updatedData, "更新群組失敗");
    if (!ok) return;

    document.getElementById("group-modal").classList.remove("active");
    await loadChars();
    const freshGroup = allCharsCache.find((x) => x.id === editingGroupId) || { id: editingGroupId, ...updatedData };
    await selectChar(freshGroup);

    const notices = [];
    if (addedIds.length) {
      const names = addedIds.map((id) => allCharsCache.find((c) => c.id === id)?.name).filter(Boolean);
      if (names.length) notices.push(`${names.join("、")} 加入了群組`);
    }
    if (removedIds.length) {
      const names = removedIds.map((id) => allCharsCache.find((c) => c.id === id)?.name).filter(Boolean);
      if (names.length) notices.push(`${names.join("、")} 已被移出群組`);
    }
    if (notices.length) {
      const noticeText = `（群組異動：${notices.join("；")}）`;
      addMsgUI("model", noticeText, "系統提示", "./logo.png");
      pushChatHistory("model", noticeText, { senderName: "系統提示" });
      await safeAddDoc(
        collection(db, "users", currentUser.uid, "characters", editingGroupId, "messages"),
        { role: "model", text: noticeText, senderName: "系統提示", senderAvatar: "./logo.png", createdAt: serverTimestamp() },
        "群組異動紀錄寫入失敗"
      );
    }
    notifyStatus("已更新群組設定");
  } else {
    const newGroupData = {
      name,
      groupPrompt,
      isGroup: true,
      members: checked,
      avatar: "./logo.png",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };
    const ref = await safeAddDoc(colRef, newGroupData, "建立群組失敗");
    if (!ref) return;

    document.getElementById("group-modal").classList.remove("active");
    await loadChars();
    const createdGroup = allCharsCache.find((x) => x.id === ref.id) || { id: ref.id, ...newGroupData };
    await selectChar(createdGroup);
    notifyStatus(`已建立群組「${name}」`);
  }
};

// ==========================================
// 9. 其他互動功能（模式切換、清除紀錄、主動搭話、主題、登入）
// ==========================================
const sendModeBtn = document.getElementById("send-mode-btn");
if (sendModeBtn) {
  sendModeBtn.onclick = () => {
    userSendModeIndex = (userSendModeIndex + 1) % USER_SEND_MODES.length;
    sendModeBtn.textContent = USER_SEND_MODES[userSendModeIndex].label;
  };
}

document.getElementById("clear-chat-btn").onclick = async () => {
  if (!currentUser || !currentChar) return;
  if (!confirm(`確定要清空與「${currentChar.name}」的聊天紀錄嗎？此動作無法復原。`)) return;

  try {
    const colRef = collection(db, "users", currentUser.uid, "characters", currentChar.id, "messages");
    const snap = await getDocs(colRef);
    for (const d of snap.docs) {
      await deleteDoc(d.ref);
    }
    chatHistory = [];
    document.getElementById("messages-container").innerHTML = `<div class="empty-state">聊天紀錄已清空</div>`;
    notifyStatus("已清空聊天紀錄");
  } catch (err) {
    console.error("清空紀錄失敗:", err);
    notifyStatus(`⚠️ 清空紀錄失敗：${err.message}`, true);
  }
};

function resetAutoChatTimer() {
  clearTimeout(autoChatTimer);
}

document.getElementById("menu-toggle-btn")?.addEventListener("click", () => {
  document.getElementById("sidebar")?.classList.toggle("open");
});

document.querySelectorAll("[data-theme]").forEach((btn) => {
  btn.onclick = () => {
    const theme = btn.dataset.theme;
    document.body.dataset.theme = theme;
    try { localStorage.setItem("chat_theme", theme); } catch (e) {}
  };
});

try {
  const savedTheme = localStorage.getItem("chat_theme");
  if (savedTheme) document.body.dataset.theme = savedTheme;
} catch (e) {}

document.getElementById("login-btn")?.addEventListener("click", async () => {
  try {
    await signInWithPopup(auth, provider);
  } catch (err) {
    alert("登入失敗：" + err.message);
  }
});

document.getElementById("logout-btn")?.addEventListener("click", async () => {
  stopChatReadAloud();
  await signOut(auth);
});

onAuthStateChanged(auth, async (user) => {
  currentUser = user;
  const authScreen = document.getElementById("auth-screen");
  const appShell = document.getElementById("app-shell");
  const userInfoEl = document.getElementById("user-info");

  if (user) {
    if (authScreen) authScreen.style.display = "none";
    if (appShell) appShell.style.display = "flex";
    if (userInfoEl) userInfoEl.textContent = user.email || user.displayName || "已登入";
    await loadVoiceCatalog();
    await loadChars();
  } else {
    currentChar = null;
    allCharsCache = [];
    chatHistory = [];
    if (authScreen) authScreen.style.display = "flex";
    if (appShell) appShell.style.display = "none";
  }
});
