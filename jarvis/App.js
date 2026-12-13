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

const call = { active: false, busy: false, rec: null, wakeLock: null, button: null };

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
  if (!element) return;
  element.textContent = message;
  element.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => element.classList.remove("show"), 2200);
}

document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".tab, .view").forEach((el) => el.classList.remove("active"));
    tab.classList.add("active");
    const viewId = tab.dataset.view;
    if (viewId) document.getElementById(viewId).classList.add("active");
  });
});

function scrollMessages() {
  const el = $("#messages");
  if (el) el.scrollTop = el.scrollHeight;
}

function addMessage(text, sender = "bot") {
  const container = $("#messages");
  if (!container) return;
  const msg = document.createElement("div");
  msg.className = `message ${sender}`;
  msg.textContent = text;
  container.appendChild(msg);
  scrollMessages();
  store.history.push({ sender, text, at: Date.now() });
  save();
}

function showTyping() {
  const container = $("#messages");
  if (!container) return document.createElement("div");
  const el = document.createElement("div");
  el.className = "message bot typing";
  el.innerHTML = '<span class="dots"><i></i><i></i><i></i></span>';
  container.appendChild(el);
  scrollMessages();
  return el;
}

function finalizeMessage(el, text) {
  if (!el) return;
  el.classList.remove("typing");
  el.textContent = text;
  scrollMessages();
  store.history.push({ sender: "bot", text, at: Date.now() });
  save();
}

const voiceState = { step: null, product: null, movement: null };

const JARVIS_PERSONALITY = {
  name: "Jarvis",
  style: "cercano, claro, resolutivo y natural, sin sonar robótico",
  pick(options) {
    const lastBot = [...store.history].reverse().find(m => m.sender === "bot")?.text || "";
    const filtered = options.filter(o => o !== lastBot);
    const pool = filtered.length ? filtered : options;
    return pool[Math.floor(Math.random() * pool.length)];
  }
};

function getAccountingSummary() {
  const income = store.movements.filter(i => i.type === "income").reduce((t, i) => t + i.amount, 0);
  const expenses = store.movements.filter(i => i.type === "expense").reduce((t, i) => t + i.amount, 0);
  return { income, expenses, profit: income - expenses };
}

function localNaturalAnswer(message) {
  const text = message.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const recentUser = store.history.filter(m => m.sender === "user").slice(-3).map(m => m.text);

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
    if (!store.products.length) return "Todavía no tienes productos. Escribe «subir producto» para empezar.";
    const intro = JARVIS_PERSONALITY.pick(["Esto tienes disponible:", "Tu catálogo:"]);
    return `${intro}\n` + store.products.map(p => `• ${p.name}: ${money(p.price)} (${p.stock})`).join("\n");
  }
  const { income, expenses, profit } = getAccountingSummary();
  if (text.includes("contab") || text.includes("gasto") || text.includes("utilidad") || text.includes("saldo")) {
    return `Ingresos: ${money(income)} | Gastos: ${money(expenses)} | Utilidad: ${money(profit)}`;
  }
  if (text.includes("hola") || text.includes("buen")) {
    return recentUser.length > 1
      ? "¡Hola de nuevo! ¿Productos, cuentas o registramos algo?"
      : "Hola, soy Jarvis. Escribe «clave TU_CLAVE_DE_GEMINI» para conectarme, o pregúntame qué puedo hacer.";
  }
  if (text.includes("gracias")) return "¡A la orden!";
  return "Puedo ayudarte con tus productos y cuentas. Escribe «subir producto» o «registrar gasto». Si ya tienes tu clave de Gemini, escríbemela así: clave AIza...";
}

const GEMINI_MODELS = ["gemini-1.5-flash-002", "gemini-1.5-flash", "gemini-1.5-pro"];
const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/";

function getGeminiKey() {
  try { return localStorage.getItem("gemini_api_key") || ""; } catch { return ""; }
}

function buildSystemPrompt() {
  const { income, expenses, profit } = getAccountingSummary();
  const catalog = store.products.length
    ? store.products.map(p => `- ${p.name}: ${money(p.price)}, stock ${p.stock}`).join("\n")
    : "(sin productos)";
  return `Eres Jarvis, asistente de tienda en RD. Habla claro, corto, en español dominicano. Usa RD$. No inventes datos. Catálogo:\n${catalog}\nCuentas: Ingresos ${money(income)}, Gastos ${money(expenses)}, Utilidad ${money(profit)}.`;
}

function buildGeminiContents() {
  let arr = store.history.slice(-8).map(m => ({
    role: m.sender === "user" ? "user" : "model",
    parts: [{ text: m.text }]
  }));
  while (arr.length && arr[0].role !== "user") arr.shift();
  return arr;
}

