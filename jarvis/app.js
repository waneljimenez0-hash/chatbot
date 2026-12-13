const store = {
  history: JSON.parse(localStorage.getItem("jarvis-history") || "[]")
};

const $ = (selector) => document.querySelector(selector);

const extraStyle = document.createElement("style");
extraStyle.textContent = `
* { box-sizing: border-box; margin: 0; padding: 0; }
body { 
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  background: linear-gradient(145deg, #070812 0%, #0f1222 50%, #070812 100%);
  color: #e0e4f2;
  min-height: 100vh;
  padding: 16px;
}
.header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 24px;
  padding-bottom: 16px;
  border-bottom: 1px solid #1b203b;
}
.header-left h1 {
  font-size: 30px;
  font-weight: 800;
  color: #0099ff;
  letter-spacing: -0.6px;
  text-shadow: 0 0 10px rgba(0, 153, 255, 0.4);
}
.header-left p {
  font-size: 13px;
  color: #888fb8;
  margin-top: 2px;
}
.header-right {
  display: flex;
  gap: 10px;
  align-items: center;
}
.icon-btn {
  width: 48px;
  height: 48px;
  border-radius: 16px;
  border: none;
  background: #161a30;
  color: #0099ff;
  font-size: 22px;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.25s ease;
  box-shadow: 0 0 0 rgba(0,153,255,0);
}
.icon-btn:hover, .icon-btn:active {
  background: #0099ff;
  color: #070812;
  transform: scale(1.06);
  box-shadow: 0 0 16px rgba(0, 153, 255, 0.55);
}
.icon-btn.recording {
  background: #ff2b4f;
  color: white;
  animation: pulseRed 1s infinite;
  box-shadow: 0 0 20px rgba(255, 43, 79, 0.6);
}
@keyframes pulseRed {
  0% { box-shadow: 0 0 0 0 rgba(255, 43, 79, 0.5); }
  70% { box-shadow: 0 0 0 14px rgba(255, 43, 79, 0); }
  100% { box-shadow: 0 0 0 0 rgba(255, 43, 79, 0); }
}
#messages {
  height: calc(100vh - 230px);
  overflow-y: auto;
  margin-bottom: 20px;
  padding-right: 8px;
}
#messages::-webkit-scrollbar { width: 5px; }
#messages::-webkit-scrollbar-thumb { background: #2c3255; border-radius: 3px; }
.message {
  max-width: 82%;
  padding: 15px 20px;
  margin-bottom: 18px;
  line-height: 1.55;
  animation: messageIn 0.35s ease;
}
@keyframes messageIn {
  from { opacity: 0; transform: translateY(10px); }
  to { opacity: 1; transform: translateY(0); }
}
.message.user {
  background: linear-gradient(135deg, #0077cc 0%, #0099ff 100%);
  color: #eef7ff;
  margin-left: auto;
  border-radius: 20px 20px 7px 20px;
  box-shadow: 0 3px 10px rgba(0, 153, 255, 0.25);
}
.message.bot {
  background: #161a30;
  color: #e0e4f2;
  margin-right: auto;
  border-radius: 20px 20px 20px 7px;
  border: 1px solid #242a4d;
}
.message.typing {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  padding: 12px 20px;
}
.dots { display: inline-flex; gap: 6px; }
.dots i { 
  width: 9px; height: 9px; border-radius: 50%; 
  background: #0099ff; opacity: 0.3;
  animation: jarvisDot 1.5s infinite ease-in-out;
}
.dots i:nth-child(2) { animation-delay: 0.25s; }
.dots i:nth-child(3) { animation-delay: 0.5s; }
@keyframes jarvisDot { 
  0%, 80%, 100% { opacity: 0.25; transform: translateY(0); }
  40% { opacity: 1; transform: translateY(-6px); }
}
.input-area {
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  padding: 18px 22px 26px;
  background: linear-gradient(to top, #070812 88%, transparent);
}
.input-wrapper {
  display: flex;
  gap: 12px;
  align-items: center;
  max-width: 640px;
  margin: 0 auto;
}
#chatInput {
  flex: 1;
  padding: 15px 22px;
  border-radius: 18px;
  border: 1px solid #242a4d;
  background: #161a30;
  color: #fff;
  font-size: 16px;
  outline: none;
  transition: border-color 0.25s, box-shadow 0.25s;
}
#chatInput:focus { 
  border-color: #0099ff; 
  box-shadow: 0 0 10px rgba(0,153,255,0.25);
}
.btn {
  padding: 15px 24px;
  border-radius: 18px;
  border: none;
  font-size: 15px;
  font-weight: 700;
  cursor: pointer;
  transition: all 0.25s;
}
.btn-primary {
  background: linear-gradient(135deg, #0077cc 0%, #0099ff 100%);
  color: #eef7ff;
  box-shadow: 0 3px 10px rgba(0, 153, 255, 0.25);
}
.btn-primary:active { transform: scale(0.96); }
.toast {
  position: fixed;
  top: 22px;
  left: 50%;
  transform: translateX(-50%) translateY(-12px);
  background: #161a30;
  color: white;
  padding: 14px 26px;
  border-radius: 12px;
  border: 1px solid #0099ff;
  opacity: 0;
  transition: all 0.35s ease;
  z-index: 1000;
  font-size: 14px;
  box-shadow: 0 4px 14px rgba(0,0,0,0.35);
}
.toast.show {
  opacity: 1;
  transform: translateX(-50%) translateY(0);
}
`;
document.head.append(extraStyle);

