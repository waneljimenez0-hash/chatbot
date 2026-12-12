// ============================================================
// JARVIS — Versión con MICRÓFONO y VOZ mejorada
// ============================================================

const LOW_STOCK = 3;

// ---------- Almacenamiento ----------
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
  } catch {
    toast("⚠️ No se pudieron guardar los datos");
  }
}

// ---------- Utilidades ----------
const $ = (selector) => document.querySelector(selector);

const money = (value) => new Intl.NumberFormat("es-DO", {
  style: "currency",
  currency: "DOP",
  maximumFractionDigits: 0
}).format(value);

const norm = (text) =>
  String(text).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();

const isYes = (n) => /^(si|dale|claro|ok|correcto|afirmativo|de una|listo|sí)\b/.test(n);

function toast(message) {
  const el = $("#toast");
  if (!el) return;
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove("show"), 3000);
}

function findProduct(text) {
  const n = norm(text);
  if (!n) return null;
  return (
    store.products.find(p => norm(p.name) === n) ||
    store.products.find(p => norm(p.name).includes(n) || n.includes(norm(p.name))) ||
    null
  );
}

function numberFromSpeech(text) {
  const n = norm(text);
  const match = n.match(/\d[\d.,]*/);
  if (match) {
    let raw = match[0].replace(/[.,]+$/, "");
    raw = raw.replace(/[.,](?=\d{3}(\D|$))/g, "");
    raw = raw.replace(",", ".");
    const value = Number(raw);
    return Number.isFinite(value) ? value : null;
  }
  return null;
}

// ---------- Pestañas ----------
document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".tab, .view").forEach(el => el.classList.remove("active"));
    tab.classList.add("active");
    document.getElementById(tab.dataset.view)?.classList.add("active");
  });
});

// ---------- Render de vistas ----------
function renderProducts() {
  const list = $("#productList");
  if (!list) return;
  list.innerHTML = "";
  if (!store.products.length) {
    list.innerHTML = '<div class="item"><span>Todavía no hay productos. Di: "subir producto"</span></div>';
    return;
  }
  store.products.forEach((product, index) => {
    const item = document.createElement("div");
    item.className = "item";
    item.innerHTML = `
      <div>
        <strong>${product.name}</strong><br>
        Precio: ${money(product.price)}<br>
        Stock: ${product.stock} unidades
      </div>
      <button data-idx="${index}" class="del-btn">Eliminar</button>
    `;
    list.append(item);
  });
  list.querySelectorAll(".del-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      store.products.splice(parseInt(btn.dataset.idx), 1);
      save();
      renderProducts();
      toast("Producto eliminado");
    });
  });
}

function renderAccounting() {
  const { income, expenses, profit } = getAccountingSummary();
  const incomeEl = $("#totalIncome");
  const expensesEl = $("#totalExpenses");
  const profitEl = $("#netProfit");
  if (incomeEl) incomeEl.textContent = money(income);
  if (expensesEl) expensesEl.textContent = money(expenses);
  if (profitEl) profitEl.textContent = money(profit);
}

// ---------- Chat ----------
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

const voiceState = { step: null, data: null };
const resetFlow = () => { voiceState.step = null; voiceState.data = null; };

// ---------- Personalidad de Jarvis ----------
const JARVIS = {
  pick(options) {
    const lastBot = [...store.history].reverse().find(m => m.sender === "bot")?.text || "";
    const filtered = options.filter(o => o !== lastBot);
    const pool = filtered.length ? filtered : options;
    return pool[Math.floor(Math.random() * pool.length)];
  },

  saludo: [
    "Buenas, señor. Soy Jarvis, su asistente. Estoy a su completa disposición. ¿En qué puedo servirle hoy?",
    "A la orden, señor. Todos los sistemas funcionando correctamente. Dígame qué desea hacer.",
    "Soy Jarvis. Es un placer estar a su servicio. ¿Cómo puedo ayudarle, señor?"
  ],
  regreso: [
    "Bienvenido de vuelta, señor. Todo permanece bajo control. ¿Qué desea revisar hoy?",
    "De nuevo con usted, señor. Estoy listo para cualquier tarea que me asigne."
  ],
  gracias: [
    "Es un placer asistirle, señor. Siempre a su servicio.",
    "No tiene por qué agradecérmelo, señor. Para eso estoy aquí."
  ],
  ayuda: [
    "Puedo registrar productos, mostrarle su inventario, anotar gastos y calcular sus ganancias. Dígame qué necesita.",
    "Intente decirme: subir producto, ver inventario, registrar gasto o dame el balance. Estoy aquí para ayudarle."
  ],
  confundido: [
    "Disculpe, señor, no logro comprender esa instrucción. ¿Podría reformularla?",
    "No estoy seguro de entender esa orden, señor. ¿Podría ser más específico?"
  ],
  despedida: [
    "Que tenga un excelente día, señor. Aquí estaré cuando me necesite.",
    "Hasta luego, señor. Fue un placer asistirle."
  ]
};

