// ============================================================
// JARVIS v2 — Asistente de Ogexeis
// Mejoras: confirmaciones seguras, montos RD, ventas, pedidos
// contra entrega, más vendidos, stock bajo, voz, respaldo.
// ============================================================

const LOW_STOCK = 3;
const ORDER_STATUSES = ["pendiente", "confirmado", "en ruta", "entregado", "rechazado"];

// ---------- Almacenamiento ----------
const load = (key) => {
  try { return JSON.parse(localStorage.getItem(key) || "[]"); }
  catch { return []; }
};

const store = {
  products: load("jarvis-products"),
  movements: load("jarvis-movements"),
  orders: load("jarvis-orders"),
  history: load("jarvis-history")
};

function save() {
  try {
    localStorage.setItem("jarvis-products", JSON.stringify(store.products));
    localStorage.setItem("jarvis-movements", JSON.stringify(store.movements));
    localStorage.setItem("jarvis-orders", JSON.stringify(store.orders));
    localStorage.setItem("jarvis-history", JSON.stringify(store.history.slice(-50)));
  } catch {
    toast("⚠️ No pude guardar los datos en este navegador");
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

const isYes = (n) => /^(si|dale|claro|ok|okey|correcto|confirmo|confirma|afirmativo|de una|listo)\b/.test(n);

const WORD_NUMBERS = {
  un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5,
  seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10
};

// En RD la coma separa miles: "1,500" = 1500. Un solo decimal con punto o coma corto: "12.5"
function numberFromSpeech(text) {
  const n = norm(text);
  const match = n.match(/\d[\d.,]*/);
  if (match) {
    let raw = match[0].replace(/[.,]+$/, "");
    raw = raw.replace(/[.,](?=\d{3}(\D|$))/g, ""); // quita separadores de miles
    raw = raw.replace(",", ".");
    const value = Number(raw);
    return Number.isFinite(value) ? value : null;
  }
  for (const word of n.split(/\s+/)) {
    if (word in WORD_NUMBERS) return WORD_NUMBERS[word];
  }
  return null;
}

function escapeHTML(text) {
  const span = document.createElement("span");
  span.textContent = text;
  return span.innerHTML;
}

function toast(message) {
  const element = $("#toast");
  if (!element) return;
  element.textContent = message;
  element.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => element.classList.remove("show"), 2500);
}

function findProduct(text) {
  const n = norm(text);
  if (!n) return null;
  return (
    store.products.find((p) => norm(p.name) === n) ||
    store.products.find((p) => norm(p.name).includes(n) || n.includes(norm(p.name))) ||
    null
  );
}

// ---------- Pestañas ----------
document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".tab, .view").forEach((el) => el.classList.remove("active"));
    tab.classList.add("active");
    document.getElementById(tab.dataset.view)?.classList.add("active");
  });
});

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

// ---------- Personalidad ----------
const JARVIS_PERSONALITY = {
  name: "Jarvis",
  style: "Cercano, amable, directo, dominicano de corazón. Frases cortas y naturales.",

  pick(options) {
    const lastBot = [...store.history].reverse().find((m) => m.sender === "bot")?.text || "";
    const filtered = options.filter((o) => o !== lastBot);
    const pool = filtered.length ? filtered : options;
    return pool[Math.floor(Math.random() * pool.length)];
  },

  intro: [
    "¡Buenas! Soy Jarvis, tu asistente de Ogexeis. ¿En qué te echo una mano hoy?",
    "¡Hola! Aquí estoy listo. Dime qué necesitas: productos, ventas, pedidos o cuentas.",
    "¡Qué tal! Jarvis a la orden. Cuéntame, ¿qué vamos haciendo hoy?"
  ],
  returning: [
    "¡De vuelta por aquí! ¿Revisamos pedidos, inventario o ventas?",
    "¡Bienvenido otra vez! ¿Qué necesitas ver?"
  ],
  thanks: [
    "¡Con mucho gusto! Aquí andamos para lo que necesites.",
    "¡No hay de qué! Vuelve cuando quieras.",
    "¡A la orden siempre! Que te vaya súper bien."
  ],
  help: [
    "Puedo registrar ventas y gastos, llevar tus pedidos contra entrega, decirte lo más vendido, avisarte del stock bajo y subir productos. ¿Por dónde empezamos?",
    "Dime: «nuevo pedido», «registrar venta», «pedidos», «más vendido», «stock bajo» o «contabilidad». Tú mandas.",
    "A tu disposición. Solo dime qué quieres hacer y lo hacemos juntos."
  ]
};

