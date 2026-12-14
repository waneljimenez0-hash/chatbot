"use strict";

const FIREBASE_CONFIG = {
  apiKey: "AIzaSyDdHk22BxV7B5yw-XKue0E1QEhlyo_PpzU",
  authDomain: "jarvis-e9d44.firebaseapp.com",
  projectId: "jarvis-e9d44",
  storageBucket: "jarvis-e9d44.firebasestorage.app",
  messagingSenderId: "556893034604",
  appId: "1:556893034604:web:9f001ad37184023c3e2049"
};

let GEMINI_API_KEY = "";

const $ = id => document.getElementById(id);
const money = n => new Intl.NumberFormat("es-DO", {
  style: "currency", currency: "DOP", maximumFractionDigits: 2
}).format(Number(n) || 0);
const read = (key, fallback = []) => {
  try { const v = JSON.parse(localStorage.getItem(key) || "null"); return Array.isArray(v) ? v : fallback; }
  catch { return fallback; }
};
const write = (key, value) => {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; }
  catch (e) { console.error("Almacenamiento:", e); toast("No se pudo guardar."); return false; }
};
const id = () => (crypto.randomUUID ? crypto.randomUUID() : `jv-${Date.now()}-${Math.random().toString(16).slice(2)}`);
const safeText = value => String(value ?? "");

let products = read("jarvis-products");
let movements = read("jarvis-movements");
let history = read("jarvis-history");
let memories = read("jarvis-memories");
let db = null, userId = null, recognition = null, listening = false;
let voiceEnabled = true, currentUtterance = null;

function toast(message) {
  const el = $("toast");
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove("show"), 2600);
}
function setCallState(state, message = "") {
  $("callState").textContent = state;
  $("callText").textContent = message;
  $("orb").className = "orb " + (state === "Escuchando…" ? "escucha" : state === "Pensando…" ? "piensa" : state === "Hablando…" ? "habla" : "");
}
function showView(name) {
  document.querySelectorAll(".tab").forEach(b => b.classList.toggle("active", b.dataset.view === name));
  document.querySelectorAll(".view").forEach(v => v.classList.toggle("active", v.id === `view-${name}`));
}

function chatRef() {
  return db.collection("users").doc(userId).collection("chat");
}
function addMessage(role, text, persist = true) {
  const box = document.createElement("div");
  box.className = `message ${role}`;
  const who = document.createElement("span");
  who.className = "who";
  who.textContent = role === "user" ? "TÚ" : "JARVIS";
  const body = document.createElement("div");
  body.textContent = safeText(text);
  box.append(who, body);
  $("messages").append(box);
  $("messages").scrollTop = $("messages").scrollHeight;
  if (persist) {
    const entry = { role, text: safeText(text), at: Date.now() };
    history.push(entry);
    history = history.slice(-200);
    write("jarvis-history", history);
    if (db && userId) chatRef().add(entry).catch(e => console.warn(e));
  }
}
function restoreChat() {
  $("messages").innerHTML = "";
  if (!history.length) {
    addMessage("bot", "Sistema operativo. A sus órdenes, jefe. ¿En qué puedo ayudarle?", false);
    return;
  }
  history.slice(-80).forEach(m => addMessage(m.role === "user" ? "user" : "bot", m.text, false));
}

function chooseSpanishMaleVoice() {
  const voices = speechSynthesis.getVoices();
  const spanish = voices.filter(v => /^es([-_]|$)/i.test(v.lang));
  const maleHints = /male|mascul|jorge|pablo|diego|raul|raúl|alvaro|álvaro|carlos|andres|andrés|miguel|antonio/i;
  return spanish.find(v => maleHints.test(v.name)) ||
         spanish.find(v => !/female|mujer|sabina|helena|lucia|lucía/i.test(v.name)) ||
         voices.find(v => /^es/i.test(v.lang)) || null;
}
function speak(text) {
  if (!voiceEnabled || !("speechSynthesis" in window)) return;
  speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(safeText(text).slice(0, 1600));
  utterance.lang = "es-DO";
  utterance.rate = 0.94;
  utterance.pitch = 0.82;
  const voice = chooseSpanishMaleVoice();
  if (voice) { utterance.voice = voice; utterance.lang = voice.lang; }
  currentUtterance = utterance;
  utterance.onstart = () => { setCallState("Hablando…", "JARVIS está respondiendo."); };
  utterance.onend = () => { setCallState("JARVIS listo", "Toca el micrófono para hablar."); currentUtterance = null; };
  utterance.onerror = () => { setCallState("JARVIS listo", "Voz no disponible."); currentUtterance = null; };
  speechSynthesis.speak(utterance);
}
if ("speechSynthesis" in window) speechSynthesis.onvoiceschanged = () => chooseSpanishMaleVoice();