async function streamModel(model, key, contents, onPartial) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const res = await fetch(`${GEMINI_URL}${model}:streamGenerateContent?alt=sse&key=${encodeURIComponent(key)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: buildSystemPrompt() }] },
        contents: contents
      }),
      signal: ctrl.signal
    });
    clearTimeout(timer);
    if (!res.ok) throw new Error(`Error ${res.status}`);
    
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = "", full = "";
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      const lines = buf.split("\n");
      buf = lines.pop();
      for (const line of lines) {
        if (!line.startsWith("data:")) continue;
        try {
          const d = JSON.parse(line.slice(5).trim());
          const txt = d.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("") || "";
          if (txt) { full += txt; onPartial?.(full); }
        } catch {}
      }
    }
    return full.trim() || "Sin respuesta";
  } finally { clearTimeout(timer); }
}

async function askGemini(msg, onPartial) {
  const key = getGeminiKey();
  if (!key) throw new Error("Escribe: clave TU_CLAVE_DE_GEMINI");
  const contents = buildGeminiContents();
  const errs = [];
  for (const m of GEMINI_MODELS) {
    try { return await streamModel(m, key, contents, onPartial); }
    catch (e) { errs.push(`${m}: ${e.message}`); }
  }
  throw new Error(errs.join(" | "));
}

async function getReply(text, onPartial) {
  const norm = text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  
  const keyMatch = text.match(/^clave\s*[:=]?\s*(\S{20,})$/i);
  if (keyMatch) {
    localStorage.setItem("gemini_api_key", keyMatch[1]);
    return "✅ ¡Clave guardada! Ya puedo hablar contigo.";
  }
  if (norm.includes("cambiar clave")) {
    localStorage.removeItem("gemini_api_key");
    return "Clave borrada. Escribe: clave TU_CLAVE_NUEVA";
  }
  if (voiceState.step === "product-name") {
    voiceState.product = { name: text, price: 0, stock: 0 };
    voiceState.step = "product-price";
    return `${text}. ¿Precio?`;
  }
  if (voiceState.step === "product-price") {
    const num = text.match(/[\d]+(?:[.,][\d]+)?/);
    if (!num) return "Dime solo el número del precio.";
    voiceState.product.price = Number(num[0].replace(",", "."));
    voiceState.step = "product-stock";
    return "¿Cantidad en stock?";
  }
  if (voiceState.step === "product-stock") {
    const num = text.match(/[\d]+/);
    if (!num) return "Dime solo la cantidad.";
    voiceState.product.stock = parseInt(num[0]);
    store.products.push({ id: crypto.randomUUID(), ...voiceState.product });
    save();
    voiceState.step = null;
    return `✅ Guardado: ${voiceState.product.name}`;
  }
  if (voiceState.step === "expense-concept") {
    voiceState.movement = { type: "expense", concept: text, amount: 0 };
    voiceState.step = "expense-amount";
    return "¿Monto del gasto?";
  }
  if (voiceState.step === "expense-amount") {
    const num = text.match(/[\d]+(?:[.,][\d]+)?/);
    if (!num) return "Dime solo el monto.";
    voiceState.movement.amount = Number(num[0].replace(",", "."));
    store.movements.push({ id: crypto.randomUUID(), ...voiceState.movement, date: new Date().toLocaleDateString("es-DO") });
    save();
    voiceState.step = null;
    return `✅ Gasto registrado.`;
  }
  if (norm === "cancelar") {
    voiceState.step = null;
    return "Cancelado.";
  }
  const local = localNaturalAnswer(text);
  if (!local.includes("Escribe «clave")) return local;
  try { return await askGemini(text, onPartial); }
  catch (e) { return local; }
}

function speak(text) {
  if (!("speechSynthesis" in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text.replace(/[•*_#`]/g, ""));
  u.lang = "es-DO";
  u.rate = 1;
  speechSynthesis.speak(u);
}

async function respond(text) {
  const bubble = showTyping();
  try {
    const reply = await getReply(text, (partial) => {
      bubble.classList.remove("typing");
      bubble.textContent = partial;
      scrollMessages();
    });
    finalizeMessage(bubble, reply);
    speak(reply);
  } catch (err) {
    finalizeMessage(bubble, "❌ " + err.message);
  }
}

const form = $("#chatForm");
const input = $("#chatInput");
form?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const text = input.value.trim();
  if (!text) return;
  addMessage(text, "user");
  input.value = "";
  await respond(text);
});

function renderProducts() {
  const list = $("#productList");
  if (!list) return;
  list.innerHTML = store.products.length
    ? store.products.map(p => `<div class="product-item"><strong>${p.name}</strong><br>${money(p.price)} — ${p.stock} en stock</div>`).join("")
    : "<p>Todavía no hay productos.</p>";
}

function renderAccounting() {
  const list = $("#movementList");
  if (!list) return;
  const { income, expenses, profit } = getAccountingSummary();
  list.innerHTML = `
    <div class="summary">
      <p><strong>Ingresos:</strong> ${money(income)}</p>
      <p><strong>Gastos:</strong> ${money(expenses)}</p>
      <p><strong>Utilidad:</strong> ${money(profit)}</p>
    </div>
    <hr>
  ` + store.movements.slice(-10).reverse().map(m => `
    <div class="movement-item">
      <small>${m.date}</small> — ${m.type === "income" ? "+" : "-"}${money(m.amount)}: ${m.concept || m.name || ""}
    </div>
  `).join("");
}

renderProducts();
renderAccounting();
      
