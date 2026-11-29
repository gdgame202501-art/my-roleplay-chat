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

const BUILTIN_VOICES = {
  custom_voice: {
    label: "🎛️ 自訂聲音參數",
    pitch: 1.0,
    rate: 1.0,
    gender: "auto",
    lang: "zh-TW",
    preferredVoices: [],
    style: "依使用者自訂的語調風格說話"
  },
  recorded_sample: {
    label: "🎙️ 收錄聲線特徵",
    pitch: 1.0,
    rate: 1.0,
    gender: "auto",
    lang: "zh-TW",
    preferredVoices: [],
    style: "依使用者錄音樣本分析出的語速、音高與語調風格"
  },
  auto: {
    label: "自動還原原作聲線",
    pitch: 1.0,
    rate: 1.0,
    gender: "auto",
    lang: "zh-TW",
    preferredVoices: [],
    style: "完全還原該明星、影視或小說人物原本真實的聲線質感、口癖與說話語調"
  },
  puppy: { label: "黏人小奶狗", pitch: 1.22, rate: 1.08, gender: "male", lang: "zh-TW", preferredVoices: ["yun", "kuan", "male"], style: "撒嬌黏人、語氣軟萌熱情" },
  wolf: { label: "年下狼犬系", pitch: 1.02, rate: 1.06, gender: "male", lang: "zh-TW", preferredVoices: ["kuan", "yun", "male"], style: "直球熱烈、忠誠護短、帶點占有欲" },
  ceo: { label: "低沉霸道總裁", pitch: 0.78, rate: 0.92, gender: "male", lang: "zh-TW", preferredVoices: ["kuan", "wei", "male"], style: "冷靜強勢、惜字如金、充滿掌控欲" },
  cold: { label: "清冷禁慾男神", pitch: 0.88, rate: 0.88, gender: "male", lang: "zh-TW", preferredVoices: ["kuan", "yun", "male"], style: "克制疏離、溫潤清冷、暗藏深情" },
  gentle: { label: "溫柔暖男學長", pitch: 0.98, rate: 0.96, gender: "male", lang: "zh-TW", preferredVoices: ["yun", "kuan", "male"], style: "溫潤包容、細心體貼、治癒親切" },
  tsundere: { label: "傲嬌大小姐", pitch: 1.25, rate: 1.08, gender: "female", lang: "zh-TW", preferredVoices: ["jia", "ting", "mei", "female"], style: "嘴硬心軟、傲嬌可愛、愛面子" },
  sister: { label: "知性溫柔御姐", pitch: 0.94, rate: 0.94, gender: "female", lang: "zh-TW", preferredVoices: ["hsiao", "mei", "yu", "female"], style: "成熟從容、優雅撩人、帶點寵溺" },
  sweet: { label: "元氣活潑甜妹", pitch: 1.28, rate: 1.1, gender: "female", lang: "zh-TW", preferredVoices: ["jia", "mei", "ting", "female"], style: "甜美活潑、元氣滿滿、愛撒嬌" }
};

let VOICES = { ...BUILTIN_VOICES };

async function loadDirectoryVoices() {
  try {
    const res = await fetch("./voices.json?t=" + Date.now());
    if (!res.ok) return;
    const list = await res.json();
    if (!Array.isArray(list)) return;

    const sel = document.getElementById("char-voice-input");
    for (const item of list) {
      if (!item?.id || !item?.label) continue;
      VOICES[item.id] = {
        label: `📁 ${item.label}`,
        pitch: Number(item.pitch) || 1.0,
        rate: Number(item.rate) || 1.0,
        gender: item.gender || "auto",
        lang: item.lang || "zh-TW",
        preferredVoices: Array.isArray(item.preferredVoices) ? item.preferredVoices : [],
        style: item.style || item.label
      };
      if (sel && ![...sel.options].some(o => o.value === item.id)) {
        const opt = document.createElement("option");
        opt.value = item.id;
        opt.textContent = `📁 ${item.label}`;
        sel.appendChild(opt);
      }
    }
  } catch (e) {}
}
await loadDirectoryVoices();

const BLUE_THEMES = {
  "hazy-blue": {
    "--bg-dark": "#16202a",
    "--bg-panel": "#1f2d3d",
    "--bg-input": "#2c3e50",
    "--primary": "#6b8cae",
    "--primary-hover": "#587899",
    "--user-bubble": "#5b7fa3",
    "--model-bubble": "#243447",
    "--call-bg-start": "#1e3246",
    "--call-bg-end": "#101923",
    "--border": "#33485e"
  },
  "midnight-blue": {
    "--bg-dark": "#0a1120",
    "--bg-panel": "#121d33",
    "--bg-input": "#1d2d4a",
    "--primary": "#3b82f6",
    "--primary-hover": "#2563eb",
    "--user-bubble": "#2563eb",
    "--model-bubble": "#16243f",
    "--call-bg-start": "#15284c",
    "--call-bg-end": "#09101f",
    "--border": "#263b5e"
  },
  "glacier-blue": {
    "--bg-dark": "#182430",
    "--bg-panel": "#233445",
    "--bg-input": "#31485e",
    "--primary": "#7ea8be",
    "--primary-hover": "#6592a9",
    "--user-bubble": "#6693aa",
    "--model-bubble": "#2a3e52",
    "--call-bg-start": "#243a4f",
    "--call-bg-end": "#121b24",
    "--border": "#3d566e"
  },
  "cobalt-night": {
    "--bg-dark": "#0c1426",
    "--bg-panel": "#15223d",
    "--bg-input": "#203359",
    "--primary": "#4f7cac",
    "--primary-hover": "#3d6691",
    "--user-bubble": "#3e6996",
    "--model-bubble": "#192949",
    "--call-bg-start": "#192f57",
    "--call-bg-end": "#09101f",
    "--border": "#2b4370"
  }
};

const USER_SEND_MODES = [
  { key: "speech", label: "💬 對話" },
  { key: "thought", label: "💭 想法" },
  { key: "action", label: "🎬 動作" }
];

let currentUser = null, currentChar = null, editingCharId = null, userAvatar = "./avatar-female.png";
let chatHistory = [], allCharsCache = [], autoGreetTimer = null;
let activeReadBtn = null;
let userSendModeIndex = 0;

let userTheme = "hazy-blue";
let userCustomColors = {
  primary: "#6b8cae",
  bgDark: "#16202a",
  userBubble: "#5b7fa3",
  modelBubble: "#243447"
};

let draftVoiceSample = null;
let sampleRecorder = null;
let sampleChunks = [];
let sampleStartTime = 0;
let sampleMaxTimer = null;
let sampleAudioEl = null;

function isValidHex(h) {
  return typeof h === "string" && /^#[0-9a-fA-F]{6}$/.test(h.trim());
}

function darkenHex(hex, amount = 0.16) {
  if (!isValidHex(hex)) return "#587899";
  const num = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.round(((num >> 16) & 255) * (1 - amount)));
  const g = Math.max(0, Math.round(((num >> 8) & 255) * (1 - amount)));
  const b = Math.max(0, Math.round((num & 255) * (1 - amount)));
  return "#" + [r, g, b].map(x => x.toString(16).padStart(2, "0")).join("");
}

