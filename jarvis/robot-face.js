/* JARVIS · cara de robot animada
   Se inyecta sola (HTML + CSS). No necesita cambios en app.js.
   La boca se mueve cuando Jarvis habla (usa speechSynthesis). */
(function () {
  const css = `
  #jv-face{position:fixed;right:14px;bottom:86px;width:92px;height:92px;z-index:50;
    border-radius:26px;background:#0b1424;border:1px solid #203452;
    box-shadow:0 0 18px rgba(66,232,245,.35);display:flex;flex-direction:column;
    align-items:center;justify-content:center;gap:10px;cursor:pointer;
    transition:box-shadow .3s, transform .3s;user-select:none;-webkit-tap-highlight-color:transparent}
  #jv-face::before{content:"";position:absolute;top:-9px;left:50%;width:2px;height:9px;background:#42e8f5;transform:translateX(-50%)}
  #jv-face::after{content:"";position:absolute;top:-14px;left:50%;width:8px;height:8px;border-radius:50%;
    background:#42e8f5;transform:translateX(-50%);box-shadow:0 0 8px #42e8f5}
  #jv-face .jv-eyes{display:flex;gap:16px}
  #jv-face .jv-eye{width:16px;height:16px;border-radius:50%;background:#42e8f5;
    box-shadow:0 0 10px #42e8f5;animation:jvBlink 4.5s infinite}
  #jv-face .jv-mouth{width:30px;height:5px;border-radius:6px;background:#42e8f5;
    box-shadow:0 0 8px #42e8f5;transition:height .08s, width .08s}
  #jv-face.speaking{box-shadow:0 0 26px rgba(66,232,245,.8);transform:scale(1.06)}
  #jv-face.speaking .jv-mouth{animation:jvTalk .28s infinite alternate}
  #jv-face.mini{width:54px;height:54px;border-radius:18px;gap:6px}
  #jv-face.mini .jv-eye{width:9px;height:9px}
  #jv-face.mini .jv-eyes{gap:9px}
  #jv-face.mini .jv-mouth{width:18px;height:3px}
  @keyframes jvBlink{0%,92%,100%{transform:scaleY(1)}95%{transform:scaleY(.08)}}
  @keyframes jvTalk{0%{height:4px;width:26px}100%{height:15px;width:20px;border-radius:10px}}
  `;

  const style = document.createElement("style");
  style.textContent = css;
  document.head.appendChild(style);

  const face = document.createElement("div");
  face.id = "jv-face";
  face.title = "Toca para achicar o agrandar";
  face.innerHTML =
    '<div class="jv-eyes"><div class="jv-eye"></div><div class="jv-eye"></div></div>' +
    '<div class="jv-mouth"></div>';
  face.addEventListener("click", () => face.classList.toggle("mini"));

  function mount() { document.body.appendChild(face); }
  if (document.body) mount(); else document.addEventListener("DOMContentLoaded", mount);

  // Estado hablando / callado
  function setSpeaking(on) { face.classList.toggle("speaking", !!on); }
  window.JarvisFace = { speaking: setSpeaking };

  // Engancharse a la voz del navegador sin tocar app.js
  if ("speechSynthesis" in window) {
    const originalSpeak = window.speechSynthesis.speak.bind(window.speechSynthesis);
    window.speechSynthesis.speak = function (utt) {
      try {
        utt.addEventListener("start", () => setSpeaking(true));
        utt.addEventListener("end", () => setSpeaking(false));
        utt.addEventListener("error", () => setSpeaking(false));
      } catch (e) {}
      return originalSpeak(utt);
    };
    const originalCancel = window.speechSynthesis.cancel.bind(window.speechSynthesis);
    window.speechSynthesis.cancel = function () {
      setSpeaking(false);
      return originalCancel();
    };
  }
})();
