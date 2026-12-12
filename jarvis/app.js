
"use strict";

/* ==========================================
   JARVIS - SISTEMA DE INVENTARIO Y CONTABILIDAD
   Moneda: Pesos dominicanos (DOP)
   ========================================== */

// ALMACENAMIENTO SEGURO
function readStorage(key) {
  try {
    return JSON.parse(localStorage.getItem(key) || "[]");
  } catch (error) {
    console.error("Error leyendo almacenamiento:", key, error);
    return [];
  }
}

const store = {
  products: readStorage("jarvis-products"),
  movements: readStorage("jarvis-movements"),
  history: readStorage("jarvis-history")
};

const $ = selector => document.querySelector(selector);

function makeId() {
  return window.crypto?.randomUUID?.() ||
    "jarvis-" + Date.now() + "-" + Math.random().toString(16).slice(2);
}

function money(value) {
  return new Intl.NumberFormat("es-DO", {
    style: "currency",
    currency: "DOP",
    maximumFractionDigits: 2
  }).format(Number(value) || 0);
}

function save() {
  try {
    localStorage.setItem("jarvis-products", JSON.stringify(store.products));
    localStorage.setItem("jarvis-movements", JSON.stringify(store.movements));
    localStorage.setItem("jarvis-history", JSON.stringify(store.history.slice(-50)));
  } catch (error) {
    console.error("No se pudieron guardar los datos:", error);
    toast("No se pudieron guardar los datos.");
  }
}

function normalize(text) {
  return String(text).toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

function toast(message) {
  const element = $("#toast");
  if (!element) return;

  element.textContent = message;
  element.classList.add("show");

  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => {
    element.classList.remove("show");
  }, 2500);
}

// PERSONALIDAD DE JARVIS
const JARVIS_PERSONALITY = {
  pick(options) {
    const last = [...store.history]
      .reverse()
      .find(m => m.sender === "bot")?.text || "";

    const filtered = options.filter(o => o !== last);
    const pool = filtered.length ? filtered : options;

    return pool[Math.floor(Math.random() * pool.length)];
  },

  intro: [
    "Buenas, señor. Soy Jarvis. Todos los sistemas están listos. ¿En qué puedo ayudarle?",
    "A la orden, señor. Estoy preparado para trabajar.",
    "Bienvenido, señor. ¿Qué operación desea realizar?"
  ],

  thanks: [
    "Es un placer asistirle, señor.",
    "Siempre a su servicio, señor."
  ],

  confused: [
    "Disculpe, señor. No he comprendido esa orden. ¿Podría explicármela de otra manera?",
    "No logro interpretar esa instrucción, señor. ¿Qué desea hacer?"
  ],

  help: [
    "Puedo agregar productos, consultar inventario, registrar ventas, anotar gastos y mostrarle el balance, señor."
  ]
};

// ESTADO DE CONVERSACIÓN
const voiceState = {
  step: null,
  product: null,
  movement: null
};

// CONTABILIDAD
function getAccountingSummary() {
  const income = store.movements
    .filter(m => m.type === "income")
    .reduce((total, m) => total + Number(m.amount || 0), 0);

  const expenses = store.movements
    .filter(m => m.type === "expense")
    .reduce((total, m) => total + Number(m.amount || 0), 0);

  return {
    income,
    expenses,
    profit: income - expenses
  };
}

// MENSAJES
function addMessage(text, sender = "bot") {
  const message = document.createElement("div");
  message.className = `message ${sender}`;
  message.textContent = text;

  $("#messages")?.append(message);

  const container = $("#messages");
  if (container) {
    container.scrollTop = container.scrollHeight;
  }

  store.history.push({
    sender,
    text,
    at: Date.now()
  });

  store.history = store.history.slice(-50);
  save();
}

function restoreMessages() {
  const container = $("#messages");
  if (!container) return;

  container.innerHTML = "";

  store.history.forEach(item => {
    const message = document.createElement("div");
    message.className = `message ${item.sender}`;
    message.textContent = item.text;
    container.append(message);
  });

  container.scrollTop = container.scrollHeight;
}