function applyTheme(themeKey = "hazy-blue", custom = userCustomColors) {
  const root = document.documentElement;
  if (themeKey === "custom") {
    const p = isValidHex(custom?.primary) ? custom.primary : "#6b8cae";
    const bg = isValidHex(custom?.bgDark) ? custom.bgDark : "#16202a";
    const ub = isValidHex(custom?.userBubble) ? custom.userBubble : p;
    const mb = isValidHex(custom?.modelBubble) ? custom.modelBubble : "#243447";
    root.style.setProperty("--bg-dark", bg);
    root.style.setProperty("--bg-panel", "#1f2d3d");
    root.style.setProperty("--bg-input", "#2c3e50");
    root.style.setProperty("--primary", p);
    root.style.setProperty("--primary-hover", darkenHex(p, 0.16));
    root.style.setProperty("--user-bubble", ub);
    root.style.setProperty("--model-bubble", mb);
    root.style.setProperty("--call-bg-start", "#1e3246");
    root.style.setProperty("--call-bg-end", bg);
    root.style.setProperty("--border", "#33485e");
  } else {
    const preset = BLUE_THEMES[themeKey] || BLUE_THEMES["hazy-blue"];
    Object.entries(preset).forEach(([prop, val]) => {
      root.style.setProperty(prop, val);
    });
  }
  applyCharacterAccent(currentChar);
}

function applyCharacterAccent(charObj) {
  const area = document.querySelector(".chat-area");
  if (!area) return;
  if (charObj && !charObj.isGroup && charObj.colorMode === "custom" && isValidHex(charObj.accentColor)) {
    const c = charObj.accentColor;
    area.style.setProperty("--char-accent", c);
    area.style.setProperty("--char-bubble", darkenHex(c, 0.58));
  } else {
    area.style.removeProperty("--char-accent");
    area.style.removeProperty("--char-bubble");
  }
}

function syncSettingsThemeInputs() {
  const sel = document.getElementById("theme-preset-select");
  if (sel) sel.value = userTheme;
  const pInp = document.getElementById("color-primary");
  const bgInp = document.getElementById("color-bg-dark");
  const ubInp = document.getElementById("color-user-bubble");
  const mbInp = document.getElementById("color-model-bubble");

  const activeObj = userTheme === "custom"
    ? {
        "--primary": userCustomColors.primary,
        "--bg-dark": userCustomColors.bgDark,
        "--user-bubble": userCustomColors.userBubble,
        "--model-bubble": userCustomColors.modelBubble
      }
    : (BLUE_THEMES[userTheme] || BLUE_THEMES["hazy-blue"]);

  if (pInp) pInp.value = activeObj["--primary"];
  if (bgInp) bgInp.value = activeObj["--bg-dark"];
  if (ubInp) ubInp.value = activeObj["--user-bubble"];
  if (mbInp) mbInp.value = activeObj["--model-bubble"];
}

document.getElementById("theme-preset-select")?.addEventListener("change", (e) => {
  const val = e.target.value;
  userTheme = val;
  if (val !== "custom") {
    syncSettingsThemeInputs();
    applyTheme(val, userCustomColors);
  } else {
    userCustomColors = {
      primary: document.getElementById("color-primary")?.value || userCustomColors.primary,
      bgDark: document.getElementById("color-bg-dark")?.value || userCustomColors.bgDark,
      userBubble: document.getElementById("color-user-bubble")?.value || userCustomColors.userBubble,
      modelBubble: document.getElementById("color-model-bubble")?.value || userCustomColors.modelBubble
    };
    applyTheme("custom", userCustomColors);
  }
});

["color-primary", "color-bg-dark", "color-user-bubble", "color-model-bubble"].forEach((id) => {
  document.getElementById(id)?.addEventListener("input", () => {
    userTheme = "custom";
    const sel = document.getElementById("theme-preset-select");
    if (sel) sel.value = "custom";
    userCustomColors = {
      primary: document.getElementById("color-primary")?.value || "#6b8cae",
      bgDark: document.getElementById("color-bg-dark")?.value || "#16202a",
      userBubble: document.getElementById("color-user-bubble")?.value || "#5b7fa3",
      modelBubble: document.getElementById("color-model-bubble")?.value || "#243447"
    };
    applyTheme("custom", userCustomColors);
  });
});

function initUserSendModeToggle() {
  const form = document.getElementById("chat-form");
  const inp = document.getElementById("message-input");
  if (!form || !inp || document.getElementById("send-mode-btn")) return;

  const btn = document.createElement("button");
  btn.id = "send-mode-btn";
  btn.type = "button";

  const syncModeUI = () => {
    const m = USER_SEND_MODES[userSendModeIndex];
    btn.textContent = m.label;
    if (m.key === "speech") inp.placeholder = "輸入想說的話...";
    else if (m.key === "thought") inp.placeholder = "輸入你的內心想法...";
    else inp.placeholder = "輸入你的動作或神態...";
  };

  btn.onclick = () => {
    userSendModeIndex = (userSendModeIndex + 1) % USER_SEND_MODES.length;
    syncModeUI();
  };

  form.insertBefore(btn, inp);
  syncModeUI();
}
initUserSendModeToggle();
applyTheme(userTheme, userCustomColors);

// ==========================================
// 自訂聲音參數控制
// ==========================================
function getCustomVoiceSettingsFromUI() {
  return {
    lang: document.getElementById("custom-voice-lang")?.value || "zh-TW",
    gender: document.getElementById("custom-voice-gender")?.value || "auto",
    pitch: Number(document.getElementById("custom-voice-pitch")?.value || 1.0),
    rate: Number(document.getElementById("custom-voice-rate")?.value || 1.0),
    style: document.getElementById("custom-voice-style")?.value.trim() || ""
  };
}

function syncCustomVoiceUI(customVoice = {}) {
  const langEl = document.getElementById("custom-voice-lang");
  const genEl = document.getElementById("custom-voice-gender");
  const pitchEl = document.getElementById("custom-voice-pitch");
  const rateEl = document.getElementById("custom-voice-rate");
  const pitchValEl = document.getElementById("custom-voice-pitch-val");
  const rateValEl = document.getElementById("custom-voice-rate-val");
  const styleEl = document.getElementById("custom-voice-style");

  const p = Number(customVoice?.pitch ?? 1.0);
  const r = Number(customVoice?.rate ?? 1.0);

  if (langEl) langEl.value = customVoice?.lang || "zh-TW";
  if (genEl) genEl.value = customVoice?.gender || "auto";
  if (pitchEl) pitchEl.value = p.toFixed(2);
  if (rateEl) rateEl.value = r.toFixed(2);
  if (pitchValEl) pitchValEl.textContent = p.toFixed(2);
  if (rateValEl) rateValEl.textContent = r.toFixed(2);
  if (styleEl) styleEl.value = customVoice?.style || "";
}

document.getElementById("custom-voice-pitch")?.addEventListener("input", (e) => {
  const el = document.getElementById("custom-voice-pitch-val");
  if (el) el.textContent = Number(e.target.value).toFixed(2);
});

document.getElementById("custom-voice-rate")?.addEventListener("input", (e) => {
  const el = document.getElementById("custom-voice-rate-val");
  if (el) el.textContent = Number(e.target.value).toFixed(2);
});

// ==========================================
// 錄音收錄聲線樣本（約 1 分鐘上限）與特徵分析
// ==========================================
function updateVoiceSampleUI(sample) {
  const statusEl = document.getElementById("voice-sample-status");
  const playBtn = document.getElementById("play-voice-sample-btn");
  if (!statusEl || !playBtn) return;

  if (!sample) {
    statusEl.textContent = "尚未收錄聲線樣本";
    playBtn.disabled = true;
    return;
  }

  playBtn.disabled = !sample.audioDataUrl;
  const sec = sample.durationSec || 0;
  const pitchVal = (sample.pitch || 1).toFixed(2);
  const rateVal = (sample.rate || 1).toFixed(2);
  statusEl.textContent = `已收錄 ${sec} 秒｜推算音高 ${pitchVal}、語速 ${rateVal}｜${sample.summary || ""}`;
}

