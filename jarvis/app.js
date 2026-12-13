const store = {
  products: JSON.parse(localStorage.getItem("jarvis-products") || "[]"),
  movements: JSON.parse(localStorage.getItem("jarvis-movements") || "[]"),
  history: JSON.parse(localStorage.getItem("jarvis-history") || "[]")
};

const $ = (selector) => document.querySelector(selector);
const money = (value) => new Intl.NumberFormat("es-DO", {
  style: "currency",
  currency: "DOP",
  maximumFractionDigits: 0
}).format(value);

// Estado de la llamada de voz
const call = { active: false, busy: false, rec: null, wakeLock: null, button: null };

// Estilos extra (indicador de "escribiendo" y botón de llamada)
const extraStyle = document.createElement("style");
extraStyle.textContent = `
.message.typing { display: inline-flex; align-items: center; min-height: 1.6em; }
.dots { display: inline-flex; gap: 6px; padding: 4px 2px; }
.dots i { width: 8px; height: 8px; border-radius: 50%; background: currentColor; opacity: .3; animation: jarvis-dot 1.2s infinite ease-in-out; }
.dots i:nth-child(2) { animation-delay: .2s; }
.dots i:nth-child(3) { animation-delay: .4s; }
@keyframes jarvis-dot { 0%, 80%, 100% { opacity: .25; transform: translateY(0); } 40% { opacity: 1; transform: translateY(-4px); } }
#callButton { width: 100%; margin-bottom: 10px; }
#callButton.calling { background: #ef4444; color: #fff; }
`;
document.head.append(extraStyle);

function save() {
  localStorage.setItem("jarvis-products", JSON.stringify(store.products));
  localStorage.setItem("jarvis-movements", JSON.stringify(store.movements));
  localStorage.setItem("jarvis-history", JSON.stringify(store.history.slice(-20)));
}

function toast(message) {
  const element = $("#toast");
  element.textContent = message;
  element.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => element.classList.remove("show"), 2200);
}

document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".tab, .view").forEach((element) => element.classList.remove("active"));
    tab.classList.add("active");
    document.getElementById(tab.dataset.view).classList.add("active");
  });
});

function scrollMessages() {
  $("#messages").scrollTop = $("#messages").scrollHeight;
}

function addMessage(text, sender = "bot") {
  const message = document.createElement("div");
  message.className = `message ${sender}`;
  message.textContent = text;
  $("#messages").append(message);
  scrollMessages();
  store.history.push({ sender, text, at: Date.now() });
  save();
}

// Burbuja con puntitos animados mientras Jarvis escribe
function showTyping() {
  const element = document.createElement("div");
  element.className = "message bot typing";
  element.innerHTML = '<span class="dots"><i></i><i></i><i></i></span>';
  $("#messages").append(element);
  scrollMessages();
  return element;
}

function finalizeMessage(element, text) {
  element.classList.remove("typing");
  element.textContent = text;
  scrollMessages();
  store.history.push({ sender: "bot", text, at: Date.now() });
  save();
}

const voiceState = {
  step: null,
  product: null,
  movement: null
};

const JARVIS_PERSONALITY = {
  name: "Jarvis",
  style: "cercano, claro, resolutivo y natural, sin sonar robótico",
  pick(options) {
    const lastBot = [...store.history].reverse().find((m) => m.sender === "bot")?.text || "";
    const filtered = options.filter((o) => o !== lastBot);
    const pool = filtered.length ? filtered : options;
    return pool[Math.floor(Math.random() * pool.length)];
  }
};

function getAccountingSummary() {
  const income = store.movements
    .filter((item) => item.type === "income")
    .reduce((total, item) => total + item.amount, 0);
  const expenses = store.movements
    .filter((item) => item.type === "expense")
    .reduce((total, item) => total + item.amount, 0);
  return { income, expenses, profit: income - expenses };
}

