const setVer = t => { const v = document.getElementById("ver"); if (v) v.textContent = t; };
setVer("Versión 8 · Supabase cargando…");
window.addEventListener("error", e => setVer("Error: " + e.message));

// ========== CONFIGURACIÓN DE SUPABASE ==========
const SUPABASE_URL = "https://waneljimenez0-hash.supabase.co";
const SUPABASE_KEY = "sb_publishable_X1r7uY3X344vdt5WGE7npw_BdyELyTL";
// ===============================================

const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// Modelos de Gemini a probar
const MODELS = ["gemini-2.0-flash", "gemini-1.5-flash"];

const $ = i => document.getElementById(i);
const money = n => new Intl.NumberFormat("es-DO", { style: "currency", currency: "DOP" }).format(Number(n) || 0);
const read = k => { try { const v = JSON.parse(localStorage.getItem(k)); return Array.isArray(v) ? v : []; } catch { return []; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { toast("No se pudo guardar."); } };
const uid = () => crypto.randomUUID ? crypto.randomUUID() : "jv-" + Date.now() + Math.random().toString(16).slice(2);
const getKey = () => { try { return localStorage.getItem("jarvis-gemini-key") || ""; } catch { return ""; } };

let userId = localStorage.getItem("jarvis-user-id");
if (!userId) { userId = "user_" + uid(); localStorage.setItem("jarvis-user-id", userId); }

let products = read("jarvis-products"), movements = read("jarvis-movements");
let history = read("jarvis-history"), memories = read("jarvis-memories");
let cloud = { state: "init", note: "" };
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
    : s === "ok" ? "Conectado a Supabase. Todo se guarda en la nube." 
    : s === "fail" ? cloud.note : "Conectando con la nube…";
}
const setOrb = s => { const o = document.querySelector(".orb"); if (o) o.className = "orb" + (s ? " " + s : ""); };
function showTab(n) {
  document.querySelectorAll(".tab").forEach(b => b.classList.toggle("active", b.dataset.tab === n));
  document.querySelectorAll(".panel").forEach(p => p.classList.toggle("active", p.id === "panel-" + n));
}