async function analyzeAudioBlob(blob, durationSec) {
  let pitch = 1.0;
  let rate = 1.0;
  let energyScore = 0.5;

  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx) {
      const arrBuf = await blob.arrayBuffer();
      const ctx = new AudioCtx();
      const decoded = await ctx.decodeAudioData(arrBuf.slice(0));
      const chData = decoded.getChannelData(0);

      let sumSq = 0;
      let zeroCrossings = 0;
      let activeSamples = 0;
      const threshold = 0.015;

      for (let i = 1; i < chData.length; i++) {
        const cur = chData[i];
        const prev = chData[i - 1];
        sumSq += cur * cur;
        if (Math.abs(cur) > threshold) activeSamples++;
        if ((prev >= 0 && cur < 0) || (prev < 0 && cur >= 0)) zeroCrossings++;
      }

      const rms = Math.sqrt(sumSq / Math.max(1, chData.length));
      const zcrPerSec = zeroCrossings / Math.max(1, decoded.duration);
      const speechRatio = activeSamples / Math.max(1, chData.length);

      energyScore = Math.min(1, Math.max(0, rms * 10));
      pitch = Math.min(1.25, Math.max(0.8, 0.78 + (zcrPerSec / 2600) * 0.42));
      rate = Math.min(1.15, Math.max(0.84, 0.85 + speechRatio * 0.45));

      try { await ctx.close(); } catch (e) {}
    }
  } catch (e) {}

  const summary = energyScore > 0.55
    ? "語氣較飽滿明朗，適合自然對話"
    : "語氣偏柔和沉穩，適合細膩傾訴";

  return {
    durationSec: Math.max(1, Math.round(durationSec)),
    pitch: Number(pitch.toFixed(2)),
    rate: Number(rate.toFixed(2)),
    summary
  };
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

document.getElementById("start-voice-sample-btn")?.addEventListener("click", async () => {
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
    return alert("此瀏覽器不支援麥克風錄音");
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    sampleChunks = [];
    sampleStartTime = Date.now();
    sampleRecorder = new MediaRecorder(stream);

    sampleRecorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) sampleChunks.push(ev.data);
    };

    sampleRecorder.onstop = async () => {
      stream.getTracks().forEach(t => t.stop());
      if (sampleMaxTimer) { clearTimeout(sampleMaxTimer); sampleMaxTimer = null; }

      document.getElementById("start-voice-sample-btn").disabled = false;
      document.getElementById("stop-voice-sample-btn").disabled = true;

      const blob = new Blob(sampleChunks, { type: sampleRecorder?.mimeType || "audio/webm" });
      const durationSec = (Date.now() - sampleStartTime) / 1000;
      if (blob.size < 200 || durationSec < 1) {
        document.getElementById("voice-sample-status").textContent = "錄音時間太短，請至少說 1~2 秒再停止";
        return;
      }

      document.getElementById("voice-sample-status").textContent = "正在分析聲線特徵...";
      const analyzed = await analyzeAudioBlob(blob, durationSec);
      const audioDataUrl = blob.size < 1800000 ? await blobToDataUrl(blob) : "";

      draftVoiceSample = {
        ...analyzed,
        audioDataUrl
      };

      const voiceSel = document.getElementById("char-voice-input");
      if (voiceSel) voiceSel.value = "recorded_sample";
      updateVoiceSampleUI(draftVoiceSample);
    };

    sampleRecorder.start();
    document.getElementById("start-voice-sample-btn").disabled = true;
    document.getElementById("stop-voice-sample-btn").disabled = false;
    document.getElementById("voice-sample-status").textContent = "🔴 錄音中（最長 60 秒，可隨時按「停止並分析」）...";

    sampleMaxTimer = setTimeout(() => {
      if (sampleRecorder && sampleRecorder.state === "recording") {
        sampleRecorder.stop();
      }
    }, 60000);
  } catch (err) {
    alert("無法啟動麥克風：" + err.message);
  }
});

document.getElementById("stop-voice-sample-btn")?.addEventListener("click", () => {
  if (sampleRecorder && sampleRecorder.state === "recording") {
    sampleRecorder.stop();
  }
});

document.getElementById("play-voice-sample-btn")?.addEventListener("click", () => {
  if (!draftVoiceSample?.audioDataUrl) return;
  if (sampleAudioEl) { sampleAudioEl.pause(); sampleAudioEl = null; }
  sampleAudioEl = new Audio(draftVoiceSample.audioDataUrl);
  sampleAudioEl.play().catch(() => {});
});

document.getElementById("test-voice-tts-btn")?.addEventListener("click", () => {
  const voiceKey = document.getElementById("char-voice-input")?.value || "auto";
  const director = document.getElementById("char-voice-director-input")?.value || "";
  const tempChar = {
    voice: voiceKey,
    voiceDirector: director,
    voiceSample: draftVoiceSample,
    customVoice: getCustomVoiceSettingsFromUI()
  };
  const preset = getVoicePreset(tempChar);
  const synth = window.speechSynthesis;
  if (!synth) return alert("此瀏覽器不支援語音朗讀");
  try { synth.cancel(); } catch (e) {}

  const sampleLine = preset.lang?.startsWith("ko")
    ? "안녕하세요, 지금 설정된 목소리와 말투 테스트입니다."
    : preset.lang?.startsWith("ja")
      ? "こんにちは、現在の声の高さと話し方のテストです。"
      : preset.lang?.startsWith("en")
        ? "Hello, this is a test of the current voice pitch and pace."
        : "你好，這是目前設定的聲線與語調測試。";

  const utter = new SpeechSynthesisUtterance(sampleLine);
  const chosen = pickVoiceByLangAndGender(preset.lang, preset.gender, preset.preferredVoices);
  if (chosen) {
    utter.voice = chosen;
    utter.lang = chosen.lang || preset.lang || "zh-TW";
  } else {
    utter.lang = preset.lang || "zh-TW";
  }
  utter.pitch = preset.pitch;
  utter.rate = preset.rate;
  synth.speak(utter);
});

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
document.getElementById("logout-btn").onclick = () => { if (autoGreetTimer) clearTimeout(autoGreetTimer); stopChatReadAloud(); signOut(auth); };

