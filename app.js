const store = {
  products: JSON.parse(localStorage.getItem("jarvis-products") || "[]"),
  movements: JSON.parse(localStorage.getItem("jarvis-movements") || "[]"),
  examples: JSON.parse(localStorage.getItem("jarvis-examples") || "[]"),
  apiBaseUrl: localStorage.getItem("jarvis-api-url") || "",
  shopifyDomain: localStorage.getItem("jarvis-shopify-domain") || "ogexeis.myshopify.com",
  whatsappNumber: localStorage.getItem("jarvis-whatsapp-number") || "",
  instructions: localStorage.getItem("jarvis-instructions") ||
    "Jarvis, escúchame bien. A partir de ahora eres mi asistente de la tienda Ogexeis. Habla natural, como alguien de República Dominicana, cortés pero cercano. No seas robótico. Usa solo precios, existencias y datos reales registrados. Si no sabes algo, di exactamente: “Déjame revisar eso y enseguida te digo”. Varía las respuestas, no repitas siempre lo mismo y mantén las respuestas cortas.",
  knowledge: localStorage.getItem("jarvis-knowledge") || ""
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
  localStorage.setItem("jarvis-examples", JSON.stringify(store.examples));
  localStorage.setItem("jarvis-api-url", store.apiBaseUrl);
  localStorage.setItem("jarvis-instructions", store.instructions);
  localStorage.setItem("jarvis-knowledge", store.knowledge);
  localStorage.setItem("jarvis-shopify-domain", store.shopifyDomain);
  localStorage.setItem("jarvis-whatsapp-number", store.whatsappNumber);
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
}

const FALLBACK_REPLIES = [
  "Déjame revisar eso y enseguida te digo.",
  "Ese dato no lo tengo confirmado ahora mismo. ¿Quieres que revise los productos o la contabilidad?",
  "No me queda claro ese dato todavía. Dime si te refieres a un producto, una venta o un movimiento."
];
let fallbackIndex = 0;

function fallbackReply() {
  const reply = FALLBACK_REPLIES[fallbackIndex % FALLBACK_REPLIES.length];
  fallbackIndex += 1;
  return reply;
}

function answer(message) {
  const text = message.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (/^(hi|hey|hello|hola|saludos|buenos dias|buenas tardes|buenas noches)\b/.test(text)) {
    return "¡Hola! Soy Jarvis de Ogexeis. ¿Qué necesitas?";
  }
  const example = store.examples.find((item) => {
    const question = item.question.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    return text.includes(question) || question.includes(text);
  });
  if (example) return example.response;

  if (text.includes("subir") && text.includes("producto")) {
    voiceState.step = "product-name";
    return "Dime el nombre del producto.";
  }
  if (text.includes("registrar") && text.includes("gasto")) {
    voiceState.step = "expense-concept";
    return "Dime el concepto del gasto.";
  }
  if (text.includes("vend") || text.includes("producto") || text.includes("catalog")) {
    if (!store.products.length) return "Todavía no tengo productos registrados en el catálogo. Agrégalos en la sección Productos y te los muestro.";
    return "¡Claro! Estos son los productos registrados:\n" + store.products
      .map((product) => `• ${product.name}: ${money(product.price)} (stock ${product.stock})`)
      .join("\n");
  }
  if (text.includes("mas vendido") || text.includes("ventas")) {
    const sales = store.movements
      .filter((movement) => movement.type === "income")
      .reduce((total, movement) => total + movement.amount, 0);
    return `Los ingresos registrados son ${money(sales)}. Para saber qué producto se vendió más, registra las ventas por producto en el catálogo.`;
  }
  if (text.includes("contab") || text.includes("gasto") || text.includes("utilidad") || text.includes("saldo")) {
    const income = store.movements.filter((item) => item.type === "income").reduce((total, item) => total + item.amount, 0);
    const expenses = store.movements.filter((item) => item.type === "expense").reduce((total, item) => total + item.amount, 0);
    return `Revisé los movimientos registrados: ingresos ${money(income)}, gastos ${money(expenses)} y utilidad ${money(income - expenses)}.`;
  }
  if (text.includes("quien eres") || text.includes("que eres") || text.includes("como te llamas")) {
    return "Soy Jarvis, el asistente de Ogexeis. Estoy para ayudarte con productos, ventas y contabilidad.";
  }
  if (text.includes("entendido") || text.includes("entiendes")) {
    return "Entendido. Hablaré de forma natural y cercana, sin decirme robótico, y si no tengo una información clara te diré: «Déjame revisar eso y enseguida te digo».";
  }
  return null;
}