function save() {
  localStorage.setItem("jarvis-history", JSON.stringify(store.history.slice(-20)));
}

function toast(message) {
  const el = document.getElementById("toast");
  if (!el) return;
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove("show"), 3000);
}

function scrollMessages() {
  const el = document.getElementById("messages");
  if (el) el.scrollTop = el.scrollHeight;
}

function addMessage(text, sender = "bot") {
  const container = document.getElementById("messages");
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
  const container = document.getElementById("messages");
  if (!container) return null;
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

const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent";

function getGeminiKey() {
  try { return localStorage.getItem("gemini_api_key") || ""; } 
  catch { return ""; }
}

async function askGemini(text) {
  const key = getGeminiKey();
  if (!key) throw new Error("Escribe: clave TU_CLAVE_DE_GEMINI");

  const systemPrompt = `Eres Jarvis, un asistente inteligente, moderno y amable. Habla natural, breve, como dominicano. Responde de forma clara y directa.`;

  const res = await fetch(`${GEMINI_URL}?key=${encodeURIComponent(key)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: text }] }],
      systemInstruction: { parts: [{ text: systemPrompt }] }
    })
  });

  if (!res.ok) throw new Error(`Error: ${res.status}`);
  const data = await res.json();
  const reply = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!reply) throw new Error("Sin respuesta");
  return reply;
}

async function getReply(text) {
  const norm = text.trim();
  
  const keyMatch = norm.match(/^clave\s*[:=]?\s*(\S+)$/i);
  if (keyMatch) {
    localStorage.setItem("gemini_api_key", keyMatch[1]);
    return "✅ ¡Clave guardada! Ya estamos conectados.";
  }
  if (norm.toLowerCase().includes("cambiar clave")) {
    localStorage.removeItem("gemini_api_key");
    return "🔑 Clave borrada. Escribe: clave TU_CLAVE_NUEVA";
  }
  
  try {
    return await askGemini(text);
  } catch (err) {
    return "¡Hola! Soy Jarvis. Escribe «clave TU_CLAVE_DE_GEMINI» para conectarme.";
  }
}

let recognition;
let isRecording = false;

function startVoice() {
  if (!("webkitSpeechRecognition" in window) && !("SpeechRecognition" in window)) {
    toast("Tu navegador no soporta el micrófono");
    return;
  }
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  recognition = new SpeechRecognition();
  recognition.continuous = false;
  recognition.interimResults = false;
  recognition.lang = "es-DO";

  recognition.onstart = () => {
    isRecording = true;
    document.getElementById("micBtn").classList.add("recording");
    toast("🎤 Escuchando...");
  };

  recognition.onresult = (e) => {
    const said = e.results[0][0].transcript;
    document.getElementById("chatInput").value = said;
    stopVoice();
  };

  recognition.onerror = () => {
    stopVoice();
    toast("❌ Error con el micrófono");
  };

  recognition.onend = stopVoice;
  recognition.start();
}

function stopVoice() {
  isRecording = false;
  document.getElementById("micBtn").classList.remove("recording");
  if (recognition) recognition.stop();
}

document.addEventListener("DOMContentLoaded", () => {
  const header = document.createElement("div");
  header.className = "header";
  header.innerHTML = `
    <div class="header-left">
      <h1>Jarvis</h1>
      <p>Asistente Inteligente</p>
    </div>
    <div class="header-right">
      <button class="icon-btn" id="micBtn" title="Hablar">🎤</button>
    </div>
  `;
  document.body.appendChild(header);

  const messages = document.createElement("div");
  messages.id = "messages";
  document.body.appendChild(messages);

  const toast = document.createElement("div");
  toast.id = "toast";
  document.body.appendChild(toast);

  const inputArea = document.createElement("div");
  inputArea.className = "input-area";
  inputArea.innerHTML = `
    <form id="chatForm" class="input-wrapper">
      <input type="text" id="chatInput" placeholder="Escríbele a Jarvis..." autocomplete="off">
      <button type="submit" class="btn btn-primary">Enviar</button>
    </form>
  `;
  document.body.appendChild(inputArea);

  const form = document.getElementById("chatForm");
  const input = document.getElementById("chatInput");
  const micBtn = document.getElementById("micBtn");

  micBtn.addEventListener("click", () => {
    if (isRecording) stopVoice();
    else startVoice();
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const texto = input.value.trim();
    if (!texto) return;
    input.value = "";
    
    addMessage(texto, "user");
    const typing = showTyping();
    
    try {
      const respuesta = await getReply(texto);
      finalizeMessage(typing, respuesta);
    } catch (err) {
      finalizeMessage(typing, "❌ " + err.message);
    }
  });

  addMessage("¡Hola! Soy Jarvis, tu asistente inteligente. Escribe «clave TU_CLAVE_DE_GEMINI» para conectarme, o toca el micrófono para hablarme. 🎤", "bot");
});