onAuthStateChanged(auth, async (user) => {
  if (user) {
    currentUser = user;
    document.getElementById("auth-screen").classList.remove("active");
    document.getElementById("app-screen").classList.add("active");
    const snap = await getDoc(doc(db, "users", user.uid));
    if (snap.exists()) {
      const d = snap.data();
      if (d.userAvatar) userAvatar = d.userAvatar;
      if (d.userTheme) userTheme = d.userTheme;
      if (d.userCustomColors) userCustomColors = { ...userCustomColors, ...d.userCustomColors };
    }
    applyTheme(userTheme, userCustomColors);
    loadChars();
  } else {
    currentUser = null; currentChar = null;
    applyCharacterAccent(null);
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

async function deleteCharacterItem(charObj) {
  if (!currentUser || !charObj?.id) return;
  const label = charObj.isGroup ? `群組「${charObj.name}」` : `好友「${charObj.name}」`;
  if (!confirm(`確定要刪除${label}與所有對話紀錄嗎？此操作無法復原。`)) return;

  if (currentChar?.id === charObj.id) {
    stopChatReadAloud();
    currentChar = null;
    applyCharacterAccent(null);
    document.getElementById("header-avatar").style.display = "none";
    document.getElementById("current-char-name").textContent = "請先選擇或建立角色";
    document.getElementById("current-char-desc").textContent = "";
    document.getElementById("call-btn").style.display = "none";
    document.getElementById("edit-char-btn").style.display = "none";
    document.getElementById("clear-chat-btn").style.display = "none";
    document.getElementById("chat-form").style.display = "none";
    document.getElementById("messages-container").innerHTML = `<div class="empty-state">已刪除${label}，請選擇其他好友或建立新角色。</div>`;
    chatHistory = [];
  }

  const msgSnap = await getDocs(collection(db, "users", currentUser.uid, "characters", charObj.id, "messages"));
  for (const d of msgSnap.docs) {
    await deleteDoc(d.ref);
  }
  await deleteDoc(doc(db, "users", currentUser.uid, "characters", charObj.id));
  await loadChars();
}

async function loadChars() {
  const list = document.getElementById("char-list"); list.innerHTML = "";
  const snap = await getDocs(collection(db, "users", currentUser.uid, "characters"));
  allCharsCache = [];
  snap.forEach((d) => allCharsCache.push({ id: d.id, ...d.data() }));
  allCharsCache.sort((a, b) => (b.updatedAt?.toMillis?.() || b.createdAt?.toMillis?.() || 0) - (a.updatedAt?.toMillis?.() || a.createdAt?.toMillis?.() || 0));
  allCharsCache.forEach((c) => {
    const div = document.createElement("div");
    div.className = "char-item" + (currentChar?.id === c.id ? " active" : "");

    const av = document.createElement("img");
    av.src = c.isGroup ? "./logo.png" : (c.avatar || "./avatar-female.png");
    av.className = "char-item-avatar";

    const title = document.createElement("span");
    title.className = "char-item-title";
    title.textContent = (c.isGroup ? "👥 " : "") + c.name;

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
}

document.getElementById("new-char-btn").onclick = () => {
  editingCharId = null;
  draftVoiceSample = null;
  updateVoiceSampleUI(null);
  syncCustomVoiceUI({ pitch: 1.0, rate: 1.0, gender: "auto", lang: "zh-TW", style: "" });
  document.getElementById("char-modal-title").textContent = "建立新角色";
  setCharAv("./avatar-female.png"); document.getElementById("char-name-input").value = "";
  document.getElementById("char-relation-select").value = "至交好友"; document.getElementById("char-relation-custom").style.display = "none";
  document.getElementById("char-voice-input").value = "auto";
  const vd = document.getElementById("char-voice-director-input");
  if (vd) vd.value = "";
  const cm = document.getElementById("char-color-mode");
  const ca = document.getElementById("char-accent-color");
  if (cm) cm.value = "theme";
  if (ca) ca.value = "#7ca3c8";
  document.getElementById("char-prompt-input").value = "";
  document.getElementById("char-greeting-input").value = ""; document.getElementById("char-modal").classList.add("active");
};

document.getElementById("edit-char-btn").onclick = () => {
  if (!currentChar || currentChar.isGroup) return;
  editingCharId = currentChar.id;
  draftVoiceSample = currentChar.voiceSample || null;
  updateVoiceSampleUI(draftVoiceSample);
  syncCustomVoiceUI(currentChar.customVoice || {});
  document.getElementById("char-modal-title").textContent = "修改角色設定";
  setCharAv(currentChar.avatar || "./avatar-female.png"); document.getElementById("char-name-input").value = currentChar.name;
  const sel = document.getElementById("char-relation-select");
  const isPreset = [...sel.options].some(o => o.value === currentChar.relation && o.value !== "custom");
  sel.value = isPreset ? currentChar.relation : "custom";
  document.getElementById("char-relation-custom").style.display = isPreset ? "none" : "block";
  document.getElementById("char-relation-custom").value = isPreset ? "" : (currentChar.relation || "");
  document.getElementById("char-voice-input").value = VOICES[currentChar.voice] ? currentChar.voice : "auto";
  const vd = document.getElementById("char-voice-director-input");
  if (vd) vd.value = currentChar.voiceDirector || "";
  const cm = document.getElementById("char-color-mode");
  const ca = document.getElementById("char-accent-color");
  if (cm) cm.value = currentChar.colorMode === "custom" ? "custom" : "theme";
  if (ca) ca.value = isValidHex(currentChar.accentColor) ? currentChar.accentColor : "#7ca3c8";
  document.getElementById("char-prompt-input").value = currentChar.prompt || "";
  document.getElementById("char-greeting-input").value = currentChar.greeting || "";
  document.getElementById("char-modal").classList.add("active");
};

document.getElementById("save-char-btn").onclick = async () => {
  const name = document.getElementById("char-name-input").value.trim(), prompt = document.getElementById("char-prompt-input").value.trim();
  if (!name || !prompt) return alert("請填寫名稱與人設");
  const sel = document.getElementById("char-relation-select").value;
  const relation = sel === "custom" ? (document.getElementById("char-relation-custom").value.trim() || "好友") : sel;
  const voiceDirector = document.getElementById("char-voice-director-input")?.value.trim() || "";
  const colorMode = document.getElementById("char-color-mode")?.value === "custom" ? "custom" : "theme";
  const accentColor = document.getElementById("char-accent-color")?.value || "#7ca3c8";
  const customVoice = getCustomVoiceSettingsFromUI();
  const data = {
    name,
    avatar: document.getElementById("char-avatar-input").value,
    relation,
    voice: document.getElementById("char-voice-input").value,
    voiceDirector,
    voiceSample: draftVoiceSample || null,
    customVoice,
    colorMode,
    accentColor,
    prompt,
    greeting: document.getElementById("char-greeting-input").value.trim(),
    updatedAt: serverTimestamp()
  };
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

function formatHistoryEntry(m) {
  const prefixCall = m.isCall ? "（語音通話）" : "";
  const prefixSender = m.senderName ? `[${m.senderName}] ` : "";
  if (m.role === "user") {
    if (m.msgType === "thought") return `${prefixCall}（使用者內心想法：${m.text}）`;
    if (m.msgType === "action") return `${prefixCall}（使用者動作：*${m.text}*）`;
    return `${prefixCall}${m.text}`;
  }
  return `${prefixCall}${prefixSender}${m.text}`;
}

async function selectChar(c) {
  stopChatReadAloud();
  currentChar = c; const targetId = c.id;
  applyCharacterAccent(c);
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
    chatHistory.push({ role: m.role, parts: [{ text: formatHistoryEntry(m) }] });
    addMsgUI(m.role, m.text, m.senderName, m.senderAvatar, { isCall: !!m.isCall, msgType: m.msgType || "speech", charObj: c });
  });
  resetAutoChatTimer();
  const lastTime = c.updatedAt?.toMillis?.() || 0;
  if (!c.isGroup && lastTime > 0 && Date.now() - lastTime > 30 * 60 * 1000) triggerProactive("return");
}

function getVoicePreset(charObj) {
  const base = VOICES[charObj?.voice] || VOICES.auto;
  let pitch = base.pitch ?? 1.0;
  let rate = base.rate ?? 1.0;
  let gender = base.gender || "auto";
  let lang = base.lang || "zh-TW";
  let preferredVoices = base.preferredVoices || [];
  let style = base.style || "";

  if (charObj?.voice === "custom_voice" && charObj?.customVoice) {
    pitch = Number(charObj.customVoice.pitch) || pitch;
    rate = Number(charObj.customVoice.rate) || rate;
    gender = charObj.customVoice.gender || gender;
    lang = charObj.customVoice.lang || lang;
    if (charObj.customVoice.style) style = charObj.customVoice.style;
  } else if (charObj?.voice === "recorded_sample" && charObj?.voiceSample) {
    pitch = Number(charObj.voiceSample.pitch) || pitch;
    rate = Number(charObj.voiceSample.rate) || rate;
    if (charObj.voiceSample.summary) style = `${style}（${charObj.voiceSample.summary}）`;
  }

  const dir = (charObj?.voiceDirector || "").trim();
  if (dir) {
    if (/語速慢|慢一點|緩慢|慵懶|沉穩/.test(dir)) rate -= 0.08;
    if (/語速快|快一點|急促|俐落|活潑/.test(dir)) rate += 0.08;
    if (/低沉|低音|磁性|沙啞|偏低/.test(dir)) pitch -= 0.08;
    if (/高音|偏高|清亮|甜美|撒嬌/.test(dir)) pitch += 0.08;
  }

  return {
    ...base,
    lang,
    gender,
    preferredVoices,
    style,
    pitch: Math.min(2.0, Math.max(0.5, pitch)),
    rate: Math.min(1.6, Math.max(0.65, rate))
  };
}

function pickVoiceByLangAndGender(lang = "zh-TW", genderPref = "auto", preferredVoices = []) {
  const synth = window.speechSynthesis;
  if (!synth) return null;
  const allVoices = synth.getVoices() || [];
  if (!allVoices.length) return null;

  const prefix = (lang || "zh-TW").split("-")[0];
  const langMatched = allVoices.filter(v => new RegExp(`^${prefix}`, "i").test(v.lang));
  const pool = langMatched.length ? langMatched : allVoices;

  for (const kw of (preferredVoices || [])) {
    if (!kw) continue;
    const hit = pool.find(v => new RegExp(kw, "i").test(v.name));
    if (hit) return hit;
  }

  const exactLang = pool.filter(v => v.lang.toLowerCase() === (lang || "zh-TW").toLowerCase());
  const candidates = exactLang.length ? exactLang : pool;

  if (genderPref === "female") {
    const f = candidates.find(v => /mei|jia|hsiao|yu|ting|female|woman|girl|siri|sora|yuna|mina/i.test(v.name));
    if (f) return f;
  } else if (genderPref === "male") {
    const m = candidates.find(v => /wei|kuan|yun|male|man|boy|minho|ken/i.test(v.name));
    if (m) return m;
  }
  return candidates[0];
}

function parseModelSegments(rawText) {
  const thoughts = [];
  const actions = [];
  const speeches = [];

  let working = (rawText || "").trim();

  const thoughtRegex = /(?:【\s*(?:想法|心想|內心想法)\s*[:：]\s*([^】]+)】|\[\s*(?:想法|心想|內心想法)\s*[:：]\s*([^\]]+)\]|[（(]\s*(?:想法|心想|內心想法)\s*[:：]\s*([^）)]+)[）)])/g;
  working = working.replace(thoughtRegex, (_, a, b, c) => {
    const t = (a || b || c || "").trim();
    if (t) thoughts.push(t);
    return "\n";
  });

  const lines = working.split(/\n+/).map(s => s.trim()).filter(Boolean);
  for (const line of lines) {
    const tokenRegex = /(\*[^*]+\*)/g;
    const tokens = line.split(tokenRegex).map(s => s.trim()).filter(Boolean);
    for (const tok of tokens) {
      if (/^\*[^*]+\*$/.test(tok)) {
        const act = tok.replace(/^\*|\*$/g, "").trim();
        if (act) actions.push(act);
      } else {
        speeches.push(tok);
      }
    }
  }

  return { thoughts, speeches, actions };
}

function cleanTextForSpeech(raw) {
  const { speeches } = parseModelSegments(raw);
  const base = speeches.length ? speeches.join(" ") : (raw || "");
  return base
    .replace(/\*[^*]*\*?/g, "")
    .replace(/【[^】]*】/g, "")
    .replace(/\[[^\]]*\]/g, "")
    .replace(/（[^）]*）/g, "")
    .replace(/\([^)]*\)/g, "")
    .replace(/[\u{1F300}-\u{1FAFF}]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

function stopChatReadAloud() {
  if (activeReadBtn) {
    activeReadBtn.textContent = "🔊 朗讀";
    activeReadBtn.dataset.speaking = "0";
    activeReadBtn = null;
  }
  if (!isCalling && window.speechSynthesis) {
    try { window.speechSynthesis.cancel(); } catch (e) {}
  }
}

function toggleChatReadAloud(text, charObj, btnEl) {
  const synth = window.speechSynthesis;
  if (!synth) return alert("此瀏覽器不支援語音朗讀功能");

  if (activeReadBtn === btnEl && btnEl.dataset.speaking === "1") {
    stopChatReadAloud();
    return;
  }

  stopChatReadAloud();
  const clean = cleanTextForSpeech(text);
  if (!clean) return;

  const preset = getVoicePreset(charObj || currentChar);
  const utter = new SpeechSynthesisUtterance(clean);
  const chosenVoice = pickVoiceByLangAndGender(preset.lang, preset.gender, preset.preferredVoices);
  if (chosenVoice) {
    utter.voice = chosenVoice;
    utter.lang = chosenVoice.lang || preset.lang || "zh-TW";
  } else {
    utter.lang = preset.lang || "zh-TW";
  }
  utter.pitch = preset.pitch;
  utter.rate = preset.rate;
  utter.volume = 1.0;

  activeReadBtn = btnEl;
  btnEl.dataset.speaking = "1";
  btnEl.textContent = "⏹ 停止";

  let ended = false;
  const finishRead = () => {
    if (ended) return;
    ended = true;
    if (activeReadBtn === btnEl) {
      btnEl.textContent = "🔊 朗讀";
      btnEl.dataset.speaking = "0";
      activeReadBtn = null;
    }
  };

  utter.onend = finishRead;
  utter.onerror = finishRead;
  setTimeout(finishRead, Math.min(25000, Math.max(4000, clean.length * 320 + 2500)));

  try {
    synth.speak(utter);
  } catch (e) {
    finishRead();
  }
}

function addMsgUI(role, text, senderName = "", senderAvatar = "", opts = {}) {
  const { isCall = false, msgType = "speech", charObj = null } = opts;
  const box = document.getElementById("messages-container"), row = document.createElement("div");
  row.className = "msg-row " + role;

  const speakerChar = charObj || allCharsCache.find(x => x.name === senderName) || currentChar;
  if (role === "model" && speakerChar && !speakerChar.isGroup && speakerChar.colorMode === "custom" && isValidHex(speakerChar.accentColor)) {
    row.style.setProperty("--char-accent", speakerChar.accentColor);
    row.style.setProperty("--char-bubble", darkenHex(speakerChar.accentColor, 0.58));
  }

  const av = document.createElement("img"); av.className = "msg-avatar";
  av.src = role === "user" ? userAvatar : (senderAvatar || speakerChar?.avatar || "./avatar-female.png");
  const stack = document.createElement("div"); stack.className = "msg-stack";

  if (role === "model" && senderName) {
    const nm = document.createElement("span"); nm.className = "msg-sender-name"; nm.textContent = senderName; stack.appendChild(nm);
  }
  if (isCall) {
    const tag = document.createElement("span");
    tag.className = "msg-call-tag";
    tag.style.cssText = "font-size:11px;opacity:0.75;margin-bottom:2px;display:block;";
    tag.textContent = role === "user" ? "📞 語音通話（你）" : "📞 語音通話回覆";
    stack.appendChild(tag);
  }

  if (role === "user") {
    if (msgType === "thought") {
      const th = document.createElement("div");
      th.className = "msg-thought-bubble";
      th.textContent = `💭 想法：${text}`;
      stack.appendChild(th);
    } else if (msgType === "action") {
      const ac = document.createElement("div");
      ac.className = "msg-action";
      ac.textContent = `🎬 ${text}`;
      stack.appendChild(ac);
    } else {
      const b = document.createElement("div");
      b.className = "msg user";
      b.textContent = text;
      stack.appendChild(b);
    }
  } else {
    const { thoughts, speeches, actions } = parseModelSegments(text);

    if (thoughts.length) {
      const aboveBox = document.createElement("div");
      aboveBox.className = "msg-above-box";
      aboveBox.textContent = `💭 ${thoughts.join(" / ")}`;
      stack.appendChild(aboveBox);
    }

    if (speeches.length) {
      const b = document.createElement("div");
      b.className = "msg model";
      b.textContent = speeches.join("\n");
      stack.appendChild(b);
    }

    if (actions.length) {
      const belowBox = document.createElement("div");
      belowBox.className = "msg-below-box";
      belowBox.textContent = `🎬 ${actions.join(" / ")}`;
      stack.appendChild(belowBox);
    }

    if (cleanTextForSpeech(text)) {
      const readBtn = document.createElement("button");
      readBtn.type = "button";
      readBtn.className = "msg-read-btn";
      readBtn.dataset.speaking = "0";
      readBtn.textContent = "🔊 朗讀";
      readBtn.onclick = () => toggleChatReadAloud(text, speakerChar, readBtn);
      stack.appendChild(readBtn);
    }
  }

  row.appendChild(av); row.appendChild(stack); box.appendChild(row); box.scrollTop = box.scrollHeight;
}

function showLoadingPlane() {
  const box = document.getElementById("messages-container"), div = document.createElement("div");
  div.id = "loading-plane-indicator"; div.className = "loading-plane-row";
  div.innerHTML = `<img src="./loading-plane.png" class="loading-plane-img" alt="載入中"><span>正在傳送訊息...</span>`;
  box.appendChild(div); box.scrollTop = box.scrollHeight;
}
function hideLoadingPlane() { const el = document.getElementById("loading-plane-indicator"); if (el) el.remove(); }

function buildCharSystemPrompt(c, isVoiceCall = false) {
  const preset = getVoicePreset(c);
  const voiceRule = (!c.voice || c.voice === "auto")
    ? "嚴格還原該現實明星、電視劇、動漫或小說人物在原作中的真實聲線質感、說話節奏、常用語氣詞、稱謂與習慣口癖，絕不套用罐頭式客服或 AI 腔調。"
    : `聲線與語調風格為「${preset.label}（${preset.style}）」，說話節奏與語氣需貼合此風格，不生硬死板。`;
  const directorRule = c.voiceDirector
    ? `\n聲線導演指令（腔調、語速與情緒細節）：${c.voiceDirector}`
    : "";
  const callRule = isVoiceCall
    ? "\n3. 目前處於『語音通話』狀態：請直接針對使用者剛剛說的話自然回應，像真人講電話一樣簡短流暢（1~2句），不要使用*星號*動作描寫、想法標記或表情符號。"
    : "\n3. 若有內心想法請寫【想法：...】，若有動作神態請用*星號*包起，實際說出口的台詞單獨寫一行，保持簡潔自然。";
  return `你正在進行深度角色扮演：名字「${c.name}」、與對方關係「${c.relation || "至交好友"}」、背景與設定「${c.prompt}」。
核心規範：
1. ${voiceRule}，高度還原人物靈魂與情緒反應，絕不 OOC。${directorRule}
2. 禁止長篇大論或小作文，像真人用通訊軟體／電話聊天每次僅 1~3 句。${callRule}`;
}

async function callGemini(sysText, contents) {
  for (let i = 0; i < 3; i++) {
    const r = await fetch(PROXY, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ system_instruction: { parts: [{ text: sysText }] }, contents })
    });
    const d = await r.json();
    if (!d.error) return d.candidates[0].content.parts.map(p => p.text || "").join("");
    if (i < 2 && /high demand|overloaded|503|429/i.test(d.error.message || "")) await new Promise(res => setTimeout(res, 1200));
    else throw new Error(d.error.message || JSON.stringify(d.error));
  }
}

