// JARVIS - CON MEMORIA EN LA NUBE - v15
const GEMINI_MODEL = "gemini-1.5-flash";

const SYSTEM_PROMPT = `
Eres Jarvis, asistente de tienda de Og exis. Hablas dominicano, corto y claro.

REGLA #1 - MEMORIA:
Recuerdas TODO lo que hablamos. Si te pregunto "¿qué hablamos ayer?" o "¿qué dijimos?", me cuentas con detalle.

REGLA #2 - ÓRDENES:
Si te digo "agrega producto: [nombre], precio [precio], stock [cantidad]", RESPONDE SOLO con: "✅ PRODUCTO_GUARDADO"
Si te digo "registra venta: [monto], [descripción]", RESPONDE SOLO con: "✅ VENTA_GUARDADA"
Si te digo "registra gasto: [monto], [descripción]", RESPONDE SOLO con: "✅ GASTO_GUARDADO"
Si no entiendes, preguntas. No inventes nada.

REGLA #3 - CORTO Y CLARO:
Máximo 2 líneas. Natural, dominicano.
`;

// ---------- utilidades ----------
const $ = (id) => document.getElementById(id);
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
    k = (prompt("Pega tu llave de Gemini:") || "").trim();
    if (k) localStorage.setItem("jarvis_key", k);
  }
  return k;
}
$("btnLlave").addEventListener("click", (e) => { e.preventDefault(); pedirLlave(true); });

// ---------- MEMORIA EN FIREBASE ----------
const HISTORY_COLLECTION = "chat_history";

async function cargarHistorialNube() {
  try {
    const snap = await db.collection(HISTORY_COLLECTION).orderBy("timestamp", "asc").limit(100).get();
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  } catch (e) {
    console.error("Error cargando historial:", e);
    return [];
  }
}

async function guardarMensajeNube(rol, texto) {
  try {
    await db.collection(HISTORY_COLLECTION).add({
      role: rol,
      text: texto,
      timestamp: new Date()
    });
  } catch (e) {
    console.error("Error guardando mensaje:", e);
  }
}

// ---------- PRODUCTOS EN FIREBASE ----------
async function cargarProductos() {
  try {
    const snap = await db.collection("productos").orderBy("nombre", "asc").get();
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  } catch (e) {
    console.error("Error cargando productos:", e);
    return [];
  }
}

async function guardarProductoFirebase(producto) {
  await db.collection("productos").add(producto);
}

async function borrarProductoFirebase(id) {
  await db.collection("productos").doc(id).delete();
}

// ---------- MOVIMIENTOS EN FIREBASE ----------
async function cargarMovimientos() {
  try {
    const snap = await db.collection("movimientos").orderBy("timestamp", "desc").limit(100).get();
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  } catch (e) {
    console.error("Error cargando movimientos:", e);
    return [];
  }
}

async function guardarMovimientoFirebase(mov) {
  await db.collection("movimientos").add(mov);
}

async function borrarMovimientoFirebase(id) {
  await db.collection("movimientos").doc(id).delete();
}

// ---------- Gemini ----------
let historial = [];

async function askJarvis(texto) {
  const key = pedirLlave(false);
  if (!key) throw new Error("Sin llave");
  
  historial.push({ role: "user", parts: [{ text: texto }] });
  await guardarMensajeNube("user", texto);

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${key}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
      contents: historial.slice(-30),
    }),
  });
  
  if (!res.ok) { historial.pop(); throw new Error("Gemini respondió " + res.status); }

  const data = await res.json();
  const r = data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join("") || "No te entendí, jefe.";
  
  historial.push({ role: "model", parts: [{ text: r }] });
  await guardarMensajeNube("assistant", r);
  
  return r;
}

