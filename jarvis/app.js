"use strict";

/* JARVIS OGEXEIS — app.js
   Chat IA mediante /api/chat, inventario, contabilidad, memoria y chat en Firebase
   y voz del navegador.
*/
const FIREBASE_CONFIG = {
  apiKey: "AIzaSyDdHk22BxV7B5yw-XKue0E1QEhlyo_PpzU",
  authDomain: "jarvis-e9d44.firebaseapp.com",
  projectId: "jarvis-e9d44",
  storageBucket: "jarvis-e9d44.firebasestorage.app",
  messagingSenderId: "556893034604",
  appId: "1:556893034604:web:9f001ad37184023c3e2049"
};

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
  catch (e) { console.error("Almacenamiento:", e); toast("No se pudo guardar. Espacio del navegador lleno."); return false; }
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
function setStatus(main, sub) {
  $("statusText").textContent = main;
  $("subStatus").textContent = sub;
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
  box.append(who, body);
  $("messages").append(box);
  $("messages").scrollTop = $("messages").scrollHeight;
  if (persist) {
    const entry = { role, text: safeText(text), at: Date.now() };
    history.push(entry);
    history = history.slice(-200);
    write("jarvis-history", history);
    if (db && userId) {
      chatRef().add(entry).catch(e => console.warn("Chat no sincronizó:", e));
    }
  }
}
function restoreChat() {
  $("messages").replaceChildren();
  if (!history.length) {
    addMessage("bot", "Javier AI operativo. A sus órdenes, jefe. ¿Cuál es nuestra próxima misión?", false);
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
  utterance.onerror = () => { setCallState("JARVIS listo", "La voz del dispositivo no pudo reproducirse."); currentUtterance = null; };
  speechSynthesis.speak(utterance);
}
if ("speechSynthesis" in window) speechSynthesis.onvoiceschanged = () => chooseSpanishMaleVoice();

/* Firebase */
async function initFirebase() {
  let step = "inicio";
  try {
    step = "cargar Firebase";
    if (!window.firebase) throw new Error("No cargó Firebase (revisa los <script> en index.html)");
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
    if (cloud.length) {
      memories = cloud;
      write("jarvis-memories", memories);
    } else if (memories.length) {
      for (const item of memories) {
        const saved = await ref.add({ text: item.text, createdAt: item.createdAt || Date.now() });
        item.id = saved.id;
      }
      write("jarvis-memories", memories);
    }
    renderMemories();

    step = "leer chat";
    const chatSnap = await chatRef().orderBy("at", "desc").limit(100).get();
    const cloudChat = chatSnap.docs.map(d => d.data()).reverse();
    if (cloudChat.length) {
      history = cloudChat;
      write("jarvis-history", history);
      restoreChat();
    } else if (history.length) {
      for (const m of history.slice(-100)) await chatRef().add(m);
    }

    setStatus("EN LÍNEA", "Memoria y chat en la nube conectados.");
  } catch (error) {
    console.warn("Firebase falló en:", step, error);
    const code = error.code || error.message || "desconocido";
    setStatus("MODO LOCAL", `Falló en "${step}": ${code}`);
  }
}

/* Guardar recuerdo (usado por el comando "recuerda que...") */
async function saveMemory(text) {
  const item = { id: id(), text, createdAt: Date.now() };
  memories.unshift(item);
  memories = memories.slice(0, 100);
  write("jarvis-memories", memories);
  renderMemories();
  if (db && userId) {
    try {
      const ref = await db.collection("users").doc(userId).collection("memories")
        .add({ text, createdAt: item.createdAt });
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
  if (!message || $("sendBtn").disabled) return;
  $("chatInput").value = "";
  addMessage("user", message);

  /* Comando: "recuerda que ...", "guarda ...", "anota ..." */
  const cmd = message.match(/^(recuerda|guarda|anota)\s+(que\s+)?(.+)/i);
  if (cmd) {
    const ok = await saveMemory(cmd[3]);
    const reply = ok ? "Anotado en la nube, jefe." : "Anotado en este dispositivo. La nube no respondió.";
    addMessage("bot", reply);
    speak(reply);
    return;
  }

  $("sendBtn").disabled = true;
  setCallState("Pensando…", "Estoy preparando la respuesta.");
  const pending = document.createElement("div");
  pending.className = "message bot";
  pending.textContent = "JARVIS está pensando…";
  pending.id = "pendingMessage";
  $("messages").append(pending);
  try {
    const recent = history.slice(-40, -1).map(m => ({ role: m.role, text: m.text }));
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message,
        history: recent,
        memory: memories.map(m => m.text),
        cloud: Boolean(db && userId)
      })
    });
    let data = {};
    try { data = await response.json(); } catch {}
    if (!response.ok) throw new Error(data.error || `Servidor respondió ${response.status}`);
    if (!data.answer) throw new Error("El servidor no devolvió una respuesta. Revisa /api/chat.");
    addMessage("bot", data.answer);
    speak(data.answer);
  } catch (error) {
    const messageError = `No pude conectar con la IA: ${error.message}. Comprueba que el servidor tenga activa la ruta /api/chat.`;
    addMessage("bot", messageError);
    setCallState("JARVIS listo", "No se pudo completar la consulta.");
  } finally {
    $("pendingMessage")?.remove();
    $("sendBtn").disabled = false;
  }
}

