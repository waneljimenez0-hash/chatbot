/* =====================================================
   gemini.js - Conexión de Javier AI con Gemini (Google)
   Reemplaza la llamada a OpenAI. Sin librerías extra.
   ===================================================== */

// Modelos en orden: si el primero falla, prueba el siguiente
const GEMINI_MODELS = ["gemini-3.5-flash", "gemini-3.5-flash-lite", "gemini-3.8-flash"];

// Pide la clave una sola vez y la guarda en este celular
function getGeminiKey() {
  let key = "";
  try { key = localStorage.getItem("gemini_api_key") || ""; } catch (e) {}
  if (!key) {
    key = (prompt("Pega tu clave API de Gemini (gratis en aistudio.google.com/apikey):") || "").trim();
    if (key) {
      try { localStorage.setItem("gemini_api_key", key); } catch (e) {}
    }
  }
  return key;
}

// Usa la personalidad que ya tienes en JAVIER_IDENTITY (app.js)
function buildSystemPrompt() {
  const id = (typeof JAVIER_IDENTITY !== "undefined") ? JAVIER_IDENTITY : {};
  const rasgos = Array.isArray(id.personality) ? id.personality.join(" ") : "";
  return (
    "Eres " + (id.name || "Javier") + ", asistente de IA personal. " +
    "Tu propietario es " + (id.owner || "el usuario") + " (" + (id.ownerRole || "propietario") + "). " +
    "Habla siempre en español dominicano, claro y profesional. " +
    "Cuando hables de dinero usa pesos dominicanos (RD$). " + rasgos
  );
}

/*
  askJavier(texto, historial)
  - texto: lo que escribe el usuario
  - historial: lista opcional [{ role: "user" | "assistant", content: "..." }]
  Devuelve el texto de la respuesta.
*/
async function askJavier(userText, history = []) {
  const key = getGeminiKey();
  if (!key) throw new Error("Falta la clave API de Gemini.");

  const contents = history.map(function (m) {
    return {
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }]
    };
  });
  contents.push({ role: "user", parts: [{ text: userText }] });

  const errores = [];
  for (const model of GEMINI_MODELS) {
    try {
      const res = await fetch(
        "https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent",
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": key },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: buildSystemPrompt() }] },
            contents: contents
          })
        }
      );
      const data = await res.json();
      if (!res.ok) {
        const msg = (data && data.error && data.error.message) || ("Error " + res.status);
        // Clave inválida: se borra para que la pida de nuevo
        if ((res.status === 400 || res.status === 403) && /api key/i.test(msg)) {
          try { localStorage.removeItem("gemini_api_key"); } catch (e) {}
        }
        throw new Error(msg);
      }
      const parts = (data.candidates && data.candidates[0] && data.candidates[0].content &&
                     data.candidates[0].content.parts) || [];
      const texto = parts.map(function (p) { return p.text || ""; }).join("");
      if (texto) return texto;
      throw new Error("Respuesta vacía");
    } catch (e) {
      errores.push(model + ": " + e.message);
    }
  }
  throw new Error(errores.join("\n"));
}
