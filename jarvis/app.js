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

function addMessage(text, sender = "bot") {
  const message = document.createElement("div");
  message.className = `message ${sender}`;
  message.textContent = text;
  $("#messages").append(message);
  $("#messages").scrollTop = $("#messages").scrollHeight;
  store.history.push({ sender, text, at: Date.now() });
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
   CONEXIÓN CON GEMINI (Google)
   ===================================================== */

// Modelos en orden: si el primero falla, prueba el siguiente
const GEMINI_MODELS = ["gemini-3.5-flash", "gemini-3.5-flash-lite", "gemini-3.8-flash"];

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
  return (
    "Eres Jarvis, el asistente personal de una tienda online en República Dominicana. " +
    "Tu estilo es " + JARVIS_PERSONALITY.style + ". " +
    "Habla siempre en español dominicano, con respuestas cortas y útiles. " +
    "Usa pesos dominicanos (RD$) para el dinero. " +
    "No inventes datos: usa solo la información de abajo. " +
    "Si el usuario quiere agregar un producto, dile que escriba «subir producto»; " +
    "si quiere anotar un gasto, que escriba «registrar gasto».\n\n" +
    "CATÁLOGO ACTUAL:\n" + catalogo + "\n\n" +
    "CONTABILIDAD: ingresos " + money(income) + ", gastos " + money(expenses) +
    ", utilidad " + money(profit) + "."
  );
}

// Convierte el historial del chat al formato de Gemini
function buildGeminiContents() {
  const contents = store.history.slice(-10).map((m) => ({
    role: m.sender === "user" ? "user" : "model",
    parts: [{ text: m.text }]
  }));
  // Gemini espera que la conversación empiece con el usuario
  while (contents.length && contents[0].role !== "user") contents.shift();
  return contents;
}

async function askGemini(message) {
  const key = getGeminiKey();
  if (!key) throw new Error("falta la clave. Escríbeme: clave y tu clave de Gemini");

  let contents = buildGeminiContents();
  if (!contents.length) contents = [{ role: "user", parts: [{ text: message }] }];

  const errores = [];
  for (const model of GEMINI_MODELS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    try {
      const res = await fetch(
        "https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent",
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": key },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: buildSystemPrompt() }] },
            contents: contents
          }),
          signal: controller.signal
        }
      );
      const data = await res.json();
      if (!res.ok) {
        const msg = (data && data.error && data.error.message) || ("Error " + res.status);
        // Clave inválida: se borra para que la pida de nuevo
        if ((res.status === 400 || res.status === 403) && /api key/i.test(msg)) {
          try { localStorage.removeItem("gemini_api_key"); } catch (e) {}
        }
        throw new Error(msg);
      }
      const parts = (data.candidates && data.candidates[0] && data.candidates[0].content &&
                     data.candidates[0].content.parts) || [];
      const texto = parts.map((p) => p.text || "").join("").trim();
      if (texto) return texto;
      throw new Error("respuesta vacía");
    } catch (e) {
      errores.push(model + ": " + (e.name === "AbortError" ? "tardó demasiado" : e.message));
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error(errores.join(" | "));
}

// Respuesta del chat: Gemini para conversar, flujos locales para registrar datos
async function generateNaturalReply(message) {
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
    return await askGemini(message);
  } catch (error) {
    const detail = String(error.message || error).slice(0, 200);
    return `No pude conectar con Gemini (${detail}). Mientras tanto:\n` + localNaturalAnswer(message);
  }
}

