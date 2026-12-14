// JARVIS - MODO ORDEN - v14 (chat, productos, contabilidad y llamada con esfera)

const GEMINI_MODEL = "gemini-2.5-flash"; // si da error 404, cambia el nombre del modelo

const SYSTEM_PROMPT = `
Eres Jarvis, asistente de tienda de Og exis. Hablas dominicano, corto y claro.

REGLA #1 - LA MÁS IMPORTANTE:
Tú SOLO haces lo que Og exis te dice. NUNCA inventes gastos, ventas, productos ni sugerencias si él no te lo pidió.
Si no entiendes, preguntas. Si entiendes, lo haces. No opinas.

REGLA #2 - NO ASUMAS:
- Un número solo (ej: "50") NO es un gasto, NO es una venta, NO es nada hasta que Og exis te diga para qué es.
- Si Og exis dice "te estoy dando una orden" o "escucha", entras en MODO ORDEN y respondes SOLO: "Dime, jefe. ¿Cuál es la orden?"
- No preguntes "¿Registro un gasto?" a menos que él haya dicho la palabra GASTO, COMPRÉ, PAGUÉ.

REGLA #3 - COMO RESPONDES:
- Corto. Máximo 2 líneas.
- Sin sugerencias tipo "¿quieres que...?" "¿quieres subir producto?"
- Si te da una orden, la confirmas: "Listo, jefe. Hecho."
- Si te pregunta "¿entendiste?", respondes: "Sí, jefe. Solo hago lo que tú me digas, sin sugerencias."

EJEMPLOS:
Usuario: "te estoy dando una orden"
Tú: "Dime, jefe. ¿Cuál es la orden?"

Usuario: "solo el número 50"
Tú: "¿50 para qué, jefe? ¿Gasto, venta o stock?"

Usuario: "no me des sugerencias"
Tú: "Entendido, jefe. Solo obedezco, no sugiero."
`;

// ---------- utilidades ----------
const $ = (id) => document.getElementById(id);
const guardar = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const leer = (k, d) => {
  try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (_) { return d; }
};
const rd = (n) => "RD$ " + Number(n).toLocaleString("es-DO", { maximumFractionDigits: 2 });
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function toast(msg) {
  const t = $("toast");
  t.textContent = msg;
  t.classList.add("show");
  setTimeout(() => t.classList.remove("show"), 2200);
}

// ---------- llave de Gemini ----------
function pedirLlave(forzar) {
  let k = localStorage.getItem("jarvis_key");
  if (!k || forzar) {
    k = (prompt("Pega tu llave (API key) de Gemini:") || "").trim();
    if (k) localStorage.setItem("jarvis_key", k);
  }
  return k;
}
$("btnLlave").addEventListener("click", (e) => { e.preventDefault(); pedirLlave(true); });

// ---------- Gemini ----------
const historial = leer("jarvis_historial", []);

async function askJarvis(texto) {
  const key = pedirLlave(false);
  if (!key) throw new Error("Sin llave");
  historial.push({ role: "user", parts: [{ text: texto }] });

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${key}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
      contents: historial.slice(-20),
    }),
  });
  if (!res.ok) { historial.pop(); throw new Error("Gemini respondió " + res.status); }

  const data = await res.json();
  const r = data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join("") || "No te entendí, jefe.";
  historial.push({ role: "model", parts: [{ text: r }] });
  guardar("jarvis_historial", historial.slice(-40));
  return r;
}

// ---------- pestañas ----------
document.querySelectorAll(".tab").forEach((b) =>
  b.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((x) => x.classList.toggle("active", x === b));
    document.querySelectorAll(".view").forEach((v) => v.classList.toggle("active", v.id === "view-" + b.dataset.view));
  })
);

// ---------- chat ----------
const msgs = $("messages");
function addMsg(texto, quien) {
  const d = document.createElement("div");
  d.className = "message " + quien;
  d.textContent = texto;
  msgs.appendChild(d);
  msgs.scrollTop = msgs.scrollHeight;
  return d;
}
addMsg("Dime, jefe. ¿Qué necesitas?", "bot");

$("chatForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const inp = $("chatInput");
  const t = inp.value.trim();
  if (!t) return;
  inp.value = "";
  addMsg(t, "user");
  const espera = addMsg("…", "bot");
  try { espera.textContent = await askJarvis(t); }
  catch (_) { espera.textContent = "Hubo un error, jefe. Revisa la llave o el modelo."; }
  msgs.scrollTop = msgs.scrollHeight;
});

const SR = window.SpeechRecognition || window.webkitSpeechRecognition;

$("btnHablar").addEventListener("click", () => {
  if (!SR) return toast("Este navegador no permite voz. Prueba en Chrome.");
  const b = $("btnHablar");
  const r = new SR();
  r.lang = "es-DO";
  b.classList.add("listening");
  r.onresult = (e) => { $("chatInput").value = e.results[0][0].transcript; $("chatForm").requestSubmit(); };
  r.onend = () => b.classList.remove("listening");
  r.onerror = () => b.classList.remove("listening");
  try { r.start(); } catch (_) { b.classList.remove("listening"); }
});

