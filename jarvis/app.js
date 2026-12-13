// ==========================================
// 🔌 CONEXIÓN CON GEMINI + VOZ + CHAT
// ==========================================

// 🔑 PON TU CLAVE DE GEMINI ENTRE LAS COMILLAS
const GEMINI_API_KEY = "AQUÍ_PEGA_TU_CLAVE_AQUÍ";

const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash-002:generateContent?key=${GEMINI_API_KEY}`;

// 📨 Enviar mensaje a Gemini
async function obtenerRespuestaGemini(mensaje) {
  try {
    const respuesta = await fetch(GEMINI_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: mensaje }] }]
      })
    });

    const datos = await respuesta.json();
    
    if (datos.candidates && datos.candidates[0]) {
      return datos.candidates[0].content.parts[0].text;
    }
    return "No entendí eso. ¿Me lo repites?";
  } catch (error) {
    console.error("Error:", error);
    return "No puedo conectarme. Revisa tu clave API.";
  }
}

// 🔊 Que Jarvis hable en voz alta
function hablar(texto) {
  if ('speechSynthesis' in window) {
    const voz = new SpeechSynthesisUtterance(texto);
    voz.lang = "es-DO";
    voz.rate = 1.0;
    speechSynthesis.speak(voz);
  }
}

// 🎤 Que escuche lo que tú dices
function escuchar() {
  const Reconocer = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Reconocer) {
    alert("Usa Chrome para usar el micrófono");
    return;
  }
  
  const recon = new Reconocer();
  recon.lang = "es-DO";
  recon.onresult = (e) => {
    document.querySelector("#entrada-mensaje").value = e.results[0][0].transcript;
    enviarMensaje();
  };
  recon.start();
}

// 💬 Agregar mensaje al área de chat
function agregarMensaje(texto, tipo) {
  const area = document.querySelector("#area-chat");
  const div = document.createElement("div");
  div.className = `mensaje ${tipo}`;
  div.innerHTML = `<p>${texto}</p>`;
  area.appendChild(div);
  area.scrollTop = area.scrollHeight;
  return div;
}

// 🚀 Enviar mensaje completo
async function enviarMensaje() {
  const entrada = document.querySelector("#entrada-mensaje");
  const texto = entrada.value.trim();
  if (!texto) return;

  agregarMensaje(texto, "usuario");
  entrada.value = "";

  const escribiendo = agregarMensaje("✍️ Escribiendo...", "asistente");
  
  const respuesta = await obtenerRespuestaGemini(texto);
  
  escribiendo.remove();
  agregarMensaje(respuesta, "asistente");
  hablar(respuesta);
}

// 🔗 Conectar todo cuando cargue la página
document.addEventListener("DOMContentLoaded", () => {
  document.querySelector("#btn-enviar")?.addEventListener("click", enviarMensaje);
  document.querySelector("#btn-hablar")?.addEventListener("click", escuchar);
  document.querySelector("#entrada-mensaje")?.addEventListener("keypress", (e) => {
    if (e.key === "Enter") enviarMensaje();
  });
});
