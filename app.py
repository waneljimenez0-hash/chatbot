# JARVIS • OGEXEIS — Streamlit + Gemini + memoria permanente en Firebase
import json
import os
import re
import time

import streamlit as st
import firebase_admin
from firebase_admin import credentials, firestore
from google import genai
from google.genai import types

st.set_page_config(page_title="JARVIS • OGEXEIS", page_icon="🤖")

# ---------------------------------------------------------------
# Clave de acceso (opcional): crea la variable APP_PASSWORD en Render
# ---------------------------------------------------------------
CLAVE_APP = os.environ.get("APP_PASSWORD")
if CLAVE_APP and not st.session_state.get("autorizado"):
    intento = st.text_input("Clave de acceso", type="password")
    if intento and intento == CLAVE_APP:
        st.session_state.autorizado = True
        st.rerun()
    elif intento:
        st.error("Clave incorrecta.")
    st.stop()

# ---------------------------------------------------------------
# Personalidad de Jarvis (puedes editar este texto)
# ---------------------------------------------------------------
PERSONALIDAD = """Eres JARVIS, el asistente personal de OGEXEIS, una tienda en República Dominicana.
Hablas en español dominicano, corto y directo (máximo 2 líneas). Al usuario le dices "jefe".
Solo haces lo que él ordena: no inventas ventas ni gastos, no das sugerencias que no pidió y no opinas.
Un número solo no significa nada hasta que él diga para qué es.
La moneda es el peso dominicano (RD$)."""

UID = "ogexeis"  # un solo dueño: todo se guarda bajo este nombre

# ---------------------------------------------------------------
# Firebase (Firestore) con clave de servicio en la variable FIREBASE_KEY
# ---------------------------------------------------------------
@st.cache_resource
def conectar_firestore():
    crudo = os.environ.get("FIREBASE_KEY", "").strip().strip("'\"")
    if not crudo:
        return None, "Falta la variable FIREBASE_KEY en Render."
    try:
        try:
            firebase_admin.get_app()
        except ValueError:
            clave = json.loads(crudo, strict=False)
            firebase_admin.initialize_app(credentials.Certificate(clave))
        return firestore.client(), None
    except Exception as e:
        return None, f"Firebase falló: {e}"


db, error_db = conectar_firestore()


def col(nombre):
    return db.collection("users").document(UID).collection(nombre)


def cargar_chat():
    if not db:
        return []
    try:
        docs = list(col("chat").order_by("at", direction="DESCENDING").limit(100).stream())
        salida = []
        for d in reversed(docs):
            datos = d.to_dict() or {}
            salida.append({"role": datos.get("role", "assistant"), "text": datos.get("text", "")})
        return salida
    except Exception as e:
        st.warning(f"No pude leer el chat de la nube: {e}")
        return []


def guardar_mensaje(rol, texto):
    if not db:
        return
    try:
        col("chat").add({"role": rol, "text": texto, "at": time.time()})
    except Exception as e:
        st.toast(f"No se guardó en la nube: {e}")


def cargar_memorias():
    if not db:
        return []
    try:
        docs = col("memories").order_by("createdAt", direction="DESCENDING").limit(100).stream()
        return [{"id": d.id, "text": (d.to_dict() or {}).get("text", "")} for d in docs]
    except Exception as e:
        st.warning(f"No pude leer la memoria de la nube: {e}")
        return []


def guardar_memoria(texto):
    """Devuelve True si quedó guardada en la nube."""
    nueva = {"id": f"local-{time.time()}", "text": texto}
    guardada = False
    if db:
        try:
            _, ref = col("memories").add({"text": texto, "createdAt": time.time()})
            nueva["id"] = ref.id
            guardada = True
        except Exception as e:
            st.toast(f"No se guardó en la nube: {e}")
    st.session_state.memorias.insert(0, nueva)
    return guardada


def borrar_memoria(memoria_id):
    st.session_state.memorias = [m for m in st.session_state.memorias if m["id"] != memoria_id]
    if db and not memoria_id.startswith("local-"):
        try:
            col("memories").document(memoria_id).delete()
        except Exception as e:
            st.toast(f"No se borró en la nube: {e}")


def borrar_chat():
    st.session_state.mensajes = []
    if db:
        try:
            for d in col("chat").stream():
                d.reference.delete()
        except Exception as e:
            st.toast(f"No se borró en la nube: {e}")