// ---------- Contabilidad ----------
function getAccountingSummary() {
  const income = store.movements.filter(m => m.type === "income").reduce((t, m) => t + m.amount, 0);
  const expenses = store.movements.filter(m => m.type === "expense").reduce((t, m) => t + m.amount, 0);
  return { income, expenses, profit: income - expenses };
}

// ---------- Lógica de respuestas ----------
function localNaturalAnswer(message) {
  const text = norm(message);
  const recent = store.history.filter(m => m.sender === "user").slice(-3);
  const { income, expenses, profit } = getAccountingSummary();

  if ((text.includes("subir") || text.includes("agregar")) && text.includes("producto")) {
    voiceState.step = "product-name";
    voiceState.data = {};
    return "Con gusto, señor. ¿Cuál es el nombre del producto?";
  }

  if (text.includes("inventario") || text.includes("productos") || text.includes("catalogo")) {
    renderProducts();
    if (!store.products.length) return "Todavía no hay productos registrados, señor. Dígame subir producto para comenzar.";
    let respuesta = "Aquí tiene su inventario, señor:\n\n";
    store.products.forEach(p => respuesta += `• ${p.name} — ${money(p.price)} — ${p.stock} unidades\n`);
    return respuesta;
  }

  if ((text.includes("registrar") || text.includes("anotar")) && text.includes("gasto")) {
    voiceState.step = "expense-concept";
    voiceState.data = {};
    return "Por supuesto, señor. ¿Para qué fue ese gasto?";
  }

  if (text.includes("balance") || text.includes("ganancia") || text.includes("contabilidad") || text.includes("cuentas")) {
    renderAccounting();
    return `Resumen actual, señor:\n💵 Ingresos: ${money(income)}\n📉 Gastos: ${money(expenses)}\n✨ Ganancia neta: ${money(profit)}`;
  }

  if (text.includes("hola") || text.includes("buenas") || text.includes("buenos dias") || text.includes("buenas tardes")) {
    return recent.length > 1 ? JARVIS.pick(JARVIS.regreso) : JARVIS.pick(JARVIS.saludo);
  }

  if (text.includes("gracias")) {
    return JARVIS.pick(JARVIS.gracias);
  }

  if (text.includes("adios") || text.includes("hasta luego") || text.includes("nos vemos")) {
    return JARVIS.pick(JARVIS.despedida);
  }

  if (text.includes("ayuda") || text.includes("que puedes hacer")) {
    return JARVIS.pick(JARVIS.ayuda);
  }

  return JARVIS.pick(JARVIS.confundido);
}