/* Reconocimiento de voz */
function setupVoice() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    $("voiceHint").textContent = "Dictado no disponible en este navegador. Usa Chrome actualizado o escribe el mensaje.";
    $("btnMic").disabled = true;
    return;
  }
  recognition = new SpeechRecognition();
  recognition.lang = "es-DO";
  recognition.continuous = false;
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;
  recognition.onstart = () => {
    listening = true;
    $("btnMic").classList.add("recording");
    $("voiceHint").textContent = "Te estoy escuchando…";
    setCallState("Escuchando…", "Habla ahora.");
  };
  recognition.onend = () => {
    listening = false;
    $("btnMic").classList.remove("recording");
    $("voiceHint").textContent = "Micrófono listo.";
    if ($("callScreen").classList.contains("open") && $("callState").textContent === "Escuchando…") {
      setCallState("JARVIS listo", "Toca el micrófono para hablar.");
    }
  };
  recognition.onerror = event => {
    const msg = event.error === "not-allowed" ? "Permite el micrófono en los ajustes de Chrome." :
      event.error === "no-speech" ? "No detecté voz. Inténtalo otra vez." :
      event.error === "network" ? "El reconocimiento necesita conexión a internet." : `Error del micrófono: ${event.error}`;
    $("voiceHint").textContent = msg;
    toast(msg);
  };
  recognition.onresult = event => {
    const spoken = event.results?.[0]?.[0]?.transcript?.trim();
    if (spoken) sendMessage(spoken);
  };
  const startListening = () => {
    if (!window.isSecureContext) { toast("El micrófono necesita una dirección HTTPS."); return; }
    if (!recognition) return;
    if (listening) { recognition.stop(); return; }
    try { recognition.start(); }
    catch { $("voiceHint").textContent = "Espera un momento y vuelve a tocar el micrófono."; }
  };
  $("btnMic").addEventListener("click", startListening);
  $("btnCallMic").addEventListener("click", startListening);
}

/* Inventario */
function renderProducts() {
  $("productCount").textContent = `${products.length} productos`;
  $("stockValue").textContent = money(products.reduce((sum, p) => sum + Number(p.qty || 0) * Number(p.cost || 0), 0));
  const list = $("productList");
  list.replaceChildren();
  if (!products.length) { list.textContent = "Todavía no hay productos registrados."; return; }
  products.slice().reverse().forEach(p => {
    const item = document.createElement("div"); item.className = "item";
    const info = document.createElement("div");
    const name = document.createElement("strong"); name.textContent = p.name;
    const details = document.createElement("small");
    details.textContent = `${p.qty} unidades · costo ${money(p.cost)} · venta ${money(p.price)} · ganancia estimada ${money((p.price-p.cost)*p.qty)}`;
    info.append(name, details);
    const del = document.createElement("button"); del.className = "danger"; del.textContent = "Borrar"; del.dataset.deleteProduct = p.id;
    item.append(info, del); list.append(item);
  });
}
$("productForm").addEventListener("submit", event => {
  event.preventDefault();
  const name = $("productName").value.trim(), price = Number($("productPrice").value);
  const cost = Number($("productCost").value), qty = Number($("productQty").value);
  if (!name || ![price,cost,qty].every(Number.isFinite) || price < 0 || cost < 0 || qty < 0) return toast("Revisa los datos del producto.");
  products.push({ id: id(), name, price, cost, qty: Math.trunc(qty), createdAt: Date.now() });
  write("jarvis-products", products); event.currentTarget.reset(); renderProducts(); toast("Producto guardado.");
});
$("productList").addEventListener("click", event => {
  const productId = event.target.dataset.deleteProduct;
  if (!productId) return;
  products = products.filter(p => p.id !== productId);
  write("jarvis-products", products); renderProducts(); toast("Producto eliminado.");
});

