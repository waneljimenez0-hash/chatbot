/* Jarvis - cargador v12 MEJORADO: paralelo, con reintentos y timeout */
(function () {
  var TOTAL = 4;
  var V = "12";
  var info = document.getElementById("cargando");
  if (info) info.id = "jv-estado";

  function say(t) { if (info) info.textContent = t; }

  // Descarga con timeout de 10s y 2 reintentos
  async function fetchConReintento(name, intentos) {
    intentos = intentos || 3;
    for (var i = 1; i <= intentos; i++) {
      try {
        var ctrl = new AbortController();
        var timer = setTimeout(function () { ctrl.abort(); }, 10000);
        var res = await fetch(name + "?v=" + V, { cache: "no-cache", signal: ctrl.signal });
        clearTimeout(timer);
        if (!res.ok) throw new Error("HTTP " + res.status);
        return await res.text();
      } catch (e) {
        if (i === intentos) throw e;
        say("Reintentando " + name + "... (" + i + "/" + intentos + ")");
        await new Promise(function (r) { setTimeout(r, 800 * i); });
      }
    }
  }

  async function run() {
    say("Cargando Jarvis... 0/" + TOTAL);
    var partes = [];
    var listos = 0;

    // Carga las 4 partes al mismo tiempo, no una por una
    var promesas = [];
    for (var n = 1; n <= TOTAL; n++) {
      (function (num) {
        var name = "app-" + num + ".js";
        promesas.push(
          fetchConReintento(name).then(function (text) {
            listos++;
            say("Cargando Jarvis... (" + listos + "/" + TOTAL + ") - " + name + " OK");
            if (!text.trim().endsWith("//FIN-" + num)) {
              throw new Error(name + " está incompleto o es de otra versión (" + text.length + " letras). Vuelve a pegarlo completo.");
            }
            partes[num - 1] = text;
          }).catch(function (e) {
            throw new Error("Fallo en " + name + ": " + e.message);
          })
        );
      })(n);
    }

    try {
      await Promise.all(promesas);
    } catch (e) {
      say("❌ " + e.message + " Revisa tu internet o el nombre en GitHub.");
      console.error("[Jarvis Loader]", e);
      return;
    }

    say("Encendiendo Jarvis...");
    try {
      var s = document.createElement("script");
      s.textContent = partes.join("\n");
      document.head.appendChild(s);
      say("✅ Jarvis listo, jefe.");
    } catch (e) {
      say("❌ Error al ejecutar Jarvis: " + e.message);
      console.error(e);
    }
  }

  run();
})();