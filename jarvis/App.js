/* Jarvis - app.js (Versión completa con clave integrada) */
(function () {
  "use strict";
  var API_KEY = "AQ.Ab8RN6Lt-MfeolEqjojPYlS8muVPAt3KlwOQSCc2Rwgdf3KApA"; 
  var MODEL = "gemini-1.5-flash"; 
  var URL = "https://generativelanguage.googleapis.com/v1beta/models/" + MODEL + ":generateContent?key=" + API_KEY;

  var CSS = `
    *{box-sizing:border-box}
    html,body{margin:0;background:#070b12;color:#f8fafc;font-family:system-ui,sans-serif}
    body{height:100dvh;display:flex;flex-direction:column;max-width:720px;margin:0 auto;padding:16px}
    .jv-head{display:flex;justify-content:space-between;align-items:center}
    h1{margin:0;font-size:32px}
    .jv-msgs{flex:1;overflow-y:auto;border:1px solid #1f2a3d;border-radius:20px;padding:12px;margin:10px 0;display:flex;flex-direction:column;gap:10px}
    .jv-msg{max-width:86%;padding:10px 15px;border-radius:15px;font-size:16px}
    .jv-bot{align-self:flex-start;background:#1f2937}
    .jv-user{align-self:flex-end;background:#166534}
    .jv-form{display:flex;gap:8px}
    input{flex:1;padding:12px;border-radius:12px;border:1px solid #1f2a3d;background:#111827;color:#fff}
    button{padding:12px 16px;border:0;border-radius:12px;background:#22c55e;color:#052e16;font-weight:bold;cursor:pointer}
  `;

  var HTML = `
    <header class="jv-head"><h1>Jarvis</h1></header>
    <div id="messages" class="jv-msgs"></div>
    <form id="chatForm" class="jv-form">
      <input id="chatInput" placeholder="Escríbele a Jarvis..." required>
      <button type="submit">Enviar</button>
    </form>
  `;

  function init() {
    document.head.innerHTML += `<style>${CSS}</style>`;
    document.body.innerHTML = HTML;

    document.getElementById("chatForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      var input = document.getElementById("chatInput");
      var text = input.value;
      addMessage(text, "jv-user");
      input.value = "";
      
      addMessage("Pensando...", "jv-bot");
      var response = await getGeminiResponse(text);
      removeLastMessage();
      addMessage(response, "jv-bot");
    });
  }

  function addMessage(text, className) {
    var div = document.createElement("div");
    div.className = "jv-msg " + className;
    div.textContent = text;
    document.getElementById("messages").appendChild(div);
    document.getElementById("messages").scrollTop = document.getElementById("messages").scrollHeight;
  }

  function removeLastMessage() {
    var msgs = document.getElementById("messages");
    if (msgs.lastChild) msgs.removeChild(msgs.lastChild);
  }

  async function getGeminiResponse(prompt) {
    try {
      var res = await fetch(URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] })
      });
      var data = await res.json();
      return data.candidates[0].content.parts[0].text;
    } catch (e) {
      return "Error al conectar: " + e.message;
    }
  }

  init();
})();
