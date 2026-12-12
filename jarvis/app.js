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
  style: "Elegante, formal, llamándole señor, tal como el asistente de Tony Stark.",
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
      "Con gusto, señor. ¿Cuál es el nombre del producto?",
      "Entendido, señor. Dígame el nombre del artículo."
    ]);
  }

  if (text.includes("registrar") && text.includes("gasto")) {
    voiceState.step = "expense-concept";
    return JARVIS_PERSONALITY.pick([
      "De acuerdo, señor. ¿En qué se fue ese dinero?",
      "Comprendido, señor. ¿Para qué fue ese gasto?"
    ]);
  }

  if (text.includes("vend") || text.includes("producto") || text.includes("catalog")) {
    if (!store.products.length) {
      return "Todavía no tiene productos guardados, señor. Dígame «subir producto» para comenzar.";
    }
    const intro = JARVIS_PERSONALITY.pick([
      "Aquí tiene su catálogo completo, señor:",
      "Esto es lo que tiene disponible, señor:"
    ]);
    return `${intro}\n` + store.products
      .map((product) => `• ${product.name}: ${money(product.price)} (${product.stock} en stock)`)
      .join("\n");
  }

  const { income, expenses, profit } = getAccountingSummary();

  if (text.includes("mas vendido") || text.includes("ventas")) {
    return `Hasta ahora lleva ${money(income)} en ingresos registrados, señor. ¿Desea revisar también los gastos o la utilidad?`;
  }

  if (text.includes("contab") || text.includes("gasto") || text.includes("utilidad") || text.includes("saldo")) {
    return `Resumen al momento, señor: lleva ${money(income)} de ingresos y ${money(expenses)} en gastos, así que su utilidad neta es de ${money(profit)}.`;
  }

  if (text.includes("hola") || text.includes("buenos") || text.includes("buenas")) {
    const returning = recentUserTurns.length > 1;
    return returning
      ? JARVIS_PERSONALITY.pick([
          "Bienvenido de vuelta, señor. Todo permanece bajo control. ¿Qué desea revisar?",
          "De nuevo con usted, señor. Estoy listo para cualquier tarea que me asigne."
        ])
      : JARVIS_PERSONALITY.pick([
          "Buenas, señor. Soy Jarvis, su asistente. Estoy a su disposición. ¿En qué puedo servirle hoy?",
          "A la orden, señor. Todos los sistemas funcionando correctamente. Dígame qué desea hacer."
        ]);
  }

  if (text.includes("gracias")) {
    return JARVIS_PERSONALITY.pick([
      "Es un placer asistirle, señor. Siempre a su servicio.",
      "No tiene por qué agradecérmelo, señor. Para eso estoy aquí."
    ]);
  }

  return JARVIS_PERSONALITY.pick([
    "Puedo mostrarle sus productos, revisar ingresos, gastos y utilidad, o ayudarle a subir un producto o gasto, señor.",
    "Estoy a su disposición, señor. Puedo encargarme del catálogo, la contabilidad o registrar algo paso a paso. ¿Qué desea hacer?"
  ]);
}

async function generateNaturalReply(message) {
  return localNaturalAnswer(message);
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
    return "Entendido, señor. Cancelé lo que estábamos registrando.";
  }

  if (voiceState.step === "product-name") {
    voiceState.product = { name: text, price: 0, stock: 0 };
    voiceState.step = "product-price";
    return `Entendido, señor: ${text}. ¿En qué precio lo ponemos?`;
  }
  if (voiceState.step === "product-price") {
    const price = numberFromSpeech(text);
    if (price === null) return "Disculpe, señor, no alcancé a captar el precio. Dígame solo el número.";
    voiceState.product.price = price;
    voiceState.step = "product-stock";
    return "¿Y cuántas unidades tiene en stock, señor?";
  }
  if (voiceState.step === "product-stock") {
    const stock = numberFromSpeech(text);
    if (stock === null) return "Disculpe, señor, no escuché la cantidad. Dígame un número para el stock.";
    voiceState.product.stock = Math.max(0, Math.trunc(stock));
    voiceState.step = "product-confirm";
    const product = voiceState.product;
    return `Confírmeme, señor: guardar ${product.name} a ${money(product.price)} con ${product.stock} unidades. ¿Sí o no?`;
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
      return `Listo, señor, ya guardé ${product.name} en el catálogo.`;
    }
    voiceState.step = null;
    voiceState.product = null;
    return "Entendido, señor, no guardé el producto.";
  }

  if (voiceState.step === "expense-concept") {
    voiceState.movement = { type: "expense", concept: text, amount: 0 };
    voiceState.step = "expense-amount";
    return `Entendido, señor, gasto en ${text}. ¿De cuánto fue el monto?`;
  }
  if (voiceState.step === "expense-amount") {
    const amount = numberFromSpeech(text);
    if (amount === null) return "Disculpe, señor, no escuché el monto. Dígame solo el número.";
    voiceState.movement.amount = amount;
    voiceState.step = "expense-confirm";
    const movement = voiceState.movement;
    return `¿Registro un gasto de ${money(amount)} por ${movement.concept}, señor? Dígame sí o no.`;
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
      return `Listo, señor, registré el gasto de ${money(movement.amount)}.`;
    }
    voiceState.step = null;
    voiceState.movement = null;
    return "Vale, señor, cancelé ese gasto.";
  }

  return generateNaturalReply(text);
}

$("#chatForm").onsubmit = async (event) => {
  event.preventDefault();
  const input = $("#chatInput");
  const text = input.value.trim();
  if (!text) return;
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
    list.innerHTML = '<div class="item"><span>Aún no hay productos, señor.</span></div>';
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
      ? "Activa el permiso del micrófono para que pueda escucharte, señor."
      : "Disculpe, señor, no logré escucharte bien. Probemos otra vez.";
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
    const reply = "Este navegador no soporta voz aquí, pero puedes escribirme sin problema, señor.";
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
  addMessage("Buenas, señor. Soy Jarvis, su asistente. Estoy a su disposición. Cuénteme qué necesita hoy: productos, contabilidad o registrar algo.");
} else {
  store.history.slice(-10).forEach((item) => {
    const message = document.createElement("div");
    message.className = `message ${item.sender}`;
    message.textContent = item.text;
