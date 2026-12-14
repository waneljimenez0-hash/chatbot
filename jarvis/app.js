"use strict";

/* JARVIS OGEXEIS — app.js
   La clave se pide al entrar, no va en el código
*/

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
  if (!el) return;
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove("show"), 2600);
}
function setStatus(main, sub) {
  const st = $("statusText"), ss = $("subStatus");
  if (st) st.textContent = main;
  if (ss) ss.textContent = sub;
}
function setCallState(state, message = "") {
  const cs = $("callState"), ct = $("callText"), orb = $("orb");
  if (cs) cs.textContent = state;
  if (ct) ct.textContent = message;
  if (orb) orb.className = "orb " + (state === "Escuchando…" ? "escucha" : state === "Pensando…" ? "piensa" : state === "Hablando…" ? "habla" : "");
}
function showView(name) {
  document.querySelectorAll(".tab").forEach(b => b.classList.toggle("active", b.dataset.view === name));
  document.querySelectorAll(".view").forEach(v => v.classList.toggle("active", v.id === `view-${name}`));
}

/* 🔑 PANTALLA DE CLAVE */
function showKeyScreen() {
  const overlay = document.createElement("div");
  overlay.style.cssText = `
    position: fixed; top: 0; left: 0; width: 100%; height: 100%;
    background: rgba(0,0,0,0.9); display: flex; align-items: center; justify-content: center;
    z-index: 9999;
  `;
  overlay.innerHTML = `
    <div style="background: #0a1628; border: 2px solid #00ccff; border-radius: 16px; padding: 32px; max-width: 90%; width: 400px; text-align: center; color: white; box-shadow: 0 0 30px #00ccff50;">
      <h2 style="margin-top: 0; color: #00ccff;">🔐 Bienvenido a JARVIS</h2>
      <p style="opacity: 0.8;">Escribe tu clave de Gemini para comenzar</p>
      <input type="password" id="geminiKeyInput" placeholder="Pega tu clave aquí"
        style="width: 100%; padding: 12px; margin: 16px 0; border-radius: 8px; border: 1px solid #00ccff80; background: #050c18; color: white; font-size: 14px; box-sizing: border-box;">
      <button id="startJarvis" style="background: #00ccff; color: #000; border: none; padding: 12px 32px; border-radius: 8px; font-weight: bold; font-size: 16px; cursor: pointer;">Iniciar Jarvis</button>
    </div>
  `;
  document.body.appendChild(overlay);
  $("startJarvis").addEventListener("click", () => {
    const input = $("geminiKeyInput");
    const key = input.value.trim();
    if (!key) { alert("Por favor escribe tu clave"); return; }
    GEMINI_API_KEY = key;
    overlay.remove();
    initFirebase();
  });
  $("geminiKeyInput").addEventListener("keypress", e => {
    if (e.key === "Enter") $("startJarvis").click();
  });
}

/* Chat */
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
  $("messages").appendChild(box);
  box.appendChild(who);
  box.appendChild(body);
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
  const msgs = $("messages");
  if (msgs) msgs.innerHTML = "";
  if (!history.length) {
    addMessage("bot", "Sistema operativo. A sus órdenes, jefe. ¿En qué puedo ayudarle?", false);
    return;
  }
  history.slice(-80).forEach(m => addMessage(m.role === "user" ? "user" : "bot", m.text, false));
}

/* Voz */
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

/* Firebase */
async function initFirebase() {
  let step = "inicio";
  try {
    step = "cargar Firebase";
    if (!window.firebase) throw new Error("Revisa los <script> de Firebase en tu index.html");
    if (!firebase.apps.length) firebase.initializeApp(FIREBASE_CONFIG);

    step = "login anónimo";
    await firebase.auth().setPersistence(firebase.auth.Auth.Persistence.LOCAL);
    const credential = firebase.auth().currentUser
      ? { user: firebase.auth().currentUser }
      : await firebase.auth().signInAnonymously();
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

    setStatus("EN LÍNEA", "Sistema listo. ¡Habla cuando quieras!");
  } catch (error) {
    console.warn("Firebase:", step, error);
    setStatus("MODO LOCAL", `Sin conexión a nube: ${error.message}`);
  }
}

/* Guardar recuerdo */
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
  const chatInput = $("chatInput"), sendBtn = $("sendBtn");
  if (!message || !GEMINI_API_KEY || sendBtn?.disabled) return;
  if (chatInput) chatInput.value = "";
  addMessage("user", message);

  /* Comando de memoria */
  const cmd = message.match(/^(recuerda|guarda|anota)\s+(que\s+)?(.+)/i);
  if (cmd) {
    const ok = await saveMemory(cmd[3]);
    const reply = ok ? "Anotado en la nube, jefe." : "Anotado localmente.";
    addMessage("bot", reply);
    speak(reply);
    return;
  }

  if (sendBtn) sendBtn.disabled = true;
  setCallState("Pensando…", "Procesando…");
  
  const pending = document.createElement("div");
  pending.className = "message bot";
  pending.textContent = "Pensando…";
  pending.id = "pendingMessage";
  const msgs = $("messages");
  if (msgs) msgs.appendChild(pending);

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
    addMessage("bot", answer);
    speak(answer);
  } catch (error) {
    addMessage("bot", `Error: ${error.message}`);
    setCallState("Listo", "Inténtalo de nuevo");
  } finally {
    const pend = $("pendingMessage");
    if (pend) pend.remove();
    if (sendBtn) sendBtn.disabled = false;
  }
}