// VOZ
function speak(text) {
  if (!("speechSynthesis" in window)) return;

  window.speechSynthesis.cancel();

  const cleanText = text
    .replace(/[•💰📉📈✨💵📤💪👋😊✅]/g, "")
    .replace(/\n/g, " ");

  const utterance = new SpeechSynthesisUtterance(cleanText);
  utterance.lang = "es-DO";
  utterance.rate = 1;
  utterance.pitch = 1;

  window.speechSynthesis.speak(utterance);
}

// NÚMEROS
function numberFromSpeech(text) {
  const match = String(text).match(/-?\d+(?:[.,]\d+)?/);

  if (!match) return null;

  const value = Number(match[0].replace(",", "."));

  return Number.isFinite(value) ? value : null;
}

// INVENTARIO
function renderProducts() {
  const list = $("#productList");
  if (!list) return;

  list.innerHTML = "";

  if (!store.products.length) {
    list.textContent = "Todavía no hay productos registrados.";
    return;
  }

  store.products.forEach(product => {
    const item = document.createElement("article");
    item.className = "item";

    const info = document.createElement("div");

    const name = document.createElement("strong");
    name.textContent = product.name;

    const details = document.createElement("span");
    details.textContent =
      `${money(product.price)} · Stock: ${product.stock}`;

    info.append(name, details);

    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "Eliminar";
    remove.dataset.delete = product.id;

    item.append(info, remove);
    list.append(item);
  });

  list.querySelectorAll("[data-delete]").forEach(button => {
    button.addEventListener("click", () => {
      const id = button.dataset.delete;

      store.products = store.products.filter(p => p.id !== id);

      save();
      renderProducts();
      toast("Producto eliminado.");
    });
  });
}

// REGISTRAR PRODUCTO
function addProduct(product) {
  store.products.push({
    id: makeId(),
    name: product.name,
    price: product.price,
    stock: product.stock,
    description: ""
  });

  save();
  renderProducts();
}

// REGISTRAR VENTA
function registerSale(productName, quantity) {
  const product = store.products.find(
    p => normalize(p.name) === normalize(productName)
  );

  if (!product) {
    return `No encontré el producto "${productName}", señor.`;
  }

  if (quantity <= 0 || !Number.isInteger(quantity)) {
    return "La cantidad debe ser un número entero positivo.";
  }

  if (product.stock < quantity) {
    return `Solo quedan ${product.stock} unidades de ${product.name}, señor.`;
  }

  const total = product.price * quantity;

  product.stock -= quantity;

  store.movements.push({
    id: makeId(),
    type: "income",
    concept: `Venta de ${product.name} (${quantity} unidades)`,
    productId: product.id,
    quantity,
    amount: total,
    date: new Date().toLocaleDateString("es-DO")
  });

  save();
  renderProducts();
  renderAccounting();

  return `Venta registrada, señor. ${quantity} unidades de ${product.name}. Total: ${money(total)}.`;
}

// CONTABILIDAD
function renderAccounting() {
  const { income, expenses, profit } = getAccountingSummary();

  if ($("#income")) $("#income").textContent = money(income);
  if ($("#expenses")) $("#expenses").textContent = money(expenses);
  if ($("#profit")) $("#profit").textContent = money(profit);

  const list = $("#movementList");
  if (!list) return;

  list.innerHTML = "";

  if (!store.movements.length) {
    list.textContent = "Todavía no hay movimientos registrados.";
    return;
  }

  [...store.movements].reverse().forEach(movement => {
    const item = document.createElement("article");
    item.className = "item";

    const description = document.createElement("span");
    description.textContent =
      `${movement.concept || "Movimiento"} · ${movement.date || ""}`;

    const amount = document.createElement("strong");
    amount.textContent =
      `${movement.type === "expense" ? "-" : "+"}${money(movement.amount)}`;

    item.append(description, amount);
    list.append(item);
  });
}

// MOSTRAR CATÁLOGO
function showInventory() {
  if (!store.products.length) {
    return "Todavía no tiene productos registrados, señor. Diga «subir producto» para comenzar.";
  }

  return "Este es su inventario, señor:\n\n" +
    store.products.map(p =>
      `• ${p.name} — ${money(p.price)} — ${p.stock} unidades`
    ).join("\n");
}

