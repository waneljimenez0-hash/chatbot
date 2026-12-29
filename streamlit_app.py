import base64
import hmac
import io
import json
import os
import re

import pandas as pd
import requests
import streamlit as st
import streamlit.components.v1 as components
from gtts import gTTS
from supabase import create_client

st.set_page_config(page_title="Jarvis", page_icon="🤖", layout="centered",
                   initial_sidebar_state="collapsed")

TABLA = "jarvis_memories"
ZONA_HORARIA = "America/Santo_Domingo"
LUGAR = "Santo Domingo, RD"
TEXTURA = (
    "https://raw.githubusercontent.com/mrdoob/three.js/r128/"
    "examples/textures/planets/earth_atmos_2048.jpg"
)
PATRON = re.compile(
    r"^\s*(?:jarvis[,:\s]+)?"
    r"(?:recuerda|acuérdate|acuerdate|memoriza|guarda en tu memoria)"
    r"(?:\s+que)?[\s:,]+(.+)$",
    re.IGNORECASE | re.DOTALL,
)


def secret(name, default=None):
    value = os.environ.get(name)
    if value:
        return value
    try:
        return st.secrets[name]
    except Exception:
        return default


# ---------------------------------------------------------------------------
# Cabecera animada: Tierra, satélites, reloj en tiempo real y onda de voz
# Estados de la onda: silencio (azul), pensando (ámbar), hablando (rojo)
# ---------------------------------------------------------------------------
HERO_HTML = r"""<!DOCTYPE html>
<html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
*{box-sizing:border-box;margin:0;padding:0}
html,body{height:100%;background:transparent;overflow:hidden;
  font-family:"Segoe UI",system-ui,-apple-system,sans-serif;color:#e8f6ff}
:root{--azul:#2bb5ff;--cian:#18e6ff;--ambar:#ffb020;--rojo:#ff3b4e;--c:var(--azul);--v:3}
body.silencio{--c:var(--azul);--v:3}
body.pensando{--c:var(--ambar);--v:1.15}
body.hablando{--c:var(--rojo);--v:.55}

.hero{position:relative;height:100%;overflow:hidden;background:transparent}

.top{position:absolute;top:10px;left:12px;right:12px;display:flex;
  align-items:center;gap:10px;z-index:8}
.logo{width:40px;height:40px;border-radius:10px;border:2px solid var(--cian);
  display:grid;place-items:center;font-size:24px;font-weight:800;color:var(--cian);
  box-shadow:0 0 12px var(--cian),inset 0 0 8px rgba(24,230,255,.4);background:#021030}
.tit b{display:block;font-size:26px;font-style:italic;font-weight:800;
  letter-spacing:1px;line-height:1}
.tit span{font-size:10px;white-space:nowrap;font-weight:700;letter-spacing:1px;color:var(--cian)}
.pill{margin-left:auto;display:flex;align-items:center;gap:6px;padding:6px 9px;white-space:nowrap;
  border-radius:999px;border:1px solid rgba(43,181,255,.7);background:transparent;
  font-size:11px;font-weight:700;color:#7dffb0}
.pill i{width:9px;height:9px;border-radius:50%;background:#2dff7a;box-shadow:0 0 8px #2dff7a}

.globe{position:absolute;left:50%;top:64px;width:160px;height:160px;margin-left:-80px;
  border-radius:50%;z-index:3;background-color:#0b3d91;
  background-image:url("__TEX__");background-size:auto 100%;background-repeat:repeat-x;
  animation:giro 70s linear infinite;
  box-shadow:inset -30px -12px 42px rgba(0,0,25,.88),inset 8px 0 22px rgba(120,200,255,.4),
    0 0 34px rgba(43,181,255,.7)}
@keyframes giro{from{background-position:0 0}to{background-position:-320px 0}}
.ring{position:absolute;border:2px solid rgba(43,181,255,.85);border-radius:50%;
  box-shadow:0 0 10px rgba(43,181,255,.8);z-index:2;pointer-events:none}
.sat{position:absolute;width:28px;height:28px;font-size:24px;line-height:28px;
  text-align:center;filter:drop-shadow(0 0 6px rgba(43,181,255,.9))}

.panel{position:absolute;right:4px;top:150px;width:156px;padding:7px 8px;z-index:7;
  border-radius:12px;border:1px solid rgba(43,181,255,.7);background:rgba(2,10,40,.45)}
.lugar{font-size:10px;color:#9fd8ff;white-space:nowrap}
.hora{display:flex;align-items:baseline;gap:4px;margin-top:2px}
.hora b{font-size:20px;font-weight:700;font-variant-numeric:tabular-nums}
.hora span{font-size:10px;font-weight:600;color:#9fd8ff}
.fecha{font-size:10px;color:#9fd8ff;text-transform:capitalize}
.wave{display:flex;align-items:center;gap:2px;height:22px;margin-top:4px}
.botones{display:flex;gap:4px;margin-top:6px}
.botones button{flex:1;padding:6px 0;border-radius:999px;border:1px solid var(--cian);
  background:transparent;color:var(--cian);font-size:10px;font-weight:700;cursor:pointer;white-space:nowrap}
.botones button.on{background:var(--cian);color:#021030}
.concam .panel{top:244px;left:10px;right:10px;width:auto;padding:4px 10px}
.concam .lugar,.concam .hora,.concam .fecha,.concam .wave{display:none}
.concam .botones{margin-top:0}
.wave i{flex:1;height:100%;border-radius:2px;background:var(--c);
  box-shadow:0 0 6px var(--c);transform-origin:center;transform:scaleY(.14);
  animation:onda calc(var(--d) * var(--v)) ease-in-out infinite;animation-delay:var(--dl)}
@keyframes onda{0%,100%{transform:scaleY(.14)}50%{transform:scaleY(1)}}
body.silencio .wave i{animation-name:suave;opacity:.75}
@keyframes suave{0%,100%{transform:scaleY(.12)}50%{transform:scaleY(.3)}}
.estado{font-size:9px;font-weight:700;letter-spacing:1px;
  color:var(--c);text-shadow:0 0 6px var(--c)}

.play{display:none;position:absolute;left:12px;bottom:12px;z-index:9;padding:7px 12px;
  border-radius:999px;border:1px solid var(--cian);background:rgba(2,16,48,.9);
  color:var(--cian);font-size:12px;font-weight:700;cursor:pointer}

body.escuchando{--c:var(--cian);--v:1.6}
.chat{position:absolute;left:10px;right:10px;top:298px;bottom:6px;z-index:5;overflow-y:auto;
  display:flex;flex-direction:column;gap:6px;padding:8px;border-radius:14px;
  background:transparent;border:1px solid rgba(43,181,255,.45);
  overscroll-behavior:contain;scrollbar-width:thin}
.m{max-width:86%;padding:7px 11px;border-radius:14px;font-size:14px;line-height:1.35;
  word-wrap:break-word;white-space:pre-wrap}
.m.u{align-self:flex-end;background:rgba(24,230,255,.1);border:1px solid rgba(24,230,255,.35)}
.m.j{align-self:flex-start;background:rgba(30,80,200,.14);border:1px solid rgba(80,160,255,.35)}
.vacio{margin:auto;color:#9fd8ff;font-size:13px;opacity:.8}
.cam{position:absolute;left:14px;right:14px;top:58px;height:180px;z-index:6;
  border-radius:16px;overflow:hidden;border:2px solid var(--cian);background:#000;
  box-shadow:0 0 18px var(--cian),0 0 40px rgba(24,230,255,.35)}
.cam iframe,.cam video,.cam img{width:100%;height:100%;border:0;object-fit:cover;display:block}
.camtag,.camlink{position:absolute;top:6px;padding:2px 9px;border-radius:999px;
  background:rgba(0,0,0,.7);font-size:11px;font-weight:700}
.camtag{left:8px;color:#ff6b6b;max-width:62%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.camlink{right:8px;color:var(--cian);text-decoration:none}
.llamar{position:absolute;left:10px;top:247px;width:104px;height:40px;z-index:9;padding:8px 14px;
  border-radius:999px;border:1px solid var(--cian);background:transparent;
  color:var(--cian);font-size:13px;font-weight:700;cursor:pointer;
  box-shadow:0 0 10px rgba(24,230,255,.5)}
@media (prefers-reduced-motion:reduce){
  .globe,.star,.wave i{animation:none!important}
}
</style></head>
<body class="silencio">
<div class="hero" id="hero">
  <div class="top">
    <div class="logo">J</div>
    <div class="tit"><b>JARVIS</b><span>ANDROID NEO · OGEXEIS</span></div>
    <div class="pill"><i></i>EN LÍNEA</div>
  </div>
  <div class="ring" id="ring"></div>
  <div class="globe"></div>
  <div class="sat" id="s1">🛰️</div>
  <div class="sat" id="s2">🛰️</div>
  <div class="chat" id="chat"></div>
  <div class="panel">
    <div class="lugar">__LUGAR__</div>
    <div class="hora"><b id="hora">--:--:--</b><span id="ampm"></span></div>
    <div class="fecha" id="fecha"></div>
    <div class="wave" id="wave"></div>
    <div class="estado" id="estado" hidden></div>
    <div class="botones">
      <button id="hablar">🎙️ Hablar</button>
      <button id="silenciar">🔇 Silenciar</button>
    </div>
  </div>
</div>
<script type="text/plain" id="ctl">
(function () {
  if (window.__jv) return;
  const R = window.SpeechRecognition || window.webkitSpeechRecognition;
  const jv = window.__jv = {activo: false, escuchando: false, soportado: !!R, error: ""};
  const doc = document;
  let rec = null, ultimoEnvio = 0;
  const corriendo = () => !!doc.querySelector('[data-testid="stStatusWidget"]');
  const sonando = () => [...doc.querySelectorAll("audio")].some(a => !a.paused && !a.ended);
  const ocupado = () => Date.now() - ultimoEnvio < 2500 || corriendo() || sonando();
  const esSilencio = t => /\b(silencio|c[aá]llate|no hables|det[eé]nte|para ya)\b/i.test(t);

  function enviar(texto) {
    const ta = doc.querySelector('[data-testid="stChatInputTextArea"]') ||
               doc.querySelector('[data-testid="stChatInput"] textarea');
    if (!ta) return;
    const set = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value").set;
    set.call(ta, texto);
    ta.dispatchEvent(new Event("input", {bubbles: true}));
    ultimoEnvio = Date.now();
    setTimeout(() => {
      const b = doc.querySelector('[data-testid="stChatInputSubmitButton"]');
      if (b) b.click();
      else ta.dispatchEvent(new KeyboardEvent("keydown", {key: "Enter", code: "Enter", keyCode: 13, bubbles: true}));
    }, 200);
  }

  function iniciar() {
    if (!R || !jv.activo) return;
    try { rec = new R(); } catch (e) { return; }
    rec.lang = "es-DO";
    rec.continuous = true;
    rec.interimResults = false;
    rec.onstart = () => { jv.escuchando = true; };
    rec.onresult = ev => {
      const r = ev.results[ev.results.length - 1];
      if (!r.isFinal) return;
      const t = r[0].transcript.trim();
      if (t.length < 2) return;
      if (esSilencio(t) && t.split(/\s+/).length <= 5) {
        doc.querySelectorAll("audio").forEach(a => a.pause());
        enviar("silencio");
        return;
      }
      if (ocupado()) return;
      enviar(t);
    };
    rec.onerror = e => {
      jv.error = e.error;
      if (e.error === "not-allowed" || e.error === "service-not-allowed") { jv.activo = false; bloquear(false); }
    };
    rec.onend = () => {
      jv.escuchando = false;
      if (jv.activo) setTimeout(iniciar, 350);
    };
    try { rec.start(); } catch (e) {}
  }

  function bloquear(on) {
    const m = doc.querySelector('[data-testid="stAppScrollToBottomContainer"]') || doc.querySelector('[data-testid="stMain"]');
    if (m) { m.style.overflow = on ? "hidden" : ""; if (on) m.scrollTop = 0; }
  }

  jv.enviar = enviar;

  jv.alternar = function () {
    jv.activo = !jv.activo;
    bloquear(jv.activo);
    if (jv.activo) iniciar();
    else { jv.escuchando = false; try { rec && rec.stop(); } catch (e) {} }
    return jv.activo;
  };
})();
</script>
<script>
const ESTADO0 = "__ESTADO__";
const DUR = __DUR__;
const TZ = "__TZ__";
const etiquetas = {silencio:"EN SILENCIO", pensando:"PENSANDO...", hablando:"HABLANDO", escuchando:"ESCUCHANDO"};
const hero = document.getElementById("hero");
let camInfo = null;
const lab = document.getElementById("estado");

function setEstado(e){
  document.body.className = e;
  lab.textContent = etiquetas[e];
  if (camInfo) {
    const t = document.querySelector(".camtag");
    if (t) t.textContent = "● EN VIVO · " + (camInfo.nombre || "cámara") + (e !== "silencio" ? " · " + etiquetas[e] : "");
  }
}
setEstado(ESTADO0);

// Onda
const wave = document.getElementById("wave");
for (let i = 0; i < 20; i++) {
  const b = document.createElement("i");
  b.style.setProperty("--d", (0.7 + Math.random() * 0.9).toFixed(2) + "s");
  b.style.setProperty("--dl", (-Math.random() * 1.5).toFixed(2) + "s");
  wave.appendChild(b);
}

// Reloj en tiempo real
const fh = new Intl.DateTimeFormat("es-DO", {timeZone: TZ, hour: "numeric",
  minute: "2-digit", second: "2-digit", hour12: true});
const ff = new Intl.DateTimeFormat("es-DO", {timeZone: TZ, weekday: "short",
  day: "numeric", month: "short"});
function tick(){
  const now = new Date();
  let h = "", m = "", s = "", p = "";
  fh.formatToParts(now).forEach(x => {
    if (x.type === "hour") h = x.value;
    if (x.type === "minute") m = x.value;
    if (x.type === "second") s = x.value;
    if (x.type === "dayPeriod") p = x.value;
  });
  document.getElementById("hora").textContent = h + ":" + m + ":" + s;
  document.getElementById("ampm").textContent = p;
  document.getElementById("fecha").textContent = ff.format(now);
}
tick();
setInterval(tick, 1000);

// Satélites sobre una órbita inclinada
const ring = document.getElementById("ring");
const sats = [
  {el: document.getElementById("s1"), t: 0.6},
  {el: document.getElementById("s2"), t: 0.6 + Math.PI}
];
const FI = -10 * Math.PI / 180;
const quieto = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
function colocar(){
  const w = hero.clientWidth, cx = w / 2, cy = 144;
  const a = Math.min(w * 0.46, 175), b = 56;
  ring.style.width = (2 * a) + "px";
  ring.style.height = (2 * b) + "px";
  ring.style.left = (cx - a) + "px";
  ring.style.top = (cy - b) + "px";
  ring.style.transform = "rotate(-10deg)";
  sats.forEach(s => {
    const px = a * Math.cos(s.t), py = b * Math.sin(s.t);
    const rx = px * Math.cos(FI) - py * Math.sin(FI);
    const ry = px * Math.sin(FI) + py * Math.cos(FI);
    s.el.style.left = (cx + rx - 14) + "px";
    s.el.style.top = (cy + ry - 14) + "px";
    s.el.style.zIndex = Math.sin(s.t) > 0 ? 6 : 1;
  });
}
function anim(){
  sats.forEach(s => { s.t += 0.011; });
  colocar();
  requestAnimationFrame(anim);
}
colocar();
if (!quieto) requestAnimationFrame(anim);

// Voz: sigue el reproductor de la página; si no puede, usa la duración estimada
if (DUR > 0) {
  let intentos = 0;
  const buscar = setInterval(() => {
    intentos++;
    try {
      const lista = window.parent.document.querySelectorAll("audio");
      const a = lista[lista.length - 1];
      if (a && !a.__jarvis) {
        a.__jarvis = true;
        clearInterval(buscar);
        a.addEventListener("playing", () => setEstado("hablando"));
        ["ended", "pause"].forEach(ev => a.addEventListener(ev, () => setEstado("silencio")));
        if (!a.paused) setEstado("hablando");
      }
    } catch (e) {
      clearInterval(buscar);
      setEstado("hablando");
      setTimeout(() => setEstado("silencio"), DUR);
    }
    if (intentos > 40) clearInterval(buscar);
  }, 250);
}

// Conversación dentro de la cabina: fija, transparente y siempre al final
const CHAT = __CHAT__;
const chatEl = document.getElementById("chat");
if (!CHAT.length && ESTADO0 !== "pensando") {
  const v = document.createElement("div");
  v.className = "vacio"; v.textContent = "Esperando sus órdenes...";
  chatEl.appendChild(v);
}
CHAT.forEach(m => {
  const d = document.createElement("div");
  d.className = "m " + m.r; d.textContent = m.t;
  chatEl.appendChild(d);
});
if (ESTADO0 === "pensando") {
  const d = document.createElement("div");
  d.className = "m j"; d.textContent = "Pensando...";
  chatEl.appendChild(d);
}
chatEl.scrollTop = chatEl.scrollHeight;

// Transmisión en vivo sobre el planeta
const CAM = __CAM__;
if (CAM) {
  const box = document.createElement("div");
  box.className = "cam";
  let el;
  if (CAM.tipo === "hls" || CAM.tipo === "video") {
    el = document.createElement("video");
    el.muted = true; el.autoplay = true; el.playsInline = true; el.controls = true;
    if (CAM.tipo === "hls") {
      const sc = document.createElement("script");
      sc.src = "https://cdnjs.cloudflare.com/ajax/libs/hls.js/1.5.11/hls.min.js";
      sc.onload = () => {
        if (window.Hls && Hls.isSupported()) { const h = new Hls(); h.loadSource(CAM.src); h.attachMedia(el); }
        else { el.src = CAM.src; }
      };
      document.body.appendChild(sc);
    } else { el.src = CAM.src; }
  } else if (CAM.tipo === "img") {
    el = document.createElement("img");
    el.src = CAM.src;
  } else {
    el = document.createElement("iframe");
    el.referrerPolicy = "strict-origin-when-cross-origin";
    el.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
    el.setAttribute("allowfullscreen", "");
    el.src = CAM.src;
  }
  box.appendChild(el);
  const tag = document.createElement("div");
  tag.className = "camtag";
  tag.textContent = "● EN VIVO · " + (CAM.nombre || "cámara");
  box.appendChild(tag);
  const lk = document.createElement("a");
  lk.className = "camlink"; lk.target = "_blank"; lk.rel = "noopener";
  lk.href = CAM.enlace || CAM.src; lk.textContent = "Abrir ↗";
  box.appendChild(lk);
  hero.appendChild(box);
  camInfo = CAM;
  hero.classList.add("concam");
  setEstado(document.body.className);
}

// Llamada continua: el controlador vive en la página y sobrevive a cada recarga
const P = window.parent;
try {
  if (!P.__jv) {
    const sc = P.document.createElement("script");
    sc.textContent = document.getElementById("ctl").textContent;
    P.document.head.appendChild(sc);
  }
} catch (e) {}
const VOZ = __VOZ__;
const bHablar = document.getElementById("hablar");
const bSilenciar = document.getElementById("silenciar");
// Los dos botones dejan el micrófono abierto; solo cambia si Jarvis habla
function pulsar(hablar){
  const jv = P.__jv;
  if (!jv || !jv.soportado) { alert("Este navegador no tiene reconocimiento de voz. Usa Chrome."); return; }
  if (jv.activo && hablar === VOZ) { if (hablar) jv.alternar(); return; }
  if (!jv.activo) jv.alternar();
  if (!hablar) P.document.querySelectorAll("audio").forEach(a => a.pause());
  if (hablar !== VOZ) jv.enviar(hablar ? "habla" : "silencio");
}
bHablar.onclick = () => pulsar(true);
bSilenciar.onclick = () => pulsar(false);
setInterval(() => {
  const jv = P.__jv;
  if (!jv) return;
  bHablar.className = jv.activo && VOZ ? "on" : "";
  bSilenciar.className = VOZ ? "" : "on";
  const e = document.body.className;
  if (e === "hablando" || e === "pensando") return;
  setEstado(jv.activo && jv.escuchando ? "escuchando" : "silencio");
}, 300);
</script>
</body></html>
"""