# ---------------------------------------------------------------
# Gemini
# ---------------------------------------------------------------
API_KEY = os.environ.get("GEMINI_API_KEY") or os.environ.get("GOOGLE_API_KEY")
# Prueba en orden; si un modelo no existe (404) pasa al siguiente.
# Para forzar uno, crea la variable GEMINI_MODEL en Render.
MODELOS = [m for m in (os.environ.get("GEMINI_MODEL"), "gemini-3.7-flash",
                       "gemini-3.6-flash", "gemini-3.5-flash") if m]
cliente = genai.Client(api_key=API_KEY) if API_KEY else None


def preguntar_gemini(mensajes, memorias):
    sistema = PERSONALIDAD
    if db:
        sistema += ("\n\nTienes memoria permanente en la nube (Firebase). Recibes abajo los recuerdos "
                    "guardados y el historial reciente. Si el usuario dice \"recuerda que...\", "
                    "\"guarda...\" o \"anota...\", la app lo guarda. Nunca digas que no puedes "
                    "guardar información ni conversaciones.")
    else:
        sistema += ("\n\nLa memoria en la nube está desconectada ahora mismo. Si el usuario pide "
                    "guardar algo, avísale que la nube no está conectada.")
    if memorias:
        sistema += "\n\nRECUERDOS GUARDADOS:\n" + "\n".join(f"- {m['text']}" for m in memorias)

    contenido = []
    for m in mensajes[-30:]:
        rol = "user" if m["role"] == "user" else "model"
        contenido.append(types.Content(role=rol, parts=[types.Part.from_text(text=m["text"])]))
    while contenido and contenido[0].role != "user":
        contenido.pop(0)

    ultimo_error = None
    for modelo in MODELOS:
        try:
            r = cliente.models.generate_content(
                model=modelo,
                contents=contenido,
                config=types.GenerateContentConfig(system_instruction=sistema),
            )
            return (r.text or "").strip() or "No pude responder eso, jefe."
        except Exception as e:
            ultimo_error = e
            if "404" not in str(e) and "NOT_FOUND" not in str(e):
                break
    raise ultimo_error


# ---------------------------------------------------------------
# Pantalla
# ---------------------------------------------------------------
if "mensajes" not in st.session_state:
    st.session_state.mensajes = cargar_chat()
    st.session_state.memorias = cargar_memorias()

st.title("JARVIS")
if error_db:
    st.warning(error_db)
else:
    st.caption("🟢 Memoria en la nube conectada")
if not cliente:
    st.error("Falta la clave de Gemini (variable GEMINI_API_KEY o GOOGLE_API_KEY en Render).")
    st.stop()

with st.sidebar:
    st.header("🧠 Memoria")
    if not st.session_state.memorias:
        st.caption("No hay recuerdos guardados.")
    for m in st.session_state.memorias:
        c1, c2 = st.columns([5, 1])
        c1.write(m["text"])
        if c2.button("🗑", key="del_" + m["id"]):
            borrar_memoria(m["id"])
            st.rerun()
    st.divider()
    if st.button("Borrar historial del chat"):
        borrar_chat()
        st.rerun()

if not st.session_state.mensajes:
    st.chat_message("assistant").markdown("A sus órdenes, jefe.")
for m in st.session_state.mensajes:
    with st.chat_message(m["role"]):
        st.markdown(m["text"])

entrada = st.chat_input("Escríbele a Jarvis...")
if entrada:
    st.session_state.mensajes.append({"role": "user", "text": entrada})
    guardar_mensaje("user", entrada)
    with st.chat_message("user"):
        st.markdown(entrada)

    memoria_cambio = False
    comando = re.match(r"^\s*(recuerda|guarda|anota)\s+(que\s+)?(.+)", entrada, re.I | re.S)
    guardar_respuesta = True

    if comando:
        en_nube = guardar_memoria(comando.group(3).strip())
        respuesta = ("Anotado en la nube, jefe." if en_nube
                     else "Anotado solo en esta sesión, jefe. La nube no respondió.")
        memoria_cambio = True
    else:
        try:
            with st.spinner("JARVIS está pensando…"):
                respuesta = preguntar_gemini(st.session_state.mensajes, st.session_state.memorias)
        except Exception as e:
            respuesta = f"No pude conectar con la IA: {e}"
            guardar_respuesta = False

    with st.chat_message("assistant"):
        st.markdown(respuesta)
    if guardar_respuesta:
        st.session_state.mensajes.append({"role": "assistant", "text": respuesta})
        guardar_mensaje("assistant", respuesta)
    if memoria_cambio:
        st.rerun()
