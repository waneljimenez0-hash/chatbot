/* Jarvis - app.js (versión autónoma: dibuja toda la pantalla y se conecta a Gemini) */
(function () {
  "use strict";

  var KEY_NAME = "gemini_api_key";
  var MODELS = ["gemini-3.5-flash-lite", "gemini-3.5-flash", "gemini-3.8-flash"];
  var URL_BASE = "https://generativelanguage.googleapis.com/v1beta/models/";

  // Si algo falla, lo muestra en pantalla en vez de quedarse mudo
  window.addEventListener("error", function (e) {
    var box = document.createElement("div");
    box.style.cssText = "position:fixed;left:8px;right:8px;top:8px;background:#7f1d1d;color:#fff;padding:10px;border-radius:10px;font:12px monospace;z-index:9999";
    box.textContent = "Error: " + e.message + " (línea " + e.lineno + ")";
    if (document.body) document.body.appendChild(box);
  });

  var CSS = `
*{box-sizing:border-box}
[hidden]{display:none!important}
html,body{margin:0;background:#070b12;color:#f8fafc;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
body{height:100dvh;display:flex;flex-direction:column;max-width:720px;margin:0 auto;padding:16px 16px calc(12px + env(safe-area-inset-bottom));overflow:hidden}
.jv-head{display:flex;justify-content:space-between;align-items:flex-start}
.jv-eyebrow{margin:0;color:#22c55e;font-weight:800;letter-spacing:.15em;font-size:13px;text-transform:uppercase}
h1{margin:2px 0 12px;font-size:38px}
.jv-icon{background:#111827;border:1px solid #1f2a3d;border-radius:12px;font-size:20px;padding:8px 12px;color:#fff}
.jv-tabs{display:flex;gap:8px;margin-bottom:10px}
.jv-tab{flex:1;padding:12px 4px;border-radius:14px;border:1px solid #1f2a3d;background:#111827;color:#f8fafc;font-size:15px;font-weight:700}
.jv-tab.jv-on{background:#22c55e;color:#052e16;border-color:#22c55e}
.jv-view{display:none;flex:1;min-height:0;flex-direction:column;overflow-y:auto}
.jv-view.jv-on{display:flex}
.jv-msgs{flex:1;min-height:0;overflow-y:auto;display:flex;flex-direction:column;gap:10px;background:#111827;border:1px solid #1f2a3d;border-radius:20px;padding:12px}
.jv-msg{max-width:86%;padding:11px 15px;border-radius:18px;font-size:16px;line-height:1.4;white-space:pre-wrap;overflow-wrap:anywhere}
.jv-bot{align-self:flex-start;background:#1f2937}
.jv-user{align-self:flex-end;background:#166534}
.jv-typing{display:inline-flex;align-items:center}
.jv-dots{display:inline-flex;gap:6px;padding:4px 2px}
.jv-dots i{width:8px;height:8px;border-radius:50%;background:currentColor;opacity:.3;animation:jv-dot 1.2s infinite ease-in-out}
.jv-dots i:nth-child(2){animation-delay:.2s}
.jv-dots i:nth-child(3){animation-delay:.4s}
@keyframes jv-dot{0%,80%,100%{opacity:.25;transform:translateY(0)}40%{opacity:1;transform:translateY(-4px)}}
.jv-form{display:flex;gap:8px;margin-top:10px}
.jv-grid{display:grid;gap:10px;margin-bottom:12px}
input,select{min-width:0;padding:13px;border-radius:14px;border:1px solid #1f2a3d;background:#111827;color:#f8fafc;font-size:16px}
.jv-form input{flex:1}
.jv-btn{padding:13px 16px;border:0;border-radius:14px;background:#22c55e;color:#052e16;font-size:16px;font-weight:800}
.jv-btn:disabled{opacity:.6}
.jv-btn.jv-listen{background:#f59e0b}
#jv-call{width:100%;margin-bottom:10px}
#jv-call.jv-calling{background:#ef4444;color:#fff}
.jv-list{display:grid;gap:10px}
.jv-item{display:flex;align-items:center;justify-content:space-between;gap:10px;background:#111827;border:1px solid #1f2a3d;border-radius:16px;padding:12px 14px}
.jv-item div{display:grid;gap:4px}
.jv-item span{color:#94a3b8;font-size:14px}
.jv-item button{background:#1f2937;color:#fca5a5;border:0;border-radius:10px;padding:9px 12px;font-weight:700}
.jv-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:12px}
.jv-stat{background:#111827;border:1px solid #1f2a3d;border-radius:16px;padding:10px;display:grid;gap:6px}
.jv-stat span{color:#94a3b8;font-size:12px}
.jv-stat strong{font-size:15px;overflow-wrap:anywhere}
#jv-toast{position:fixed;left:50%;bottom:90px;transform:translateX(-50%) translateY(20px);background:#e2e8f0;color:#0f172a;padding:10px 16px;border-radius:12px;font-weight:700;opacity:0;pointer-events:none;transition:.25s;max-width:90%;text-align:center}
#jv-toast.jv-on{opacity:1;transform:translateX(-50%) translateY(0)}
.jv-setup{position:fixed;inset:0;background:#0e1628;display:flex;align-items:center;justify-content:center;padding:24px;z-index:50}
.jv-setup-box{width:100%;max-width:420px;text-align:center;display:grid;gap:14px}
.jv-setup h2{margin:0;font-size:38px;color:#22c55e}
.jv-setup p{margin:0;color:#94a3b8;font-size:17px}
#jv-keystatus{min-height:1.4em;font-size:14px;overflow-wrap:anywhere}
.jv-ver{margin:6px 0 0;text-align:center;color:#64748b;font-size:11px}
`;

  var HTML = `
<header class="jv-head">
  <div><p class="jv-eyebrow">Asistente de tienda</p><h1>Jarvis</h1></div>
  <button id="jv-keybtn" class="jv-icon" type="button" title="Cambiar clave de Gemini">🔑</button>
</header>
<nav class="jv-tabs">
  <button class="jv-tab jv-on" type="button" data-view="chat">Chat</button>
  <button class="jv-tab" type="button" data-view="products">Productos</button>
  <button class="jv-tab" type="button" data-view="accounting">Contabilidad</button>
</nav>
<section id="chat" class="jv-view jv-on">
  <button id="jv-call" class="jv-btn" type="button">📞 Llamar a Jarvis</button>
  <div id="messages" class="jv-msgs"></div>
  <form id="chatForm" class="jv-form" autocomplete="off">
    <input id="chatInput" type="text" placeholder="Escríbele a Jarvis...">
    <button id="voiceButton" class="jv-btn" type="button">🎤 Hablar</button>
    <button class="jv-btn" type="submit">Enviar</button>
  </form>
</section>
<section id="products" class="jv-view">
  <form id="productForm" class="jv-grid">
    <input name="name" placeholder="Nombre del producto" required>
    <input name="price" type="number" min="0" step="any" placeholder="Precio" required>
    <input name="stock" type="number" min="0" step="1" placeholder="Stock" required>
    <input name="description" placeholder="Descripción (opcional)">
    <button class="jv-btn" type="submit">Guardar producto</button>
  </form>
  <div id="productList" class="jv-list"></div>
</section>
<section id="accounting" class="jv-view">
  <div class="jv-stats">
    <div class="jv-stat"><span>Ingresos</span><strong id="income">0</strong></div>
    <div class="jv-stat"><span>Gastos</span><strong id="expenses">0</strong></div>
    <div class="jv-stat"><span>Utilidad</span><strong id="profit">0</strong></div>
  </div>
  <form id="movementForm" class="jv-grid">
    <select name="type"><option value="income">Ingreso</option><option value="expense">Gasto</option></select>
    <input name="amount" type="number" min="0" step="any" placeholder="Monto" required>
    <input name="concept" placeholder="Concepto" required>
    <button class="jv-btn" type="submit">Registrar movimiento</button>
  </form>
  <div id="movementList" class="jv-list"></div>
</section>
<p class="jv-ver">Jarvis · app.js versión 10 · Gemini</p>
<div id="jv-toast" role="status"></div>
<div id="jv-setup" class="jv-setup" hidden>
  <div class="jv-setup-box">
    <h2>🤖 JARVIS</h2>
    <p>Pega tu clave API de Gemini y presiona Confirmar.</p>
    <input id="jv-keyinput" type="text" placeholder="Pega tu clave aquí (empieza por AIza...)" autocomplete="off" autocapitalize="off" spellcheck="false">
    <button id="jv-keyok" class="jv-btn" type="button">✅ Confirmar y Conectar</button>
    <p id="jv-keystatus"></p>
    <p style="font-size:14px">Créala gratis en aistudio.google.com/apikey</p>
  </div>
</div>
`;

  function start() {
    // Quitar estilos viejos para que no choquen con los de esta versión
    document.querySelectorAll('link[rel~="stylesheet"], style').forEach(function (el) { el.remove(); });
    if (!document.querySelector('meta[name="viewport"]')) {
      var meta = document.createElement("meta");
      meta.name = "viewport";
      meta.content = "width=device-width, initial-scale=1, viewport-fit=cover";
      document.head.appendChild(meta);
    }
    document.title = "Jarvis";
    var styleEl = document.createElement("style");
    styleEl.textContent = CSS;
    document.head.appendChild(styleEl);
    document.body.innerHTML = HTML;

    var $ = function (s) { return document.querySelector(s); };
    var money = function (v) {
      return new Intl.NumberFormat("es-DO", { style: "currency", currency: "DOP", maximumFractionDigits: 0 }).format(v);
    };
    var norm = function (t) { return t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""); };
    var uid = function () {
      return (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2);
    };

    function load(k) {
      try { return JSON.parse(localStorage.getItem(k) || "[]"); } catch (e) { return []; }
    }
    var store = { products: load("jarvis-products"), movements: load("jarvis-movements"), history: load("jarvis-history") };
    var call = { active: false, busy: false, rec: null, wakeLock: null, button: $("#jv-call") };
    var voiceState = { step: null, product: null, movement: null };

    function save() {
      try {
        localStorage.setItem("jarvis-products", JSON.stringify(store.products));
        localStorage.setItem("jarvis-movements", JSON.stringify(store.movements));
        localStorage.setItem("jarvis-history", JSON.stringify(store.history.slice(-20)));
      } catch (e) {}
    }

    function toast(message) {
      var el = $("#jv-toast");
      el.textContent = message;
      el.classList.add("jv-on");
      clearTimeout(toast.t);
      toast.t = setTimeout(function () { el.classList.remove("jv-on"); }, 2800);
    }

    // ---------- Pestañas ----------
    document.querySelectorAll(".jv-tab").forEach(function (tab) {
      tab.addEventListener("click", function () {
        document.querySelectorAll(".jv-tab, .jv-view").forEach(function (e) { e.classList.remove("jv-on"); });
        tab.classList.add("jv-on");
        $("#" + tab.dataset.view).classList.add("jv-on");
      });
    });

    // ---------- Mensajes ----------
    function scrollMessages() { $("#messages").scrollTop = $("#messages").scrollHeight; }

    function addMessage(text, sender) {
      sender = sender || "bot";
      var el = document.createElement("div");
      el.className = "jv-msg jv-" + sender;
      el.textContent = text;
      $("#messages").appendChild(el);
      scrollMessages();
      store.history.push({ sender: sender, text: text, at: Date.now() });
      save();
    }

    function showTyping() {
      var el = document.createElement("div");
      el.className = "jv-msg jv-bot jv-typing";
      el.innerHTML = '<span class="jv-dots"><i></i><i></i><i></i></span>';
      $("#messages").appendChild(el);
      scrollMessages();
      return el;
    }

    function finalizeMessage(el, text) {
      el.classList.remove("jv-typing");
      el.textContent = text;
      scrollMessages();
      store.history.push({ sender: "bot", text: text, at: Date.now() });
      save();
    }

    // ---------- Personalidad y respuestas locales ----------
    var STYLE = "cercano, claro, resolutivo y natural, sin sonar robótico";
    function pick(options) {
      var lastBot = store.history.slice().reverse().find(function (m) { return m.sender === "bot"; });
      var last = lastBot ? lastBot.text : "";
      var filtered = options.filter(function (o) { return o !== last; });
      var pool = filtered.length ? filtered : options;
      return pool[Math.floor(Math.random() * pool.length)];
    }

    function getAccountingSummary() {
      var income = store.movements.filter(function (i) { return i.type === "income"; })
        .reduce(function (t, i) { return t + i.amount; }, 0);
      var expenses = store.movements.filter(function (i) { return i.type === "expense"; })
        .reduce(function (t, i) { return t + i.amount; }, 0);
      return { income: income, expenses: expenses, profit: income - expenses };
    }

    function localNaturalAnswer(message) {
      var text = norm(message);
      var recentUserTurns = store.history.filter(function (m) { return m.sender === "user"; }).slice(-3);

      if (text.includes("subir") && text.includes("producto")) {
        voiceState.step = "product-name";
        return pick(["Dale, vamos a subirlo. ¿Cómo se llama el producto?", "Perfecto, dime el nombre del producto que quieres agregar."]);
      }
      if (text.includes("registrar") && text.includes("gasto")) {
        voiceState.step = "expense-concept";
        return pick(["Anotado. ¿En qué se fue ese gasto?", "De una, dime cuál es el concepto del gasto."]);
      }
      if (text.includes("vend") || text.includes("producto") || text.includes("catalog")) {
        if (!store.products.length) {
          return "Todavía no tienes productos guardados. Si quieres, dime «subir producto» y lo agregamos rápido.";
        }
        var intro = pick(["Esto es lo que tienes disponible ahora mismo:", "Aquí tienes tu catálogo al día:"]);
        return intro + "\n" + store.products.map(function (p) {
          return "• " + p.name + ": " + money(p.price) + " (" + p.stock + " en stock)";
        }).join("\n");
      }
      var s = getAccountingSummary();
      if (text.includes("mas vendido") || text.includes("ventas")) {
        return "Hasta ahora llevas " + money(s.income) + " en ingresos registrados. ¿Quieres revisar también los gastos o la utilidad?";
      }
      if (text.includes("contab") || text.includes("gasto") || text.includes("utilidad") || text.includes("saldo")) {
        return "Resumen al momento: llevas " + money(s.income) + " de ingresos y " + money(s.expenses) + " en gastos, así que tu utilidad neta es de " + money(s.profit) + ".";
      }
      if (text.includes("hola") || text.includes("buenos") || text.includes("buenas")) {
        return recentUserTurns.length > 1
          ? pick(["¡Qué tal! Seguimos por aquí. ¿Revisamos productos, números o registramos algo?", "Hola de nuevo. ¿En qué te ayudo ahora?"])
          : pick(["Hola, soy Jarvis. Puedo ayudarte con tus productos, tus cuentas o registrar datos por voz.", "¡Hola! Aquí Jarvis. Dime qué necesitas ver o registrar hoy."]);
      }
      if (text.includes("gracias")) {
        return pick(["¡A la orden! Cuando necesites algo más, me avisas.", "Nada de eso, para eso estamos."]);
      }
      return pick([
        "Te escucho. Puedo mostrarte tus productos, revisar ingresos, gastos y utilidad, o ayudarte a subir un producto o gasto.",
        "Puedo echarte una mano con el catálogo, la contabilidad o registrar un producto o gasto paso a paso. ¿Qué hacemos?"
      ]);
    }

    // ---------- Clave de Gemini ----------
    function getKey() {
      try { return localStorage.getItem(KEY_NAME) || ""; } catch (e) { return ""; }
    }

    function openSetup(msg) {
      $("#jv-setup").hidden = false;
      $("#jv-keyinput").value = "";
      $("#jv-keystatus").style.color = "#fca5a5";
      $("#jv-keystatus").textContent = msg || "";
    }

    async function testKey(key) {
      var ctrl = new AbortController();
      var timer = setTimeout(function () { ctrl.abort(); }, 15000);
      try {
        var res = await fetch(URL_BASE + MODELS[0] + ":generateContent", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": key },
          body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: "Responde solo: ok" }] }] }),
          signal: ctrl.signal
        });
        if (res.ok) return { ok: true };
        var data = await res.json().catch(function () { return {}; });
        var msg = (data.error && data.error.message) || ("Error " + res.status);
        return { ok: false, invalid: (res.status === 400 || res.status === 403) && /api key/i.test(msg), msg: msg };
      } catch (e) {
        return { ok: false, invalid: false, msg: e.name === "AbortError" ? "tardó demasiado" : "sin conexión (" + e.message + ")" };
      } finally {
        clearTimeout(timer);
      }
    }

    $("#jv-keyok").addEventListener("click", async function () {
      var btn = this;
      var status = $("#jv-keystatus");
      var key = $("#jv-keyinput").value.replace(/\s+/g, "");
      if (key.length < 20) {
        status.style.color = "#fca5a5";
        status.textContent = "La clave parece incompleta. Pégala completa.";
        return;
      }
      btn.disabled = true;
      status.style.color = "#94a3b8";
      status.textContent = "Probando la clave...";
      var r = await testKey(key);
      btn.disabled = false;
      if (r.invalid) {
        status.style.color = "#fca5a5";
        status.textContent = "Esa clave no es válida: " + r.msg;
        return;
      }
      try { localStorage.setItem(KEY_NAME, key); } catch (e) {}
      $("#jv-setup").hidden = true;
      toast(r.ok ? "Conectado con Gemini ✅" : "Clave guardada. Aviso: " + String(r.msg).slice(0, 80));
    });
    $("#jv-keybtn").addEventListener("click", function () { openSetup(""); });

    // ---------- Gemini en vivo ----------
    function buildSystemPrompt() {
      var s = getAccountingSummary();
      var catalogo = store.products.length
        ? store.products.map(function (p) { return "- " + p.name + ": " + money(p.price) + ", stock " + p.stock; }).join("\n")
        : "(todavía no hay productos)";
      var modoLlamada = call.active
        ? "\n\nESTÁS EN UNA LLAMADA DE VOZ: responde en máximo 2 frases cortas, como en una conversación hablada, sin listas, sin asteriscos ni símbolos."
        : "";
      return "Eres Jarvis, el asistente personal de una tienda online en República Dominicana. " +
        "Tu estilo es " + STYLE + ". Habla siempre en español dominicano, con respuestas cortas y útiles. " +
        "Usa pesos dominicanos (RD$) para el dinero. No inventes datos: usa solo la información de abajo. " +
        "Si el usuario quiere agregar un producto, dile que escriba o diga «subir producto»; " +
        "si quiere anotar un gasto, que escriba o diga «registrar gasto».\n\n" +
        "CATÁLOGO ACTUAL:\n" + catalogo + "\n\n" +
        "CONTABILIDAD: ingresos " + money(s.income) + ", gastos " + money(s.expenses) + ", utilidad " + money(s.profit) + "." + modoLlamada;
    }

    function buildContents() {
      var contents = store.history.slice(-8).map(function (m) {
        return { role: m.sender === "user" ? "user" : "model", parts: [{ text: m.text }] };
      });
      while (contents.length && contents[0].role !== "user") contents.shift();
      return contents;
    }

    async function streamModel(model, key, contents, withThinking, onPartial) {
      var ctrl = new AbortController();
      var timer = setTimeout(function () { ctrl.abort(); }, 15000);
      try {
        var body = { systemInstruction: { parts: [{ text: buildSystemPrompt() }] }, contents: contents };
        if (withThinking) body.generationConfig = { thinkingConfig: { thinkingLevel: "low" } };
        var res = await fetch(URL_BASE + model + ":streamGenerateContent?alt=sse", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": key },
          body: JSON.stringify(body),
          signal: ctrl.signal
        });
        clearTimeout(timer);
        if (!res.ok) {
          var msg = "Error " + res.status;
          try { var d = await res.json(); msg = (d.error && d.error.message) || msg; } catch (e) {}
          var err = new Error(msg);
          err.status = res.status;
          throw err;
        }
        var reader = res.body.getReader();
        var decoder = new TextDecoder();
        var buffer = "";
        var full = "";
        while (true) {
          var r = await reader.read();
          if (r.done) break;
          buffer += decoder.decode(r.value, { stream: true });
          var lines = buffer.split("\n");
          buffer = lines.pop();
          for (var i = 0; i < lines.length; i++) {
            var line = lines[i];
            if (line.indexOf("data:") !== 0) continue;
        