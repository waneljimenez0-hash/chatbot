import streamlit as st
import google.generativeai as genai

st.title("💬 Jarvis - Tu Asistente")
st.write("Este asistente usa Gemini de Google para responderte. ¡Totalmente gratis! 🎉")

gemini_api_key = st.text_input("Gemini API Key", type="password")

if not gemini_api_key:
    st.info("Por favor, ingresa tu clave de Gemini para continuar.", icon="🗝️")
else:
    genai.configure(api_key=gemini_api_key)
    model = genai.GenerativeModel("gemini-1.5-flash")

    if "chat" not in st.session_state:
        st.session_state.chat = model.start_chat(history=[])

    if "messages" not in st.session_state:
        st.session_state.messages = []

    for message in st.session_state.messages:
        with st.chat_message(message["role"]):
            st.markdown(message["content"])

    if prompt := st.chat_input("¿En qué te puedo ayudar?"):
        st.session_state.messages.append({"role": "user", "content": prompt})
        with st.chat_message("user"):
            st.markdown(prompt)

        respuesta = st.session_state.chat.send_message(prompt)
        with st.chat_message("assistant"):
            st.markdown(respuesta.text)
        st.session_state.messages.append({"role": "assistant", "content": respuesta.text})
        