const voiceState = {
  step: null,
  product: null,
  movement: null
};

function speak(text) {
  if (!("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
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

  if (voiceState.step === "product-name") {
    voiceState.product = { name: text, price: 0, stock: 0 };
    voiceState.step = "product-price";
    return "¿Cuál es el precio?";
  }
  if (voiceState.step === "product-price") {
    const price = numberFromSpeech(text);
    if (price === null) return "No escuché el precio. Dime solo el número.";
    voiceState.product.price = price;
    voiceState.step = "product-stock";
    return "¿Cuánto stock tienes?";
  }
  if (voiceState.step === "product-stock") {
    const stock = numberFromSpeech(text);
    if (stock === null) return "No escuché el stock. Dime una cantidad.";
    voiceState.product.stock = Math.max(0, Math.trunc(stock));
    voiceState.step = "product-confirm";
    const product = voiceState.product;
    return `Voy a guardar ${product.name}, a ${money(product.price)}, con ${product.stock} unidades. Di sí para aprobar o no para cancelar.`;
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
      return `Producto ${product.name} guardado.`;
    }
    voiceState.step = null;
    voiceState.product = null;
    return "Cancelé la subida del producto.";
  }

  if (voiceState.step === "expense-concept") {
    voiceState.movement = { type: "expense", concept: text, amount: 0 };
    voiceState.step = "expense-amount";
    return "¿Cuánto costó?";
  }
  if (voiceState.step === "expense-amount") {
    const amount = numberFromSpeech(text);
    if (amount === null) return "No escuché el monto. Dime solo el número.";
    voiceState.movement.amount = amount;
    voiceState.step = "expense-confirm";
    const movement = voiceState.movement;
    return `Voy a registrar un gasto de ${money(amount)} por ${movement.concept}. Di sí para aprobar o no para cancelar.`;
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
      return `Gasto registrado por ${money(movement.amount)}.`;
    }
    voiceState.step = null;
    voiceState.movement = null;
    return "Cancelé el gasto.";
  }

  const localReply = answer(text);
  if (localReply !== null) return localReply;
  if (!store.apiBaseUrl) return fallbackReply();

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 25000);
  try {
    const response = await fetch(`${store.apiBaseUrl}/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "omit",
      signal: controller.signal,
      body: JSON.stringify({
        message: text,
        instructions: store.instructions,
        knowledge: store.knowledge,
        examples: store.examples.slice(0, 15),
        products: store.products.slice(0, 50).map((product) => ({
          name: product.name,
          price: product.price,
          stock: product.stock,
          description: String(product.description || "").slice(0, 300)
        })),
        accounting: {
          income: store.movements.filter((item) => item.type === "income").reduce((sum, item) => sum + item.amount, 0),
          expenses: store.movements.filter((item) => item.type === "expense").reduce((sum, item) => sum + item.amount, 0)
        }
      })
    });
    const data = await response.json();
    if (!response.ok || typeof data.reply !== "string") {
      throw new Error(data.error || "Respuesta inválida del asistente");
    }
    return data.reply;
  } catch (error) {
    console.error("No se pudo consultar el backend de Jarvis:", error);
    return "No pude conectar con Gemini ahora mismo. Revisa la conexión del backend en Ajustes; " +
      "mientras tanto puedo mostrar los productos y balances guardados aquí.";
  } finally {
    clearTimeout(timeout);
  }
}

$("#chatForm").onsubmit = (event) => {
  event.preventDefault();
  const input = $("#chatInput");
  const text = input.value.trim();
  if (!text) return;
  addMessage(text, "user");
  input.value = "";
  setTimeout(async () => {
    const reply = await processMessage(text);
    addMessage(reply);
    speak(reply);
  }, 200);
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
    const info = document.createElement("div");
    const name = document.createElement("strong");
    name.textContent = product.name;
    const details = document.createElement("span");
    details.textContent = `${money(product.price)} · Stock ${product.stock}`;
    info.append(name, details);
    const actions = document.createElement("div");
    actions.className = "item-actions";
    const share = document.createElement("button");
    share.type = "button";
    share.className = "share";
    share.textContent = "WhatsApp";
    share.setAttribute("aria-label", `Compartir ${product.name} por WhatsApp`);
    share.addEventListener("click", () => shareProduct(product));
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "Eliminar";
    remove.setAttribute("aria-label", `Eliminar ${product.name}`);
    remove.addEventListener("click", () => {
      store.products = store.products.filter((entry) => entry.id !== product.id);
      save();
      renderProducts();
      toast("Producto eliminado");
    });
    actions.append(share, remove);
    item.append(info, actions);
    list.append(item);
  });
}

function shareProduct(product) {
  const phone = window.prompt("Escribe el teléfono del cliente con código de país (solo números):");
  if (!phone) return;
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 8 || digits.length > 15) {
    toast("Revisa el teléfono e incluye el código de país");
    return;
  }
  const description = product.description ? ` ${product.description}` : "";
  const availability = product.stock > 0 ? "Disponible" : "Consulta disponibilidad";
  const message = `¡Hola! Te comparto ${product.name}: ${money(product.price)}. ${availability}.${description}`;
  window.open(`https://wa.me/${digits}?text=${encodeURIComponent(message)}`, "_blank", "noopener,noreferrer");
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
  const income = store.movements.filter((item) => item.type === "income").reduce((total, item) => total + item.amount, 0);
  const expenses = store.movements.filter((item) => item.type === "expense").reduce((total, item) => total + item.amount, 0);
  $("#income").textContent = money(income);
  $("#expenses").textContent = money(expenses);
  $("#profit").textContent = money(income - expenses);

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
    date: new Date().toLocaleDateString("es-CO")
  });
  save();
  event.currentTarget.reset();
  renderAccounting();
  toast("Movimiento registrado");
});