// ---------- Contabilidad y reportes ----------
function getAccountingSummary() {
  const income = store.movements.filter((m) => m.type === "income").reduce((t, m) => t + m.amount, 0);
  const expenses = store.movements.filter((m) => m.type === "expense").reduce((t, m) => t + m.amount, 0);
  return { income, expenses, profit: income - expenses };
}

function topSellers(limit = 5) {
  const totals = {};
  store.movements
    .filter((m) => m.type === "income" && m.productName)
    .forEach((m) => {
      totals[m.productName] = totals[m.productName] || { qty: 0, amount: 0 };
      totals[m.productName].qty += m.qty || 0;
      totals[m.productName].amount += m.amount;
    });
  return Object.entries(totals)
    .sort((a, b) => b[1].qty - a[1].qty)
    .slice(0, limit);
}

function lowStockProducts() {
  return store.products.filter((p) => p.stock <= LOW_STOCK);
}

function ordersSummary() {
  const counts = {};
  ORDER_STATUSES.forEach((s) => (counts[s] = 0));
  store.orders.forEach((o) => (counts[o.status] += 1));
  return counts;
}

// ---------- Pedidos contra entrega ----------
function nextOrderNumber() {
  return store.orders.reduce((max, o) => Math.max(max, o.number), 0) + 1;
}

function setOrderStatus(orderId, status) {
  const order = store.orders.find((o) => o.id === orderId);
  if (!order) return { ok: false, msg: "No encontré ese pedido." };
  if (["entregado", "rechazado"].includes(order.status)) {
    return { ok: false, msg: `El pedido #${order.number} ya está ${order.status}.` };
  }

  order.status = status;

  if (status === "entregado" && !order.paid) {
    order.paid = true;
    store.movements.push({
      id: crypto.randomUUID(),
      type: "income",
      amount: order.total,
      concept: `Pedido #${order.number} entregado (${order.productName} x${order.qty})`,
      productId: order.productId,
      productName: order.productName,
      qty: order.qty,
      date: new Date().toLocaleDateString("es-DO")
    });
  }

  if (status === "rechazado" && !order.restored) {
    order.restored = true;
    const product = store.products.find((p) => p.id === order.productId);
    if (product) product.stock += order.qty;
  }

  save();
  renderOrders();
  renderProducts();
  renderAccounting();
  return { ok: true, msg: `Pedido #${order.number} → ${status}.` };
}