/* Reconocimiento de voz */
function setupVoice() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const voiceHint = $("voiceHint"), btnMic = $("btnMic"), btnCallMic = $("btnCallMic");
  if (!SpeechRecognition) {
    if (voiceHint) voiceHint.textContent = "Usa Chrome para hablar.";
    if (btnMic) btnMic.disabled = true;
    return;
  }
  recognition = new SpeechRecognition();
  recognition.lang = "es-DO";
  recognition.continuous = false;
  recognition.interimResults = false;
  recognition.onstart = () => {
    listening = true;
    if (btnMic) btnMic.classList.add("recording");
    if (voiceHint) voiceHint.textContent = "Te escuchando…";
    setCallState("Escuchando…", "Habla ahora.");
  };
  recognition.onend = () => {
    listening = false;
    if (btnMic) btnMic.classList.remove("recording");
    if (voiceHint) voiceHint.textContent = "Micrófono listo.";
    setCallState("Listo", "Toca el micrófono para hablar.");
  };
  recognition.onerror = event => {
    const msg = event.error === "not-allowed" ? "Permite el micrófono." :
      event.error === "no-speech" ? "No escuché nada." : "Error de micrófono.";
    if (voiceHint) voiceHint.textContent = msg;
  };
  recognition.onresult = event => {
    const spoken = event.results?.[0]?.[0]?.transcript?.trim();
    if (spoken) sendMessage(spoken);
  };
  const startListening = () => {
    if (!window.isSecureContext) { alert("Necesitas HTTPS para usar el micrófono."); return; }
    if (listening) { recognition.stop(); return; }
    try { recognition.start(); }
    catch { if (voiceHint) voiceHint.textContent = "Espera un momento."; }
  };
  if (btnMic) btnMic.addEventListener("click", startListening);
  if (btnCallMic) btnCallMic.addEventListener("click", startListening);
}

/* Inventario */
function renderProducts() {
  const pc = $("productCount"), sv = $("stockValue"), pl = $("productList");
  if (pc) pc.textContent = `${products.length} productos`;
  if (sv) sv.textContent = money(products.reduce((sum, p) => sum + Number(p.qty || 0) * Number(p.cost || 0), 0));
  if (!pl) return;
  pl.innerHTML = "";
  if (!products.length) { pl.textContent = "Sin productos registrados."; return; }
  products.slice().reverse().forEach(p => {
    const item = document.createElement("div"); item.className = "item";
    item.innerHTML = `
      <div>
        <strong>${p.name}</strong><br>
        <small>${p.qty} · Costo ${money(p.cost)} · Venta ${money(p.price)}</small>
      </div>
      <button class="danger" data-delete="${p.id}">Borrar</button>
    `;
    pl.appendChild(item);
  });
}
const productForm = $("productForm");
if (productForm) productForm.addEventListener("submit", e => {
  e.preventDefault();
  const name = $("productName")?.value.trim();
  const price = Number($("productPrice")?.value);
  const cost = Number($("productCost")?.value);
  const qty = Number($("productQty")?.value);
  if (!name || !price || !cost || !qty) return toast("Completa todos los campos.");
  products.push({ id: id(), name, price, cost, qty: Math.trunc(qty), createdAt: Date.now() });
  write("jarvis-products", products);
  e.target.reset();
  renderProducts();
  toast("Producto guardado.");
});
const productList = $("productList");
if (productList) productList.addEventListener("click", e => {
  if (e.target.dataset.delete) {
    products = products.filter(p => p.id !== e.target.dataset.delete);
    write("jarvis-products", products);
    renderProducts();
  }
});

/* Contabilidad */
function renderMovements() {
  const totalIn = movements.filter(m => m.type === "ingreso").reduce((s,m) => s + Number(m.amount), 0);
  const totalOut = movements.filter(m => m.type === "gasto").reduce((s,m) => s + Number(m.amount), 0);
  const it = $("incomeTotal"), et = $("expenseTotal"), bt = $("balanceTotal"), ml = $("movementList");
  if (it) it.textContent = money(totalIn);
  if (et) et.textContent = money(totalOut);
  if (bt) bt.textContent = money(totalIn - totalOut);
  if (!ml) return;
  ml.innerHTML = "";
  if (!movements.length) { ml.textContent = "Sin movimientos registrados."; return; }
  movements.slice().reverse
