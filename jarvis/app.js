const store = {
  products: JSON.parse(localStorage.getItem("jarvis-products") || "[]"),
  movements: JSON.parse(localStorage.getItem("jarvis-movements") || "[]"),
  history: JSON.parse(localStorage.getItem("jarvis-history") || "[]")
};

const $ = (selector) => document.querySelector(selector);

// 💰 Ahora en PESOS DOMINICANOS
const money = (value) => new Intl.NumberFormat("es-DO", {
  style: "currency",
  currency: "DOP",
  maximumFractionDigits: 0
}).format(value);

function save() {
  localStorage.setItem("jarvis-products", JSON.stringify(store.products));
  localStorage.setItem("jarvis-movements", JSON.stringify(store.movements));
  localStorage.setItem("jarvis-history", JSON.stringify(store.history.slice(-50)));
}

function toast(message) {
  const element = $("#toast");
  if (element) {
    element.textContent = message;
    element.classList.add("show");
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => element.classList.remove("show"), 2500);
  }
}

document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".tab, .view").forEach((el) => el.classList.remove("active"));
    tab.classList.add("active");
    document.getElementById(tab.dataset.view).classList.add("active");
  });
});

function addMessage(text, sender = "bot") {
  const message = document.createElement("div");
  message.className = `message ${sender}`;
  message.textContent = text;
  $("#messages")?.append(message);
  if ($("#messages")) $("#messages").scrollTop = $("#messages").scrollHeight;
  store.history.push({ sender, text, at: Date.now() });
  save();
}

const voiceState = {
  step: null,
  product: null,
  movement: null
};

// 🧠 PERSONALIDAD DE JARVIS — ¡AQUÍ ESTÁ TODO!
const JARVIS_PERSONALITY = {
  name: "Jarvis",
  creator: "Tu asistente de confianza de Ogexeis",
  style: "Cercano, amable, directo, dominicano de corazón, sin sonar robótico. Usa frases cortas y naturales. Varía siempre tus respuestas.",
  
  pick(options) {
    const lastBot = [...store.history].reverse().find(m => m.sender === "bot")?.text || "";
    const filtered = options.filter(o => o !== lastBot);
    const pool = filtered.length ? filtered : options;
    return pool[Math.floor(Math.random() * pool.length)];
  },

  intro: [
    "¡Buenas! Soy Jarvis, tu asistente de Ogexeis. ¿En qué te echo una mano hoy?",
    "¡Hola! Aquí estoy listo. Dime qué necesitas: productos, cuentas o algo más.",
    "¡Qué tal! Jarvis a la orden. Cuéntame, ¿qué vamos haciendo hoy?"
  ],

  returning: [
    "¡De vuelta por aquí! ¿Revisamos el inventario, las ventas o registramos algo nuevo?",
    "¡Bienvenido otra vez! Todo en orden por aquí. ¿Qué necesitas ver?"
  ],

  thanks: [
    "¡Con mucho gusto! Aquí andamos para lo que necesites.",
    "¡No hay de qué! Para eso estamos. Vuelve cuando quieras.",
    "¡A la orden siempre! Que te vaya súper bien."
  ],

  confused: [
    "Déjame revisar eso y te aviso enseguida, ¿vale?",
    "Mmm, eso no lo tengo claro todavía. ¿Me lo explicas mejor, por favor?",
    "No estoy seguro de entender bien. ¿Podrías decírmelo de otra forma?"
  ],

  help: [
    "Claro que sí. Puedo mostrarte tus productos, revisar ingresos, gastos y ganancias, o ayudarte a subir algo nuevo. ¿Por dónde empezamos?",
    "Dime: puedo ver tu catálogo, llevar la contabilidad o registrar productos y gastos paso a paso. Tú mandas.",
    "A tu disposición. Solo dime qué quieres hacer y lo hacemos juntos."
  ]
};