/* Chat */
function addMessage(role, text, persist = true) {
  const box = document.createElement("div"); box.className = "message " + role;
  const who = document.createElement("span"); who.className = "who"; who.textContent = role === "user" ? "TÚ" : "JARVIS";
  const p = document.createElement("p"); p.textContent = String(text ?? "");
  box.append(who, p);
  const c = $("chatMessages"); c.append(box); c.scrollTop = c.scrollHeight;
  
  if (persist) {
    const e = { role, text: p.textContent, at: Date.now(), user_id: userId };
    history = [...history, e].slice(-200); write("jarvis-history", history);
    if (cloud.state === "ok") saveChatToSupabase(e);
  }
  return box;
}
async function saveChatToSupabase(msg) {
  try {
    await supabase.from("chat_history").insert([msg]);
  } catch (e) { console.warn("No se guardó en nube:", e); }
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
  if (!SR) { hint.textContent = "Dictado no disponible. Usa Chrome o escribe."; $("micBtn").disabled = true; return; }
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

/* SUPABASE — Inicialización y memoria */
async function initSupabase() {
  try {
    const { data, error } = await supabase.from("memories").select("*").eq("user_id", userId).order("created_at", { ascending: false }).limit(100);
    if (error) throw error;
    if (data && data.length) {
      memories = data.map(r => ({ id: r.id, text: r.text, createdAt: r.created_at }));
      write("jarvis-memories", memories);
      renderMemories();
    }
    cloud.state = "ok"; cloud.note = "";
  } catch (e) {
    console.warn("Supabase no disponible:", e);
    cloud.state = "fail"; cloud.note = "Primero crea las tablas en Supabase. Revisa los pasos que te di.";
  }
  refreshStatus();
}

async function saveMemory(text) {
  const m = { id: uid(), text, createdAt: Date.now(), user_id: userId };
  memories = [m, ...memories].slice(0, 100); write("jarvis-memories", memories); renderMemories();
  
  if (cloud.state !== "ok") return false;
  try {
    const { error } = await supabase.from("memories").insert([{ text, user_id: userId, created_at: new Date().toISOString() }]);
    if (error) throw error;
    return true;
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
    "Tienes memoria permanente: si el jefe dice \"recuerda que…\", \"guarda…\" o \"anota…\", se guarda en la nube.\n" +
    (memories.length ? "\nRECUERDOS:\n" + memories.map(m => "- " + m.text).join("\n") : "");
  
  const key = getKey();
  if (!key) throw new Error("Falta la clave de Gemini");
  
  let error = "Error de conexión";
  for (const model of MODELS) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: sistema }] },
        contents: contents()
      })
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      return (data.candidates?.[0]?.content?.parts || []).map(p => p.text || "").join("").trim() 
        || "No pude responder eso, jefe.";
    }
    error = data.error?.message || "Error " + res.status;
    if (res.status !== 404) break;
  }
  throw new Error(error);
}
async function sendMessage(raw) {
  const message = String(raw ?? "").trim();
  if (!message || sending) return;
  $("messageInput").value = "";
  addMessage("user", message);
  
  // Comando de guardar recuerdo
  const cmd = message.match(/^(recuerda|guarda|anota)\s+(que\s+)?([\s\S]+)/i);
  if (cmd) {
    const ok = await saveMemory(cmd[3].trim());
    const r = ok ? "✅ Anotado en la nube, jefe." : "📝 Anotado en este teléfono, jefe. Crea las tablas en Supabase para guardar en la nube.";
    addMessage("bot", r); speak(r);
    return;
  }
  
  if (!getKey()) { showLogin(); return; }
  sending = true; $("sendBtn").disabled = true; setOrb("piensa");
  const pending = addMessage("bot", "Pensando…", false);
  
  try {
    const respuesta = await askGemini();
    addMessage("bot", respuesta);
    speak(respuesta);
  } catch (e) {
    if (/api key|clave/i.test(e.message)) {
      localStorage.removeItem("jarvis-gemini-key");
      refreshStatus();
      showLogin("Esa clave de Gemini no funcionó. Revísala.");
    } else {
      addMessage("bot", "Lo siento, jefe. " + e.message, false);
    }
  } finally {
    pending.remove(); sending = false; $("sendBtn").disabled = false; setOrb("");
  }
}

/* Listas y renderizados */
function fillList(listId, items, empty, row) {
  const list = $(listId); list.replaceChildren(); list.classList.toggle("empty", !items.length);
  if (!items.length) { list.textContent = empty; return; }
  items.forEach(it => {
    const [title, detail, amount] = row(it);
    const item = document.createElement("div"); item.className = "ji-item";
    const info = document.createElement("div"), t = document.createElement("strong");
    t.textContent = title; info.append(t);
    if (detail) { const s = document.createElement("small"); s.textContent = detail; info.append(s); }
    item.append(info);
    if (amount) { const a = document.createElement("b"); a.textContent = amount; item.append(a); }
    const d = document.createElement("button"); d.type = "button"; d.className = "ji-del"; d.textContent = "Borrar"; d.dataset.id = it.id;
    item.append(d); list.append(item);
  });
}
function renderProducts() {
  $("productCount").textContent = products.length + " productos";
  $("stockValue").textContent = money(products.reduce((s, p) => s + p.qty * p.cost, 0));
  $("stockUnits").textContent = products.reduce((s, p) => s + p.qty, 0);
  fillList("productList", products, "Todavía no hay productos.", p => [p.name, `${p.qty} unidades · Costo ${money(p.cost)}`]);
}
function renderMovements() {
  const sum = t => movements.filter(m => m.type === t).reduce((s, m) => s + m.amount, 0);
  $("incomeTotal").textContent = money(sum("ingreso"));
  $("expenseTotal").textContent = money(sum("gasto"));
  $("balanceTotal").textContent = money(sum("ingreso") - sum("gasto"));
  fillList("movementList", movements.slice().reverse(), "Todavía no hay movimientos.",
    m => [m.desc, (m.type === "ingreso" ? "Ingreso" : "Gasto") + " · " + new Date(m.date).toLocaleString("es-DO"), 
      (m.type === "gasto" ? "− " : "+ ") + money(m.amount)]);
}
function renderMemories() {
  fillList("memoryList", memories, "No hay recuerdos guardados. Dile: \"recuerda que...\"", m => [m.text]);
}

