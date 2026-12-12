import streamlit as st
from openai import OpenAI

# Show title and description.
st.title("💬 Jarvis - Tu Asistente")
st.write(
    "Este asistente usa Gemini de Google para responderte. "
    "¡Totalmente gratis! 🎉"
)

# Pedir la clave de Gemini
gemini_api_key = st.text_input("Gemini API Key", type="password")
if not gemini_api_key:
    st.info("Por favor, ingresa tu clave de Gemini para continuar.", icon="🗝️")
else:

    # Crear cliente apuntando a la dirección de Gemini
    client = OpenAI(
        api_key=gemini_api_key,
        base_url="https://generativelanguage.googleapis.com/v1beta/openai/"
    )

    # Historial de mensajes
    if "messages" not in st.session_state:
        st.session_state.messages = []

    # Mostrar mensajes anteriores
    for message in st.session_state.messages:
        with st.chat_message(message["role"]):
            st.markdown(message["content"])

    # Entrada de chat
    if prompt := st.chat_input("¿En qué te puedo ayudar?"):

        # Guardar y mostrar el mensaje del usuario
        st.session_state.messages.append({"role": "user", "content": prompt})
        with st.chat_message("user"):
            st.markdown(prompt)

        # Generar respuesta con Gemini
        stream = client.chat.completions.create(
            model="gemini-2.5-flash",
            messages=[
                {"role": m["role"], "content": m["content"]}
                for m in st.session_state.messages
            ],
            stream=True,
        )

        # Mostrar respuesta
        with st.chat_message("assistant"):
            response = st.write_stream(stream)
        st.session_state.messages.append({"role": "assistant", "content": response})
