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
<p class="jv-ver">Jarvis · app.js versión 11 · Gemini</p>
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
//FIN-1
  