function localNaturalAnswer(message) {
  const text = message.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const recentUserTurns = store.history.filter((m) => m.sender === "user").slice(-3).map((m) => m.text);

  if (text.includes("subir") && text.includes("producto")) {
    voiceState.step = "product-name";
    return JARVIS_PERSONALITY.pick([
      "Dale, vamos a subirlo. ¿Cómo se llama el producto?",
      "Perfecto, dime el nombre del producto que quieres agregar."
    ]);
  }

  if (text.includes("registrar") && text.includes("gasto")) {
    voiceState.step = "expense-concept";
    return JARVIS_PERSONALITY.pick([
      "Anotado. ¿En qué se fue ese gasto?",
      "De una, dime cuál es el concepto del gasto."
    ]);
  }

  if (text.includes("vend") || text.includes("producto") || text.includes("catalog")) {
    if (!store.products.length) {
      return "Todavía no tienes productos guardados. Si quieres, dime «subir producto» y lo agregamos rápido.";
    }
    const intro = JARVIS_PERSONALITY.pick([
      "Esto es lo que tienes disponible ahora mismo:",
      "Aquí tienes tu catálogo al día:"
    ]);
    return `${intro}\n` + store.products
      .map((product) => `• ${product.name}: ${money(product.price)} (${product.stock} en stock)`)
      .join("\n");
  }

  const { income, expenses, profit } = getAccountingSummary();

  if (text.includes("mas vendido") || text.includes("ventas")) {
    return `Hasta ahora llevas ${money(income)} en ingresos registrados. ¿Quieres revisar también los gastos o la utilidad?`;
  }

  if (text.includes("contab") || text.includes("gasto") || text.includes("utilidad") || text.includes("saldo")) {
    return `Resumen al momento: llevas ${money(income)} de ingresos y ${money(expenses)} en gastos, así que tu utilidad neta es de ${money(profit)}.`;
  }

  if (text.includes("hola") || text.includes("buenos") || text.includes("buenas")) {
    const returning = recentUserTurns.length > 1;
    return returning
      ? JARVIS_PERSONALITY.pick([
          "¡Qué tal! Seguimos por aquí. ¿Revisamos productos, números o registramos algo?",
          "Hola de nuevo. ¿En qué te ayudo ahora?"
        ])
      : JARVIS_PERSONALITY.pick([
          "Hola, soy Jarvis. Puedo ayudarte con tus productos, tus cuentas o registrar datos por voz.",
          "¡Hola! Aquí Jarvis. Dime qué necesitas ver o registrar hoy."
        ]);
  }

  if (text.includes("gracias")) {
    return JARVIS_PERSONALITY.pick([
      "¡A la orden! Cuando necesites algo más, me avisas.",
      "Nada de eso, para eso estamos."
    ]);
  }

  return JARVIS_PERSONALITY.pick([
    "Te escucho. Puedo mostrarte tus productos, revisar ingresos, gastos y utilidad, o ayudarte a subir un producto o gasto.",
    "Puedo echarte una mano con el catálogo, la contabilidad o registrar un producto o gasto paso a paso. ¿Qué hacemos?"
  ]);
}

/* =====================================================
   CONEXIÓN CON GEMINI (Google) - respuestas en vivo
   ===================================================== */

// Del más rápido al más potente: si uno falla, prueba el siguiente
const GEMINI_MODELS = ["gemini-3.5-flash-lite", "gemini-3.5-flash", "gemini-3.8-flash"];
const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/";

// La clave se guarda en este celular. Se pone escribiendo en el chat: clave TU_CLAVE
function getGeminiKey() {
  try { return localStorage.getItem("gemini_api_key") || ""; } catch (e) { return ""; }
}

