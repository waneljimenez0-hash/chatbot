"""Chatbot con Gemini en Streamlit.

Dependencias: pip install streamlit google-genai supabase
Inicio: streamlit run streamlit_app.py

Streamlit Secrets (o variables de entorno):
GEMINI_API_KEY = "tu_clave"
SUPABASE_URL = "https://tu-proyecto.supabase.co"  # opcional
SUPABASE_KEY = "tu_clave_publicable"       # opcional

Por privacidad, el historial es solo de la sesion actual. Las credenciales
Supabase son opcionales; no se accede a tablas sin autenticacion y RLS.
"""

import logging
import os

import streamlit as st

st.set_page_config(page_title="Mi Asistente IA", page_icon="💜", layout="centered", initial_sidebar_state="collapsed")
logging.basicConfig(level=logging.WARNING)
logger = logging.getLogger(__name__)

try:
    from google import genai
    from google.genai import types
    GEMINI_INSTALADO = True
except ImportError:
    GEMINI_INSTALADO = False

try:
    from supabase import create_client
    SUPABASE_INSTALADO = True
except ImportError:
    SUPABASE_INSTALADO = False


def secreto(nombre):
    valor = os.getenv(nombre)
    if valor:
        return valor
    try:
        return str(st.secrets.get(nombre, "") or "")
    except (FileNotFoundError, KeyError, AttributeError):
        return ""


st.markdown("""
<style>
.block-container { max-width: 790px; padding-top: 1rem; padding-bottom: 5rem; }
.chat-header {border-radius:22px; padding:1.25rem 1.35rem;
 background:linear-gradient(125deg,#6d28d9,#8b5cf6 55%,#a78bfa);
 color:white; box-shadow:0 8px 25px rgba(109,40,217,.18); margin-bottom:1.1rem;}
.chat-header h1 {font-size:1.85rem; margin:0; color:white !important;}
.chat-header p {font-size:.93rem; margin:.4rem 0 0; color:#f5f3ff;}
[data-testid="stChatMessage"] {border-radius:15px; padding:.3rem .55rem;}
@media(max-width:480px) {
 .block-container {padding-left:.75rem; padding-right:.75rem; padding-top:.65rem;}
 .chat-header {padding:1rem; border-radius:18px;}
 .chat-header h1 {font-size:1.55rem;}
}
</style>
""", unsafe_allow_html=True)

st.markdown('''<div class="chat-header"><h1>💜 Mi Asistente IA</h1>
<p>Pregúntame lo que quieras. Estoy aquí para ayudarte.</p></div>''', unsafe_allow_html=True)

if "mensajes" not in st.session_state:
    st.session_state.mensajes = []
if "api_key_temporal" not in st.session_state:
    st.session_state.api_key_temporal = ""

with st.sidebar:
    st.title("⚙️ Configuración")
    st.caption("La clave introducida aquí permanece en esta sesión.")
    if not secreto("GEMINI_API_KEY") and not secreto("GOOGLE_API_KEY"):
        st.text_input("Clave de Gemini", type="password", key="api_key_temporal",
                      placeholder="Pega tu API key aquí")
    modelo = st.text_input("Modelo Gemini", value="gemini-2.5-flash")
    st.divider()
    if st.button("🗑️ Nueva conversación", use_container_width=True):
        st.session_state.mensajes = []
        st.rerun()
    st.caption("El historial solo dura esta sesión de Streamlit.")

    # Se verifica la configuracion opcional, sin guardar chats en tablas publicas.
    sb_url = secreto("SUPABASE_URL")
    sb_key = secreto("SUPABASE_KEY")
    if sb_url and sb_key and SUPABASE_INSTALADO:
        try:
            create_client(sb_url, sb_key)
            st.caption("🟢 Cliente Supabase configurado (historial en sesión)")
        except Exception:
            logger.exception("No se pudo configurar Supabase")
            st.caption("🟡 No se pudo configurar Supabase")

clave = (secreto("GEMINI_API_KEY") or secreto("GOOGLE_API_KEY")
         or st.session_state.api_key_temporal)

if not GEMINI_INSTALADO:
    st.warning("Falta google-genai. Agrégalo a requirements.txt.")
if GEMINI_INSTALADO and not clave:
    st.info("🔑 Configura GEMINI_API_KEY en Secrets o introduce tu clave en ⚙️ Configuración.")

if not st.session_state.mensajes:
    st.markdown("### 👋 ¡Hola! ¿En qué puedo ayudarte hoy?")
    st.caption("Escribe un mensaje abajo para iniciar la conversación.")

for item in st.session_state.mensajes:
    with st.chat_message(item["role"]):
        st.markdown(item["content"])

mensaje = st.chat_input("Escribe aquí tu mensaje...", max_chars=8000,
                        disabled=(not GEMINI_INSTALADO or not bool(clave)))

if mensaje:
    st.session_state.mensajes.append({"role": "user", "content": mensaje})
    with st.chat_message("user"):
        st.markdown(mensaje)

    with st.chat_message("assistant"):
        with st.spinner("Pensando..."):
            try:
                contexto = st.session_state.mensajes[-20:]
                contenidos = [
                    types.Content(
                        role="user" if m["role"] == "user" else "model",
                        parts=[types.Part.from_text(text=m["content"])],
                    )
                    for m in contexto
                ]
                with genai.Client(api_key=clave) as cliente:
                    respuesta = cliente.models.generate_content(
                        model=modelo.strip() or "gemini-2.5-flash",
                        contents=contenidos,
                        config=types.GenerateContentConfig(
                            system_instruction="Eres un asistente amable y útil. Responde en el idioma del usuario."
                        ),
                    )
                texto = (respuesta.text or "").strip()
                if not texto:
                    raise ValueError("Respuesta vacía del modelo")
            except Exception:
                logger.exception("Fallo al solicitar respuesta de Gemini")
                texto = None
                st.error("⚠️ No pude responder. Revisa tu clave, el modelo y la conexión e inténtalo otra vez.")
            if texto:
                st.markdown(texto)
                st.session_state.mensajes.append({"role": "assistant", "content": texto})
