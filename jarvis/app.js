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

const extraStyle = document.createElement("style");
extraStyle.textContent = `
* { box-sizing: border-box; margin: 0; padding: 0; }
body { 
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  background: linear-gradient(135deg, #1a1c20 0%, #0f1012 100%);
  color: #e8e9eb;
  min-height: 100vh;
  padding: 16px;
}
.header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 24px;
  padding-bottom: 16px;
  border-bottom: 1px solid #2a2d34;
}
.header-left h1 {
  font-size: 28px;
  font-weight: 700;
  color: #00d09c;
  letter-spacing: -0.5px;
}
.header-left p {
  font-size: 13px;
  color: #888c94;
  margin-top: 2px;
}
.header-right {
  display: flex;
  gap: 10px;
  align-items: center;
}
.icon-btn {
  width: 44px;
  height: 44px;
  border-radius: 12px;
  border: none;
  background: #252830;
  color: #00d09c;
  font-size: 20px;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s ease;
}
.icon-btn:hover, .icon-btn:active {
  background: #00d09c;
  color: #0f1012;
  transform: scale(1.05);
}
#messages {
  height: calc(100vh - 220px);
  overflow-y: auto;
  margin-bottom: 20px;
  padding-right: 8px;
}
#messages::-webkit-scrollbar { width: 4px; }
#messages::-webkit-scrollbar-thumb { background: #3a3d44; border-radius: 2px; }
.message {
  max-width: 80%;
  padding: 14px 18px;
  margin-bottom: 16px;
  line-height: 1.5;
  animation: messageIn 0.3s ease;
}
@keyframes messageIn {
  from { opacity: 0; transform: translateY(8px); }
  to { opacity: 1; transform: translateY(0); }
}
.message.user {
  background: linear-gradient(135deg, #00b888 0%, #00d09c 100%);
  color: #001a12;
  margin-left: auto;
  border-radius: 18px 18px 6px 18px;
  box-shadow: 0 2px 8px rgba(0, 208, 156, 0.15);
}
.message.bot {
  background: #252830;
  color: #e8e9eb;
  margin-right: auto;
  border-radius: 18px 18px 18px 6px;
  border: 1px solid #30343c;
}
.message.typing {
  display: inline-flex;
  align-items: center;
  min-height: 40px;
  padding: 10px 18px;
}
.dots { display: inline-flex; gap: 5px; }
.dots i { 
  width: 8px; height: 8px; border-radius: 50%; 
  background: #00d09c; opacity: 0.3;
  animation: jarvis-dot 1.4s infinite ease-in-out;
}
.dots i:nth-child(2) { animation-delay: 0.2s; }
.dots i:nth-child(3) { animation-delay: 0.4s; }
@keyframes jarvis-dot { 
  0%, 80%, 100% { opacity: 0.25; transform: translateY(0); }
  40% { opacity: 1; transform: translateY(-5px); }
}
.input-area {
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  padding: 16px 20px 24px;
  background: linear-gradient(to top, #0f1012 85%, transparent);
}
.input-wrapper {
  display: flex;
  gap: 10px;
  align-items: center;
  max-width: 600px;
  margin: 0 auto;
}
#chatInput {
  flex: 1;
  padding: 14px 20px;
  border-radius: 14px;
  border: 1px solid #30343c;
  background: #252830;
  color: #fff;
  font-size: 16px;
  outline: none;
  transition: border-color 0.2s;
}
#chatInput:focus { border-color: #00d09c; }
.btn {
  padding: 14px 22px;
  border-radius: 14px;
  border: none;
  font-size: 15px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
}
.btn-mic {
  background: #252830;
  color: #00d09c;
  width: 48px;
  height: 48px;
  padding: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 20px;
}
.btn-primary {
  background: linear-gradient(135deg, #00b888 0%, #00d09c 100%);
  color: #001a12;
}
.btn-primary:active { transform: scale(0.97); }
.toast {
  position: fixed;
  top: 20px;
  left: 50%;
  transform: translateX(-50%) translateY(-10px);
  background: #252830;
  color: white;
  padding: 12px 24px;
  border-radius: 10px;
  border: 1px solid #00d09c;
  opacity: 0;
  transition: all 0.3s ease;
  z-index: 1000;
  font-size: 14px;
}
.toast.show {
  opacity: 1;
  transform: translateX(-50%) translateY(0);
}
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
  toast.timer = setTimeout(() => element.classList.remove("show"), 2500);
}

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
    return "Dale, vamos a subirlo. ¿Cómo se llama el producto?";
  }
  if (text.includes("registrar") && text.includes("gasto")) {
    voiceState.step = "expense-concept";
    return "Anotado. ¿En qué se fue ese gasto?";
  }
  if (text.includes("buscar") || text.includes("stock")) {
    const nombre = text.replace(/buscar|de|del|hay|existe|cuánto|tengo|en|stock/i, "").trim();
    const encontrado = store.products.find(p => 
      p.name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").includes(nombre.toLowerCase())
    );
    if (encontrado) return `✅ ${encontrado.name}: ${money(encontrado.price)} — ${encontrado.stock} en stock.`;
    return `No tengo «${nombre}». Escribe «subir producto» para agregarlo.`;
  }
  if (text.includes("producto") || text.includes("lista")) {
    if (!store.products.length) return "Sin productos. Escribe «subir producto».";
    return `Productos:\n` + store.products.map(p => `• ${p.name}: ${money(p.price)} — ${p.stock}`).join("\n");
  }
  const { income, expenses, profit } = getAccountingSummary();
  if (text.includes("venta") || text.includes("cuenta") || text.includes("utilidad")) {
    return `💰 Ingresos: ${money(income)}\n📉 Gastos: ${money(expenses)}\n💵 Utilidad: ${money(profit)}`;
  }
  if (text.includes("hola") || text.includes("buen")) {
    return "¡Hola! Escribe «clave TU_CLAVE_DE_GEMINI» para conectarme, o pregúntame algo.";
  }
  if (text.includes("gracias")) return "¡A la orden!";
  return "Dime: «subir producto», «buscar X», «registrar gasto». Estoy aquí.";
}
const GEMINI_MODELS = ["gemini-1.5-flash-002", "gemini-1.5-flash", "gemini-1.5-pro"];
const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/";

function getGeminiKey() {
  try { return localStorage.getItem("gemini_api_key") || ""; } catch { return ""; }
}

function buildSystemPrompt() {
  const { income, expenses, profit } = getAccountingSummary();
  const catalog = store.products.length
    ? store.products.map(p => `- ${p.name}: ${money(p.price)}, ${p.stock} en stock`).join("\n")
    : "(sin productos)";
  return `Eres Jarvis, asistente de tienda en RD. Habla natural, dominicano, breve. Usa RD$. No inventes datos. Productos:\n${catalog}\nCuentas: Ingresos ${money(income)}, Gastos ${money(expenses)}, Utilidad ${money(profit)}.`;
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
    return "✅ ¡Clave guardada! Ya estamos conectados.";
  }
  if (norm.includes("cambiar clave")) {
    localStorage.removeItem("gemini_api_key");
    return "Clave borrada. Escribe: clave TU_CLAVE_NUEVA";
  }
  if (voiceState.step === "product-name") {
    voiceState.product = { name: text, price: 0, stock: 0 };
    voiceState.step = "product-price";
    return `${text}. ¿A cuánto lo vendemos?`;
  }
  if (voiceState.step === "product-price") {
    const num = text.match(/[\d]+(?:[.,][\d]+)?/);
    if (!num) return "Dime solo el precio.";
    voiceState.product.price = Number(num[0].replace(",", "."));
    voiceState.step = "product-stock";
    return "¿Cuántos en stock?";
  }
  if (voiceState.step === "product-stock") {
    const num = text.match(/[\d]+/);
    if (!num) return "Dime solo la cantidad.";
    voiceState.product.stock = parseInt(num[0]);
    store.products.push({ id: crypto.randomUUID(), ...voiceState.product });
    save();
    voiceState.step = null;
    return `✅ Guardado: ${voiceState.product.name} — ${money(voiceState.product.price)} — ${voiceState.product.stock} unidades.`;
  }
  if (voiceState.step === "expense-concept") {
    voiceState.movement = { type: "expense", concept: text, amount: 0, date: new Date().toLocaleDateString("es-DO") };
    voiceState.step = "expense-amount";
    return "¿Cuánto fue?";
  }
  if (voiceState.step === "expense-amount") {
    const num = text.match(/[\d]+(?:[.,][\d]+)?/);
    if (!num) return "Dime solo el monto.";
    voiceState.movement.amount = Number(num[0].replace(",", "."));
    store.movements.push({ id: crypto.randomUUID(), ...voiceState.movement });
    save();
    voiceState.step = null;
    return `✅ Gasto registrado: ${voiceState.movement.concept} — ${money(voiceState.movement.amount)}`;
  }
  if (voiceState.step) {
    voiceState.step = null;
    return "Operación cancelada. ¿Qué más necesitas?";
  }
  
  try {
    return await askGemini(text, onPartial);
  } catch (err) {
    return localNaturalAnswer(text);
  }
}

document.addEventListener("DOMContentLoaded", () => {
  const messagesDiv = document.createElement("div");
  messagesDiv.id = "messages";
  document.body.appendChild(messagesDiv);
  
  const toastDiv = document.createElement("div");
  toastDiv.id = "toast";
  document.body.appendChild(toastDiv);
  
  const inputArea = document.createElement("div");
  inputArea.className = "input-area";
  inputArea.innerHTML = `
    <form id="chatForm" class="input-wrapper">
      <input type="text" id="chatInput" placeholder="Escríbele a Jarvis..." autocomplete="off">
      <button type="button" class="btn btn-mic" id="micButton" title="Hablar">🎤</button>
      <button type="submit" class="btn btn-primary">Enviar</button>
    </form>
  `;
  document.body.appendChild(inputArea);
  
  const header = document.createElement("div");
  header.className = "header";
  header.innerHTML = `
    <div class="header-left">
      <h1>Jarvis</h1>
      <p>Asistente de Tienda • República Dominicana</p>
    </div>
    <div class="header-right">
      <button class="icon-btn" id="callButton" title="Llamar">📞</button>
      <button class="icon-btn" id="keyButton" title="Clave">🔑</button>
    </div>
  `;
  document.body.insertBefore(header, messagesDiv);
  
  const chatForm = document.getElementById("chatForm");
  const chatInput = document.getElementById("chatInput");
  
  chatForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const text = chatInput.value.trim();
    if (!text) return;
    chatInput.value = "";
    
    addMessage(text, "user");
    const typing = showTyping();
    
    try {
      let fullResponse = "";
      const response = await getReply(text, (chunk) => {
        fullResponse = chunk;
      });
      finalizeMessage(typing, response);
    } catch (err) {
      finalizeMessage(typing, "❌ " + err.message);
    }
  });
  
  document.getElementById("keyButton").addEventListener("click", () => {
    const current = localStorage.getItem("gemini_api_key") || "";
    const newKey = prompt(current ? `Clave actual (deja vacío para borrar):\n${current.slice(0,10)}...` : "Pega tu clave de Gemini:");
    if (newKey === null) return;
    if (newKey.trim() === "") {
      localStorage.removeItem("gemini_api_key");
      toast("🔑 Clave eliminada");
    } else {
      localStorage.setItem("gemini_api_key", newKey.trim());
      toast("🔑 Clave guardada");
    }
  });
  
  addMessage("¡Hola! Soy Jarvis. Escribe «clave TU_CLAVE_DE_GEMINI» para conectarme, o pregúntame qué puedo hacer por ti.", "bot");
});