// Le da a Gemini el contexto real de tu tienda
function buildSystemPrompt() {
  const { income, expenses, profit } = getAccountingSummary();
  const catalogo = store.products.length
    ? store.products.map((p) => `- ${p.name}: ${money(p.price)}, stock ${p.stock}`).join("\n")
    : "(todavía no hay productos)";
  const modoLlamada = call.active
    ? "\n\nESTÁS EN UNA LLAMADA DE VOZ: responde en máximo 2 frases cortas, como en una conversación hablada, sin listas, sin asteriscos ni símbolos."
    : "";
  return (
    "Eres Jarvis, el asistente personal de una tienda online en República Dominicana. " +
    "Tu estilo es " + JARVIS_PERSONALITY.style + ". " +
    "Habla siempre en español dominicano, con respuestas cortas y útiles. " +
    "Usa pesos dominicanos (RD$) para el dinero. " +
    "No inventes datos: usa solo la información de abajo. " +
    "Si el usuario quiere agregar un producto, dile que escriba o diga «subir producto»; " +
    "si quiere anotar un gasto, que escriba o diga «registrar gasto».\n\n" +
    "CATÁLOGO ACTUAL:\n" + catalogo + "\n\n" +
    "CONTABILIDAD: ingresos " + money(income) + ", gastos " + money(expenses) +
    ", utilidad " + money(profit) + "." + modoLlamada
  );
}

// Convierte el historial del chat al formato de Gemini
function buildGeminiContents() {
  const contents = store.history.slice(-8).map((m) => ({
    role: m.sender === "user" ? "user" : "model",
    parts: [{ text: m.text }]
  }));
  // Gemini espera que la conversación empiece con el usuario
  while (contents.length && contents[0].role !== "user") contents.shift();
  return contents;
}

// Pide la respuesta a un modelo y la va entregando por pedazos
async function streamModel(model, key, contents, withThinking, onPartial) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const body = {
      systemInstruction: { parts: [{ text: buildSystemPrompt() }] },
      contents: contents
    };
    if (withThinking) body.generationConfig = { thinkingConfig: { thinkingLevel: "low" } };

    const res = await fetch(GEMINI_URL + model + ":streamGenerateContent?alt=sse", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify(body),
      signal: controller.signal
    });
    clearTimeout(timer);

    if (!res.ok) {
      let msg = "Error " + res.status;
      try {
        const data = await res.json();
        msg = (data && data.error && data.error.message) || msg;
      } catch (e) {}
      const err = new Error(msg);
      err.status = res.status;
      throw err;
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let full = "";
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop();
      for (const line of lines) {
        if (!line.startsWith("data:")) continue;
        const json = line.slice(5).trim();
        if (!json) continue;
        let data;
        try { data = JSON.parse(json); } catch (e) { continue; }
        const parts = (data.candidates && data.candidates[0] && data.candidates[0].content &&
                       data.candidates[0].content.parts) || [];
        const piece = parts.map((p) => p.text || "").join("");
        if (piece) {
          full += piece;
          if (onPartial) onPartial(full);
        }
      }
    }
    if (!full.trim()) throw new Error("respuesta vacía");
    return full.trim();
  } finally {
    clearTimeout(timer);
  }
}

async function askGemini(message, onPartial) {
  const key = getGeminiKey();
  if (!key) throw new Error("falta la clave. Escríbeme: clave y tu clave de Gemini");

  let contents = buildGeminiContents();
  if (!contents.length) contents = [{ role: "user", parts: [{ text: message }] }];

  const errores = [];
  for (const model of GEMINI_MODELS) {
    for (const withThinking of [true, false]) {
      try {
        return await streamModel(model, key, contents, withThinking, onPartial);
      } catch (e) {
        // Si el modelo no acepta el ajuste de pensamiento, reintenta sin él
        if (withThinking && e.status === 400 && /think/i.test(e.message)) continue;
        // Clave inválida: se borra para que la pidas de nuevo
        if ((e.status === 400 || e.status === 403) && /api key/i.test(e.message)) {
          try { localStorage.removeItem("gemini_api_key"); } catch (err) {}
        }
        errores.push(model + ": " + (e.name === "AbortError" ? "tardó demasiado" : e.message));
        break;
      }
    }
  }
  throw new Error(errores.join(" | "));
}

