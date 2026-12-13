    // ---------- Micrófono (una frase) ----------
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    var voiceButton = $("#voiceButton");

    if (SR) {
      var recognition = new SR();
      recognition.lang = "es-DO";
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      recognition.onstart = function () {
        voiceButton.classList.add("jv-listen");
        voiceButton.textContent = "🎤 Escuchando...";
      };
      recognition.onend = function () {
        voiceButton.classList.remove("jv-listen");
        voiceButton.textContent = "🎤 Hablar";
      };
      recognition.onerror = function (event) {
        var reply = event.error === "not-allowed"
          ? "Activa el permiso del micrófono para que pueda escucharte."
          : "No logré escucharte bien. Probemos otra vez.";
        addMessage(reply);
        speak(reply);
      };
      recognition.onresult = async function (event) {
        var text = event.results[0][0].transcript.trim();
        addMessage(text, "user");
        await respond(text);
      };
      voiceButton.addEventListener("click", function () {
        if (call.active) return;
        try { recognition.start(); } catch (e) { recognition.stop(); }
      });
    } else {
      voiceButton.addEventListener("click", function () {
        addMessage("Este navegador no soporta voz aquí, pero puedes escribirme sin problema.");
      });
    }

    // ---------- Llamada de voz ----------
    function setCallStatus(text) { call.button.textContent = text; }

    async function keepAwake(on) {
      try {
        if (on) {
          call.wakeLock = await navigator.wakeLock.request("screen");
        } else if (call.wakeLock) {
          await call.wakeLock.release();
          call.wakeLock = null;
        }
      } catch (e) {}
    }

    function endCall(message) {
      call.active = false;
      call.busy = false;
      try { if (call.rec) call.rec.abort(); } catch (e) {}
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
      keepAwake(false);
      call.button.classList.remove("jv-calling");
      call.button.textContent = "📞 Llamar a Jarvis";
      if (message) addMessage(message);
    }

    function listenInCall() {
      if (!call.active || call.busy) return;
      var rec = new SR();
      rec.lang = "es-DO";
      rec.continuous = false;
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      call.rec = rec;
      var gotResult = false;

      rec.onstart = function () { setCallStatus("🎤 Te escucho... (toca para colgar)"); };
      rec.onresult = async function (event) {
        var text = event.results[0][0].transcript.trim();
        if (!text) return;
        gotResult = true;
        call.busy = true;
        if (/\b(colgar|cuelga|terminar llamada|adios|chao)\b/.test(norm(text))) {
          addMessage(text, "user");
          await speakAsync("Listo, hablamos luego.");
          endCall("Llamada terminada.");
          return;
        }
        setCallStatus("💭 Pensando...");
        addMessage(text, "user");
        await respond(text, { live: true });
        call.busy = false;
        if (call.active) setTimeout(listenInCall, 250);
      };
      rec.onerror = function (event) {
        if (event.error === "not-allowed" || event.error === "service-not-allowed") {
          endCall("Activa el permiso del micrófono para poder hablar por llamada.");
        }
      };
      rec.onend = function () {
        if (call.active && !call.busy && !gotResult) setTimeout(listenInCall, 300);
      };
      try { rec.start(); } catch (e) { setTimeout(listenInCall, 500); }
    }

    async function startCall() {
      if (!SR) {
        addMessage("Este navegador no soporta llamadas de voz, pero puedes escribirme sin problema.");
        return;
      }
      if (!getKey()) {
        openSetup("Primero pega tu clave de Gemini.");
        return;
      }
      call.active = true;
      call.busy = true;
      call.button.classList.add("jv-calling");
      keepAwake(true);
      setCallStatus("📞 Conectando...");
      await speakAsync("Hola, aquí Jarvis. Dime, te escucho.");
      call.busy = false;
      listenInCall();
    }

    call.button.addEventListener("click", function () {
      if (call.active) endCall("Llamada terminada.");
      else startCall();
    });

    // ---------- Arranque ----------
    // Limpieza de service workers y cachés viejos para cargar siempre lo más nuevo
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.getRegistrations().then(function (regs) {
        regs.forEach(function (r) { r.unregister(); });
      }).catch(function () {});
    }
    if (window.caches) {
      caches.keys().then(function (keys) { keys.forEach(function (k) { caches.delete(k); }); }).catch(function () {});
    }

    if (!store.history.length) {
      addMessage("Hola, soy Jarvis. Cuéntame qué necesitas hoy: productos, contabilidad o registrar algo.");
    } else {
      store.history.slice(-10).forEach(function (item) {
        var el = document.createElement("div");
        el.className = "jv-msg jv-" + (item.sender === "user" ? "user" : "bot");
        el.textContent = item.text;
        $("#messages").appendChild(el);
      });
      scrollMessages();
    }
    renderProducts();
    renderAccounting();
    if (!getKey()) openSetup("");
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
//FIN-4
            
