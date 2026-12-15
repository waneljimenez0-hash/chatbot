"use strict";
/* JARVIS OGEXEIS — app.js (para el index.html "JARVIS NEO V1.0").
   La clave de Gemini NO va en el código: se pega en la pestaña Memoria
   y queda guardada solo en este teléfono. */
// Letrero de diagnóstico en la pantalla de inicio (muestra errores si algo falla)
const setVer = t => { const v = document.getElementById("ver"); if (v) v.textContent = t; };
setVer("Versión 7 · jv1 cargó, falta jv2…");
window.addEventListener("error", e => setVer("Error: " + e.message));
const FIREBASE_CONFIG = {
  apiKey: "AIzaSyDdHk22BxV7B5yw-XKue0E1QEhlyo_PpzU",
  authDomain: "jarvis-e9d44.firebaseapp.com",
  projectId: "jarvis-e9d44",
  storageBucket: "jarvis-e9d44.firebasestorage.app",
  messagingSenderId: "556893034604",
  appId: "1:556893034604:web:9f001ad37184023c3e2049"
};
// Se prueban en orden; si un modelo no existe (404) pasa al siguiente.
const MODELS = ["gemini-3.7-flash", "gemini-3.6-flash", "gemini-3.5-flash"];

const $ = i => document.getElementById(i);
const money = n => new Intl.NumberFormat("es-DO", { style: "currency", currency: "DOP" }).format(Number(n) || 0);
const read = k => { try { const v = JSON.parse(localStorage.getItem(k)); return Array.isArray(v) ? v : []; } catch { return []; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { toast("No se pudo guardar."); } };
const uid = () => crypto.randomUUID ? crypto.randomUUID() : "jv-" + Date.now() + Math.random().toString(16).slice(2);
const getKey = () => { try { return localStorage.getItem("jarvis-gemini-key") || ""; } catch { return ""; } };

let products = read("jarvis-products"), movements = read("jarvis-movements");
let history = read("jarvis-history"), memories = read("jarvis-memories");
let db = null, userId = null, cloud = { state: "init", note: "" };
let sending = false, recognition = null, listening = false;

function toast(msg) {
  let el = $("toast");
  if (!el) { el = document.createElement("div"); el.id = "toast"; el.className = "toast"; document.body.append(el); }
  el.textContent = msg; el.classList.add("show");
  clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove("show"), 3200);
}
function refreshStatus() {
  const s = cloud.state;
  $("statusText").textContent = s === "ok" ? "EN LÍNEA" : s === "fail" ? "MODO LOCAL" : "INICIANDO";
  $("subStatus").textContent = !getKey() ? "Falta la clave de Gemini."
    : s === "ok" ? "Listo. Chat y memoria en la nube." : s === "fail" ? cloud.note : "Conectando con la nube…";
}
const setOrb = s => { const o = document.querySelector(".orb"); if (o) o.className = "orb" + (s ? " " + s : ""); };
function showTab(n) {
  document.querySelectorAll(".tab").forEach(b => b.classList.toggle("active", b.dataset.tab === n));
  document.querySelectorAll(".panel").forEach(p => p.classList.toggle("active", p.id === "panel-" + n));
}

/* Chat */
const chatRef = () => db.collection("users").doc(userId).collection("chat");
function addMessage(role, text, persist = true) {
  const box = document.createElement("div"); box.className = "message " + role;
  const who = document.createElement("span"); who.className = "who"; who.textContent = role === "user" ? "TÚ" : "JARVIS";
  const p = document.createElement("p"); p.textContent = String(text ?? "");
  box.append(who, p);
  const c = $("chatMessages"); c.append(box); c.scrollTop = c.scrollHeight;
  if (persist) {
    const e = { role, text: p.textContent, at: Date.now() };
    history = [...history, e].slice(-200); write("jarvis-history", history);
    if (db) chatRef().add(e).catch(console.warn);
  }
  return box;
}
function restoreChat() {
  $("chatMessages").replaceChildren();
  if (!history.length) { addMessage("bot", "Sistema preparado. ¿En qué puedo ayudarte?", false); return; }
  history.slice(-80).forEach(m => addMessage(m.role === "user" ? "user" : "bot", m.text, false));
}