// ---------- productos ----------
let productos = leer("jarvis_productos", []);
function pintarProductos() {
  $("prodList").innerHTML = productos.length
    ? productos.map((p) => `<div class="item"><div><strong>${esc(p.nombre)}</strong><span>${rd(p.precio)} · Stock: ${p.stock}</span></div><button data-id="${p.id}">Borrar</button></div>`).join("")
    : '<div class="item"><span>No hay productos todavía.</span></div>';
}
$("prodForm").addEventListener("submit", (e) => {
  e.preventDefault();
  productos.push({ id: Date.now(), nombre: $("prodNombre").value.trim(), precio: +$("prodPrecio").value, stock: +$("prodStock").value });
  guardar("jarvis_productos", productos);
  e.target.reset(); $("prodStock").value = 0;
  pintarProductos(); toast("Producto guardado");
});
$("prodList").addEventListener("click", (e) => {
  const id = e.target.dataset.id;
  if (!id) return;
  productos = productos.filter((p) => String(p.id) !== id);
  guardar("jarvis_productos", productos); pintarProductos();
});

// ---------- contabilidad ----------
let movs = leer("jarvis_movs", []);
function pintarMovs() {
  const v = movs.filter((m) => m.tipo === "venta").reduce((a, m) => a + m.monto, 0);
  const g = movs.filter((m) => m.tipo === "gasto").reduce((a, m) => a + m.monto, 0);
  $("sumVentas").textContent = rd(v);
  $("sumGastos").textContent = rd(g);
  $("sumBalance").textContent = rd(v - g);
  $("movList").innerHTML = movs.length
    ? movs.slice().reverse().map((m) => `<div class="item"><div><strong>${esc(m.desc)}</strong><span>${m.tipo === "venta" ? "Venta" : "Gasto"} · ${rd(m.monto)} · ${esc(m.fecha)}</span></div><button data-id="${m.id}">Borrar</button></div>`).join("")
    : '<div class="item"><span>No hay movimientos todavía.</span></div>';
}
$("movForm").addEventListener("submit", (e) => {
  e.preventDefault();
  movs.push({ id: Date.now(), tipo: $("movTipo").value, desc: $("movDesc").value.trim(), monto: +$("movMonto").value, fecha: new Date().toLocaleDateString("es-DO") });
  guardar("jarvis_movs", movs);
  e.target.reset(); pintarMovs(); toast("Movimiento registrado");
});
$("movList").addEventListener("click", (e) => {
  const id = e.target.dataset.id;
  if (!id) return;
  movs = movs.filter((m) => String(m.id) !== id);
  guardar("jarvis_movs", movs); pintarMovs();
});

pintarProductos();
pintarMovs();

// ---------- llamada con esfera ----------
const orb = $("orb"), estado = $("estado"), btn = $("llamar"), ico = $("ico"),
      ayuda = $("ayuda"), txt = $("texto"), pantalla = $("callScreen");
const MIC = '<rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>';
const COLGAR = '<path d="M3 14c5-4 13-4 18 0l-2.2 2.6-3.3-1.6v-2.6a9 9 0 0 0-3 0v2.6l-3.3 1.6z"/>';
let enLlamada = false, rec = null;

function set(clase, msg) { orb.className = "orb " + clase; estado.textContent = msg; }

function hablar(t) {
  return new Promise((res) => {
    if (!("speechSynthesis" in window)) return res();
    const u = new SpeechSynthesisUtterance(t);
    u.lang = "es-DO";
    const v = speechSynthesis.getVoices().find((x) => x.lang.startsWith("es"));
    if (v) u.voice = v;
    u.onend = res; u.onerror = res;
    speechSynthesis.speak(u);
  });
}

function escuchar() {
  if (!enLlamada) return;
  set("escucha", "Te escucho…");
  rec = new SR();
  rec.lang = "es-DO";
  rec.onresult = async (e) => {
    const dicho = e.results[0][0].transcript;
    txt.textContent = "Tú: " + dicho;
    set("piensa", "Pensando…");
    let r;
    try { r = await askJarvis(dicho); } catch (_) { r = "Hubo un error, jefe. Intenta otra vez."; }
    if (!enLlamada) return;
    txt.textContent = r;
    set("habla", "Hablando…");
    await hablar(r);
    escuchar();
  };
  rec.onerror = () => { if (enLlamada) setTimeout(escuchar, 600); };
  try { rec.start(); } catch (_) {}
}

function iniciarLlamada() {
  if (!SR) return toast("Este navegador no permite voz. Prueba en Chrome.");
  if (!pedirLlave(false)) return;
  enLlamada = true;
  btn.classList.add("activo");
  ico.innerHTML = COLGAR;
  ayuda.textContent = "Toca para colgar";
  txt.textContent = "";
  escuchar();
}
function terminarLlamada() {
  enLlamada = false;
  btn.classList.remove("activo");
  ico.innerHTML = MIC;
  ayuda.textContent = "Toca para hablar con Jarvis";
  try { rec && rec.abort(); } catch (_) {}
  speechSynthesis.cancel();
  set("", "Listo para tus órdenes");
  txt.textContent = "";
}
function abrirLlamada() { pantalla.classList.add("open"); iniciarLlamada(); }
function cerrarLlamada() { terminarLlamada(); pantalla.classList.remove("open"); }

$("btnMicHeader").addEventListener("click", abrirLlamada);
$("btnLlamar").addEventListener("click", abrirLlamada);
$("btnCerrar").addEventListener("click", cerrarLlamada);
btn.addEventListener("click", () => (enLlamada ? terminarLlamada() : iniciarLlamada()));