function getAccountingSummary() {
  const income = store.movements.filter(i => i.type === "income").reduce((t, i) => t + i.amount, 0);
  const expenses = store.movements.filter(e => e.type === "expense").reduce((t, e) => t + e.amount, 0);
  return { income, expenses, profit: income - expenses };
}

function localNaturalAnswer(message) {
  const text = message.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const recentUserTurns = store.history.filter(m => m.sender === "user").slice(-3).map(m => m.text);
  const { income, expenses, profit } = getAccountingSummary();

  // 📦 SUBIR PRODUCTO
  if (text.includes("subir") && text.includes("producto")) {
    voiceState.step = "product-name";
    return JARVIS_PERSONALITY.pick([
      "¡Dale! Vamos agregándolo. ¿Cómo se llama el producto?",
      "Perfecto, cuéntame. ¿Qué nombre le ponemos?"
    ]);
  }

  if (text.includes("agregar") && text.includes("producto")) {
    voiceState.step = "product-name";
    return JARVIS_PERSONALITY.pick([
      "¡Claro que sí! ¿Cómo se llama?",
      "Vamos con ese producto. Dime el nombre primero."
    ]);
  }

  // 💰 REGISTRAR GASTO
  if (text.includes("registrar") && text.includes("gasto")) {
    voiceState.step = "expense-concept";
    return JARVIS_PERSONALITY.pick([
      "Anótalo ya. ¿En qué se fue ese dinero?",
      "De una, dime: ¿para qué fue ese gasto?"
    ]);
  }

  if (text.includes("anotar") && text.includes("gasto")) {
    voiceState.step = "expense-concept";
    return JARVIS_PERSONALITY.pick([
      "Listo, lo anoto. ¿Cuál es el concepto?",
      "Claro, dime en qué gastaste."
    ]);
  }

  // 📋 VER PRODUCTOS / CATÁLOGO
  if (text.includes("producto") || text.includes("catalogo") || text.includes("tengo") || text.includes("disponible")) {
    if (!store.products.length) {
      return JARVIS_PERSONALITY.pick([
        "Todavía no tienes productos guardados. Dime «subir producto» y empezamos ya mismo.",
        "Aún no hay productos en tu inventario. ¿Quieres agregar el primero ahora?"
      ]);
    }
    const intro = JARVIS_PERSONALITY.pick([
      "¡Aquí tienes tu catálogo completo!",
      "Esto es lo que tienes disponible ahorita mismo:",
      "Tu inventario al día de hoy:"
    ]);
    return `${intro}\n\n${store.products.map(p => `• ${p.name} — ${money(p.price)} | ${p.stock} en stock`).join("\n")}`;
  }

  // 📊 VENTAS / INGRESOS
  if (text.includes("venta") || text.includes("ingreso") || text.includes("cuanto llevas")) {
    return JARVIS_PERSONALITY.pick([
      `Hasta el momento llevas ${money(income)} en ingresos registrados. ¿Quieres ver también los gastos y la utilidad?`,
      `Vas con ${money(income)} de ingresos. ¿Revisamos el balance completo?`
    ]);
  }

  // 📈 CONTABILIDAD COMPLETA
  if (text.includes("contab") || text.includes("utilidad") || text.includes("balance") || text.includes("saldo") || text.includes("ganancia")) {
    return JARVIS_PERSONALITY.pick([
      `Aquí va tu resumen:\n💵 Ingresos: ${money(income)}\n📉 Gastos: ${money(expenses)}\n✨ Utilidad neta: ${money(profit)}\n¿Te sirve la información?`,
      `Al momento tienes:\nIngresos: ${money(income)}\nGastos: ${money(expenses)}\nGanancia real: ${money(profit)}`,
      `Balance completo:\n💵 Entraron: ${money(income)}\n📤 Salieron: ${money(expenses)}\n💰 Quedó: ${money(profit)} de ganancia. ¡Así se avanza! 💪`
    ]);
  }

  // 👋 SALUDOS
  if (text.includes("hola") || text.includes("buenos dias") || text.includes("buenas tardes") || text.includes("buenas noches")) {
    const returning = recentUserTurns.length > 1;
    return returning
      ? JARVIS_PERSONALITY.pick(JARVIS_PERSONALITY.returning)
      : JARVIS_PERSONALITY.pick(JARVIS_PERSONALITY.intro);
  }

  // 🙏 AGRADECIMIENTOS
  if (text.includes("gracias") || text.includes("gracias mucho") || text.includes("te lo agradezco")) {
    return JARVIS_PERSONALITY.pick(JARVIS_PERSONALITY.thanks);
  }

  // 👋 DESPEDIDA
  if (text.includes("adios") || text.includes("hasta luego") || text.includes("nos vemos") || text.includes("chao")) {
    return JARVIS_PERSONALITY.pick([
      "¡Hasta luego! Cuídate mucho y aquí nos vemos pronto. 👋😊",
      "¡Que te vaya súper bien! Aquí estaré cuando regreses. ¡Éxito! 💪",
      "¡Chao, mucho éxito con todo! Nos hablamos enseguida. ✨"
    ]);
  }

  // ❓ AYUDA
  if (text.includes("ayuda") || text.includes("que puedes hacer") || text.includes("como funciona")) {
    return JARVIS_PERSONALITY.pick(JARVIS_PERSONALITY.help);
  }

  // 🔄 RESPUESTA POR DEFECTO
  return JARVIS_PERSONALITY.pick(JARVIS_PERSONALITY.help);
}