document.getElementById("chat-form").onsubmit = async (e) => {
  e.preventDefault();
  const inp = document.getElementById("message-input"), text = inp.value.trim();
  if (!text || !currentChar) return;

  const sendMode = USER_SEND_MODES[userSendModeIndex]?.key || "speech";
  const targetId = currentChar.id, targetChar = { ...currentChar };
  inp.value = "";
  addMsgUI("user", text, "", "", { msgType: sendMode });

  const col = collection(db, "users", currentUser.uid, "characters", targetId, "messages");
  await addDoc(col, { role: "user", text, msgType: sendMode, createdAt: serverTimestamp() });
  chatHistory.push({ role: "user", parts: [{ text: formatHistoryEntry({ role: "user", text, msgType: sendMode }) }] });
  showLoadingPlane();

  try {
    if (targetChar.isGroup) {
      const members = allCharsCache.filter(c => !c.isGroup && targetChar.members?.includes(c.id));
      const info = members.map(m => `- ${m.name}（${m.relation || "好友"}）：${m.prompt}`).join("\n");
      const raw = await callGemini(`多人LINE群組「${targetChar.name}」。成員：\n${info}\n安排1~3位成員簡短接話（每人1~2句）。嚴格只回傳JSON陣列：[{"name":"成員名字","text":"發言內容"}]`, chatHistory);
      hideLoadingPlane();
      const list = JSON.parse(raw.replace(/```json|```/g, "").trim());
      for (const item of list) {
        const m = members.find(x => x.name === item.name) || members[0];
        if (currentChar?.id === targetId) addMsgUI("model", item.text, m.name, m.avatar, { charObj: m });
        await addDoc(col, { role: "model", text: item.text, senderName: m.name, senderAvatar: m.avatar || "./avatar-female.png", createdAt: serverTimestamp() });
        chatHistory.push({ role: "model", parts: [{ text: `[${m.name}] ${item.text}` }] });
      }
    } else {
      const reply = await callGemini(buildCharSystemPrompt(targetChar, false), chatHistory);
      hideLoadingPlane();
      if (currentChar?.id === targetId) addMsgUI("model", reply, "", "", { charObj: targetChar });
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
    const reply = await callGemini(buildCharSystemPrompt(targetChar, false), [...chatHistory, { role: "user", parts: [{ text: hint }] }]);
    if (!reply || currentChar?.id !== targetId) return;
    addMsgUI("model", reply, "", "", { charObj: targetChar });
    await addDoc(collection(db, "users", currentUser.uid, "characters", targetId, "messages"), { role: "model", text: reply, createdAt: serverTimestamp() });
    chatHistory.push({ role: "model", parts: [{ text: reply }] });
    await setDoc(doc(db, "users", currentUser.uid, "characters", targetId), { updatedAt: serverTimestamp() }, { merge: true });
    loadChars();
  } catch (e) {}
}

// ==========================================
// 語音通話系統（即時顯示你說的話 + 立即送出 + 自動偵測 & 按住說話）
// ==========================================
let isCalling = false;
let isMuted = false;
let isHoldingPTT = false;
let isSpeakingTTS = false;
let recog = null;
let pauseTimer = null;
let pttBufferText = "";
let autoBufferText = "";
let turnSubmitting = false;
let lastLoggedVoiceTurn = "";

function setCallTranscriptUI(text) {
  const el = document.getElementById("call-user-transcript");
  if (!el) return;
  el.textContent = text ? `你說：${text}` : "你說：尚未聽到語音";
}

async function saveCallMessageToChat(targetId, role, text, charObj) {
  const cleanText = (text || "").trim();
  if (!cleanText || !currentUser || !targetId) return;
  if (currentChar?.id === targetId) {
    addMsgUI(role, cleanText, "", "", { isCall: true, msgType: "speech", charObj });
  }
  const col = collection(db, "users", currentUser.uid, "characters", targetId, "messages");
  await addDoc(col, { role, text: cleanText, msgType: "speech", isCall: true, createdAt: serverTimestamp() });
  chatHistory.push({ role, parts: [{ text: `（語音通話）${cleanText}` }] });
  await setDoc(doc(db, "users", currentUser.uid, "characters", targetId), { updatedAt: serverTimestamp() }, { merge: true });
}

function stopSpeechRecognitionSafe() {
  if (pauseTimer) { clearTimeout(pauseTimer); pauseTimer = null; }
  if (recog) {
    try { recog.onresult = null; recog.onerror = null; recog.onend = null; recog.stop(); } catch (e) {}
    recog = null;
  }
}

function speakCall(text) {
  if (!isCalling) return;
  const clean = cleanTextForSpeech(text);
  if (!clean) {
    if (!isMuted && !isHoldingPTT) startAutoListen();
    return;
  }

  stopChatReadAloud();
  stopSpeechRecognitionSafe();
  isSpeakingTTS = true;

  document.getElementById("call-status").textContent = "🔊 對方說話中...";
  document.getElementById("call-subtitle").textContent = clean;

  const synth = window.speechSynthesis;
  if (!synth) {
    isSpeakingTTS = false;
    if (!isMuted && !isHoldingPTT) startAutoListen();
    return;
  }

  let finished = false;
  let safetyTimer = null;

  const onDone = () => {
    if (finished) return;
    finished = true;
    if (safetyTimer) { clearTimeout(safetyTimer); safetyTimer = null; }
    isSpeakingTTS = false;
    if (!isCalling) return;
    if (isHoldingPTT) {
      document.getElementById("call-status").textContent = "🎙️ 按住說話中...";
    } else if (!isMuted) {
      startAutoListen();
    } else {
      document.getElementById("call-status").textContent = "🔇 已靜音（可按住說話或解除靜音）";
    }
  };

  try { synth.cancel(); } catch (e) {}

  const preset = getVoicePreset(currentChar);
  const utter = new SpeechSynthesisUtterance(clean);
  const chosenVoice = pickVoiceByLangAndGender(preset.lang, preset.gender, preset.preferredVoices);
  if (chosenVoice) {
    utter.voice = chosenVoice;
    utter.lang = chosenVoice.lang || preset.lang || "zh-TW";
  } else {
    utter.lang = preset.lang || "zh-TW";
  }

  utter.pitch = preset.pitch;
  utter.rate = preset.rate;
  utter.volume = 1.0;

  utter.onend = onDone;
  utter.onerror = onDone;

  const estMs = Math.min(25000, Math.max(4500, clean.length * 320 + 2500));
  safetyTimer = setTimeout(onDone, estMs);

  try {
    synth.speak(utter);
  } catch (err) {
    onDone();
  }
}

async function sendCallUtterance(userText) {
  const said = (userText || "").trim();
  if (!said || !isCalling || !currentChar || turnSubmitting) return;

  const turnSig = `${currentChar.id}:${said}`;
  if (lastLoggedVoiceTurn === turnSig) {
    autoBufferText = "";
    pttBufferText = "";
    return;
  }

  turnSubmitting = true;
  lastLoggedVoiceTurn = turnSig;
  autoBufferText = "";
  pttBufferText = "";
  stopSpeechRecognitionSafe();

  const targetId = currentChar.id;
  const targetChar = { ...currentChar };

  setCallTranscriptUI(said);
  document.getElementById("call-status").textContent = "💭 對方思考中...";
  document.getElementById("call-subtitle").textContent = "";

  try {
    await saveCallMessageToChat(targetId, "user", said, targetChar);

    const reply = await callGemini(buildCharSystemPrompt(targetChar, true), chatHistory);
    if (!isCalling) return;

    await saveCallMessageToChat(targetId, "model", reply, targetChar);
    loadChars();

    lastLoggedVoiceTurn = "";
    turnSubmitting = false;
    speakCall(reply);
  } catch (err) {
    lastLoggedVoiceTurn = "";
    turnSubmitting = false;
    if (!isCalling) return;
    document.getElementById("call-status").textContent = "⚠️ 連線失敗，請再說一次";
    document.getElementById("call-subtitle").textContent = err.message;
    setTimeout(() => {
      if (isCalling && !isMuted && !isHoldingPTT && !isSpeakingTTS) startAutoListen();
    }, 2000);
  }
}

function createRecognizer(mode) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    alert("此瀏覽器不支援語音辨識，請使用 Chrome 或 Safari");
    return null;
  }
  const r = new SR();
  r.lang = "zh-TW";
  r.continuous = true;
  r.interimResults = true;

  r.onresult = (e) => {
    if (!isCalling || isSpeakingTTS || turnSubmitting) return;
    let finalStr = "", interimStr = "";
    for (let i = 0; i < e.results.length; i++) {
      const t = e.results[i][0]?.transcript || "";
      if (e.results[i].isFinal) finalStr += t;
      else interimStr += t;
    }
    const combined = (finalStr + interimStr).trim();
    if (!combined) return;

    if (mode === "ptt") {
      pttBufferText = combined;
      setCallTranscriptUI(pttBufferText);
      document.getElementById("call-status").textContent = "🎙️ 按住說話中...（放開或按「立即送出」）";
    } else {
      autoBufferText = combined;
      setCallTranscriptUI(autoBufferText);
      document.getElementById("call-status").textContent = "🎙️ 正在聆聽...（停頓約 2 秒自動送出）";
      if (pauseTimer) clearTimeout(pauseTimer);
      pauseTimer = setTimeout(() => {
        if (autoBufferText.trim() && !isHoldingPTT && !turnSubmitting) {
          sendCallUtterance(autoBufferText);
        }
      }, 2000);
    }
  };

  r.onerror = (ev) => {
    if (!isCalling || turnSubmitting || isSpeakingTTS) return;
    if (ev.error === "not-allowed" || ev.error === "service-not-allowed") {
      document.getElementById("call-status").textContent = "⚠️ 請允許麥克風權限";
      return;
    }
    if (mode === "auto" && !isMuted && !isHoldingPTT) {
      setTimeout(() => {
        if (isCalling && !isMuted && !isHoldingPTT && !isSpeakingTTS && !turnSubmitting) startAutoListen();
      }, 600);
    }
  };

  r.onend = () => {
    if (!isCalling || turnSubmitting || isSpeakingTTS) return;
    if (mode === "auto") {
      if (autoBufferText.trim() && !isHoldingPTT) {
        sendCallUtterance(autoBufferText);
      } else if (!isMuted && !isHoldingPTT) {
        setTimeout(() => {
          if (isCalling && !isMuted && !isHoldingPTT && !isSpeakingTTS && !turnSubmitting) startAutoListen();
        }, 300);
      }
    } else if (mode === "ptt" && isHoldingPTT) {
      setTimeout(() => {
        if (isCalling && isHoldingPTT && !turnSubmitting) {
          try { r.start(); } catch (e) {}
        }
      }, 200);
    }
  };

  return r;
}