/* Contabilidad */
function renderMovements() {
  const income = movements.filter(m => m.type === "ingreso").reduce((s,m) => s + Number(m.amount || 0), 0);
  const expenses = movements.filter(m => m.type === "gasto").reduce((s,m) => s + Number(m.amount || 0), 0);
  $("incomeTotal").textContent = money(income);
  $("expenseTotal").textContent = money(expenses);
  $("balanceTotal").textContent = money(income - expenses);
  const list = $("movementList"); list.replaceChildren();
  if (!movements.length) { list.textContent = "Todavía no hay movimientos."; return; }
  movements.slice().reverse().forEach(m => {
    const item = document.createElement("div"); item.className = "item";
    const info = document.createElement("div");
    const title = document.createElement("strong"); title.textContent = m.desc;
    const detail = document.createElement("small"); detail.textContent = `${m.type === "ingreso" ? "Venta / ingreso" : "Gasto"} · ${new Date(m.date).toLocaleString("es-DO")}`;
    info.append(title, detail);
    const amount = document.createElement("strong"); amount.textContent = (m.type === "gasto" ? "− " : "+ ") + money(m.amount);
    const del = document.createElement("button"); del.className = "danger"; del.textContent = "Borrar"; del.dataset.deleteMovement = m.id;
    item.append(info, amount, del); list.append(item);
  });
}
$("movementForm").addEventListener("submit", event => {
  event.preventDefault();
  const amount = Number($("movementAmount").value), desc = $("movementDesc").value.trim();
  if (!desc || !Number.isFinite(amount) || amount <= 0) return toast("Escribe una descripción y un monto válido.");
  movements.push({ id: id(), type: $("movementType").value, desc, amount, date: Date.now() });
  write("jarvis-movements", movements); event.currentTarget.reset(); renderMovements(); toast("Movimiento registrado.");
});
$("movementList").addEventListener("click", event => {
  const movementId = event.target.dataset.deleteMovement;
  if (!movementId) return;
  movements = movements.filter(m => m.id !== movementId);
  write("jarvis-movements", movements); renderMovements(); toast("Movimiento eliminado.");
});

/* Memoria */
function renderMemories() {
  const list = $("memoryList"); list.replaceChildren();
  if (!memories.length) { list.textContent = "No hay recuerdos guardados."; return; }
  memories.forEach(m => {
    const item = document.createElement("div"); item.className = "item";
    const info = document.createElement("div"); const content = document.createElement("strong"); content.textContent = m.text;
    const date = document.createElement("small"); date.textContent = "Guardado en la memoria";
    info.append(content, date);
    const del = document.createElement("button"); del.className = "danger"; del.textContent = "Borrar"; del.dataset.deleteMemory = m.id;
    item.append(info, del); list.append(item);
  });
}
$("memoryForm").addEventListener("submit", async event => {
  event.preventDefault();
  const text = $("memoryInput").value.trim();
  if (!text) return;
  event.currentTarget.reset();
  const ok = await saveMemory(text);
  toast(ok ? "Guardado en la nube." : "Guardado en este dispositivo. Firebase no sincronizó.");
});
$("memoryList").addEventListener("click", async event => {
  const memoryId = event.target.dataset.deleteMemory;
  if (!memoryId) return;
  const item = memories.find(m => m.id === memoryId);
  memories = memories.filter(m => m.id !== memoryId);
  write("jarvis-memories", memories); renderMemories();
  if (db && userId && item && !String(memoryId).startsWith("jv-")) {
    try { await db.collection("users").doc(userId).collection("memories").doc(memoryId).delete(); }
    catch (error) { console.warn("No se pudo borrar en nube:", error); }
  }
});

/* Navegación y controles */
document.querySelectorAll(".tab").forEach(button => button.addEventListener("click", () => showView(button.dataset.view)));
$("chatForm").addEventListener("submit", event => { event.preventDefault(); sendMessage($("chatInput").value); });
$("clearChat").addEventListener("click", () => {
  if (!confirm("¿Quieres borrar el historial de este dispositivo?")) return;
  history = []; write("jarvis-history", history); restoreChat(); toast("Historial limpiado.");
});
$("btnVoiceToggle").addEventListener("click", () => {
  voiceEnabled = !voiceEnabled;
  $("btnVoiceToggle").textContent = voiceEnabled ? "🔊 Voz activada" : "🔇 Voz desactivada";
  if (!voiceEnabled && "speechSynthesis" in window) speechSynthesis.cancel();
});
$("btnCall").addEventListener("click", () => {
  $("callScreen").classList.add("open"); $("callScreen").setAttribute("aria-hidden", "false");
  setCallState("JARVIS listo", "Toca el micrófono para hablar.");
  showView("chat");
});
$("btnCloseCall").addEventListener("click", () => {
  $("callScreen").classList.remove("open"); $("callScreen").setAttribute("aria-hidden", "true");
  if (listening && recognition) recognition.stop();
  if ("speechSynthesis" in window) speechSynthesis.cancel();
});

/* Arranque */
restoreChat();
renderProducts();
renderMovements();
renderMemories();
setupVoice();
initFirebase();
console.info("JARVIS OGEXEIS iniciado.");
