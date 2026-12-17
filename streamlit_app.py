from google import genai
from google.genai import types

client = genai.Client(api_key=st.secrets["GEMINI_API_KEY"])

respuesta = client.models.generate_content(
    model="gemini-2.5-flash-lite",
    contents=mensaje,
    config=types.GenerateContentConfig(
        system_instruction=PERSONALIDAD,
        tools=[types.Tool(google_search=types.GoogleSearch())],
    ),
)
texto = respuesta.text