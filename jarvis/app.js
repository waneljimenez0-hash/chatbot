// ============================================================
// JARVIS — Asistente de Ogexeis
// Personalidad: Jarvis de Tony Stark
// ============================================================

const load = (key) => {
  try { return JSON.parse(localStorage.getItem(key) || "[]"); }
  catch { return []; }
};

const store = {
  products: load("jarvis-products"),
  movements: load("jarvis-movements"),
  history: load("jarvis-history")
};

function save() {
  try {
    localStorage.setItem("jarvis-products", JSON.stringify(store.products));
    localStorage.setItem("jarvis-movements", JSON.stringify(store.movements));
    localStorage.setItem("jarvis-history", JSON.stringify(store.history.slice(-50)));
  } catch {}
}

const $ = (selector) => document.querySelector(selector);

const money = (value) => new Intl.NumberFormat("es-DO", {
  style: "currency",
  currency: "DOP",
  maximumFractionDigits: 0
}).format(value);

const norm = (text) =>
  String(text).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();

function addMessage(text, sender = "bot") {
  const box = $("#messages");
  if (box) {
    const message = document.createElement("div");
    message.className = `message ${sender}`;
    message.textContent = text;
    box.append(message);
    box.scrollTop = box.scrollHeight;
  }
  store.history.push({ sender, text, at: Date.now() });
  save();
}

// 🤖 PERSONALIDAD DE JARVIS (Tony Stark)
const JARVIS = {
  pick(options) {
    const lastBot = [...store.history].reverse().find((m) => m.sender === "bot")?.text || "";
    const filtered = options.filter(o => o !== lastBot);
    const pool = filtered.length ? filtered : options;
    return pool[Math.floor(Math.random() * pool.length)];
  },

  saludo: [
    "Buenas, señor. Soy Jarvis, su asistente. Estoy a su disposición. ¿En qué puedo servirle hoy?",
    "A la orden, señor. Sistemas operativos al cien por ciento. Dime qué desea.",
    "Soy Jarvis. Estoy listo, señor. Cuénteme."
  ],

  regreso: [
    "Bienvenido de vuelta, señor. Todo permanece en orden. ¿Qué desea revisar?",
    "De nuevo por aquí, señor. Estoy preparado para lo que necesite."
  ],

  gracias: [
    "Para eso estoy, señor. Siempre a su servicio.",
    "No hay de qué, señor. Es un placer asistirle."
  ],

  ayuda: [
    "Puedo mostrarle su inventario, registrar productos, llevar sus ingresos y gastos, y calcular su ganancia. ¿Por dónde empezamos, señor?",
    "Dígame: «subir producto», «ver inventario», «registrar gasto» o «balance». Estoy a su disposición."
  ],

  confundido: [
    "Disculpe, señor, no logro comprender esa instrucción. ¿Podría repetirla?",
    "Mmm, esa información no la tengo registrada todavía, señor."
  ]
};

function getAccountingSummary() {
  const income = store.movements.filter(m => m.type === "income").reduce((t, m) => t + m.amount, 0);
  const expenses = store.movements.filter(m => m.type === "expense").reduce((t, m) => t + m.amount, 0);
  return { income, expenses, profit: income - expenses };
}

function localNaturalAnswer(message) {
  const text = norm(message);
  const recent = store.history.filter(m => m.sender === "user").slice(-3);
  const { income, expenses, profit } = getAccountingSummary();

  // Inventario
  if (text.includes("inventario") || text.includes("producto") || text.includes("catalogo")) {
    if (!store.products.length) return "Todavía no hay productos registrados, señor. Dígame «subir producto» para comenzar.";
    let respuesta = "Aquí tiene su inventario, señor:\n\n";
    store.products.forEach(p => respuesta += `• ${p.name} — ${money(p.price)}\n`);
    return respuesta;
  }

  // Contabilidad
  if (text.includes("balance") || text.includes("ganancia") || text.includes("contabilidad")) {
    return `Resumen actual, señor:\n💵 Ingresos: ${money(income)}\n📉 Gastos: ${money(expenses)}\n✨ Ganancia neta: ${money(profit)}`;
  }

  // Saludos
  if (text.includes("hola") || text.includes("buenas")) {
    return recent.length > 1 ? JARVIS.pick(JARVIS.regreso) : JARVIS.pick(JARVIS.saludo);
  }

  // Gracias
  if (text.includes("gracias")) {
    return JARVIS.pick(JARVIS.gracias);
  }

  // Ayuda
  if (text.includes("ayuda")) {
    return JARVIS.pick(JARVIS.ayuda);
  }

  return JARVIS.pick(JARVIS.confundido);
}

async function processMessage(message) {
  return localNaturalAnswer(message);
}

// 💬 FORMULARIO DE CHAT
const chatForm = $("#chatForm");
if (chatForm) {
  chatForm.onsubmit = async (event) => {
    event.preventDefault();
    const input = $("#chatInput");
    const text = input.value.trim();
    if (!text) return;
    addMessage(text, "user");
    input.value = "";
    const reply = await processMessage(text);
    addMessage(reply);
  };
}