def hero(estado="silencio", dur=0):
    cam = st.session_state.get("camara")
    cam_json = json.dumps(cam).replace("</", "<\\/")
    chat_json = json.dumps(
        [{"r": "u" if m["role"] == "user" else "j", "t": m["text"]}
         for m in st.session_state.get("historial", [])][-30:]
    ).replace("</", "<\\/")
    html = (
        HERO_HTML.replace("__ESTADO__", estado)
        .replace("__VOZ__", json.dumps(st.session_state.get("voz", True)))
        .replace("__DUR__", str(int(dur)))
        .replace("__CAM__", cam_json)
        .replace("__CHAT__", chat_json)
        .replace("__TEX__", TEXTURA)
        .replace("__TZ__", ZONA_HORARIA)
        .replace("__LUGAR__", LUGAR)
    )
    with hero_ph:
        components.html(html, height=490)


# ---------------------------------------------------------------------------
# Estilo general de la página
# ---------------------------------------------------------------------------
st.markdown(
    """
<style>
.stApp{background:radial-gradient(ellipse at 70% 25%,#2a1f7a 0%,#0a0f33 45%,#03051a 100%);}
header[data-testid="stHeader"]{background:transparent}
.stApp::before,.stApp::after{content:"";position:fixed;left:0;top:0;width:2px;height:2px;
  border-radius:50%;pointer-events:none;z-index:0;animation:brillo 3s ease-in-out infinite}
.stApp::before{box-shadow:41vw 19vh #fff,50vw 83vh #fff,6vw 9vh #fff,68vw 12vh #fff,46vw 74vh #fff,7vw 64vh #fff,27vw 4vh #fff,11vw 55vh #fff,53vw 8vh #fff,30vw 11vh #fff,70vw 54vh #fff,7vw 72vh #fff,15vw 28vh #fff,80vw 80vh #fff,74vw 7vh #fff,73vw 74vh #fff,50vw 6vh #fff,28vw 5vh #fff,71vw 17vh #fff,37vw 53vh #fff,18vw 69vh #fff,15vw 73vh #fff,39vw 71vh #fff,87vw 23vh #fff,13vw 74vh #fff,73vw 81vh #fff,24vw 47vh #fff,12vw 70vh #fff,91vw 8vh #fff,72vw 7vh #fff,79vw 26vh #fff,63vw 87vh #fff,68vw 54vh #fff,99vw 40vh #fff,59vw 74vh #fff,58vw 46vh #fff,38vw 31vh #fff,23vw 89vh #fff,99vw 31vh #fff,10vw 73vh #fff,38vw 67vh #fff,63vw 43vh #fff,93vw 57vh #fff,36vw 77vh #fff,9vw 15vh #fff,65vw 53vh #fff,21vw 96vh #fff,43vw 19vh #fff,62vw 53vh #fff,5vw 85vh #fff,9vw 97vh #fff,71vw 73vh #fff,40vw 43vh #fff,88vw 44vh #fff,76vw 63vh #fff,74vw 58vh #fff,8vw 11vh #fff,34vw 60vh #fff,89vw 85vh #fff,8vw 7vh #fff,93vw 89vh #fff,39vw 82vh #fff,73vw 87vh #fff,57vw 36vh #fff,91vw 49vh #fff,85vw 44vh #fff,2vw 59vh #fff,45vw 21vh #fff,78vw 14vh #fff,63vw 7vh #fff,27vw 98vh #fff,36vw 16vh #fff,94vw 31vh #fff,50vw 50vh #fff,63vw 10vh #fff,21vw 57vh #fff,51vw 70vh #fff,35vw 17vh #fff,55vw 70vh #fff,35vw 90vh #fff}
.stApp::after{box-shadow:53vw 45vh #fff,87vw 48vh #fff,29vw 19vh #fff,10vw 22vh #fff,19vw 29vh #fff,84vw 29vh #fff,1vw 62vh #fff,75vw 23vh #fff,33vw 36vh #fff,0vw 18vh #fff,53vw 68vh #fff,47vw 78vh #fff,72vw 40vh #fff,16vw 88vh #fff,65vw 79vh #fff,83vw 86vh #fff,94vw 6vh #fff,58vw 99vh #fff,87vw 71vh #fff,50vw 50vh #fff,51vw 50vh #fff,13vw 61vh #fff,81vw 51vh #fff,7vw 24vh #fff,8vw 26vh #fff,56vw 20vh #fff,14vw 43vh #fff,76vw 6vh #fff,13vw 0vh #fff,72vw 19vh #fff,68vw 12vh #fff,46vw 78vh #fff,3vw 9vh #fff,26vw 78vh #fff,48vw 19vh #fff,81vw 32vh #fff,44vw 77vh #fff,46vw 60vh #fff,15vw 14vh #fff,62vw 59vh #fff,61vw 61vh #fff,39vw 10vh #fff,18vw 13vh #fff,95vw 43vh #fff,94vw 33vh #fff,61vw 88vh #fff,20vw 66vh #fff,2vw 26vh #fff,67vw 46vh #fff,18vw 88vh #fff,69vw 3vh #fff,97vw 67vh #fff,38vw 82vh #fff,11vw 89vh #fff,33vw 66vh #fff,46vw 21vh #fff,45vw 98vh #fff,28vw 68vh #fff,69vw 99vh #fff,64vw 42vh #fff,81vw 28vh #fff,78vw 100vh #fff,97vw 24vh #fff,30vw 51vh #fff,94vw 29vh #fff,25vw 66vh #fff,63vw 45vh #fff,93vw 3vh #fff,3vw 35vh #fff,60vw 33vh #fff;animation-delay:-1.5s}
@keyframes brillo{0%,100%{opacity:.2}50%{opacity:.9}}
[data-testid="stBottom"],[data-testid="stBottom"] div:not([data-testid="stChatInputSubmitButton"]),
[data-testid="stChatInput"] textarea{background:transparent!important}
iframe{background:transparent}
.stElementContainer:has([data-testid="stAudio"]){position:absolute!important;width:1px;
  height:1px!important;overflow:hidden;opacity:0;pointer-events:none}
.st-key-cabina iframe,.st-key-cabina [data-testid="stElementContainer"]{
  height:clamp(400px,calc(100dvh - 240px),600px)!important;
  flex-basis:clamp(400px,calc(100dvh - 240px),600px)!important}
[data-testid="stSidebar"]{background:rgba(5,10,40,.92)}
/* En la pestaña Asistente la pantalla queda fija */
:is([data-testid="stMain"],[data-testid="stAppScrollToBottomContainer"]):has([role="tablist"] [role="tab"]:first-child[aria-selected="true"]){overflow:clip!important}
[role="tablist"]{background:transparent;border:1px solid rgba(43,181,255,.55);border-radius:16px;padding:0 8px}
#MainMenu,footer{visibility:hidden}
.block-container{padding-top:2.75rem;padding-bottom:7rem;max-width:760px}
div[data-baseweb="tab-list"]{background:rgba(5,15,55,.88);border:2px solid #1e90ff;
  border-radius:18px;padding:6px;gap:4px;box-shadow:0 0 14px rgba(30,144,255,.55)}
button[data-baseweb="tab"]{color:#cfe9ff;font-weight:600;border-radius:12px}
button[data-baseweb="tab"][aria-selected="true"]{color:#ffd24a;background:rgba(80,60,0,.55);
  border:2px solid #ffd24a}
div[data-baseweb="tab-highlight"],div[data-baseweb="tab-border"]{display:none}
.stButton>button,.stDownloadButton>button{border:2px solid #1e90ff;border-radius:24px;
  background:rgba(5,15,55,.85);color:#e8f6ff;box-shadow:0 0 10px rgba(30,144,255,.5)}
[data-testid="stChatMessage"]{background:transparent;
  border:1px solid rgba(60,140,255,.5);border-radius:18px}
[data-testid="stChatInput"]{border:2px solid #1e90ff;border-radius:18px;
  box-shadow:0 0 16px rgba(30,144,255,.6)}
[data-testid="stChatInputSubmitButton"]{background:#18e6ff!important;color:#021030!important;
  border-radius:50%!important}
</style>
""",
    unsafe_allow_html=True,
)

