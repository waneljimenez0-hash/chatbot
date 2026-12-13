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