async function generateNaturalReply(message) {
  return localNaturalAnswer(message);
}

// 🔊 FUNCIÓN DE VOZ MEJORADA
function speak(text) {
  if (!("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const cleanText = text.replace(/[•💰📉📈✨💵📤💪👋😊]/g, "").replace(/\n/g, " ");
  const utterance = new SpeechSynthesisUtterance(cleanText);
  utterance.lang = "es-DO";
  utterance.rate = 1.05;
  utterance.pitch = 1.0;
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
    voiceState.step = voiceState.product = voiceState.movement = null;
    return JARVIS_PERSONALITY.pick([
      "¡Listo! Cancelado. Dime qué hacemos ahora.",
      "Perfecto, no guardé nada. Aquí seguimos."
    ]);
  }

  // 📦 FLUJO: AGREGAR PRODUCTO
  if (voiceState.step === "product-name") {
    voiceState.product = { name: text, price: 0, stock: 0 };
    voiceState.step = "product-price";
    return JARVIS_PERSONALITY.pick([
      `Bien, "${text}". ¿A qué precio lo vamos a poner?`,
      `¡Buen nombre! ¿Cuánto cuesta cada uno?`
    ]);
  }
  if (voiceState.step === "product-price") {
    const price = numberFromSpeech(text);
    if (price === null) return "Dime solo el número del precio, por favor.";
    voiceState.product.price = price;
    voiceState.step = "product-stock";
    return JARVIS_PERSONALITY.pick([
      "Perfecto. ¿Cuántas unidades tienes en inventario?",
      "¡Buena inversión! ¿Cuántos tienes disponibles?"
    ]);
  }
  if (voiceState.step === "product-stock") {
    const stock = numberFromSpeech(text);
    if (stock === null) return "Solo dime la cantidad, ¿de acuerdo?";
    voiceState.product.stock = Math.max(0, Math.trunc(stock));
    voiceState.step = "product-confirm";
    const p = voiceState.product;
    return `Déjame confirmarte: guardar "${p.name}" a ${money(p.price)} con ${p.stock} unidades. ¿Correcto?`;
  }
  if (voiceState.step === "product-confirm") {
    if (normalized.includes("si") || normalized.includes("sí")) {
      const p = voiceState.product;
      store.products.push({
        id: crypto.randomUUID(),
        name: p.name,
        price: p.price,
        stock: p.stock,
        description: ""
      });
      save();
      renderProducts();
      voiceState.step = voiceState.product = null;
      return JARVIS_PERSONALITY.pick([
        `¡Excelente! "${p.name}" ya está guardado en tu inventario. ✅`,
        `¡Listo! Agregué "${p.name}". Ya aparece en tu catálogo. ¡Bien hecho! 🎉`
      ]);
    }
    voiceState.step = voiceState.product = null;
    return "Entendido, no lo guardé. Cuando quieras intentamos de nuevo.";
  }

  // 💰 FLUJO: REGISTRAR GASTO
  if (voiceState.step === "expense-concept") {
    voiceState.movement = { type: "expense", concept: text, amount: 0 };
    voiceState.step = "expense-amount";
    return JARVIS_PERSONALITY.pick([
      `Entendido, gasto en "${text}". ¿De cuánto fue exactamente?`,
      `Anotado. ¿Cuánto dinero salió para eso?`
    ]);
  }
  if (voiceState.step === "expense-amount") {
    const amount = numberFromSpeech(text);
    if (amount === null) return "Dime solo el monto, por favor.";
    voiceState.movement.amount = amount;
    voiceState.step = "expense-confirm";
    const m = voiceState.movement;
    return `Confirmo: gasto de ${money(amount)} por "${m.concept}". ¿Lo registramos?`;
  }
  if (voiceState.step === "expense-confirm") {
    if (normalized.includes("si") || normalized.includes("sí")) {
      const m = voiceState.movement;
      store.movements.push({
        id: crypto.randomUUID(),
        type: "expense",
        amount: m.amount,
        concept: m.concept,
        date: new Date().toLocaleDateString("es-DO")
      });
      save();
      renderAccounting();
      voiceState.step = voiceState.movement = null;
      return JARVIS_PERSONALITY.pick([
        `✅ ¡Registrado! Gasto de ${money(m.amount)} anotado correctamente.`,
        `Listo, queda registrado. Ya actualicé tus números. ✅`
      ]);
    }
    voiceState.step = voiceState.movement = null;
    return "Sin problema, no lo registré. Avísame cuando estés listo.";
  }

  return generateNaturalReply(text);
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
    speak(reply);
  };
}