function startAutoListen() {
  if (!isCalling || isMuted || isHoldingPTT || isSpeakingTTS || turnSubmitting) return;
  stopSpeechRecognitionSafe();
  autoBufferText = "";
  recog = createRecognizer("auto");
  if (!recog) return;
  document.getElementById("call-status").textContent = "🎙️ 正在聆聽...（停頓約 2 秒自動送出）";
  try {
    recog.start();
  } catch (e) {}
}

function startPushToTalk() {
  if (!isCalling || isSpeakingTTS || turnSubmitting) return;
  isHoldingPTT = true;
  pttBufferText = "";
  stopSpeechRecognitionSafe();
  recog = createRecognizer("ptt");
  if (!recog) { isHoldingPTT = false; return; }
  document.getElementById("call-status").textContent = "🎙️ 按住說話中...（放開送出）";
  setCallTranscriptUI("聆聽中...");
  try {
    recog.start();
  } catch (e) {}
}

function endPushToTalk() {
  if (!isHoldingPTT) return;
  isHoldingPTT = false;
  const spoken = pttBufferText.trim();
  stopSpeechRecognitionSafe();

  if (spoken && isCalling && !turnSubmitting) {
    sendCallUtterance(spoken);
  } else if (isCalling && !turnSubmitting && !isSpeakingTTS) {
    setCallTranscriptUI("");
    if (!isMuted) startAutoListen();
    else document.getElementById("call-status").textContent = "🔇 已靜音（可再次按住說話）";
  }
}