/* Voz */
function speak(text) {
  if (!("speechSynthesis" in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(String(text).slice(0, 1600));
  const vs = speechSynthesis.getVoices().filter(v => /^es/i.test(v.lang));
  const v = vs.find(x => /male|jorge|pablo|diego|raul|raúl|carlos|miguel|antonio/i.test(x.name))
    || vs.find(x => !/female|sabina|helena|lucia|lucía/i.test(x.name)) || vs[0];
  u.lang = v ? v.lang : "es-DO"; if (v) u.voice = v;
  u.rate = 0.94; u.pitch = 0.82;
  u.onstart = () => setOrb("habla"); u.onend = u.onerror = () => setOrb("");
  speechSynthesis.speak(u);
}
function setupVoice() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition, hint = $("voiceHint");
  if (!SR) { hint.textContent = "Dictado no disponible aquí. Usa Chrome o escribe."; $("micBtn").disabled = true; return; }
  recognition = new SR(); recognition.lang = "es-DO"; recognition.interimResults = false;
  recognition.onstart = () => { listening = true; setOrb("escucha"); hint.textContent = "Te escucho…"; };
  recognition.onend = () => { listening = false; if (document.querySelector(".orb.escucha")) setOrb(""); hint.textContent = "Micrófono listo."; };
  recognition.onerror = e => {
    const m = e.error === "not-allowed" ? "Permite el micrófono en Chrome." : e.error === "no-speech" ? "No te escuché. Intenta otra vez." : "Error de micrófono: " + e.error;
    hint.textContent = m; toast(m);
  };
  recognition.onresult = e => { const t = e.results?.[0]?.[0]?.transcript?.trim(); if (t) sendMessage(t); };
  $("micBtn").addEventListener("click", () => {
    if (!window.isSecureContext) return toast("El micrófono necesita HTTPS.");
    if (listening) return recognition.stop();
    try { recognition.start(); } catch { toast("Espera un momento y toca otra vez."); }
  });
}

/* Firebase */
async function initFirebase() {
  let step = "cargar Firebase";
  try {
    if (!window.firebase) throw new Error("no cargaron los scripts de Firebase");
    if (!firebase.apps.length) firebase.initializeApp(FIREBASE_CONFIG);
    step = "login anónimo";
    const auth = firebase.auth();
    await auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL);
    userId = (auth.currentUser || (await auth.signInAnonymously()).user).uid;
    db = firebase.firestore();
    step = "memorias";
    const mRef = db.collection("users").doc(userId).collection("memories");
    const mSnap = await mRef.orderBy("createdAt", "desc").limit(100).get();
    if (mSnap.size) memories = mSnap.docs.map(d => ({ id: d.id, text: d.data().text, createdAt: d.data().createdAt }));
    else for (const m of memories) m.id = (await mRef.add({ text: m.text, createdAt: m.createdAt || Date.now() })).id;
    write("jarvis-memories", memories); renderMemories();
    step = "chat";
    const cSnap = await chatRef().orderBy("at", "desc").limit(100).get();
    if (cSnap.size) { history = cSnap.docs.map(d => d.data()).reverse(); write("jarvis-history", history); restoreChat(); }
    else for (const m of history.slice(-100)) await chatRef().add(m);
    cloud = { state: "ok", note: "" };
  } catch (e) {
    console.warn(step, e);
    cloud = { state: "fail", note: `Sin nube (falló en ${step}: ${e.code || e.message}). El chat funciona en este teléfono.` };
  }
  refreshStatus();
}
async function saveMemory(text) {
  const m = { id: uid(), text, createdAt: Date.now() };
  memories = [m, ...memories].slice(0, 100); write("jarvis-memories", memories); renderMemories();
  if (!db) return false;
  try {
    m.id = (await db.collection("users").doc(userId).collection("memories").add({ text, createdAt: m.createdAt })).id;
    write("jarvis-memories", memories); renderMemories(); return true;
  } catch (e) { console.warn(e); return false; }
}

/* Gemini */
function contents() {
  const out = [];
  for (const m of history.slice(-30)) {
    const role = m.role === "user" ? "user" : "model";
    if (out.length && out[out.length - 1].role === role) out[out.length - 1].parts[0].text += "\n" + m.text;
    else out.push({ role, parts: [{ text: m.text }] });
  }
  while (out.length && out[0].role !== "user") out.shift();
  return out;
}
async function askGemini() {
  const sistema = "Eres JARVIS, asistente de OGEXEIS, una tienda en República Dominicana. Hablas dominicano, corto y directo. Llamas al usuario \"jefe\". Moneda: RD$.\n" +
    "Tienes memoria permanente: recibes los recuerdos guardados y el historial reciente. Si el jefe dice \"recuerda que...\", \"guarda...\" o \"anota...\", la app lo guarda. Nunca digas que no puedes guardar información ni conversaciones." +
    (memories.length ? "\n\nRECUERDOS:\n" + memories.map(m => "- " + m.text).join("\n") : "");
  let error = "Error de conexión";
  for (const model of MODELS) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(getKey())}`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: sistema }] }, contents: contents() })
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) return (data.candidates?.[0]?.content?.parts || []).map(p => p.text || "").join("").trim() || "No pude responder eso, jefe.";
    error = data.error?.message || "Error " + res.status;
    if (res.status !== 404) break;
  }
  const bad = /api key/i.test(error);
  const err = new Error(bad ? "La clave de Gemini no es válida." : error); err.badKey = bad;
  throw err;
}
async function sendMessage(raw) {
  const message = String(raw ?? "").trim();
  if (!message || sending) return;
  $("messageInput").value = "";
  addMessage("user", message);
  const cmd = message.match(/^(recuerda|guarda|anota)\s+(que\s+)?([\s\S]+)/i);
  if (cmd) {
    const r = (await saveMemory(cmd[3].trim())) ? "Anotado en la nube, jefe." : "Anotado en este teléfono, jefe.";
    addMessage("bot", r); speak(r); return;
  }
  if (!getKey()) { showLogin(); return; }
  sending = true; $("sendBtn").disabled = true; setOrb("piensa");
  const pending = addMessage("bot", "Pensando…", false);
  try { const a = await askGemini(); addMessage("bot", a); speak(a); }
  catch (e) {
    if (e.badKey) { try { localStorage.removeItem("jarvis-gemini-key"); } catch {} refreshStatus(); showLogin("Esa clave no funcionó. Pega una nueva."); }
    else addMessage("bot", "No pude conectar con la IA: " + e.message, false);
  }
  finally { pending.remove(); sending = false; $("sendBtn").disabled = false; setOrb(""); }
}