// ---------- Respaldo ----------
function exportData() {
  const blob = new Blob(
    [JSON.stringify({ products: store.products, movements: store.movements, orders: store.orders }, null, 2)],
    { type: "application/json" }
  );
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `jarvis-respaldo-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  URL.revokeObjectURL(url);
}

// ---------- Intenciones (sin flujo activo) ----------
function localNaturalAnswer(message) {
  const text = norm(message);
  const recentUserTurns = store.history.filter((m) => m.sender === "user").slice(-3);
  const { income, expenses, profit } = getAccountingSummary();
  const P = JARVIS_PERSONALITY;

  // Cambiar estado de pedido: "entregar pedido 3", "confirmar pedido 2", "rechazar pedido 1"
  const statusCmd = text.match(/(confirmar|entregar|rechazar|despachar)\s+(?:el\s+)?pedido\s+#?(\d+)/);
  if (statusCmd) {
    const map = { confirmar: "confirmado", entregar: "entregado", rechazar: "rechazado", despachar: "en ruta" };
    const order = store.orders.find((o) => o.number === Number(statusCmd[2]));
    if (!order) return `No encuentro el pedido #${statusCmd[2]}.`;
    return setOrderStatus(order.id, map[statusCmd[1]]).msg;
  }

  // Nuevo pedido
  if (text.includes("pedido") && /(nuevo|crear|registrar|anotar|agregar)/.test(text)) {
    if (!store.products.length) return "Primero necesitas productos. Dime «subir producto».";
    voiceState.step = "order-customer";
    voiceState.data = {};
    return P.pick(["¡Dale! ¿Cómo se llama el cliente?", "Listo, vamos con el pedido. ¿Nombre del cliente?"]);
  }

  // Ver pedidos
  if (text.includes("pedido")) {
    if (!store.orders.length) return "Todavía no hay pedidos. Dime «nuevo pedido» para crear el primero.";
    const c = ordersSummary();
    const open = store.orders
      .filter((o) => !["entregado", "rechazado"].includes(o.status))
      .map((o) => `• #${o.number} ${o.customer} — ${o.productName} x${o.qty} (${o.status})`);
    return (
      `Pedidos: ${c.pendiente} pendientes, ${c.confirmado} confirmados, ${c["en ruta"]} en ruta, ` +
      `${c.entregado} entregados, ${c.rechazado} rechazados.` +
      (open.length ? `\n\nAbiertos:\n${open.join("\n")}` : "")
    );
  }

  // Registrar venta
  if (/vendi/.test(text) || (text.includes("venta") && /(registrar|nueva|anotar|agregar)/.test(text))) {
    if (!store.products.length) return "Primero necesitas productos. Dime «subir producto».";
    voiceState.step = "sale-product";
    voiceState.data = {};
    return P.pick(["¡Perfecto! ¿Qué producto vendiste?", "Dale, ¿cuál producto fue?"]);
  }

  // Subir producto
  if ((text.includes("subir") || text.includes("agregar")) && text.includes("producto")) {
    voiceState.step = "product-name";
    voiceState.data = {};
    return P.pick(["¡Dale! ¿Cómo se llama el producto?", "Perfecto, cuéntame. ¿Qué nombre le ponemos?"]);
  }

  // Registrar gasto
  if ((text.includes("registrar") || text.includes("anotar")) && text.includes("gasto")) {
    voiceState.step = "expense-concept";
    voiceState.data = {};
    return P.pick(["Anótalo ya. ¿En qué se fue ese dinero?", "De una, dime: ¿para qué fue ese gasto?"]);
  }

  // Más vendido
  if (/(mas vendido|se vende|mejor vendido|top)/.test(text)) {
    const top = topSellers();
    if (!top.length) return "Aún no hay ventas con producto registrado. Dime «registrar venta» o marca pedidos como entregados.";
    return `Lo más vendido:\n${top
      .map(([name, d], i) => `${i + 1}. ${name} — ${d.qty} uds (${money(d.amount)})`)
      .join("\n")}`;
  }

  // Stock bajo
  if (/(stock bajo|poco stock|se acaba|agotando|agotado|reponer)/.test(text)) {
    const low = lowStockProducts();
    if (!low.length) return "Todo bien, ningún producto anda con stock bajo. 👌";
    return `Ojo con estos:\n${low.map((p) => `• ${p.name} — quedan ${p.stock}`).join("\n")}`;
  }

  // Respaldo
  if (/(respaldo|exportar|backup)/.test(text)) {
    exportData();
    return "Listo, descargué tu respaldo en un archivo JSON. Guárdalo en un lugar seguro.";
  }

  // Catálogo
  if (/(producto|catalogo|inventario|disponible)/.test(text)) {
    if (!store.products.length) {
      return P.pick([
        "Todavía no tienes productos guardados. Dime «subir producto» y empezamos.",
        "Aún no hay productos en tu inventario. ¿Quieres agregar el primero?"
      ]);
    }
    const intro = P.pick(["¡Aquí tienes tu catálogo!", "Esto es lo que tienes disponible:", "Tu inventario de hoy:"]);
    return `${intro}\n\n${store.products.map((p) => `• ${p.name} — ${money(p.price)} | ${p.stock} en stock`).join("\n")}`;
  }

  // Ventas / ingresos
  if (/(venta|ingreso|cuanto llevas)/.test(text)) {
    return P.pick([
      `Llevas ${money(income)} en ingresos registrados. ¿Vemos gastos y utilidad?`,
      `Vas con ${money(income)} de ingresos. ¿Revisamos el balance completo?`
    ]);
  }

  // Contabilidad
  if (/(contab|utilidad|balance|saldo|ganancia)/.test(text)) {
    return P.pick([
      `Aquí va tu resumen:\n💵 Ingresos: ${money(income)}\n📉 Gastos: ${money(expenses)}\n✨ Utilidad neta: ${money(profit)}`,
      `Al momento tienes:\nIngresos: ${money(income)}\nGastos: ${money(expenses)}\nGanancia real: ${money(profit)}`
    ]);
  }

  // Saludos
  if (/\b(hola|buenos dias|buenas tardes|buenas noches|buenas)\b/.test(text)) {
    return recentUserTurns.length > 1 ? P.pick(P.returning) : P.pick(P.intro);
  }

  // Gracias
  if (/(gracias|te lo agradezco)/.test(text)) return P.pick(P.thanks);

  // Despedida
  if (/\b(adios|hasta luego|nos vemos|chao)\b/.test(text)) {
    return P.pick([
      "¡Hasta luego! Cuídate mucho. 👋",
      "¡Que te vaya súper bien! Aquí estaré cuando regreses. 💪",
      "¡Chao, mucho éxito con todo! ✨"
    ]);
  }

  return P.pick(P.help);
}