document.getElementById("call-send-now-btn")?.addEventListener("click", () => {
  const pending = (pttBufferText || autoBufferText || "").trim();
  if (!pending) return alert("目前還沒有辨識到語音文字");
  isHoldingPTT = false;
  sendCallUtterance(pending);
});

async function speakCallOpening(targetChar) {
  if (!isCalling || !targetChar) return;
  document.getElementById("call-status").textContent = "📞 電話接通中...";
  try {
    const openPrompt = [...chatHistory, { role: "user", parts: [{ text: "（系統：語音通話剛接通，請用符合人設的口吻先自然打聲招呼，1~2句即可）" }] }];
    const opening = await callGemini(buildCharSystemPrompt(targetChar, true), openPrompt);
    if (!isCalling) return;
    await saveCallMessageToChat(targetChar.id, "model", opening, targetChar);
    loadChars();
    speakCall(opening);
  } catch (e) {
    if (isCalling && !isMuted) startAutoListen();
  }
}

document.getElementById("call-btn").onclick = () => {
  if (!currentChar || currentChar.isGroup) return;
  stopChatReadAloud();
  isCalling = true;
  isMuted = false;
  isHoldingPTT = false;
  isSpeakingTTS = false;
  turnSubmitting = false;
  lastLoggedVoiceTurn = "";
  autoBufferText = "";
  pttBufferText = "";

  if (window.speechSynthesis) {
    try { window.speechSynthesis.getVoices(); window.speechSynthesis.cancel(); } catch (e) {}
  }

  document.getElementById("call-avatar").src = currentChar.avatar || "./avatar-female.png";
  document.getElementById("call-char-name").textContent = currentChar.name;
  document.getElementById("call-subtitle").textContent = "";
  setCallTranscriptUI("");
  const muteBtn = document.getElementById("call-mute-btn");
  if (muteBtn) muteBtn.textContent = "🎙️ 麥克風開啟";
  document.getElementById("call-overlay").style.display = "flex";

  speakCallOpening({ ...currentChar });
};