async function initFirebase() {
  let step = "inicio";
  try {
    step = "cargar Firebase";
    if (!window.firebase) throw new Error("Revisa los scripts de Firebase");
    if (!firebase.apps.length) firebase.initializeApp(FIREBASE_CONFIG);
    step = "login anónimo";
    await firebase.auth().setPersistence(firebase.auth.Auth.Persistence.LOCAL);
    const credential = firebase.auth().currentUser ? { user: firebase.auth().currentUser } : await firebase.auth().signInAnonymously();
    userId = credential.user.uid;
    db = firebase.firestore();
    step = "leer memorias";
    const ref = db.collection("users").doc(userId).collection("memories");
    const snap = await ref.orderBy("createdAt", "desc").limit(100).get();
    const cloud = snap.docs.map(d => ({ id: d.id, text: d.data().text, createdAt: d.data().createdAt || Date.now() }));
    if (cloud.length) { memories = cloud; write("jarvis-memories", memories); }
    renderMemories();
    step = "leer chat";
    const chatSnap = await chatRef().orderBy("at", "desc").limit(100).get();
    const cloudChat = chatSnap.docs.map(d => d.data()).reverse();
    if (cloudChat.length) { history = cloudChat; write("jarvis-history", history); }
    restoreChat();
  } catch (error) {
    console.warn("Firebase:", step, error);
  }
}

async function saveMemory(text) {
  const item = { id: id(), text, createdAt: Date.now() };
  memories.unshift(item);
  memories = memories.slice(0, 100);
  write("jarvis-memories", memories);
  renderMemories();
  if (db && userId) {
    try {
      const ref = await db.collection("users").doc(userId).collection("memories").add({ text, createdAt: item.createdAt });
      item.id = ref.id;
      write("jarvis-memories", memories);
      renderMemories();
      return true;
    } catch (e) { console.warn(e); }
  }
  return false;
}

async function sendMessage(raw) {
  const message = safeText(raw).trim();
  if (!message || !GEMINI_API_KEY || $("sendBtn").disabled) return;
  $("chatInput").value = "";
  addMessage("user", message);
  const cmd = message.match(/^(recuerda|guarda|anota)\s+(que\s+)?(.+)/i);
  if (cmd) {
    const ok = await saveMemory(cmd[3]);
    const reply = ok ? "Anotado en la nube, jefe." : "Anotado localmente.";
    addMessage("bot", reply);
    speak(reply);
    return;
  }
  $("sendBtn").disabled = true;
  setCallState("Pensando…", "Procesando…");
  const pending = document.createElement("div");
  pending.className = "message bot";
  pending.textContent = "Pensando…";
  pending.id = "pendingMessage";
  $("messages").append(pending);
  try {
    const sistema = `Eres JARVIS, asistente de OGEXEIS, tienda en República Dominicana. Hablas dominicano, corto y directo. Llamas al usuario "jefe". Moneda: RD$.${memories.length ? "\nRECUERDOS:\n" + memories.map(m => "- " + m.text).join("\n") : ""}`;
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${GEMINI_API_KEY}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: sistema }] },
        contents: [{ parts: [{ text: message }] }]
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error?.message || "Error de conexión");
    const answer = data.candidates?.[0]?.content?.parts?.[0]?.text || "No pude responder eso, jefe.";
   
