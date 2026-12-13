/* Jarvis — cargador con validación, reintentos y tiempo límite */
(function () {
  "use strict";

  // Evita ejecutar Jarvis dos veces en la misma página.
  if (window.__jarvisLoaderActivo) return;
  window.__jarvisLoaderActivo = true;

  var TOTAL = 4;
  var VERSION = "11";
  var INTENTOS = 3;
  var TIEMPO_LIMITE = 15000;

  // Busca las partes junto al cargador, si es un archivo externo.
  var scriptActual = document.currentScript;
  var baseURL = new URL(
    ".",
    scriptActual && scriptActual.src
      ? scriptActual.src
      : document.baseURI
  );
  var nonce = scriptActual ? scriptActual.nonce : "";
  var info =
    document.getElementById("jv-estado") ||
    document.getElementById("cargando");

  if (info) {
    info.setAttribute("role", "status");
    info.setAttribute("aria-live", "polite");
  }

  function say(mensaje) {
    if (info) info.textContent = mensaje;
  }

  function esperar(ms) {
    return new Promise(function (resolve) {
      setTimeout(resolve, ms);
    });
  }

  async function descargar(nombre, numero) {
    var url = new URL(nombre, baseURL);
    url.searchParams.set("v", VERSION);

    for (var intento = 1; intento <= INTENTOS; intento++) {
      var controlador = new AbortController();
      var temporizador = setTimeout(function () {
        controlador.abort();
      }, TIEMPO_LIMITE);

      try {
        say(
          "Cargando Jar