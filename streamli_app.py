# JARVIS • OGEXEIS — Streamlit + Gemini + memoria permanente en Supabase
import os
import re
import time

import streamlit as st
from supabase import create_client
from google import genai
from google.genai import types

st.set_page_config(page_title="JARVIS • OGEXEIS", page_icon="🤖")

CLAVE_APP = os.environ.get("APP_PASSWORD")
if not CLAVE_APP:
    st.error("Falta la variable APP_PASSWORD en Render.")
    st.stop()
if not st.session_state.get("autorizado"):
    intento = st.text_input("Clave de acceso", type="password")
    if intento and intento == CLAVE_APP:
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


@st.cache_resource
def conectar_supabase():
    clave = os.environ.get("SUPABASE_SECRET_KEY", "").strip()
    uid = os.environ.get("SUPABASE_USER_ID", "").strip()
    if not clave or not uid:
        return None, uid, "Falta SUPABASE_SECRET_KEY o SUPABASE_USER_ID en Render."
    try:
        return create_client(SUPABASE_URL, clave), uid, None
    except Exception as e:
        return None, uid, f"Supabase falló: {e}"


db, UID, error_db = conectar_supabase()


def leer(roles, limite):
    return (db.table("memorias").select("id, rol, contenido")
            .eq("user_id", UID).in_("rol", roles)
            .order("id", desc=True).limit(limite).execute().data)


def insertar(rol, texto):
    return (db.table("memorias")
            .insert({"user_id": UID, "rol": rol, "contenido": texto})
            .execute().data[0])


def cargar_chat():
    if not db:
        return []
    try:
        filas = leer(["usuario", "jarvis"], 100)
        return [{"role": "user" if f["rol"] == "usuario" else "assistant",
                 "text": f["contenido"]} for f in reversed(filas)]
    except Exception as e:
        st.warning(f"No pude leer el chat de la nube: {e}")
        return []


def guardar_mensaje(rol, texto):
    if not db:
        return
    try:
        insertar("usuario" if rol == "user" else "jarvis", texto)
    except Exception as e:
        st.toast(f"No se guardó en la nube: {e}")


def cargar_memorias():
    if not db:
        return []
    try:
        return [{"id": str(f["id"]), "text": f["contenido"]} for f in leer(["nota"], 100)]
    except Exception as e:
        st.warning(f"No pude leer la memoria de la nube: {e}")
        return []


def guardar_memoria(texto):
    nueva = {"id": f"local-{time.time()}", "text": texto}
    guardada = False
    if db:
        try:
            nueva["id"] = str(insertar("nota", texto)["id"])
            guardada = True
        except Exception as e:
            st.toast(f"No se guardó en la nube: {e}")
    st.session_state.memorias.insert(0, nueva)
    return guardada


def borrar_memoria(memoria_id):
    st.session_state.memorias = [m for m in st.session_state.memorias if m["id"] != memoria_id]
    if db and not memoria_id.startswith("local-"):
        try:
            db.table("memorias").delete().eq("user_id", UID).eq("id", int(memoria_id)).execute()
        except Exception as e:
            st.toast(f"No se borró en la nube: {e}")


def borrar_chat():
    st.session_state.mensajes = []
    if db:
        try:
            (db.table("memorias").delete().eq("user_id", UID)
             .in_("rol", ["usuario", "jarvis"]).execute())
        except Exception as e:
            st.toast(f"No se borró en la nube: {e}")


API_KEY = os.environ.get("GEMINI_API_KEY") or os.environ.get("GOOGLE_API_KEY")
MODELOS = [m for m in (os.environ.get("GEMINI_MODEL"), "gemini-3.8-flash", "gemini-3.7-flash",
                       "gemini-3.6-flash", "gemini-3.5-flash") if m]
cliente = genai.Client(api_key=API_KEY) if API_KEY else None


def preguntar_gemini(mensajes, memorias):
    sistema = PERSONALIDAD
    if db:
        sistema += ("\n\nTienes memoria permanente en la nube (Supabase). Recibes abajo los recuerdos "
                    "guardados y el historial reciente. Si el usuario dice \"recuerda que...\", "
                    "\"guarda...\" o \"anota...\", la app lo guarda.")
    else:
        sistema += ("\n\nLa memoria en la nube está desconectada. Si el usuario pide "
                    "guardar algo, avísale.")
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


if "mensajes" not in st.session_state:
    st.session_state.mensajes = cargar_chat()
    st.session_state.memorias = cargar_memorias()

st.title("JARVIS")
if error_db:
    st.warning(error_db)
else:
    st.caption("🟢 Supabase configurado")
if not cliente:
    st.error("Falta la clave de Gemini (GEMINI_API_KEY) en Render.")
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