function escapeHTML(text) {
  const span = document.createElement("span");
  span.textContent = text;
  return span.innerHTML;
}

function renderProducts() {
  const list = $("#productList");
  if (!list) return;
  list.innerHTML = "";
  if (!store.products.length) {
    list.innerHTML = '<div class="item"><span>Aún no tienes productos. ¡Dile a Jarvis: "subir producto" para empezar!</span></div>';
    return;
  }
  store.products.forEach(product => {
    const item = document.createElement("article");
    item.className = "item";
    item.innerHTML = `
      <div>
        <strong>${escapeHTML(product.name)}</strong>
        <span>${money(product.price)} · Stock: ${product.stock}</span>
      </div>
      <button type="button" data-delete="${product.id}" aria-label="Eliminar ${escapeHTML(product.name)}">Eliminar</button>
    `;
    list.append(item);
  });
  list.querySelectorAll("[data-delete]").forEach(btn => {
    btn.addEventListener("click", () => {
      store.products = store.products.filter(p => p.id !== btn.dataset.delete);
      save();
      renderProducts();
      toast("✅ Producto eliminado");
    });
  });
}

function renderAccounting() {
  const { income, expenses, profit } = getAccountingSummary();
  const incomeEl = $("#income");
  const expensesEl = $("#expenses");
  const profitEl = $("#profit");
  const list = $("#movementList");

  if (incomeEl) incomeEl.textContent = money(income);
  if (expensesEl) expensesEl.textContent = money(expenses);
  if (profitEl) profitEl.textContent = money(profit);
  if (!list) return;

  list.innerHTML = "";
  if (!store.movements.length) {
    list.innerHTML = '<div class="item"><span>Aún no hay movimientos registrados.</span></div>';
    return;
  }
  [...store.movements].reverse().forEach(mov => {
    const item = document.createElement("