async function generateNaturalReply(message) {
  // Aquí luego conectas tu backend con IA (nunca pongas la llave en el navegador).
  return localNaturalAnswer(message);
}

// ---------- Voz ----------
function speak(text) {
  if (!("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const clean = text
    .replace(/\p{Extended_Pictographic}/gu, "")
    .replace(/[•]/g, "")
    .replace(/\n+/g, ". ");
  const utterance = new SpeechSynthesisUtterance(clean);
  utterance.lang = "es-DO";
  utterance.rate = 1.05;
  window.speechSynthesis.speak(utterance);
}

function setupMic() {
  const button = $("#micBtn");
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!button) return;
  if (!SR) { button.hidden = true; return; }
  const rec = new SR();
  rec.lang = "es-DO";
  rec.interimResults = false;
  rec.onresult = (e) => sendMessage(e.results[0][0].transcript);
  rec.onend = () => button.classList.remove("listening");
  rec.onerror = () => { button.classList.remove("listening"); toast("No te escuché bien, intenta otra vez"); };
  button.addEventListener("click", () => {
    window.speechSynthesis?.cancel();
    button.classList.add("listening");
    rec.start();
  });
}

// ---------- Flujos paso a paso ----------
async function processMessage(message) {
  const text = message.trim();
  const n = norm(text);
  const d = voiceState.data;

  if (voiceState.step && /^(cancelar|cancela|olvidalo|déjalo|dejalo)$/.test(n)) {
    resetFlow();
    return JARVIS_PERSONALITY.pick(["¡Listo! Cancelado. Dime qué hacemos ahora.", "Perfecto, no guardé nada."]);
  }

  switch (voiceState.step) {
    // ----- Producto -----
    case "product-name":
      d.name = text;
      voiceState.step = "product-price";
      return `Bien, "${text}". ¿A qué precio lo vamos a poner?`;

    case "product-price": {
      const price = numberFromSpeech(text);
      if (price === null || price < 0) return "Dime solo el número del precio, por favor.";
      d.price = price;
      voiceState.step = "product-stock";
      return "Perfecto. ¿Cuántas unidades tienes en inventario?";
    }
    case "product-stock": {
      const stock = numberFromSpeech(text);
      if (stock === null || stock < 0) return "Solo dime la cantidad, ¿de acuerdo?";
      d.stock = Math.trunc(stock);
      voiceState.step = "product-confirm";
      return `Confirmo: guardar "${d.name}" a ${money(d.price)} con ${d.stock} unidades. ¿Correcto?`;
    }
    case "product-confirm":
      if (isYes(n)) {
        store.products.push({ id: crypto.randomUUID(), name: d.name, price: d.price, stock: d.stock, description: "" });
        save();
        renderProducts();
        const name = d.name;
        resetFlow();
        return `¡Listo! "${name}" ya está en tu inventario. ✅`;
      }
      resetFlow();
      return "Entendido, no lo guardé. Cuando quieras intentamos de nuevo.";

    // ----- Gasto -----
    case "expense-concept":
      d.concept = text;
      voiceState.step = "expense-amount";
      return `Gasto en "${text}". ¿De cuánto fue?`;

    case "expense-amount": {
      const amount = numberFromSpeech(text);
      if (amount === null || amount <= 0) return "Dime solo el monto, por favor.";
      d.amount = amount;
      voiceState.step = "expense-confirm";
      return `Confirmo: gasto de ${money(amount)} por "${d.concept}". ¿Lo registramos?`;
    }
    case "expense-confirm":
      if (isYes(n)) {
        store.movements.push({
          id: crypto.randomUUID(), type: "expense", amount: d.amount, concept: d.concept,
          date: new Date().toLocaleDateString("es-DO")
        });
        save();
        renderAccounting();
        const amount = d.amount;
        resetFlow();
        return `✅ Registrado: gasto de ${money(amount)}.`;
      }
      resetFlow();
      return "Sin problema, no lo registré.";

    // ----- Venta -----
    case "sale-product": {
      const product = findProduct(text);
      if (!product) return `No encuentro ese producto. Tienes: ${store.products.map((p) => p.name).join(", ")}.`;
      if (product.stock <= 0) { resetFlow(); return `"${product.name}" está agotado.`; }
      d.product = product;
      voiceState.step = "sale-qty";
      return `"${product.name}" — ${money(product.price)}, quedan ${product.stock}. ¿Cuántas unidades vendiste?`;
    }
    case "sale-qty": {
      const qty = numberFromSpeech(text);
      if (qty === null || qty < 1) return "Dime la cantidad, por favor.";
      const q = Math.trunc(qty);
      if (q > d.product.stock) return `Solo tienes ${d.product.stock} en stock. ¿Cuántas fueron?`;
      d.qty = q;
      d.total = q * d.product.price;
      voiceState.step = "sale-confirm";
      return `Confirmo: ${q} x "${d.product.name}" = ${money(d.total)}. ¿Registro la venta?`;
    }
    case "sale-confirm":
      if (isYes(n)) {
        const product = store.products.find((p) => p.id === d.product.id);
        product.stock -= d.qty;
        store.movements.push({
          id: crypto.randomUUID(), type: "income", amount: d.total,
          concept: `Venta: ${product.name} x${d.qty}`,
          productId: product.id, productName: product.name, qty: d.qty,
          date: new Date().toLocaleDateString("es-DO")
        });
        save();
        renderProducts();
        renderAccounting();
        const total = d.total;
        const warn = product.stock <= LOW_STOCK ? ` Ojo, te quedan solo ${product.stock}.` : "";
        resetFlow();
        return `✅ Venta de ${money(total)} registrada.${warn}`;
      }
      resetFlow();
      return "Ok, no registré la venta.";

    // ----- Pedido contra entrega -----
    case "order-customer":
      d.customer = text;
      voiceState.step = "order-phone";
      return `Cliente: ${text}. ¿Cuál es su teléfono?`;

    case "order-phone":
      d.phone = text;
      voiceState.step = "order-product";
      return "¿Qué producto pidió?";

    case "order-product": {
      const product = findProduct(text);
      if (!product) return `No encuentro ese producto. Tienes: ${store.products.map((p) => p.name).join(", ")}.`;
      if (product.stock <= 0) return `"${product.name}" está agotado. ¿Otro producto?`;
      d.product = product;
      voiceState.step = "order-qty";
      return `"${product.name}" (${money(product.price)}). ¿Cuántas unidades?`;
    }
    case "order-qty": {
      const qty = numberFromSpeech(text);
      if (qty === null || qty < 1) return "Dime la cantidad, por favor.";
      const q = Math.trunc(qty);
      if (q > d.product.stock) return `Solo tienes ${d.product.stock} en stock. ¿Cuántas?`