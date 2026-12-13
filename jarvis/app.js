/* Jarvis - cargador: descarga las partes de la app, comprueba que estén completas y las ejecuta */
(function () {
  var TOTAL = 4;
  var V = "11";
  var info = document.getElementById("cargando");
  if (info) info.id = "jv-estado";
  function say(t) { if (info) info.textContent = t; }
  async function run() {
    var code = "";
    for (var n = 1; n <= TOTAL; n++) {
      var name = "app-" + n + ".js";
      say("Cargando Jarvis... (" + n + "/" + TOTAL + ")");
      var res;
      try {
        res = await fetch(name + "?v=" + V, { cache: "no-cache" });
      } catch (e) {
        say("No pude descargar " + name + ". Revisa tu internet.");
        return;
      }
      if (!res.ok) {
        say("No encontré " + name + " en GitHub (error " + res.status + "). Hay que crearlo con ese nombre exacto.");
        return;
      }
      var text = await res.text();
      if (!text.trim().endsWith("//FIN-" + n)) {
        say(name + " está incompleto o es de otra versión (" + text.length + " letras). Vuelve a pegarlo completo y guarda.");
        return;
      }
      code += text + "\n";
    }
    var s = document.createElement("script");
    s.textContent = code;
    document.head.appendChild(s);
  }
  run();
})();
