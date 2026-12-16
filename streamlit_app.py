# JARVIS • OGEXEIS — Streamlit + Gemini + memoria en Supabase
import os
import re
import time

import streamlit as st
from supabase import create_client
from google import genai
from google.genai import types

st.set_page_config(page_title="JARVIS • OGEXEIS", page_icon="🤖")

CLAVE_APP = os.environ.get("APP_PASSWORD", "").strip()
if not CLAVE_APP:
    st.error("Falta APP_PASSWORD en Secrets.")
    st.stop()
if not st.session_state.get("autorizado"):
    intento = st.text_input("Clave de acceso", type="password").strip()
    if intento == CLAVE_APP:
        st.session_state.autorizado = True
        st.rerun()
    elif intento:
        st.error("Clave incorrecta.")
    st.stop()

PERSONALIDAD = """Eres JARVIS, el asistente personal de OGEXEIS, una tienda en República Dominicana.
Hablas en español dominicano, corto y directo (máximo 2 líneas). Al usuario le dices "jefe".
Solo haces lo que él ordena: no inventas ventas ni gastos, no das sugerencias que no pidió y no opinas.
Un número solo no significa nada hasta que él diga para qué es.
La moneda es el peso dominicano (RD$)."""

SUPABASE_URL = "https://uxarjcibojkgskaixwde.supabase.co"
UID = os.environ.get("SUPABASE_USER_ID", "").strip()


@st.cache_resource
def conectar_supabase():
    clave = os.environ.get("SUPABASE_SECRET_KEY", "").strip()
    return create_client(SUPABASE_URL, clave)


def leer(roles, limite):
    return (db.table("memorias").select("id, rol, contenido")
            .eq("user_id", UID).in_("rol", roles)
            .order("id", desc=True).limit(limite).execute().data)


def insertar(rol, texto):
    return (db.table("memorias")
            .insert({"user_id": UID, "rol": rol, "contenido": texto})
            .execute().data[0])


db, error_db = None, None
try:
    db = conectar_supabase()
    leer(["nota"], 1)  # prueba real de conexión
except Exception as e:
    db, error_db = None, str(e)


def cargar():
    if not db:
        return [], []
    chat = [{"role": "user" if f["rol"] == "usuario" else "assistant",
             "text": f["contenido"]}
            for f in reversed(leer(["usuario", "jarvis"], 100))]
    notas = [{"id": f["id"], "text": f["contenido"]} for f in leer(["nota"], 100)]
    return chat, notas


def guardar(rol, texto):
    if not db:
        return False
    try:
        insertar(rol, texto)
        return True
    except Exception as e:
        st.toast(f"No se guardó: {e}")
        return False


API_KEY = os.environ.get("GEMINI_API_KEY", "").strip()
MODELOS = [m for m in (os.environ.get("GEMINI_MODEL"), "gemini-3.8-flash",
                       "gemini-3.7-flash", "gemini-3.6-flash",
                       "gemini-3.5-flash", "gemini-3.5-flash-lite") if m]
cliente = genai.Client(api_key=API_KEY) if API_KEY else None


def preguntar_gemini(mensajes, memorias):
    sistema = PERSONALIDAD
    if db:
        sistema += ("\n\nTienes memoria permanente en Supabase: esta app guarda el chat y las notas. "
                    "No puedes leer otras tablas, como pedidos o productos.")
    else:
        sistema += "\n\nLa memoria en la nube está desconectada."
    if memorias:
        sistema += "\n\nNOTAS GUARDADAS:\n" + "\n".join(f"- {m['text']}" for m in memorias)

    contenido = [types.Content(role="user" if m["role"] == "user" else "model",
                               parts=[types.Part.from_text(text=m["text"])])
                 for m in mensajes[-30:]]
    while contenido and contenido[0].role != "user":
        contenido.pop(0)

    for vuelta in range(2):
        for modelo in MODELOS:
            try:
                r = cliente.models.generate_content(
                    model=modelo, contents=contenido,
                    config=types.GenerateContentConfig(system_instruction=sistema))
                return (r.text or "").strip() or "No pude responder eso, jefe."
            except Exception as e:
                if not any(x in str(e) for x in ("404", "NOT_FOUND", "503", "UNAVAILABLE", "429")):
                    raise
        time.sleep(3)
    raise RuntimeError("Gemini está saturado o sin cuota. Pruebe en unos minutos.")


if "mensajes" not in st.session_state:
    st.session_state.mensajes, st.session_state.memorias = cargar()

st.title("JARVIS")
if db:
    st.caption("🟢 Memoria en la nube conectada")
else:
    st.warning(f"Supabase no conectó: {error_db}")
if not cliente:
    st.error("Falta GEMINI_API_KEY en Secrets.")
    st.stop()

with st.sidebar:
    st.header("🧠 Memoria")
    if not st.session_state.memorias:
        st.caption("No hay notas guardadas.")
    for m in st.session_state.memorias:
        c1, c2 = st.columns([5, 1])
        c1.write(m["text"])
        if db and c2.button("🗑", key=f"del_{m['id']}"):
            db.table("memorias").delete().eq("user_id", UID).eq("id", m["id"]).execute()
            st.session_state.memorias.remove(m)
            st.rerun()
    st.divider()
    seguro = st.checkbox("Confirmo borrar el chat")
    if st.button("Borrar historial", disabled=not seguro):
        if db:
            (db.table("memorias").delete().eq("user_id", UID)
             .in_("rol", ["usuario", "jarvis"]).execute())
        st.session_state.mensajes = []
        st.rerun()

if not st.session_state.mensajes:
    st.chat_message("assistant").markdown("A sus órdenes, jefe.")
for m in st.session_state.mensajes:
    st.chat_message(m["role"]).markdown(m["text"])

entrada = st.chat_input("Escríbele a Jarvis...")
if entrada:
    st.session_state.mensajes.append({"role": "user", "text": entrada})
    st.chat_message("user").markdown(entrada)
    guardar("usuario", entrada)

    comando = re.match(r"^\s*(recuerda|guarda|anota)\b\s*(que\s+)?(.+)", entrada, re.I | re.S)
    if comando:
        nota = comando.group(3).strip()
        if guardar("nota", nota):
            st.session_state.memorias = cargar()[1]
            respuesta = "Anotado en la nube, jefe."
        else:
            respuesta = "No pude anotarlo, jefe. La nube no respondió."
    else:
        try:
            with st.spinner("JARVIS está pensando…"):
                respuesta = preguntar_gemini(st.session_state.mensajes, st.session_state.memorias)
        except Exception as e:
            st.error(f"No pude conectar con la IA: {str(e)[:200]}")
            st.stop()

    st.session_state.mensajes.append({"role": "assistant", "text": respuesta})
    guardar("jarvis", respuesta)
    st.rerun()