// RESPUESTAS DEL ASISTENTE
function localNaturalAnswer(message) {
  const text = normalize(message);
  const { income, expenses, profit } = getAccountingSummary();

  if (
    (text.includes("subir") || text.includes("agregar") ||
     text.includes("anadir")) && text.includes("producto")
  ) {
    voiceState.step = "product-name";
    return "Con gusto, señor. ¿Cuál es el nombre del producto?";
  }

  if (text.includes("registrar") && text.includes("gasto") ||
      text.includes("anotar") && text.includes("gasto")) {
    voiceState.step = "expense-concept";
    return "Entendido, señor. ¿En qué se realizó el gasto?";
  }

  if (text.includes("vender") || text.includes("registrar venta")) {
    voiceState.step = "sale-name";
    return "Por supuesto, señor. ¿Qué producto vamos a vender?";
  }

  if (
    text.includes("inventario") ||
    text.includes("catalogo") ||
    text.includes("productos") ||
    text.includes("que tengo")
  ) {
    return showInventory();
  }

  if (text.includes("venta") || text.includes("ingreso")) {
    return `Sus ingresos registrados son ${money(income)}, señor.`;
  }

  if (
    text.includes("balance") ||
    text.includes("ganancia") ||
    text.includes("utilidad") ||
    text.includes("contabilidad")
  ) {
    return `Su balance, señor:\n\nIngresos: ${money(income)}\nGastos: ${money(expenses)}\nGanancia: ${money(profit)}`;
  }

  if (
    text.includes("hola") ||
    text.includes("buenos dias") ||
    text.includes("buenas tardes") ||
    text.includes("buenas noches")
  ) {
    return JARVIS_PERSONALITY.pick(JARVIS_PERSONALITY.intro);
  }

  if (text.includes("gracias")) {
    return JARVIS_PERSONALITY.pick(JARVIS_PERSONALITY.thanks);
  }

  if (
    text.includes("ayuda") ||
    text.includes("que puedes hacer") ||
    text.includes("como funciona")
  ) {
    return JARVIS_PERSONALITY.pick(JARVIS_PERSONALITY.help);
  }

  return JARVIS_PERSONALITY.pick(JARVIS_PERSONALITY.confused);
}