# ---------------------------------------------------------------------------
# Contraseña de la app
# ---------------------------------------------------------------------------
if not st.session_state.get("ok"):
    st.title("🤖 Jarvis")
    with st.form("login"):
        pwd = st.text_input("Contraseña", type="password")
        entrar = st.form_submit_button("Entrar")
    if entrar:
        esperada = secret("APP_PASSWORD")
        if esperada and hmac.compare_digest(pwd.encode(), str(esperada).encode()):
            st.session_state.ok = True
            st.rerun()
        else:
            st.error("Contraseña incorrecta.")
    st.stop()

USER_ID = secret("SUPABASE_USER_ID")


# ---------------------------------------------------------------------------
# Supabase: memoria permanente
# ---------------------------------------------------------------------------
@st.cache_resource
def get_client():
    return create_client(secret("SUPABASE_URL"), secret("SUPABASE_SECRET_KEY"))


def cargar_memorias():
    res = (
        get_client()
        .table(TABLA)
        .select("id, content, created_at")
        .eq("user_id", USER_ID)
        .order("created_at", desc=True)
        .limit(1000)
        .execute()
    )
    return (res.data or [])[::-1]


def guardar_memoria(texto):
    get_client().table(TABLA).insert(
        {"user_id": USER_ID, "content": texto}
    ).execute()