/* Formularios */
$("productForm").addEventListener("submit", e => {
  e.preventDefault();
  const name = $("productName").value.trim(), qty = Math.trunc(Number($("productQty").value)), cost = Number($("productCost").value);
  if (!name || !(qty >= 0) || !(cost >= 0)) return toast("Revisa los datos, jefe.");
  products.push({ id: uid(), name, qty, cost }); write("jarvis-products", products);
  e.target.reset(); renderProducts(); toast("✅ Producto guardado.");
});
$("productList").addEventListener("click", e => {
  const i = e.target.dataset.id; if (!i) return;
  products = products.filter(p => p.id !== i); write("jarvis-products", products); renderProducts();
});
$("movementForm").addEventListener("submit", e => {
  e.preventDefault();
  const desc = $("movementDesc").value.trim(), amount = Number($("movementAmount").value);
  if (!desc || !(amount > 0)) return toast("Escribe una descripción y un monto válido.");
  movements.push({ id: uid(), type: $("movementType").value, desc, amount, date: Date.now() });
  write("jarvis-movements", movements); e.target.reset(); renderMovements(); toast("✅ Movimiento registrado.");
});
$("movementList").addEventListener("click", e => {
  const i = e.target.dataset.id; if (!i) return;
  movements = movements.filter(m => m.id !== i); write("jarvis-movements", movements); renderMovements();
});
$("memoryForm").addEventListener("submit", async e => {
  e.preventDefault();
  const text = $("memoryInput").value.trim(); if (!text) return;
  e.target.reset();
  const ok = await saveMemory(text);
  toast(ok ? "✅ Guardado en la nube." : "📝 Guardado en este teléfono.");
});
$("memoryList").addEventListener("click", async e => {
  const i = e.target.dataset.id; if (!i) return;
  memories = memories.filter(m => m.id !== i); write("jarvis-memories", memories); renderMemories();
  if (cloud.state === "ok") {
    try { await supabase.from("memories").delete().eq("id", i).eq("user_id", userId); } catch {}
  }
});

/* Pantalla de clave de Gemini */
function showLogin(msg = "") {
  $("loginErr").textContent = msg; $("login").hidden = false;
  setTimeout(() => $("loginKey").focus(), 60);
}
$("loginForm").addEventListener("submit", e => {
  e.preventDefault();
  const v = $("loginKey").value.replace(/\s+/g, "");
  if (v.length < 20) { $("loginErr").textContent = "Esa clave está incompleta, jefe."; return; }
  try { localStorage.setItem("jarvis-gemini-key", v); } 
  catch { $("loginErr").textContent = "No pude guardar la clave."; return; }
  $("loginKey").value = ""; $("login").hidden = true; refreshStatus(); toast("¡Bienvenido, jefe!");
});
$("logout
Btn").addEventListener("click", () => {
  try { localStorage.removeItem("jarvis-gemini-key"); } catch {}
  refreshStatus();
  showLogin();
});

/* Controles de interfaz */
document.querySelectorAll(".tab").forEach(b => b.addEventListener("click", () => showTab(b.dataset.tab)));
$("sendBtn").addEventListener("click", () => sendMessage($("messageInput").value));
$("messageInput").addEventListener("keydown", e => {
  if (e.key === "Enter" && !e.shiftKey && !matchMedia("(pointer: coarse)").matches) {
    e.preventDefault();
    sendMessage(e.target.value);
  }
});
$("clearChat").addEventListener("click", async () => {
  if (!confirm("¿Borrar todo el historial del chat?")) return;
  history = []; write("jarvis-history", history); restoreChat();
  toast("Historial borrado.");
});

/* Inicio del sistema */
restoreChat(); renderProducts(); renderMovements(); renderMemories(); refreshStatus(); setupVoice(); initSupabase();
if (!getKey()) showLogin();
setVer("Versión 8 · Supabase ✔");
