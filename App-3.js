    // ---------- Voz ----------
    function speak(text) {
      if (!("speechSynthesis" in window)) return;
      window.speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(text.replace(/[•*_#`]/g, ""));
      u.lang = "es-DO";
      u.rate = 1;
      window.speechSynthesis.speak(u);
    }

    function speakAsync(text) {
      return new Promise(function (resolve) {
        if (!("speechSynthesis" in window)) return resolve();
        var clean = text.replace(/[•*_#`]/g, "").trim();
        if (!clean) return resolve();
        var u = new SpeechSynthesisUtterance(clean);
        u.lang = "es-DO";
        u.rate = 1.05;
        var finished = false;
        var safety;
        function done() {
          if (finished) return;
          finished = true;
          clearTimeout(safety);
          resolve();
        }
        safety = setTimeout(done, clean.length * 110 + 4000);
        u.onend = done;
        u.onerror = done;
        window.speechSynthesis.speak(u);
      });
    }

    // Habla cada frase apenas Gemini la termina de escribir
    function makeSentenceSpeaker() {
      var spoken = 0;
      var last = "";
      var queue = [];
      function flush(text) { if (text.trim()) queue.push(speakAsync(text)); }
      function feed(full) {
        if (full.indexOf(last) !== 0) {
          window.speechSynthesis.cancel();
          spoken = 0;
          queue = [];
        }
        last = full;
        var rest = full.slice(spoken);
        var re = /[.!?\n](?=\s)/g;
        var cut = -1;
        var m;
        while ((m = re.exec(rest))) cut = m.index + 1;
        if (cut > 0) {
          flush(rest.slice(0, cut));
          spoken += cut;
        }
      }
      return {
        feed: feed,
        finish: async function (full) {
          feed(full);
          flush(full.slice(spoken));
          spoken = full.length;
          await Promise.all(queue);
        }
      };
    }

    function numberFromSpeech(text) {
      var match = text.match(/[\d]+(?:[.,][\d]+)?/);
      if (!match) return null;
      return Number(match[0].replace(",", "."));
    }

    // ---------- Lógica del chat ----------
    async function processMessage(message, onPartial) {
      var text = message.trim();
      var n = norm(text);

      if (n === "cancelar" && voiceState.step) {
        voiceState.step = null; voiceState.product = null; voiceState.movement = null;
        return "Listo, cancelé lo que estábamos registrando.";
      }
      if (voiceState.step === "product-name") {
        voiceState.product = { name: text, price: 0, stock: 0 };
        voiceState.step = "product-price";
        return "Bien, " + text + ". ¿En qué precio lo ponemos?";
      }
      if (voiceState.step === "product-price") {
        var price = numberFromSpeech(text);
        if (price === null) return "No alcancé a captar el precio. Dime solo el número.";
        voiceState.product.price = price;
        voiceState.step = "product-stock";
        return "¿Y cuántas unidades tienes en stock?";
      }
      if (voiceState.step === "product-stock") {
        var stock = numberFromSpeech(text);
        if (stock === null) return "No escuché la cantidad. Dime un número para el stock.";
        voiceState.product.stock = Math.max(0, Math.trunc(stock));
        voiceState.step = "product-confirm";
        var p = voiceState.product;
        return "Confírmame: guardar " + p.name + " a " + money(p.price) + " con " + p.stock + " unidades. ¿Sí o no?";
      }
      if (voiceState.step === "product-confirm") {
        var prod = voiceState.product;
        voiceState.step = null;
        voiceState.product = null;
        if (n.includes("si")) {
          store.products.push({ id: uid(), name: prod.name, price: prod.price, stock: prod.stock, description: "" });
          save();
          renderProducts();
          return "Listo, ya guardé " + prod.name + " en el catálogo.";
        }
        return "Entendido, no guardé el producto.";
      }
      if (voiceState.step === "expense-concept") {
        voiceState.movement = { type: "expense", concept: text, amount: 0 };
        voiceState.step = "expense-amount";
        return "Entendido, " + text + ". ¿De cuánto fue el monto?";
      }
      if (voiceState.step === "expense-amount") {
        var amount = numberFromSpeech(text);
        if (amount === null) return "No escuché el monto. Dime solo el número.";
        voiceState.movement.amount = amount;
        voiceState.step = "expense-confirm";
        return "¿Registro un gasto de " + money(amount) + " por " + voiceState.movement.concept + "? Dime sí o no.";
      }
      if (voiceState.step === "expense-confirm") {
        var mov = voiceState.movement;
        voiceState.step = null;
        voiceState.movement = null;
        if (n.includes("si")) {
          store.movements.push({ id: uid(), type: mov.type, amount: mov.amount, concept: mov.concept, date: new Date().toLocaleDateString("es-DO") });
          save();
          renderAccounting();
          return "Listo, registré el gasto de " + money(mov.amount) + ".";
        }
        return "Vale, cancelé ese gasto.";
      }
      return generateNaturalReply(text, onPartial);
    }

    // Muestra "escribiendo...", la respuesta en vivo y (si toca) la habla
    async function respond(text, options) {
      options = options || {};
      var bubble = showTyping();
      var speaker = options.live ? makeSentenceSpeaker() : null;
      var reply;
      try {
        reply = await processMessage(text, function (partial) {
          bubble.classList.remove("jv-typing");
          bubble.textContent = partial;
          scrollMessages();
          if (speaker) speaker.feed(partial);
        });
      } catch (error) {
        reply = "Ups, algo falló: " + String(error.message || error).slice(0, 120);
      }
      finalizeMessage(bubble, reply);
      if (speaker) await speaker.finish(reply);
      else speak(reply);
      return reply;
    }

    $("#chatForm").addEventListener("submit", async function (event) {
      event.preventDefault();
      var input = $("#chatInput");
      var text = input.value.trim();
      if (!text) return;
      addMessage(text, "user");
      input.value = "";
      await respond(text);
    });

    // ---------- Productos ----------
    function escapeHTML(text) {
      var el = document.createElement("span");
      el.textContent = text;
      return el.innerHTML;
    }

    function renderProducts() {
      var list = $("#productList");
      list.innerHTML = "";
      if (!store.products.length) {
        list.innerHTML = '<div class="jv-item"><span>Aún no hay productos.</span></div>';
        return;
      }
      store.products.forEach(function (p) {
        var item = document.createElement("article");
        item.className = "jv-item";
        item.innerHTML = "<div><strong>" + escapeHTML(p.name) + "</strong><span>" + money(p.price) + " · Stock " + p.stock + "</span></div>" +
          '<button type="button" data-delete="' + p.id + '">Eliminar</button>';
        list.appendChild(item);
      });
      list.querySelectorAll("[data-delete]").forEach(function (button) {
        button.addEventListener("click", function () {
          store.products = store.products.filter(function (p) { return p.id !== button.dataset.delete; });
          save();
          renderProducts();
          toast("Producto eliminado");
        });
      });
    }

    $("#productForm").addEventListener("submit", function (event) {
      event.preventDefault();
      var f = new FormData(event.currentTarget);
      store.products.push({
        id: uid(),
        name: String(f.get("name")).trim(),
        price: Number(f.get("price")),
        stock: Number(f.get("stock")),
        description: String(f.get("description") || "").trim()
      });
      save();
      event.currentTarget.reset();
      renderProducts();
      toast("Producto guardado");
    });

    // ---------- Contabilidad ----------
    function renderAccounting() {
      var s = getAccountingSummary();
      $("#income").textContent = money(s.income);
      $("#expenses").textContent = money(s.expenses);
      $("#profit").textContent = money(s.profit);
      var list = $("#movementList");
      list.innerHTML = "";
      store.movements.slice().reverse().forEach(function (mv) {
        var item = document.createElement("article");
        item.className = "jv-item";
        var title = mv.type === "income" ? "Ingreso" : "Gasto";
        item.innerHTML = "<div><strong>" + title + ": " + money(mv.amount) + "</strong><span>" + escapeHTML(mv.concept) + " · " + mv.date + "</span></div>" +
          '<button type="button" data-delete="' + mv.id + '">Eliminar</button>';
        list.appendChild(item);
      });
      list.querySelectorAll("[data-delete]").forEach(function (button) {
        button.addEventListener("click", function () {
          store.movements = store.movements.filter(function (mv) { return mv.id !== button.dataset.delete; });
          save();
          renderAccounting();
          toast("Movimiento eliminado");
        });
      });
    }

    $("#movementForm").addEventListener("submit", function (event) {
      event.preventDefault();
      var f = new FormData(event.currentTarget);
      store.movements.push({
        id: uid(),
        type: f.get("type"),
        amount: Number(f.get("amount")),
        concept: String(f.get("concept")).trim(),
        date: new Date().toLocaleDateString("es-DO")
      });
      save();
      event.currentTarget.reset();
      renderAccounting();
      toast("Movimiento registrado");
    });
//FIN-3
        