def borrar_memoria(mem_id):
    get_client().table(TABLA).delete().eq("id", mem_id).eq(
        "user_id", USER_ID
    ).execute()


# ---------------------------------------------------------------------------
# Conversaciones permanentes y aprendizaje
# ---------------------------------------------------------------------------
TABLA_CHAT = "jarvis_conversaciones"


def guardar_mensaje(rol, texto):
    try:
        get_client().table(TABLA_CHAT).insert(
            {"user_id": USER_ID, "role": rol, "text": texto}
        ).execute()
    except Exception as e:
        st.session_state.chat_error = str(e)


def ultimos_mensajes():
    try:
        res = (get_client().table(TABLA_CHAT).select("role, text").eq("user_id", USER_ID)
               .order("id", desc=True).limit(30).execute())
        return [{**m, "ok": True} for m in (res.data or [])[::-1]]
    except Exception as e:
        st.session_state.chat_error = str(e)
        return []


def buscar_conversaciones(palabra):
    try:
        res = (get_client().table(TABLA_CHAT).select("role, text, created_at")
               .eq("user_id", USER_ID).ilike("text", f"%{palabra}%")
               .order("id", desc=True).limit(20).execute())
    except Exception as e:
        return f"No pude buscar: {e}"
    lineas = [f"{m['created_at'][:10]} {'Señor' if m['role'] == 'user' else 'Jarvis'}: {m['text'][:300]}"
              for m in (res.data or [])[::-1]]
    return "\n".join(lineas) or "No hay conversaciones con esa palabra."