$("#instructionsInput").value = store.instructions;
$("#knowledgeInput").value = store.knowledge;

$("#instructionsForm").addEventListener("submit", (event) => {
  event.preventDefault();
  store.instructions = $("#instructionsInput").value.trim();
  store.knowledge = $("#knowledgeInput").value.trim();
  save();
  toast("Instrucciones guardadas en este teléfono");
});

function renderExamples() {
  const list = $("#exampleList");
  list.replaceChildren();
  store.examples.forEach((example, index) => {
    const item = document.createElement("article");
    item.className = "item";
    const content = document.createElement("div");
    const question = document.createElement("strong");
    question.textContent = `Si dicen: ${example.question}`;
    const response = document.createElement("span");
    response.textContent = `Jarvis: ${example.response}`;
    content.append(question, response);
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "Eliminar";
    remove.setAttribute("aria-label", `Eliminar ejemplo ${example.question}`);
    remove.addEventListener("click", () => {
      store.examples.splice(index, 1);
      save();
      renderExamples();
      toast("Ejemplo eliminado");
    });
    item.append(content, remove);
    list.append(item);
  });
}

$("#exampleForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  store.examples.push({
    question: data.get("question").trim(),
    response: data.get("response").trim()
  });
  save();
  event.currentTarget.reset();
  renderExamples();
  toast("Ejemplo guardado para próximas conversaciones");
});

$("#shopifyDomain").value = store.shopifyDomain;
$("#whatsappNumber").value = store.whatsappNumber;
$("#apiBaseUrl").value = store.apiBaseUrl;

function refreshConnectorLinks() {
  const shop = store.shopifyDomain;
  $("#openShopify").href = shop
    ? `https://${shop}/admin/products`
    : "https://www.shopify.com/";
  $("#openShopify").textContent = shop ? "Abrir productos en Shopify" : "Abrir Shopify";
  const number = store.whatsappNumber.replace(/\D/g, "");
  $("#openWhatsApp").href = number ? `https://wa.me/${number}` : "https://wa.me/";
}

