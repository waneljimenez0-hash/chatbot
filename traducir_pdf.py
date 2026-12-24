import streamlit as st
import requests
from pypdf import PdfReader
from fpdf import FPDF

# Configuración de la página
st.set_page_config(page_title="Traductor de PDF", page_icon="📖")

# Modelo de Gemini
MODEL = "gemini-2.5-flash"


def _key():
    """Busca la clave API en los secretos o pide al usuario que la ingrese"""
    for n in ("GEMINI_API_KEY", "GOOGLE_API_KEY", "GEMINI_KEY"):
        try:
            if st.secrets.get(n):
                return st.secrets[n]
        except Exception:
            pass
    return ""


def _traducir(texto, key):
    """Envía el texto a Gemini para traducirlo al español"""
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{MODEL}:generateContent?key={key}"
    
    prompt = (
        "Traduce al español natural y claro el siguiente texto. "
        "Mantén párrafos, títulos y listas. Devuelve SOLO la traducción.\n\n" + texto
    )
    
    payload = {
        "contents": [{"parts": [{"text": prompt}]}]
    }
    
    r = requests.post(url, json=payload, timeout=120)
    
    if r.status_code != 200:
        raise RuntimeError(f"Error {r.status_code}: {r.text[:300]}")
    
    respuesta = r.json()
    return respuesta["candidates"][0]["content"]["parts"][0]["text"]


def _pdf(texto):
    """Convierte el texto traducido a un archivo PDF"""
    p = FPDF()
    p.set_auto_page_break(auto=True, margin=15)
    p.add_page()
    p.set_font("Helvetica", size=11)
    
    for linea in texto.split("\n"):
        try:
            s = linea.encode("latin-1", "replace").decode("latin-1")
        except:
            s = linea
        p.multi_cell(0, 6, s if s.strip() else " ", new_x="LMARGIN", new_y="NEXT")
    
    return bytes(p.output())


def panel_traducir_pdf():
    """Panel principal de traducción"""
    st.title("📖 Traductor de PDF con IA")
    
    with st.expander("📎 Traducir PDF al español", expanded=True):
        key = _key()
        if not key:
            key = st.text_input(
                "Clave de API de Gemini", 
                type="password", 
                placeholder="Ingresa tu clave de Google AI Studio...",
                key="tp_key"
            )
        
        archivo = st.file_uploader(
            "Sube tu archivo PDF", 
            type=["pdf"], 
            key="tp_file",
            help="Sube un PDF con texto seleccionable. No funciona con imágenes escaneadas."
        )
        
        if archivo and key and st.button("🌐 Traducir", type="primary", key="tp_btn"):
            with st.spinner("Leyendo el PDF..."):
                paginas = []
                lector = PdfReader(archivo)
                
                for pagina in lector.pages:
                    texto = pagina.extract_text() or ""
                    if texto.strip():
                        paginas.append(texto)
                
                if not paginas:
                    st.error("❌ Este PDF parece ser una imagen escaneada, no tiene texto legible.")
                    return
            
            # Divide en bloques para no exceder el límite de la IA
            bloques = []
            actual = ""
            for t in paginas:
                if len(actual) + len(t) > 6000 and actual:
                    bloques.append(actual)
                    actual = ""
                actual += t + "\n\n"
            if actual.strip():
                bloques.append(actual)
            
            st.info(f"📝 El archivo se dividió en {len(bloques)} parte(s) para traducir")
            
            # Traducir cada bloque
            resultados = []
            barra = st.progress(0, text="Traduciendo...")
            
            try:
                for i, bloque in enumerate(bloques):
                    resultados.append(_traducir(bloque, key))
                    barra.progress(
                        (i + 1) / len(bloques),
                        text=f"Parte {i+1} de {len(bloques)} completada"
                    )
            except Exception as e:
                st.error(f"⚠️ Error al traducir: {str(e)}")
                return
            
            texto_completo = "\n\n".join(resultados)
            st.session_state["tp_resultado"] = texto_completo
        
        # Mostrar resultados si ya terminó
        if st.session_state.get("tp_resultado"):
            texto = st.session_state["tp_resultado"]
            st.success("✅ ¡Traducción lista, mi hermano!")
            
            st.text_area("📄 Resultado de la traducción", texto, height=300)
            
            col1, col2 = st.columns(2)
            with col1:
                st.download_button(
                    "📥 Descargar como PDF",
                    _pdf(texto),
                    "traduccion.pdf",
                    "application/pdf",
                    use_container_width=True
                )
            with col2:
                st.download_button(
                    "📥 Descargar como TXT",
                    texto,
                    "traduccion.txt",
                    "text/plain",
                    use_container_width=True
                )


# Ejecutar la aplicación
if __name__ == "__main__":
    panel_traducir_pdf()