def aprender(texto):
    texto = texto.strip()
    if not texto:
        return "Nada que guardar."
    try:
        if any(m["content"].lower() == texto.lower() for m in cargar_memorias()):
            return "Ya estaba guardado."
        guardar_memoria(texto)
        return "Guardado."
    except Exception as e:
        return f"No se pudo guardar: {e}"


# ---------------------------------------------------------------------------
# Gemini y voz
# ---------------------------------------------------------------------------
def preparar_camara(url, nombre=""):
    u = (url or "").strip()
    base = {"nombre": (nombre or "").strip(), "enlace": u}
    m = re.search(r"(?:youtu\.be/|youtube\.com/(?:watch\?(?:[^#]*&)?v=|live/|embed/|shorts/))([\w-]{11})", u)
    if m:
        return {**base, "tipo": "iframe", "src": f"https://www.youtube.com/embed/{m.group(1)}?autoplay=1&mute=1&playsinline=1&rel=0"}
    m = re.search(r"youtube\.com/channel/(UC[\w-]{22})", u)
    if m:
        return {**base, "tipo": "iframe", "src": f"https://www.youtube.com/embed/live_stream?channel={m.group(1)}&autoplay=1&mute=1&playsinline=1"}
    ruta = u.lower().split("?")[0]
    if ruta.endswith(".m3u8"):
        return {**base, "tipo": "hls", "src": u}
    if ruta.endswith((".mp4", ".webm")):
        return {**base, "tipo": "video", "src": u}
    if ruta.endswith((".jpg", ".jpeg", ".png", ".gif", ".mjpg", ".mjpeg")):
        return {**base, "tipo": "img", "src": u}
    return {**base, "tipo": "iframe", "src": u}


UA = {
    "User-Agent": "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36",
    "Accept-Language": "en-US,en;q=0.9",
    "Cookie": "CONSENT=YES+1; SOCS=CAI",
}


def youtube_disponible(vid):
    """Descarta transmisiones que no están en vivo o que no se pueden incrustar."""
    try:
        t = requests.get(f"https://www.youtube.com/watch?v={vid}", headers=UA, timeout=15).text
    except Exception:
        return True
    malos = ('"playableInEmbed":false', '"status":"ERROR"', '"status":"UNPLAYABLE"',
             '"status":"LOGIN_REQUIRED"', '"isLiveContent":false')
    if any(x in t for x in malos):
        return False
    return not ('"isLiveContent":true' in t and '"isLiveNow":false' in t)