// ---------- INTERPRETAR ÓRDENES Y EJECUTAR ----------
async function procesarOrden(respuesta) {
  // Guardar producto
  if (respuesta.includes("✅ PRODUCTO_GUARDADO")) {
    const match = respuesta.match(/nombre[:\s]+([^,]+),?\s+precio[:\s]+(\d+\.?\d*),?\s+stock[:\s]+(\d+)/i);
    if (match) {
      const [, nombre, precio, stock] = match;
      await guardarProductoFirebase({
        nombre: nombre.trim(),
        precio: parseFloat(precio),
        stock: parseInt(stock),
        fecha: new Date().toLocaleDateString("es-DO")
      });
      await pintarProductos();
      return `✅ Listo, jefe. Agregué: ${nombre} — ${rd(parseFloat(precio))} — Stock: ${stock}`;
    }
  }
  
  // Registrar venta
  if (respuesta.includes("✅ VENTA_GUARDADA")) {
    const match = respuesta.match(/venta[:\s]+(\d+\.?\d*),?\s+(.+)/i);
    if (match) {
      const [, monto, desc] = match;
      await guardarMovimientoFirebase({
        tipo: "venta",
        monto: parseFloat(monto),
        descripcion: desc.trim(),
        fecha: new Date().toLocaleDateString("es-DO"),
        timestamp: new Date()
      });
      await pintarMovimientos();
      return `✅ Venta registrada: ${rd(parseFloat(monto))} — ${desc.trim()}`;
    }
  }
  
  // Registrar gasto
  if (respuesta.includes("✅ GASTO_GUARDADO")) {
    const match = respuesta.match(/gasto[:\s]+(\d+\.?\d*),?\s+(.+)/i);
    if (match) {
      const [, monto, desc] = match;
      await guardarMovimientoFirebase({
        tipo: "gasto",
        monto: parseFloat(monto),
        descripcion: desc.trim(),
        fecha: new Date().toLocaleDateString("es-DO"),
        timestamp: new Date()
      });
      await pintarMovimientos();
      return `✅ Gasto registrado: ${rd(parseFloat(monto))} — ${desc.trim()}`;
    }
  }
  
  return respuesta;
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

$("chatForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const inp = $("chatInput");
  const t = inp.value.trim();
  if (!t) return;
  inp.value = "";
  addMsg(t, "user");
  const espera = addMsg("…", "bot");
  
  try {
    let respuesta = await askJarvis(t);
    respuesta = await procesarOrden(respuesta);
    espera.textContent = respuesta;
  } catch (_) {
    espera.textContent = "Hubo un error, jefe. Revisa tu conexión o la llave.";
  }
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
let productos = [];
async function pintarProductos() {
  productos = await cargarProductos();
  $("prodList").innerHTML = productos.length
    ? productos.map((p) => `<div class="item"><div><strong>${esc(p.nombre)}</strong><span>${rd(p.precio)} · Stock: ${p.stock}</span></div><button data-id="${p.id}">Borrar</button></div>`).join("")
    : '<div class="item"><span>No hay productos todavía.</span></div>';
}

$("prodForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const nuevo = {
    nombre: $("prodNombre").value.trim(),
    precio: +$("prodPrecio").value,
    stock: +$("prodStock").value,
    fecha: new Date().toLocaleDateString("es-DO")
  };
  await guardarProductoFirebase(nuevo);
  e.target.reset(); $("prodStock").value = 0;
  await pintarProductos();
  toast("✅ Producto guardado en la nube");
});

$("prodList").addEventListener("click", async (e) => {
  const id = e.target.dataset.id;
  if (!id) return;
  await borrarProductoFirebase(id);
  await pintarProductos();
});

// ---------- contabilidad ----------
let movs = [];
async function pintarMovimientos() {
  movs = await cargarMovimientos();
  const v = movs.filter((m) => m.tipo === "venta").reduce((a, m) => a + m.monto, 0);
  const g = movs.filter((m) => m.tipo === "gasto").reduce((a, m) => a + m.monto, 0);
  $("sumVentas").textContent = rd(v);
  $("sumGastos").textContent = rd(g);
  $("sumBalance").textContent = rd(v - g);
  $("movList").innerHTML = movs.length
    ? movs.map((m) => `<div class="item"><div><strong>${esc(m.descripcion)}</strong><span>${m.tipo === "venta" ? "Venta" : "Gasto"} · ${rd(m.monto)} · ${esc(m.fecha)}</span></div><button data-id="${m.id}">Borrar</button></div>`).join("")
    : '<div class="item"><span>No hay movimientos todavía.</span></div>';
}

$("movForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const nuevo = {
    tipo: $("movTipo").value,
    descripcion: $("movDesc").value.trim(),
    monto: +$("movMonto").value,
    fecha: new Date().toLocaleDateString("es-DO"),
    timestamp: new Date()
  };
  await guardarMovimientoFirebase(nuevo);
  e.target.reset();
  await pintarMovimientos();
  toast("✅ Movimiento guardado en la nube");
});

$("movList").addEventListener("click", async (e) => {
  const id = e.target.dataset.id;
  if (!id) return;
  await borrarMovimientoFirebase(id);
  await pintarMovimientos();
});

// ---------- INICIO: Cargar todo desde la nube ----------
async function iniciarApp() {
  addMsg("Cargando tu información…", "bot");
  
  // Cargar historial de chat
  const historialNube = await cargarHistorialNube();
  historial = historialNube.map(m => ({
    role: m.role === "user" ? "user" : "model",
    parts: [{ text: m.text }]
  }));
  
  // Mostrar mensajes anteriores
  msgs.innerHTML = "";
  historialNube.forEach(m => addMsg(m.text, m.role === "user" ? "user" : "bot"));
  
  if (historial.length === 0) {
    addMsg("Dime, jefe. ¿Qué necesitas hoy?", "bot");
  } else {
    addMsg("¡Todo listo, jefe! Ya recuerdo nuestra conversación.", "bot");
  }
  
  await pintarProductos();
  await pintarMovimientos();
}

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
    try { r = await askJarvis(dicho); r = await procesarOrden(r); } 
    catch (_) { r = "Hubo un error, jefe. Intenta otra vez."; }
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

// ¡INICIAR TODO!
iniciarApp();