// PROCESAR CONVERSACIÓN
async function processMessage(message) {
  const text = message.trim();
  const normalized = normalize(text);

  if (!text) return "Dígame, señor.";

  if (normalized === "cancelar" && voiceState.step) {
    voiceState.step = null;
    voiceState.product = null;
    voiceState.movement = null;

    return "Operación cancelada, señor. No se guardaron cambios.";
  }

  // AGREGAR PRODUCTO
  if (voiceState.step === "product-name") {
    voiceState.product = {
      name: text,
      price: 0,
      stock: 0
    };

    voiceState.step = "product-price";
    return `Entendido, señor. ¿Cuál es el precio de ${text}?`;
  }

  if (voiceState.step === "product-price") {
    const price = numberFromSpeech(text);

    if (price === null || price < 0) {
      return "Dígame un precio válido, señor.";
    }

    voiceState.product.price = price;
    voiceState.step = "product-stock";

    return "¿Cuántas unidades tiene disponibles, señor?";
  }

  if (voiceState.step === "product-stock") {
    const stock = numberFromSpeech(text);

    if (stock === null || stock < 0) {
      return "Dígame una cantidad válida, señor.";
    }

    voiceState.product.stock = Math.trunc(stock);
    voiceState.step = "product-confirm";

    const p = voiceState.product;

    return `Confirmemos, señor:\nProducto: ${p.name}\nPrecio: ${money(p.price)}\nExistencias: ${p.stock}\n¿Lo guardamos?`;
  }

  if (voiceState.step === "product-confirm") {
    if (/^(si|sí|correcto|confirmar|acepto|dale)/i.test(normalized)) {
      const p = voiceState.product;

      addProduct(p);

      voiceState.step = null;
      voiceState.product = null;

      return `Excelente, señor. ${p.name} ya está guardado en su inventario.`;
    }

    voiceState.step = null;
    voiceState.product = null;

    return "Entendido, señor. No se guardó el producto.";
  }

  // REGISTRAR GASTOS
  if (voiceState.step === "expense-concept") {
    voiceState.movement = {
      concept: text,
      amount: 0
    };

    voiceState.step = "expense-amount";

    return `¿Cuánto gastó en ${text}, señor?`;
  }

  if (voiceState.step === "expense-amount") {
    const amount = numberFromSpeech(text);

    if (amount === null || amount <= 0) {
      return "Dígame un monto válido, señor.";
    }

    voiceState.movement.amount = amount;
    voiceState.step = "expense-confirm";

    return `Gasto de ${money(amount)} por ${voiceState.movement.concept}. ¿Lo registramos?`;
  }

  if (voiceState.step === "expense-confirm") {
    if (/^(si|sí|correcto|confirmar|dale)/i.test(normalized)) {
      const movement = voiceState.movement;

      store.movements.push({
        id: makeId(),
        type: "expense",
        concept: movement.concept,
        amount: movement.amount,
        date: new Date().toLocaleDateString("es-DO")
      });

      save();
      renderAccounting();

      voiceState.step = null;
      voiceState.movement = null;

      return `Gasto registrado correctamente, señor: ${money(movement.amount)}.`;
    }

    voiceState.step = null;
    voiceState.movement = null;

    return "No se registró el gasto, señor.";
  }

  // REGISTRAR VENTAS
  if (voiceState.step === "sale-name") {
    const product = store.products.find(
      p => normalize(p.name) === normalized
    );

    if (!product) {
      return `No encuentro ${text} en su inventario, señor.`;
    }

    voiceState.movement = {
      productName: product.name
    };

    voiceState.step = "sale-quantity";

    return `¿Cuántas unidades de ${product.name} vendió? Tiene ${product.stock} disponibles.`;
  }

  if (voiceState.step === "sale-quantity") {
    const quantity = numberFromSpeech(text);

    if (quantity === null || quantity <= 0) {
      return "Dígame una cantidad válida, señor.";
    }

    const result = registerSale(
      voiceState.movement.productName,
      Math.trunc(quantity)
    );

    voiceState.step = null;
    voiceState.movement = null;

    return result;
  }

  return localNaturalAnswer(text);
}

// FORMULARIO DEL CHAT
function initializeChat() {
  const form = $("#chatForm");
  const input = $("#chatInput");

  if (!form || !input) {
    console.error("Jarvis: No se encontró #chatForm o #chatInput. Revise el HTML.");
    return;
  }

  form.addEventListener("submit", async event => {
    event.preventDefault();

    const text = input.value.trim();
    if (!text) return;

    addMessage(text, "user");
    input.value = "";
    input.focus();

    try {
      const reply = await processMessage(text);

      addMessage(reply, "bot");
      speak(reply);
    } catch (error) {
      console.error("Error procesando mensaje:", error);

      const reply = "Disculpe, señor. Ocurrió un problema. Intente nuevamente.";
      addMessage(reply, "bot");
    }
  });
}

// PESTAÑAS
function initializeTabs() {
  document.querySelectorAll(".tab").forEach(tab => {
    tab.addEventListener("click", () => {
      document.querySelectorAll(".tab, .view").forEach(element => {
        element.classList.remove("active");
      });

      tab.classList.add("active");

      const view = document.getElementById(tab.dataset.view);

      if (view) {
        view.classList.add("active");
      } else {
        console.warn("No existe esta vista:", tab.dataset.view);
      }
    });
  });
}

// INICIO DEL SISTEMA
function initializeJarvis() {
  try {
    initializeTabs();
    initializeChat();

    restoreMessages();
    renderProducts();
    renderAccounting();

    console.log("JARVIS iniciado correctamente.");

    if (!store.history.length) {
      addMessage(
        JARVIS_PERSONALITY.pick(JARVIS_PERSONALITY.intro),
        "bot"
      );
    }
  } catch (error) {
    console.error("Error iniciando JARVIS:", error);
    toast("Error al iniciar Jarvis. Revise la consola.");
  }
}

// ESPERAR A QUE CARGUE EL HTML
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initializeJarvis);
} else {
  initializeJarvis();
}