def abrir_camara(lugar):
    clave = secret("TAVILY_API_KEY")
    if not clave:
        return "Falta TAVILY_API_KEY en los Secrets."
    try:
        r = requests.post(
            "https://api.tavily.com/search",
            headers={"Authorization": f"Bearer {clave}"},
            json={"query": f"{lugar} live webcam en vivo 24/7", "max_results": 8,
                  "include_domains": ["youtube.com"]},
            timeout=30,
        )
        res = r.json().get("results", []) if r.ok else []
    except Exception as e:
        return f"No pude buscar: {e}"
    candidatos = []
    for x in res:
        m = re.search(r"(?:v=|youtu\.be/|/live/)([\w-]{11})", x.get("url", ""))
        if m and m.group(1) not in [c[0] for c in candidatos]:
            candidatos.append((m.group(1), x.get("title", "")))
    for vid, titulo in candidatos[:6]:
        if youtube_disponible(vid):
            st.session_state.camara = preparar_camara(f"https://youtu.be/{vid}", (titulo or lugar)[:60])
            return f"Abrí la cámara en vivo: {titulo}."
    return "No encontré una cámara en vivo que se pueda mostrar. Pide otro lugar."


HERRAMIENTAS = [{"functionDeclarations": [{
    "name": "guardar_recuerdo",
    "description": "Guarda para siempre un dato nuevo que el señor contó: nombres, gustos, negocio, planes, decisiones, precios, fechas.",
    "parameters": {"type": "OBJECT", "properties": {"texto": {"type": "STRING"}},
                   "required": ["texto"]},
}, {
    "name": "buscar_conversaciones",
    "description": "Busca en todas las conversaciones pasadas por una palabra.",
    "parameters": {"type": "OBJECT", "properties": {"palabra": {"type": "STRING"}},
                   "required": ["palabra"]},
}, {
    "name": "buscar_internet",
    "description": "Busca información actual en internet: noticias, precios, clima, datos recientes.",
    "parameters": {
        "type": "OBJECT",
        "properties": {"consulta": {"type": "STRING", "description": "Qué buscar"}},
        "required": ["consulta"],
    },
}, {
    "name": "abrir_camara",
    "description": "Busca una cámara en vivo de un lugar, comprueba que esté transmitiendo y la abre sobre el planeta.",
    "parameters": {
        "type": "OBJECT",
        "properties": {"lugar": {"type": "STRING", "description": "Lugar, por ejemplo Times Square"}},
        "required": ["lugar"],
    },
}, {
    "name": "mostrar_camara",
    "description": "Abre una cámara en vivo sobre el planeta. Usa el enlace de YouTube en vivo (youtube.com/watch o youtu.be) o un enlace directo .m3u8.",
    "parameters": {
        "type": "OBJECT",
        "properties": {
            "url": {"type": "STRING", "description": "Enlace de la transmisión en vivo"},
            "nombre": {"type": "STRING", "description": "Nombre corto del lugar, por ejemplo Times Square"},
        },
        "required": ["url"],
    },
}]}]


def buscar_web(consulta):
    clave = secret("TAVILY_API_KEY")
    if not clave:
        return "Falta TAVILY_API_KEY en los Secrets."
    try:
        r = requests.post(
            "https://api.tavily.com/search",
            headers={"Authorization": f"Bearer {clave}"},
            json={"query": consulta, "max_results": 4, "include_answer": True},
            timeout=30,
        )
        if not r.ok:
            return f"La búsqueda falló ({r.status_code})."
        d = r.json()
        partes = [d.get("answer") or ""] + [
            f"{x.get('title', '')}: {x.get('content', '')[:400]}"
            for x in d.get("results", [])
        ]
        return "\n".join(x for x in partes if x)[:3000] or "Sin resultados."
    except Exception as e:
        return f"No pude buscar: {e}"


def preguntar_gemini(historial, memorias):
    modelo = secret("GEMINI_MODEL", "gemini-3.5-flash-lite")
    recuerdos = "\n".join(f"- {m['content']}" for m in memorias)
    if not recuerdos:
        recuerdos = "(todavía no hay nada guardado)"
    sistema = (
        "Eres Jarvis, el asistente personal del señor, dueño de la tienda "
        "Ogexeis en República Dominicana. Hablas en español dominicano, "
        "claro y corto. Esta es tu memoria permanente, lo que el señor te "
        "pidió guardar:\n"
        f"{recuerdos}\n"
        "Si te preguntan algo que está en esa memoria, respóndelo con eso. "
        "Cuando el señor cuente un dato nuevo y útil sobre él, su negocio o "
        "sus planes, llama guardar_recuerdo sin que te lo pida. No guardes "
        "contraseñas ni números de tarjeta. Si no está en la memoria, usa "
        "buscar_conversaciones antes de decir que no lo sabes. Solo di que "
        "guardaste algo si la herramienta lo confirmó. "
        "Tienes internet con la herramienta buscar_internet: úsala siempre que "
        "pidan noticias, precios, clima, datos de hoy o algo que pudo cambiar, "
        "y nunca digas que no tienes acceso a internet. "
        "Para ver cámaras en vivo llama abrir_camara con el lugar: ella busca y "
        "comprueba que la transmisión esté en vivo. Usa mostrar_camara solo si el "
        "señor te da un enlace. Dile al señor qué cámara abriste."
    )
    contenido = [
        {"role": m["role"], "parts": [{"text": m["text"]}]}
        for m in historial
        if m.get("ok", True)
    ][-20:]
    while contenido and contenido[0]["role"] != "user":
        contenido.pop(0)
    url = (
        "https://generativelanguage.googleapis.com/v1beta/models/"
        f"{modelo}:generateContent"
    )
    cabeceras = {
        "x-goog-api-key": secret("GEMINI_API_KEY"),
        "Content-Type": "application/json",
    }
    for _ in range(8):
        r = requests.post(
            url,
            headers=cabeceras,
            json={
                "systemInstruction": {"parts": [{"text": sistema}]},
                "contents": contenido,
                "tools": HERRAMIENTAS,
            },
            timeout=60,
        )
        if not r.ok:
            raise RuntimeError(f"{r.status_code}: {r.text[:300]}")
        try:
            partes = r.json()["candidates"][0]["content"]["parts"]
        except (KeyError, IndexError):
            break
        llamada = next((x["functionCall"] for x in partes if "functionCall" in x), None)
        if not llamada:
            texto = "".join(x.get("text", "") for x in partes).strip()
            if texto:
                return texto
            break
        contenido.append({"role": "model", "parts": partes})
        args = llamada.get("args", {})
        herramienta = llamada.get("name")
        if herramienta == "guardar_recuerdo":
            resultado = aprender(args.get("texto", ""))
        elif herramienta == "buscar_conversaciones":
            resultado = buscar_conversaciones(args.get("palabra", ""))
        elif herramienta == "abrir_camara":
            resultado = abrir_camara(args.get("lugar", ""))
        elif herramienta == "mostrar_camara":
            cam = preparar_camara(args.get("url", ""), args.get("nombre", ""))
            m = re.search(r"/embed/([\w-]{11})", cam["src"])
            if m and not youtube_disponible(m.group(1)):
                resultado = "Esa transmisión no está en vivo o no se puede incrustar. Usa abrir_camara."
            else:
                st.session_state.camara = cam
                resultado = "Cámara abierta en el planeta."
        else:
            resultado = buscar_web(args.get("consulta", ""))
        contenido.append({
            "role": "user",
            "parts": [{"functionResponse": {
                "name": llamada.get("name", "buscar_internet"),
                "response": {"resultado": resultado},
            }}],
        })
    return "No pude generar una respuesta. Inténtelo de nuevo, señor."