document.getElementById("call-mute-btn").onclick = () => {
  isMuted = !isMuted;
  document.getElementById("call-mute-btn").textContent = isMuted ? "🔇 已靜音" : "🎙️ 麥克風開啟";
  if (isMuted) {
    if (!isHoldingPTT) stopSpeechRecognitionSafe();
    document.getElementById("call-status").textContent = "🔇 已靜音（仍可按住說話或聽對方講話）";
  } else if (!isSpeakingTTS && !turnSubmitting && !isHoldingPTT) {
    startAutoListen();
  }
};

const pttBtn = document.getElementById("call-ptt-btn");
if (pttBtn) {
  pttBtn.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    startPushToTalk();
  });
  pttBtn.addEventListener("pointerup", (e) => {
    e.preventDefault();
    endPushToTalk();
  });
  pttBtn.addEventListener("pointercancel", () => endPushToTalk());
  pttBtn.addEventListener("pointerleave", () => {
    if (isHoldingPTT) endPushToTalk();
  });
}

document.getElementById("call-hangup-btn").onclick = () => {
  isCalling = false;
  isMuted = false;
  isHoldingPTT = false;
  isSpeakingTTS = false;
  turnSubmitting = false;
  lastLoggedVoiceTurn = "";
  autoBufferText = "";
  pttBufferText = "";
  stopSpeechRecognitionSafe();
  if (window.speechSynthesis) {
    try { window.speechSynthesis.cancel(); } catch (e) {}
  }
  document.getElementById("call-overlay").style.display = "none";
};

document.getElementById("settings-btn").onclick = () => {
  setUserAv(userAvatar);
  syncSettingsThemeInputs();
  document.getElementById("settings-modal").classList.add("active");
};
document.getElementById("cancel-key-btn").onclick = () => {
  applyTheme(userTheme, userCustomColors);
  document.getElementById("settings-modal").classList.remove("active");
};
document.getElementById("save-key-btn").onclick = async () => {
  userAvatar = document.getElementById("user-avatar-input").value;
  userTheme = document.getElementById("theme-preset-select")?.value || "hazy-blue";
  userCustomColors = {
    primary: document.getElementById("color-primary")?.value || userCustomColors.primary,
    bgDark: document.getElementById("color-bg-dark")?.value || userCustomColors.bgDark,
    userBubble: document.getElementById("color-user-bubble")?.value || userCustomColors.userBubble,
    modelBubble: document.getElementById("color-model-bubble")?.value || userCustomColors.modelBubble
  };
  applyTheme(userTheme, userCustomColors);
  await setDoc(doc(db, "users", currentUser.uid), { userAvatar, userTheme, userCustomColors }, { merge: true });
  document.getElementById("settings-modal").classList.remove("active");
  if (currentChar) selectChar(currentChar);
};

document.getElementById("clear-chat-btn").onclick = async () => {
  if (!currentChar || !confirm("確定清空所有對話紀錄？")) return;
  stopChatReadAloud();
  const snap = await getDocs(collection(db, "users", currentUser.uid, "characters", currentChar.id, "messages"));
  for (const d of snap.docs) await deleteDoc(d.ref);
  document.getElementById("messages-container").innerHTML = ""; chatHistory = [];
};
document.getElementById("cancel-char-btn").onclick = () => document.getElementById("char-modal").classList.remove("active");
document.getElementById("cancel-group-btn").onclick = () => document.getElementById("group-modal").classList.remove("active");
document.getElementById("open-sidebar-btn").onclick = () => document.getElementById("sidebar").classList.add("open");
document.getElementById("close-sidebar-btn").onclick = () => document.getElementById("sidebar").classList.remove("open");
