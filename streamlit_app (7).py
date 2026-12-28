import base64
import hmac
import io
import os
import re

import requests
import streamlit as st
import streamlit.components.v1 as components
from gtts import gTTS
from supabase import create_client

st.set_page_config(page_title="Jarvis", page_icon="🤖", layout="centered")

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

.hero{position:relative;height:100%;border-radius:18px;overflow:hidden;
  border:1px solid rgba(43,181,255,.55);
  box-shadow:inset 0 0 26px rgba(43,181,255,.35),0 0 18px rgba(43,181,255,.35);
  background:radial-gradient(ellipse at 50% 62%,#0b2f7a 0%,#06103a 52%,#02040f 100%)}
.star{position:absolute;width:2px;height:2px;border-radius:50%;background:#fff;
  animation:brillo 3s ease-in-out infinite}
@keyframes brillo{0%,100%{opacity:.25}50%{opacity:1}}

.top{position:absolute;top:10px;left:12px;right:12px;display:flex;
  align-items:center;gap:10px;z-index:8}
.logo{width:40px;height:40px;border-radius:10px;border:2px solid var(--cian);
  display:grid;place-items:center;font-size:24px;font-weight:800;color:var(--cian);
  box-shadow:0 0 12px var(--cian),inset 0 0 8px rgba(24,230,255,.4);background:#021030}
.tit b{display:block;font-size:26px;font-style:italic;font-weight:800;
  letter-spacing:1px;line-height:1}
.tit span{font-size:11px;font-weight:700;letter-spacing:1px;color:var(--cian)}
.pill{margin-left:auto;display:flex;align-items:center;gap:6px;padding:6px 12px;
  border-radius:999px;border:1px solid rgba(43,181,255,.7);background:rgba(2,16,48,.8);
  font-size:11px;font-weight:700;color:#7dffb0}
.pill i{width:9px;height:9px;border-radius:50%;background:#2dff7a;box-shadow:0 0 8px #2dff7a}

.globe{position:absolute;left:50%;top:74px;width:176px;height:176px;margin-left:-88px;
  border-radius:50%;z-index:3;background-color:#0b3d91;
  background-image:url("__TEX__");background-size:auto 100%;background-repeat:repeat-x;
  animation:giro 70s linear infinite;
  box-shadow:inset -30px -12px 42px rgba(0,0,25,.88),inset 8px 0 22px rgba(120,200,255,.4),
    0 0 34px rgba(43,181,255,.7)}
@keyframes giro{from{background-position:0 0}to{background-position:-352px 0}}
.ring{position:absolute;border:2px solid rgba(43,181,255,.85);border-radius:50%;
  box-shadow:0 0 10px rgba(43,181,255,.8);z-index:2;pointer-events:none}
.sat{position:absolute;width:28px;height:28px;font-size:24px;line-height:28px;
  text-align:center;filter:drop-shadow(0 0 6px rgba(43,181,255,.9))}

.panel{position:absolute;right:8px;bottom:8px;width:150px;padding:8px 10px;z-index:7;
  border-radius:12px;border:1px solid rgba(43,181,255,.7);
  background:rgba(2,10,40,.78);backdrop-filter:blur(4px)}
.lugar{font-size:10px;color:#9fd8ff;white-space:nowrap}
.hora{display:flex;align-items:baseline;gap:4px;margin-top:2px}
.hora b{font-size:20px;font-weight:700;font-variant-numeric:tabular-nums;letter-spacing:.5px}
.hora span{font-size:10px;font-weight:600;color:#9fd8ff}
.fecha{font-size:10px;color:#9fd8ff;margin-top:1px;text-transform:capitalize}
.wave{display:flex;align-items:center;gap:2px;height:30px;margin-top:6px}
.wave i{flex:1;height:100%;border-radius:2px;background:var(--c);
  box-shadow:0 0 6px var(--c);transform-origin:center;transform:scaleY(.14);
  animation:onda calc(var(--d) * var(--v)) ease-in-out infinite;animation-delay:var(--dl)}
@keyframes onda{0%,100%{transform:scaleY(.14)}50%{transform:scaleY(1)}}
body.silencio .wave i{animation-name:suave;opacity:.75}
@keyframes suave{0%,100%{transform:scaleY(.12)}50%{transform:scaleY(.3)}}
.estado{margin-top:4px;font-size:10px;font-weight:700;letter-spacing:1px;
  color:var(--c);text-shadow:0 0 6px var(--c)}

.play{display:none;position:absolute;left:12px;bottom:12px;z-index:9;padding:7px 12px;
  border-radius:999px;border:1px solid var(--cian);background:rgba(2,16,48,.9);
  color:var(--cian);font-size:12px;font-weight:700;cursor:pointer}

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
  <button class="play" id="play">▶ Escuchar respuesta</button>
  <div class="panel">
    <div class="lugar">__LUGAR__</div>
    <div class="hora"><b id="hora">--:--:--</b><span id="ampm"></span></div>
    <div class="fecha" id="fecha"></div>
    <div class="wave" id="wave"></div>
    <div class="estado" id="estado">EN SILENCIO</div>
  </div>
</div>
<script>
const ESTADO0 = "__ESTADO__";
const AUDIO = "__AUDIO__";
const TZ = "__TZ__";
const etiquetas = {silencio:"EN SILENCIO", pensando:"PENSANDO...", hablando:"HABLANDO"};
const hero = document.getElementById("hero");
const lab = document.getElementById("estado");

function setEstado(e){ document.body.className = e; lab.textContent = etiquetas[e]; }
setEstado(ESTADO0);

// Estrellas
for (let i = 0; i < 55; i++) {
  const s = document.createElement("div");
  s.className = "star";
  s.style.left = (Math.random() * 100) + "%";
  s.style.top = (Math.random() * 100) + "%";
  s.style.opacity = (0.3 + Math.random() * 0.7).toFixed(2);
  s.style.animationDelay = (-Math.random() * 3).toFixed(2) + "s";
  hero.insertBefore(s, hero.firstChild);
}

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
  const w = hero.clientWidth, cx = w / 2, cy = 162;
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

// Voz: la onda pasa a "hablando" mientras suena el audio
if (AUDIO) {
  const audio = new Audio("data:audio/mpeg;base64," + AUDIO);
  const btn = document.getElementById("play");
  audio.addEventListener("playing", () => setEstado("hablando"));
  ["ended", "pause", "error"].forEach(ev =>
    audio.addEventListener(ev, () => setEstado("silencio")));
  audio.play().catch(() => { btn.style.display = "block"; });
  btn.onclick = () => { btn.style.display = "none"; audio.play(); };
}
</script>
</body></html>
"""


def hero(estado="silencio", audio=""):
    html = (
        HERO_HTML.replace("__ESTADO__", estado)
        .replace("__AUDIO__", audio)
        .replace("__TEX__", TEXTURA)
        .replace("__TZ__", ZONA_HORARIA)
        .replace("__LUGAR__", LUGAR)
    )
    with hero_ph:
        components.html(html, height=300)


# ---------------------------------------------------------------------------
# Estilo general de la página
# ---------------------------------------------------------------------------
st.markdown(
    """
<style>
.stApp{background:radial-gradient(ellipse at 70% 25%,#2a1f7a 0%,#0a0f33 45%,#03051a 100%);}
header[data-testid="stHeader"]{background:transparent}
#MainMenu,footer{visibility:hidden}
.block-container{padding-top:1rem;padding-bottom:7rem;max-width:760px}
div[data-baseweb="tab-list"]{background:rgba(5,15,55,.88);border:2px solid #1e90ff;
  border-radius:18px;padding:6px;gap:4px;box-shadow:0 0 14px rgba(30,144,255,.55)}
button[data-baseweb="tab"]{color:#cfe9ff;font-weight:600;border-radius:12px}
button[data-baseweb="tab"][aria-selected="true"]{color:#ffd24a;background:rgba(80,60,0,.55);
  border:2px solid #ffd24a}
div[data-baseweb="tab-highlight"],div[data-baseweb="tab-border"]{display:none}
.stButton>button,.stDownloadButton>button{border:2px solid #1e90ff;border-radius:24px;
  background:rgba(5,15,55,.85);color:#e8f6ff;box-shadow:0 0 10px rgba(30,144,255,.5)}
[data-testid="stChatMessage"]{background:rgba(8,20,70,.6);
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
        .order("created_at")
        .limit(200)
        .execute()
    )
    return res.data or []


def guardar_memoria(texto):
    get_client().table(TABLA).insert(
        {"user_id": USER_ID, "content": texto}
    ).execute()


def borrar_memoria(mem_id):
    get_client().table(TABLA).delete().eq("id", mem_id).eq(
        "user_id", USER_ID
    ).execute()


# ---------------------------------------------------------------------------
# Gemini y voz
# ---------------------------------------------------------------------------
def preguntar_gemini(historial, memorias):
    modelo = secret("GEMINI_MODEL", "gemini-2.5-flash")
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
        "Si no está, di que no lo tienes guardado. Nunca digas que "
        "guardaste algo nuevo: eso lo hace el sistema, no tú."
    )
    contenido = [
        {"role": m["role"], "parts": [{"text": m["text"]}]}
        for m in historial
        if m.get("ok", True)
    ][-20:]
    while contenido and contenido[0]["role"] != "user":
        contenido.pop(0)
    r = requests.post(
        "https://generativelanguage.googleapis.com/v1beta/models/"
        f"{modelo}:generateContent",
        headers={
            "x-goog-api-key": secret("GEMINI_API_KEY"),
            "Content-Type": "application/json",
        },
        json={
            "systemInstruction": {"parts": [{"text": sistema}]},
            "contents": contenido,
        },
        timeout=60,
    )
    if not r.ok:
        raise RuntimeError(f"{r.status_code}: {r.text[:300]}")
    data = r.json()
    try:
        return data["candidates"][0]["content"]["parts"][0]["text"]
    except (KeyError, IndexError):
        return "No pude generar una respuesta. Inténtelo de nuevo, señor."


def voz_base64(texto):
    limpio = re.sub(r"https?://\S+", "", texto)
    limpio = re.sub(r"[*_`#>]", "", limpio).strip()[:700]
    if not limpio:
        return ""
    try:
        buf = io.BytesIO()
        gTTS(limpio, lang="es", tld="com.mx").write_to_fp(buf)
        return base64.b64encode(buf.getvalue()).decode()
    except Exception:
        return ""


# ---------------------------------------------------------------------------
# Pantalla
# ---------------------------------------------------------------------------
hero_ph = st.empty()

if "historial" not in st.session_state:
    st.session_state.historial = []
st.session_state.setdefault("voz", True)

prompt = st.chat_input("Escribe a JARVIS...")
audio_nuevo = ""

if prompt:
    st.session_state.historial.append({"role": "user", "text": prompt})
    coincide = PATRON.match(prompt)
    if coincide:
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
        audio_nuevo = voz_base64(resp)
    st.session_state.historial.append(
        {"role": "model", "text": resp, "ok": ok_resp}
    )

hero("silencio", audio_nuevo)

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

with tab_chat:
    c1, c2 = st.columns([1, 1])
    if c1.button("🧹 Limpiar"):
        st.session_state.historial = []
        st.rerun()
    c2.toggle("🔊 Voz", key="voz")
    if not st.session_state.historial:
        st.caption("Esperando sus órdenes...")
    for msg in st.session_state.historial:
        rol = "user" if msg["role"] == "user" else "assistant"
        with st.chat_message(rol, avatar="🙂" if rol == "user" else "🤖"):
            st.write(msg["text"])

with tab_mapa:
    st.info("Aquí va tu código del mapa. Esta sección no está conectada en este archivo.")

with tab_cam:
    st.info("Aquí va tu código de las cámaras. Esta sección no está conectada en este archivo.")

with tab_inv:
    st.info("Aquí va tu código del inventario. Esta sección no está conectada en este archivo.")

with tab_tienda:
    st.info("Aquí va tu código de la tienda. Esta sección no está conectada en este archivo.")

with tab_mem:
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