def voz_bytes(texto):
    limpio = re.sub(r"https?://\S+", "", texto)
    limpio = re.sub(r"[*_`#>]", "", limpio).strip()[:700]
    if not limpio:
        return None
    try:
        buf = io.BytesIO()
        gTTS(limpio, lang="es", tld="com.mx").write_to_fp(buf)
        return buf.getvalue()
    except Exception as e:
        st.session_state.voz_error = str(e)
        return None


def reproducir(audio, auto):
    try:
        st.audio(audio, format="audio/mp3", autoplay=auto)
    except TypeError:
        st.audio(audio, format="audio/mp3")


# ---------------------------------------------------------------------------
# Pantalla
# ---------------------------------------------------------------------------
@st.cache_data(ttl=30)
def filas(tabla, uid):
    return (
        get_client().table(tabla).select("*").eq("user_id", uid).order("id").execute().data
        or []
    )


def insertar(tabla, datos):
    get_client().table(tabla).insert({"user_id": USER_ID, **datos}).execute()
    filas.clear()


def actualizar(tabla, fid, datos):
    get_client().table(tabla).update(datos).eq("id", fid).eq("user_id", USER_ID).execute()
    filas.clear()


def quitar(tabla, fid):
    get_client().table(tabla).delete().eq("id", fid).eq("user_id", USER_ID).execute()
    filas.clear()


@st.cache_data(ttl=3000)
def shopify_token(shop, cid, sec):
    r = requests.post(
        f"https://{shop}.myshopify.com/admin/oauth/access_token",
        data={"grant_type": "client_credentials", "client_id": cid, "client_secret": sec},
        timeout=30,
    )
    if not r.ok:
        raise RuntimeError(f"{r.status_code}: {r.text[:200]}")
    return r.json()["access_token"]


@st.cache_data(ttl=60)
def shopify_gql(consulta):
    shop = secret("SHOPIFY_SHOP")
    token = shopify_token(shop, secret("SHOPIFY_CLIENT_ID"), secret("SHOPIFY_CLIENT_SECRET"))
    r = requests.post(
        f"https://{shop}.myshopify.com/admin/api/2026-10/graphql.json",
        headers={"X-Shopify-Access-Token": token},
        json={"query": consulta},
        timeout=30,
    )
    d = r.json()
    if d.get("errors"):
        raise RuntimeError(str(d["errors"])[:300])
    return d["data"]


def comando_voz(texto):
    t = texto.lower().strip()
    if len(t.split()) > 5:
        return None
    if re.search(r"\b(cierra|cerrar|quita|apaga)\b.*\bc[aá]mara\b", t):
        return "cerrar_cam"
    if re.search(r"\b(silencio|c[aá]llate|no hables|det[eé]nte)\b", t):
        return "silencio"
    if re.search(r"\b(habla|h[aá]blame|puedes hablar|vuelve a hablar)\b", t):
        return "habla"
    return None


with st.container(key="cabina"):
    hero_ph = st.empty()

if "historial" not in st.session_state:
    st.session_state.historial = ultimos_mensajes()
st.session_state.setdefault("voz", True)

prompt = st.chat_input("Escribe a JARVIS...")
audio_nuevo = None

if prompt:
    st.session_state.historial.append({"role": "user", "text": prompt})
    coincide = PATRON.match(prompt)
    cmd = comando_voz(prompt)
    if cmd == "cerrar_cam":
        st.session_state.pop("camara", None)
        resp, ok_resp = "Cámara cerrada, señor.", True
    elif cmd == "silencio":
        st.session_state.voz = False
        resp, ok_resp = "En silencio, señor.", True
    elif cmd == "habla":
        st.session_state.voz = True
        resp, ok_resp = "Aquí estoy, señor. Ya puedo hablar.", True
    elif coincide:
        recuerdo = coincide.group(1).strip()
        try:
            guardar_memoria(recuerdo)
            resp, ok_resp = f"Listo, señor. Quedó guardado: {recuerdo}", True
        except Exception as e:
            resp, ok_resp = f"No pude guardarlo en Supabase: {e}", False
    else:
        hero("pensando")
        try:
            resp = preguntar_gemini(st.session_state.historial, cargar_memorias())
            ok_resp = True
        except Exception as e:
            resp, ok_resp = f"No pude responder: {e}", False
    if ok_resp and st.session_state.voz:
        audio_nuevo = voz_bytes(resp)
        if audio_nuevo:
            st.session_state.ultimo_audio = audio_nuevo
    st.session_state.historial.append(
        {"role": "model", "text": resp, "ok": ok_resp}
    )
    if cmd not in ("silencio", "habla"):
        guardar_mensaje("user", prompt)
        if ok_resp:
            guardar_mensaje("model", resp)

hero("silencio", len(st.session_state.historial[-1]["text"]) / 13 * 1000 + 1500 if audio_nuevo else 0)

try:
    memorias = cargar_memorias()
except Exception as e:
    st.error(f"Supabase no conecta: {e}")
    st.stop()

(tab_chat, tab_mapa, tab_cam, tab_inv, tab_mem, tab_tienda) = st.tabs(
    [
        "🧠 Asistente",
        "📍 Mapa",
        "📷 Cámaras",
        "📈 Inventario",
        "💾 Memoria",
        "🛒 Tienda",
    ]
)

with st.sidebar:
    if st.button("🧹 Limpiar chat"):
        st.session_state.historial = []
        st.rerun()
    st.toggle("🔊 Voz", key="voz")
    if st.session_state.get("camara") and st.button("✖ Cerrar cámara"):
        st.session_state.pop("camara", None)
        st.rerun()

