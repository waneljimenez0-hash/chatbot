
function hablar(t) {
  return new Promise((res) => {
    if (!("speechSynthesis" in window)) return res();

    const u = new SpeechSynthesisUtterance(t);
    u.lang = "es-DO";
    u.rate = 0.95;
    u.pitch = 0.78;
    u.volume = 1;

    const voces = speechSynthesis.getVoices();

    const masculina = voces.find(v =>
      /male|masculino|jorge|pablo|raul|raúl|diego|enrique|miguel|juan|carlos|david|antonio|sergio/i.test(v.name)
      && v.lang.startsWith("es")
    );

    const espanola = voces.find(v =>
      v.lang.startsWith("es")
    );

    if (masculina) {
      u.voice = masculina;
    } else if (espanola) {
      u.voice = espanola;
    }

    u.onend = res;
    u.onerror = res;

    speechSynthesis.speak(u);
  });
}