function speak(text) {
  if (!("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const cleanText = text.replace(/[•]/g, "");
  const utterance = new SpeechSynthesisUtterance(cleanText);
  utterance.lang = "es-DO";
  utterance.rate = 1;
  window.speechSynthesis.speak(utterance);
}

function numberFromSpeech(text) {
  const match = text.match(/[\d]+(?:[.,][\d]+)?/);
  if (!match) return null;
  return Number(match[0].replace(",", "."));
}

async function processMessage(message) {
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

  return generateNaturalReply(text);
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
  const reply = await processMessage(text);
  addMessage(reply);
  speak(reply);
};

function renderProducts() {
  const list = $("#productList");
  list.innerHTML = "";
  if (!store.products.length) {
    list.innerHTML = '<div class="item"><span>Aún no hay productos.</span></div>';
    return;
  }
  store.products.forEach((product) => {
    const item = document.createElement("article");
    item.className = "item";
    item.innerHTML = `<div><strong>${escapeHTML(product.name)}</strong><span>${money(product.price)} · Stock ${product.stock}</span></div>
      <button type="button" data-delete="${product.id}" aria-label="Eliminar ${escapeHTML(product.name)}">Eliminar</button>`;
    list.append(item);
  });
  list.querySelectorAll("[data-delete]").forEach((button) => {
    button.addEventListener("click", () => {
      store.products = store.products.filter((product) => product.id !== button.dataset.delete);
      save();
      renderProducts();
      toast("Producto eliminado");
    });
  });
}

function escapeHTML(text) {
  const element = document.createElement("span");
  element.textContent = text;
  return element.innerHTML;
}

$("#productForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  store.products.push({
    id: crypto.randomUUID(),
    name: data.get("name").trim(),
    price: Number(data.get("price")),
    stock: Number(data.get("stock")),
    description: data.get("description").trim()
  });
  save();
  event.currentTarget.reset();
  renderProducts();
  toast("Producto guardado");
});

function renderAccounting() {
  const { income, expenses, profit } = getAccountingSummary();
  $("#income").textContent = money(income);
  $("#expenses").textContent = money(expenses);
  $("#profit").textContent = money(profit);

  const list = $("#movementList");
  list.innerHTML = "";
  [...store.movements].reverse().forEach((movement) => {
    const item = document.createElement("article");
    item.className = "item";
    const title = movement.type === "income" ? "Ingreso" : "Gasto";
    item.innerHTML = `<div><strong>${title}: ${money(movement.amount)}</strong><span>${escapeHTML(movement.concept)} · ${movement.date}</span></div>
      <button type="button" data-delete="${movement.id}" aria-label="Eliminar movimiento">Eliminar</button>`;
    list.append(item);
  });
  list.querySelectorAll("[data-delete]").forEach((button) => {
    button.addEventListener("click", () => {
      store.movements = store.movements.filter((movement) => movement.id !== button.dataset.delete);
      save();
      renderAccounting();
      toast("Movimiento eliminado");
    });
  });
}

$("#movementForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  store.movements.push({
    id: crypto.randomUUID(),
    type: data.get("type"),
    amount: Number(data.get("amount")),
    concept: data.get("concept").trim(),
    date: new Date().toLocaleDateString("es-DO")
  });
  save();
  event.currentTarget.reset();
  renderAccounting();
  toast("Movimiento registrado");
});

const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
const voiceButton = $("#voiceButton");
let recognition = null;

if (SpeechRecognition) {
  recognition = new SpeechRecognition();
  recognition.lang = "es-DO";
  recognition.continuous = false;
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;

  recognition.onstart = () => {
    voiceButton.classList.add("listening");
    voiceButton.textContent = "🎤 Escuchando...";
  };

  recognition.onend = () => {
    voiceButton.classList.remove("listening");
    voiceButton.textContent = "🎤 Hablar";
  };

  recognition.onerror = (event) => {
    const reply = event.error === "not-allowed"
      ? "Activa el permiso del micrófono para que pueda escucharte."
      : "No logré escucharte bien. Probemos otra vez.";
    addMessage(reply);
    speak(reply);
  };

  recognition.onresult = async (event) => {
    const text = event.results[0][0].transcript.trim();
    addMessage(text, "user");
    const reply = await processMessage(text);
    addMessage(reply);
    speak(reply);
  };

  voiceButton.addEventListener("click", () => {
    try {
      recognition.start();
    } catch {
      recognition.stop();
    }
  });
} else {
  voiceButton.addEventListener("click", () => {
    const reply = "Este navegador no soporta voz aquí, pero puedes escribirme sin problema.";
    addMessage(reply);
  });
}

let installPrompt;
window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  installPrompt = event;
  $("#installButton").hidden = false;
});

$("#installButton").addEventListener("click", async () => {
  if (!installPrompt) return;
  installPrompt.prompt();
  await installPrompt.userChoice;
  installPrompt = null;
  $("#installButton").hidden = true;
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}));
}

if (!store.history.length) {
  addMessage("Hola, soy Jarvis. Cuéntame qué necesitas hoy: productos, contabilidad o registrar algo.");
} else {
  store.history.slice(-10).forEach((item) => {
    const message = document.createElement("div");
    message.className = `message ${item.sender}`;
    message.textContent = item.text;
    $("#messages").append(message);
  });
}
renderProducts();
renderAccounting();
