import streamlit as st
import requests
from pypdf import PdfReader
from fpdf import FPDF

# Si da error 404, cambia solo este nombre por el modelo que te funciona
MODEL = "gemini-2.5-flash"


def _key():
    for n in ("GEMINI_API_KEY", "GOOGLE_API_KEY", "GEMINI_KEY"):
        try:
            if st.secrets.get(n):
                return st.secrets[n]
        except Exception:
            pass
    return ""


def _traducir(texto, key):
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{MODEL}:generateContent?key={key}"
    prompt = (
        "Traduce al español natural y claro el siguiente texto. "
        "Mantén párrafos, títulos y listas. Devuelve SOLO la traducción.\n\n" + texto
    )
    r = requests.post(url, json={"contents": [{"parts": [{"text": prompt}]}]}, timeout=120)
    if r.status_code != 200:
        raise RuntimeError(f"Error {r.status_code}: {r.text[:300]}")
    return r.json()["candidates"][0]["content"]["parts"][0]["text"]


def _pdf(texto):
    p = FPDF()
    p.set_auto_page_break(auto=True, margin=15)
    p.add_page()
    p.set_font("Helvetica", size=11)
    for linea in texto.split("\n"):
        s = linea.encode("latin-1", "replace").decode("latin-1")
        p.multi_cell(0, 6, s if s.strip() else " ", new_x="LMARGIN", new_y="NEXT")
    return bytes(p.output())


def panel_traducir_pdf():
    with st.expander("📎 Traducir PDF al español"):
        key = _key()
        if not key:
            key = st.text_input("Clave de Gemini", type="password", key="tp_key")
        archivo = st.file_uploader("Sube tu PDF", type=["pdf"], key="tp_file")
        if archivo and key and st.button("Traducir", key="tp_btn"):
            paginas = [(p.extract_text() or "").strip() for p in PdfReader(archivo).pages]
            if not any(paginas):
                st.error("Este PDF no tiene texto (parece escaneado).")
                return
            bloques, actual = [], ""
            for t in paginas:
                if len(actual) + len(t) > 6000 and actual:
                    bloques.append(actual)
                    actual = ""
                actual += t + "\n\n"
            if actual.strip():
                bloques.append(actual)
            out = []
            barra = st.progress(0, text="Traduciendo...")
            try:
                for i, b in enumerate(bloques):
                    out.append(_traducir(b, key))
                    barra.progress((i + 1) / len(bloques), text=f"Traduciendo {i+1} de {len(bloques)}")
            except Exception as e:
                st.error(str(e))
                return
            texto = "\n\n".join(out)
            st.session_state["tp_resultado"] = texto
        if st.session_state.get("tp_resultado"):
            texto = st.session_state["tp_resultado"]
            st.success("¡Listo, mi hermano!")
            st.text_area("Traducción", texto, height=250)
            st.download_button("⬇️ Descargar PDF", _pdf(texto), "traduccion.pdf", "application/pdf", key="tp_dl1")
            st.download_button("⬇️ Descargar TXT", texto, "traduccion.txt", key="tp_dl2")