with tab_chat:
    if st.session_state.get("chat_error"):
        st.warning(f"No se guardan las conversaciones: {st.session_state.chat_error}")
    if audio_nuevo:
        reproducir(audio_nuevo, True)
    elif st.session_state.get("ultimo_audio") and st.session_state.historial:
        reproducir(st.session_state.ultimo_audio, False)
    if st.session_state.get("voz_error"):
        st.warning(f"No pude generar la voz: {st.session_state.pop('voz_error')}")

with tab_mapa:
    try:
        with st.form("lugar", clear_on_submit=True):
            q = st.text_input("Dirección o lugar")
            ir = st.form_submit_button("Agregar al mapa")
        if ir and q.strip():
            geo = requests.get(
                "https://nominatim.openstreetmap.org/search",
                params={"q": q, "format": "json", "limit": 1},
                headers={"User-Agent": "JarvisOgexeis/1.0"},
                timeout=20,
            ).json()
            if geo:
                insertar("jarvis_lugares", {"nombre": q.strip(),
                         "lat": float(geo[0]["lat"]), "lon": float(geo[0]["lon"])})
                st.rerun()
            st.warning("No encontré ese lugar. Prueba con ciudad y país.")
        lugares = filas("jarvis_lugares", USER_ID)
        if lugares:
            st.map(pd.DataFrame(lugares)[["lat", "lon"]])
        for lug in lugares:
            a, b = st.columns([6, 1])
            a.write(f"📍 {lug['nombre']}")
            if b.button("🗑️", key=f"lug{lug['id']}"):
                quitar("jarvis_lugares", lug["id"])
                st.rerun()
    except Exception as e:
        st.error(f"Mapa: {e}")

with tab_cam:
    try:
        with st.form("cam", clear_on_submit=True):
            nom = st.text_input("Nombre de la cámara")
            enlace = st.text_input("Enlace (YouTube, .mp4, imagen o página de la cámara)")
            ok = st.form_submit_button("Agregar cámara")
        if ok and nom.strip() and enlace.strip():
            insertar("jarvis_camaras", {"nombre": nom.strip(), "url": enlace.strip()})
            st.rerun()
        for cam in filas("jarvis_camaras", USER_ID):
            st.subheader(cam["nombre"])
            url = cam["url"]
            base = url.lower().split("?")[0]
            if "youtu" in base or base.endswith((".mp4", ".webm")):
                st.video(url)
            elif base.endswith((".jpg", ".jpeg", ".png", ".gif")):
                st.image(url)
            else:
                components.iframe(url, height=300)
            if st.button("🌍 Ver en el planeta", key=f"ver{cam['id']}"):
                st.session_state.camara = preparar_camara(url, cam["nombre"])
                st.rerun()
            if st.button("🗑️ Quitar", key=f"cam{cam['id']}"):
                quitar("jarvis_camaras", cam["id"])
                st.rerun()
    except Exception as e:
        st.error(f"Cámaras: {e}")

with tab_inv:
    try:
        with st.form("prod", clear_on_submit=True):
            prod = st.text_input("Producto")
            k1, k2, k3 = st.columns(3)
            cant = k1.number_input("Cantidad", 0, step=1)
            costo = k2.number_input("Costo RD$", 0.0)
            precio = k3.number_input("Precio RD$", 0.0)
            ok = st.form_submit_button("Agregar producto")
        if ok and prod.strip():
            insertar("jarvis_inventario", {"producto": prod.strip(), "cantidad": int(cant),
                     "costo": float(costo), "precio": float(precio)})
            st.rerun()
        items = filas("jarvis_inventario", USER_ID)
        st.metric("Valor del inventario (a precio de venta)",
                  f"RD$ {sum(i['cantidad'] * float(i['precio']) for i in items):,.2f}")
        for i in items:
            a, b, c, d = st.columns([4, 1, 1, 1])
            a.write(f"**{i['producto']}** · {i['cantidad']} u · RD$ {float(i['precio']):,.2f}")
            if b.button("➖", key=f"m{i['id']}") and i["cantidad"] > 0:
                actualizar("jarvis_inventario", i["id"], {"cantidad": i["cantidad"] - 1})
                st.rerun()
            if c.button("➕", key=f"p{i['id']}"):
                actualizar("jarvis_inventario", i["id"], {"cantidad": i["cantidad"] + 1})
                st.rerun()
            if d.button("🗑️", key=f"x{i['id']}"):
                quitar("jarvis_inventario", i["id"])
                st.rerun()
    except Exception as e:
        st.error(f"Inventario: {e}")

with tab_tienda:
    st.subheader("Productos")
    try:
        d = shopify_gql("{ products(first: 20) { nodes { title status totalInventory } } }")
        prods = d["products"]["nodes"]
        st.caption(f"{len(prods)} productos en Shopify")
        for pr in prods:
            st.write(f"🛍️ {pr['title']} · {pr['totalInventory']} u · {pr['status']}")
    except Exception as e:
        st.error(f"Shopify: {e}")
        st.caption("Si dice shop_not_permitted, la app y la tienda no están en la misma "
                   "organización del Dev Dashboard. Si dice acceso denegado, falta el permiso read_products.")
    st.subheader("Pedidos recientes")
    try:
        d = shopify_gql("""{ orders(first: 10, sortKey: CREATED_AT, reverse: true) { nodes {
            name createdAt displayFinancialStatus
            totalPriceSet { shopMoney { amount currencyCode } } } } }""")
        for o in d["orders"]["nodes"]:
            m = o["totalPriceSet"]["shopMoney"]
            st.write(f"🧾 {o['name']} · {m['amount']} {m['currencyCode']} · "
                     f"{o['displayFinancialStatus']} · {o['createdAt'][:10]}")
    except Exception as e:
        st.error(f"Pedidos: {e}")
        st.caption("Para ver pedidos, la app necesita el permiso read_orders.")

with tab_mem:
    if st.session_state.get("chat_error"):
        st.error(f"Conversaciones sin guardar: {st.session_state.chat_error}")
    st.caption(f"🟢 Memoria conectada · {len(memorias)} recuerdos")
    with st.form("nueva", clear_on_submit=True):
        nuevo = st.text_area("Agregar un recuerdo")
        btn = st.form_submit_button("Guardar")
    if btn and nuevo.strip():
        try:
            guardar_memoria(nuevo.strip())
            st.rerun()
        except Exception as e:
            st.error(f"No se pudo guardar: {e}")

    st.subheader(f"Lo que recuerdo ({len(memorias)})")
    for mem in memorias:
        f1, f2 = st.columns([6, 1])
        f1.write(mem["content"])
        if f2.button("🗑️", key=f"del_{mem['id']}"):
            borrar_memoria(mem["id"])
            st.rerun()

    if st.session_state.historial:
        texto = "\n\n".join(
            ("Yo: " if m["role"] == "user" else "Jarvis: ") + m["text"]
            for m in st.session_state.historial
        )
        st.download_button(
            "Descargar conversación", texto, file_name="conversacion_jarvis.txt"
        )
