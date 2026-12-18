import streamlit as st
import requests
from pypdf import PdfReader
from fpdf import FPDF

# Si te da error 404, cambia solo este nombre por el modelo que te funciona en tu Jarvis
MODEL = "gemini-2.5-flash"

st.set_page_config(page_title="Traductor PDF", layout="centered")
st.title("📄 Jarvis: PDF a español")


def get_key():
    for name in ("GEMINI_API_KEY", "GOOGLE_API_KEY", "GEMINI_KEY"):
        try:
            if st.secrets.get(name):
                return st.secrets[name]
        except Exception:
            pass
    return ""


API_KEY = get_key()
if not API_KEY:
    API_KEY = st.text_input("Pega tu clave de Gemini", type="password")


def translate(text):
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{MODEL}:generateContent?key={API_KEY}"
    prompt = (
        "Traduce al español natural y claro el siguiente texto. "
        "Mantén los párrafos, títulos y listas. Devuelve SOLO la traducción, sin comentarios.\n\n"
        + text
    )
    r = requests.post(
        url, json={"contents": [{"parts": [{"text": prompt}]}]}, timeout=120
    )
    if r.status_code != 200:
        raise RuntimeError(f"Error {r.status_code}: {r.text[:300]}")
    return r.json()["candidates"][0]["content"]["parts"][0]["text"]


def make_pdf(text):
    pdf = FPDF()
    pdf.set_auto_page_break(auto=True, margin=15)
    pdf.add_page()
    pdf.set_font("Helvetica", size=11)
    for line in text.split("\n"):
        safe = line.encode("latin-1", "replace").decode("latin-1")
        pdf.multi_cell(0, 6, safe if safe.strip() else " ", new_x="LMARGIN", new_y="NEXT")
    return bytes(pdf.output())


archivo = st.file_uploader("Sube el PDF que quieres traducir", type=["pdf"])

if archivo and API_KEY:
    if st.button("Traducir al español"):
        reader = PdfReader(archivo)
        paginas = [(p.extract_text() or "").strip() for p in reader.pages]
        if not any(paginas):
            st.error("Este PDF no tiene texto seleccionable (parece escaneado).")
            st.stop()

        # Junta páginas en bloques de ~6000 letras
        bloques, actual = [], ""
        for t in paginas:
            if len(actual) + len(t) > 6000 and actual:
                bloques.append(actual)
                actual = ""
            actual += t + "\n\n"
        if actual.strip():
            bloques.append(actual)

        resultado = []
        barra = st.progress(0, text="Traduciendo...")
        try:
            for i, b in enumerate(bloques):
                resultado.append(translate(b))
                barra.progress((i + 1) / len(bloques), text=f"Traduciendo {i+1} de {len(bloques)}")
        except Exception as e:
            st.error(str(e))
            st.stop()

        texto = "\n\n".join(resultado)
        st.success("¡Listo, mi hermano!")
        st.text_area("Traducción", texto, height=300)
        st.download_button("⬇️ Descargar en PDF", make_pdf(texto), "traduccion.pdf", "application/pdf")
        st.download_button("⬇️ Descargar en TXT", texto, "traduccion.txt")