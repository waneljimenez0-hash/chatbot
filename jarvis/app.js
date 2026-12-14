// JARVIS - MODO ORDEN - v13 (pantalla con esfera + llamada de voz)

// ===== CONFIGURACIÓN =====
const GEMINI_API_KEY = "PON_AQUI_TU_API_KEY";
const GEMINI_MODEL = "gemini-2.5-flash"; // si da error 404, cambia el nombre del modelo
// =========================

const SYSTEM_PROMPT = `
Eres Jarvis, asistente de tienda de Og exis. Hablas dominicano, corto y claro.

REGLA #1 - LA MÁS IMPORTANTE:
Tú SOLO haces lo que Og exis te dice. NUNCA inventes gastos, ventas, productos ni sugerencias si él no te lo pidió.
Si no entiendes, preguntas. Si entiendes, lo haces. No opinas.

REGLA #2 - NO ASUMAS:
- Un número solo (ej: "50") NO es un gasto, NO es una venta, NO es nada hasta que Og exis te diga para qué es.
- Si Og exis dice "te estoy dando una orden" o "escucha", entras en MODO ORDEN y respondes SOLO: "Dime, jefe. ¿Cuál es la orden?"
- No preguntes "¿Registro un gasto?" a menos que él haya dicho la palabra GASTO, COMPRÉ, PAGUÉ.

REGLA #3 - COMO RESPONDES:
- Corto. Máximo 2 líneas.
- Sin sugerencias tipo "¿quieres que...?" "¿quieres subir producto?"
- Si te da una orden, la confirmas: "Listo, jefe. Hecho."
- Si te pregunta "¿entendiste?", respondes: "Sí, jefe. Solo hago lo que tú me digas, sin sugerencias."

EJEMPLOS:
Usuario: "te estoy dando una orden"
Tú: "Dime, jefe. ¿Cuál es la orden?"

Usuario: "solo el número 50"
Tú: "¿50 para qué, jefe? ¿Gasto, venta o stock?"

Usuario: "no me des sugerencias"
Tú: "Entendido, jefe. Solo obedezco, no sugiero."
`;

// ===== GEMINI =====
const historial = []; // memoria de la conversación

async function askJarvis(texto) {
  historial.push({ role: "user", parts: [{ text: texto }] });

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_API_KEY}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
      contents: historial.slice(-20),
    }),
  });

  if (!res.ok) {
    historial.pop();
    throw new Error("Gemini respondió " + res.status);
  }

  const data = await res.json();
  const respuesta =
    data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join("") ||
    "No te entendí, jefe.";

  historial.push({ role: "model", parts: [{ text: respuesta }] });
  return respuesta;
}

// ===== PANTALLA Y VOZ =====
const orb = document.getElementById("orb");
const estado = document.getElementById("estado");
const btn = document.getElementById("llamar");
const ico = document.getElementById("ico");
const ayuda = document.getElementById("ayuda");
const txt = document.getElementById("texto");

const MIC =
  '<rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>';
const COLGAR =
  '<path d="M3 14c5-4 13-4 18 0l-2.2 2.6-3.3-1.6v-2.6a9 9 0 0 0-3 0v2.6l-3.3 1.6z"/>';

const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let enLlamada = false;
let rec = null;

function set(clase, msg) {
  orb.className = "orb " + clase;
  estado.textContent = msg;
}

function hablar(t) {
  return new Promise((res) => {
    if (!("speechSynthesis" in window)) {
      res();
      return;
    }
    const u = new SpeechSynthesisUtterance(t);
    u.lang = "es-DO";
    const v = speechSynthesis.getVoices().find((x) => x.lang.startsWith("es"));
    if (v) u.voice = v;
    u.onend = res;
    u.onerror = res;
    speechSynthesis.speak(u);
  });
}

function escuchar() {
  if (!enLlamada) return;
  set("escucha", "Te escucho…");
  rec = new SR();
  rec.lang = "es-DO";
  rec.interimResults = false;

  rec.onresult = async (e) => {
    const dicho = e.results[0][0].transcript;
    txt.textContent = "Tú: " + dicho;
    set("piensa", "Pensando…");

    let r;
    try {
      r = await askJarvis(dicho);
    } catch (_) {
      r = "Hubo un error, jefe. Intenta otra vez.";
    }
    if (!enLlamada) return;

    txt.textContent = r;
    set("habla", "Hablando…");
    await hablar(r);
    escuchar();
  };

  rec.onerror = () => {
    if (enLlamada) setTimeout(escuchar, 600);
  };

  try {
    rec.start();
  } catch (_) {}
}

btn.addEventListener("click", () => {
  if (!SR) {
    estado.textContent = "Este navegador no permite voz. Prueba en Chrome.";
    return;
  }
  enLlamada = !enLlamada;
  btn.classList.toggle("activo", enLlamada);
  ico.innerHTML = enLlamada ? COLGAR : MIC;
  btn.setAttribute("aria-label", enLlamada ? "Terminar llamada" : "Iniciar llamada");
  ayuda.textContent = enLlamada ? "Toca para colgar" : "Toca para hablar con Jarvis";

  if (enLlamada) {
    txt.textContent = "";
    escuchar();
  } else {
    try {
      rec && rec.abort();
    } catch (_) {}
    speechSynthesis.cancel();
    set("", "Listo para tus órdenes");
    txt.textContent = "";
  }
});