// Respuesta del chat: Gemini para conversar, flujos locales para registrar datos
async function generateNaturalReply(message, onPartial) {
  const normalized = message.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

  if (normalized.includes("cambiar clave")) {
    try { localStorage.removeItem("gemini_api_key"); } catch (e) {}
    return "Listo, borré la clave. Para poner otra, escríbeme: clave y la nueva clave.";
  }

  const isLocalFlow =
    (normalized.includes("subir") && normalized.includes("producto")) ||
    (normalized.includes("registrar") && normalized.includes("gasto"));
  if (isLocalFlow) return localNaturalAnswer(message);

  try {
    return await askGemini(message, onPartial);
  } catch (error) {
    const detail = String(error.message || error).slice(0, 200);
    return `No pude conectar con Gemini (${detail}). Mientras tanto:\n` + localNaturalAnswer(message);
  }
}

/* =====================================================
   VOZ: hablar, y hablar por frases mientras Gemini escribe
   ===================================================== */

function speak(text) {
  if (!("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const cleanText = text.replace(/[•*_#`]/g, "");
  const utterance = new SpeechSynthesisUtterance(cleanText);
  utterance.lang = "es-DO";
  utterance.rate = 1;
  window.speechSynthesis.speak(utterance);
}

// Habla un texto y avisa cuando termina (sin cortar lo que ya estaba en cola)
function speakAsync(text) {
  return new Promise((resolve) => {
    if (!("speechSynthesis" in window)) return resolve();
    const clean = text.replace(/[•*_#`]/g, "").trim();
    if (!clean) return resolve();
    const utterance = new SpeechSynthesisUtterance(clean);
    utterance.lang = "es-DO";
    utterance.rate = 1.05;
    let finished = false;
    const done = () => {
      if (finished) return;
      finished = true;
      clearTimeout(safety);
      resolve();
    };
    // Por si el celular nunca avisa que terminó de hablar
    const safety = setTimeout(done, clean.length * 110 + 4000);
    utterance.onend = done;
    utterance.onerror = done;
    window.speechSynthesis.speak(utterance);
  });
}

// Va hablando cada frase apenas Gemini la termina de escribir
function makeSentenceSpeaker() {
  let spoken = 0;
  let last = "";
  let queue = [];
  const flush = (text) => {
    if (text.trim()) queue.push(speakAsync(text));
  };
  return {
    feed(full) {
      if (!full.startsWith(last)) {
        window.speechSynthesis.cancel();
        spoken = 0;
        queue = [];
      }
      last = full;
      const rest = full.slice(spoken);
      const pattern = /[.!?\n](?=\s)/g;
      let cut = -1;
      let match;
      while ((match = pattern.exec(rest))) cut = match.index + 1;
      if (cut > 0) {
        flush(rest.slice(0, cut));
        spoken += cut;
      }
    },
    async finish(full) {
      this.feed(full);
      flush(full.slice(spoken));
      spoken = full.length;
      await Promise.all(queue);
    }
  };
}

function numberFromSpeech(text) {
  const match = text.match(/[\d]+(?:[.,][\d]+)?/);
  if (!match) return null;
  return Number(match[0].replace(",", "."));
}

async function processMessage(message, onPartial) {
  const text = message.trim();
  const normalized = text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

  if (normalized === "cancelar" && voiceState.step) {
    voiceState.step = null;
    voiceState.product = null;
    voiceState.movement = null;
    return "Listo, cancelé lo que estábamos registrando.";
  }

  if (voiceState.step === "product-name") {
    voiceState.product = { name: text, price: 0, stock: 0 };
    voiceState.step = "product-price";
    return `Bien, ${text}. ¿En qué precio lo ponemos?`;
  }
  if (voiceState.step === "product-price") {
    const price = numberFromSpeech(text);
    if (price === null) return "No alcancé a captar el precio. Dime solo el número.";
    voiceState.product.price = price;
    voiceState.step = "product-stock";
    return "¿Y cuántas unidades tienes en stock?";
  }
  if (voiceState.step === "product-stock") {
    const stock = numberFromSpeech(text);
    if (stock === null) return "No escuché la cantidad. Dime un número para el stock.";
    voiceState.product.stock = Math.max(0, Math.trunc(stock));
    voiceState.step = "product-confirm";
    const product = voiceState.product;
    return `Confírmame: guardar ${product.name} a ${money(product.price)} con ${product.stock} unidades. ¿Sí o no?`;
  }
  if (voiceState.step === "product-confirm") {
    if (normalized.includes("si")) {
      const product = voiceState.product;
      store.products.push({
        id: crypto.randomUUID(),
        name: product.name,
        price: product.price,
        stock: product.stock,
        description: ""
      });
      save();
      renderProducts();
      voiceState.step = null;
      voiceState.product = null;
      return `Listo, ya guardé ${product.name} en el catálogo.`;
    }
    voiceState.step = null;
    voiceState.product = null;
    return "Entendido, no guardé el producto.";
  }

  if (voiceState.step === "expense-concept") {
    voiceState.movement = { type: "expense", concept: text, amount: 0 };
    voiceState.step = "expense-amount";
    return `Entendido, ${text}. ¿De cuánto fue el monto?`;
  }
  if (voiceState.step === "expense-amount") {
    const amount = numberFromSpeech(text);
    if (amount === null) return "No escuché el monto. Dime solo el número.";
    voiceState.movement.amount = amount;
    voiceState.step = "expense-confirm";
    const movement = voiceState.movement;
    return `¿Registro un gasto de ${money(amount)} por ${movement.concept}? Dime sí o no.`;
  }
  if (voiceState.step === "expense-confirm") {
    if (normalized.includes("si")) {
      const movement = voiceState.movement;
      store.movements.push({
        id: crypto.randomUUID(),
        type: movement.type,
        amount: movement.amount,
        concept: movement.concept,
        date: new Date().toLocaleDateString("es-DO")
      });
      save();
      renderAccounting();
      voiceState.step = null;
      voiceState.movement = null;
      return `Listo, registré el gasto de ${money(movement.amount)}.`;
    }
    voiceState.step = null;
    voiceState.movement = null;
    return "Vale, cancelé ese gasto.";
  }

  return generateNaturalReply(text, onPartial);
}

// Muestra "escribiendo...", va mostrando la respuesta en vivo y (si toca) la habla
async function respond(text, options = {}) {
  const bubble = showTyping();
  const speaker = options.live ? makeSentenceSpeaker() : null;
  let reply;
  try {
    reply = await processMessage(text, (partial) => {
      bubble.classList.remove("typing");
      bubble.textContent = partial;
      scrollMessages();
      if (speaker) speaker.feed(partial);
    });
  } catch (error) {
    reply = "Ups, algo falló: " + String(error.message || error).slice(0, 120);
  }
  finalizeMessage(bubble, reply);
  if (speaker) {
    await speaker.finish(reply);
  } else {
    speak(reply);
  }
  return reply;
}

$("#chatForm").onsubmit = async (event) => {
  event.preventDefault();
  const input = $("#chatInput");
  const text = input.value.trim();
  if (!text) return;

  // Si escribes "clave TU_CLAVE", se guarda y el mensaje no queda en el historial
  const keyMatch = text.match(/^clave\s*[:=]?\s*(\S{20,})$/i);
  if (keyMatch) {
    try { localStorage.setItem("gemini_api_key", keyMatch[1]); } catch (e) {}
    input.value = "";
    addMessage("Listo, guardé tu clave de Gemini. Ya puedes hablarme normal.");
    return;
  }

  addMessage(text, "user");
  input.value = "";
  await respond(text);
};

function renderProducts() {
  const list = $("#productList");
  list.innerHTML = "";
  if (!store.products.length) {
    list.innerHTML 