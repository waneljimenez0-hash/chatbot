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
            var json = line.slice(5).trim();
            if (!json) continue;
            var data;
            try { data = JSON.parse(json); } catch (e) { continue; }
            var parts = (data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts) || [];
            var piece = parts.map(function (p) { return p.text || ""; }).join("");
            if (piece) {
              full += piece;
              if (onPartial) onPartial(full);
            }
          }
        }
        if (!full.trim()) throw new Error("respuesta vacía");
        return full.trim();
      } finally {
        clearTimeout(timer);
      }
    }

    async function askGemini(message, onPartial) {
      var key = getKey();
      if (!key) {
        openSetup("Primero pega tu clave de Gemini.");
        throw new Error("falta la clave de Gemini");
      }
      var contents = buildContents();
      if (!contents.length) contents = [{ role: "user", parts: [{ text: message }] }];
      var errores = [];
      for (var m = 0; m < MODELS.length; m++) {
        var tries = [true, false];
        for (var t = 0; t < tries.length; t++) {
          try {
            return await streamModel(MODELS[m], key, contents, tries[t], onPartial);
          } catch (e) {
            if (tries[t] && e.status === 400 && /think/i.test(e.message)) continue;
            if ((e.status === 400 || e.status === 403) && /api key/i.test(e.message)) {
              try { localStorage.removeItem(KEY_NAME); } catch (x) {}
              openSetup("Tu clave no es válida. Pega una nueva.");
            }
            errores.push(MODELS[m] + ": " + (e.name === "AbortError" ? "tardó demasiado" : e.message));
            break;
          }
        }
      }
      throw new Error(errores.join(" | "));
    }

    async function generateNaturalReply(message, onPartial) {
      var n = norm(message);
      if (n.includes("cambiar clave")) {
        openSetup("");
        return "Listo, pega la nueva clave en la pantalla.";
      }
      var isLocal = (n.includes("subir") && n.includes("producto")) || (n.includes("registrar") && n.includes("gasto"));
      if (isLocal) return localNaturalAnswer(message);
      try {
        return await askGemini(message, onPartial);
      } catch (error) {
        var detail = String(error.message || error).slice(0, 200);
        return "No pude conectar con Gemini (" + detail + "). Mientras tanto:\n" + localNaturalAnswer(message);
      }
    }
//FIN-2
                        