// ---------- Procesar mensajes con flujos paso a paso ----------
async function processMessage(message) {
  const text = message.trim();
  const n = norm(text);
  const d = voiceState.data;

  if (voiceState.step && /^(cancelar|cancela|olvidalo|dejalo)$/.test(n)) {
    resetFlow();
    return "Entendido, señor. No guardé nada. ¿Qué desea hacer?";
  }

  if (voiceState.step === "product-name") {
    d.name = text;
    voiceState.step = "product-price";
    return `Entendido, señor: "${text}". ¿A qué precio se venderá?`;
  }
  if (voiceState.step === "product-price") {
    const price = numberFromSpeech(text);
    if (price === null || price < 0) return "Disculpe, señor, no logro identificar el monto. Dígame solo el número, por favor.";
    d.price = price;
    voiceState.step = "product-stock";
    return `Precio: ${money(price)}. ¿Cuántas unidades tiene en inventario?`;
  }
  if (voiceState.step === "product-stock") {
    const stock = numberFromSpeech(text);
    if (stock === null || stock < 0) return "Dígame la cantidad en números, por favor.";
    d.stock = Math.trunc(stock);
    voiceState.step = "product-confirm";
    return `Confirmo, señor:\nProducto: ${d.name}\nPrecio: ${money(d.price)}\nStock: ${d.stock} unidades\n¿Es correcto?`;
  }
  if (voiceState.step === "product-confirm") {
    if (isYes(n)) {
      store.products.push({
        id: crypto.randomUUID(),
        name: d.name,
        price: d.price,
        stock: d.stock
      });
      save();
      renderProducts();
      const name = d.name;
      resetFlow();
      return `✅ Guardado correctamente, señor. "${name}" ya está en su inventario.`;
    }
    resetFlow();
    return "De acuerdo, señor. No lo he guardado. Avíseme cuando desee intentarlo de nuevo.";
  }

  if (voiceState.step === "expense-concept") {
    d.concept = text;
    voiceState.step = "expense-amount";
    return `Comprendido: "${text}". ¿De cuánto fue el gasto?`;
  }
  if (voiceState.step === "expense-amount") {
    const amount = numberFromSpeech(text);
    if (amount === null || amount <= 0) return "Dígame el monto en números, por favor.";
    d.amount = amount;
    voiceState.step = "expense-confirm";
    return `Confirmo, señor:\nGasto: ${d.concept}\nMonto: ${money(d.amount)}\n¿Lo registro?`;
  }
  if (voiceState.step === "expense-confirm") {
    if (isYes(n)) {
      store.movements.push({
        id: crypto.randomUUID(),
        type: "expense",
        amount: d.amount,
        concept: d.concept,
        date: new Date().toLocaleDateString("es-DO")
      });
      save();
      renderAccounting();
      resetFlow();
      return `✅ Registrado, señor. Gasto de ${money(d.amount)} anotado correctamente.`;
    }
    resetFlow();
    return "Sin problema, señor. No lo registré.";
  }

  return localNaturalAnswer(message);
}

// 🔊 VOZ MEJORADA — buscamos la voz más grave y natural disponible
function speak(text) {
  if (!("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  
  const clean = text.replace(/[•💰📉📈✨💵📤💪👋😊✅⚠️]/g, "").replace(/\n+/g, ". ");
  const utterance = new SpeechSynthesisUtterance(clean);
  utterance.lang = "es-ES";
  utterance.rate = 0.9;  // Más lento y elegante
  utterance.pitch = 0.8;  // Más grave, estilo Jarvis
  utterance.volume = 1.0;

  // Intentar encontrar una voz masculina disponible
  let voices = window.speechSynthesis.getVoices();
  if (voices.length === 0) {
    window.speechSynthesis.onvoiceschanged = () => {
      voices = window.speechSynthesis.getVoices();
      applyVoice(utterance, voices);
      window.speechSynthesis.speak(utterance);
    };
    return;
  }
  applyVoice(utterance, voices);
  window.speechSynthesis.speak(utterance);
}

function applyVoice(utterance, voices) {
  // Buscar voz masculina en español
  const maleVoice = voices.find(v => 
    v.lang.startsWith("es") && 
    (v.name.includes("Male") || v.name.includes("masculina") || v.name.includes("Hombre"))
  );
  if (maleVoice) utterance.voice = maleVoice;
}

// 🎤 MICRÓFONO — Reconocimiento de voz
function setupMic() {
  const micBtn = $("#micBtn");
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  
  if (!micBtn) return;
  if (!SR) {
    micBtn.style.display = "none";
    toast("Reconocimiento de voz no disponible en este navegador");
    return;
  }

  const recognition = new SR();
  recognition.lang = "es-ES";
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;

  recognition.onstart = () => {
    micBtn.classList.add("listening");
    toast("Escuchando...");
  };

  recognition.onresult = (event) => {
    const transcript = event.results[0][0].transcript;
    sendMessageFromMic(transcript);
  };

  recognition.onend = () =>