$("#connectorsForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const apiText = $("#apiBaseUrl").value.trim().replace(/\/+$/, "");
  let apiUrl = "";
  if (apiText) {
    try {
      const parsed = new URL(apiText);
      if (parsed.username || parsed.password || parsed.search || parsed.hash ||
          (parsed.protocol !== "https:" && parsed.hostname !== "localhost" && parsed.hostname !== "127.0.0.1")) {
        throw new Error("URL no segura");
      }
      apiUrl = parsed.origin;
    } catch {
      toast("Escribe una URL HTTPS válida del backend");
      return;
    }
  }
  const domain = $("#shopifyDomain").value.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/+$/, "");
  if (domain && !/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(domain)) {
    toast("Usa el dominio tienda.myshopify.com");
    return;
  }
  store.apiBaseUrl = apiUrl;
  store.shopifyDomain = domain;
  save();
  refreshConnectorLinks();
  $("#apiStatus").textContent = apiUrl
    ? "URL del backend guardada. Comprueba la conexión; Gemini y WhatsApp requieren configurar secretos en Render."
    : "El backend automático aún no está configurado.";
  toast("Conectores guardados");
});

$("#testApi").addEventListener("click", async () => {
  const apiText = $("#apiBaseUrl").value.trim().replace(/\/+$/, "");
  if (!apiText) {
    toast("Primero escribe la URL del backend");
    return;
  }
  $("#apiStatus").textContent = "Probando conexión...";
  try {
    const parsed = new URL(apiText);
    if (parsed.username || parsed.password || parsed.search || parsed.hash ||
        (parsed.protocol !== "https:" && parsed.hostname !== "localhost" && parsed.hostname !== "127.0.0.1")) {
      throw new Error("URL no segura");
    }
    const apiUrl = parsed.origin;
    const response = await fetch(`${apiUrl}/health`, { credentials: "omit" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const status = await response.json();
    $("#apiStatus").textContent =
      `Backend conectado · Gemini ${status.gemini ? "listo" : "falta su clave"} · ` +
      `WhatsApp ${status.whatsapp ? "configurado" : "faltan credenciales"} · ` +
      `Shopify ${status.shopify ? "configurado" : "falta token de lectura"}.`;
  } catch (error) {
    $("#apiStatus").textContent = "No se pudo conectar. Verifica que el backend esté publicado y que la URL sea correcta.";
    console.error("Prueba de conexión con Jarvis fallida:", error);
  }
});

$("#whatsappForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const phone = $("#whatsappNumber").value.replace(/\D/g, "");
  if (phone && (phone.length < 8 || phone.length > 15)) {
    toast("El número debe incluir el código de país");
    return;
  }
  store.whatsappNumber = phone;
  $("#whatsappNumber").value = phone;
  save();
  refreshConnectorLinks();
  toast("Número de WhatsApp guardado");
});

function csvCell(value) {
  return `"${String(value ?? "").replaceAll('"', '""')}"`;
}

$("#exportShopify").addEventListener("click", () => {
  if (!store.products.length) {
    toast("Primero agrega productos al catálogo");
    return;
  }
  const headers = [
    "Handle", "Title", "Body (HTML)", "Vendor", "Product Type", "Published",
    "Option1 Name", "Option1 Value", "Variant Price", "Variant Inventory Tracker",
    "Variant Inventory Qty", "Variant Inventory Policy", "Variant Fulfillment Service"
  ];
  const rows = store.products.map((product) => [
    `${product.name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}-${product.id.slice(0, 8)}`,
    product.name,
    product.description,
    "Ogexeis",
    "",
    "TRUE",
    "Title",
    "Default Title",
    Number(product.price).toFixed(2),
    "shopify",
    product.stock,
    "deny",
    "manual"
  ]);
  const csv = [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "ogexeis-productos-shopify.csv";
  anchor.click();
  URL.revokeObjectURL(url);
  $("#shopifyStatus").textContent = "CSV descargado. En Shopify, impórtalo desde Productos > Importar y revisa los datos antes de publicarlos.";
});

refreshConnectorLinks();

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
      ? "Permite el micrófono para usar la voz."
      : "No pude escuchar. Intenta otra vez.";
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
    const reply = "Este navegador no admite reconocimiento de voz. Puedes escribir aquí.";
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

addMessage("¡Hola! Soy Jarvis de Ogexeis. ¿Qué necesitas?");
renderProducts();
renderAccounting();
renderExamples();
