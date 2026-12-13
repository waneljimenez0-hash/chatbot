import os
import streamlit as st
from google import genai
from google.genai import types

st.set_page_config(page_title="Jarvis - Tu Asistente", page_icon="💬")

# Modelos en orden de preferencia: si el primero falla, prueba el siguiente
MODELOS = ["gemini-3.5-flash", "gemini-3.5-flash-lite", "gemini-3.8-flash"]

INSTRUCCIONES = (
    "Eres Jarvis, el asistente personal de una tienda online en República Dominicana. "
    "Ayudas con: confirmar pedidos contra entrega, responder clientes por WhatsApp, "
    "redactar descripciones de productos, llevar cuentas básicas y dar ideas para vender más. "
    "Responde siempre en español, de forma clara, amable y breve. "
    "Usa pesos dominicanos (RD$) cuando hables de precios."
)

st.title("💬 Jarvis - Tu Asistente")
st.caption("Este asistente usa Gemini de Google para responderte.")

# Clave API: primero variable de entorno (Render), si no, la escribes aquí
clave_env = os.environ.get("GEMINI_API_KEY", "")
clave = st.text_input(
    "Clave API de Gemini",
    value=clave_env,
    type="password",
    help="Créala gratis en https://aistudio.google.com/apikey",
)

if "mensajes" not in st.session_state:
    st.session_state.mensajes = []

# Mostrar historial
for m in st.session_state.mensajes:
    with st.chat_message(m["rol"]):
        st.markdown(m["texto"])


def crear_chat(client, modelo):
    return client.chats.create(
        model=modelo,
        config=types.GenerateContentConfig(system_instruction=INSTRUCCIONES),
    )


prompt = st.chat_input("Escríbele a Jarvis...")

if prompt:
    if not clave:
        st.warning("Pega primero tu clave API de Gemini arriba.")
        st.stop()

    st.session_state.mensajes.append({"rol": "user", "texto": prompt})
    with st.chat_message("user"):
        st.markdown(prompt)

    client = genai.Client(api_key=clave)

    # Reconstruir el historial para que Jarvis recuerde la conversación
    historial = [
        types.Content(
            role="user" if m["rol"] == "user" else "model",
            parts=[types.Part(text=m["texto"])],
        )
        for m in st.session_state.mensajes[:-1]
    ]

    respuesta_texto = None
    errores = []
    for modelo in MODELOS:
        try:
            chat = client.chats.create(
                model=modelo,
                config=types.GenerateContentConfig(system_instruction=INSTRUCCIONES),
                history=historial,
            )
            respuesta_texto = chat.send_message(prompt).text
            break
        except Exception as e:
            errores.append(f"{modelo}: {e}")

    with st.chat_message("assistant"):
        if respuesta_texto:
            st.markdown(respuesta_texto)
            st.session_state.mensajes.append({"rol": "assistant", "texto": respuesta_texto})
        else:
            st.error("No pude responder. Detalle de cada modelo probado:")
            for err in errores:
                st.code(err)
