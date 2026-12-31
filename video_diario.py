"""Crea un video con el formato de Jarvis y lo manda por Telegram.
Lo ejecuta GitHub Actions; reutiliza las funciones de streamlit_app.py."""
import ast, asyncio, base64, bisect, calendar, io, json, os, re, subprocess, sys, tempfile, textwrap, threading, time
from concurrent.futures import ThreadPoolExecutor

import edge_tts
import requests
from gtts import gTTS
from supabase import create_client


class Estado(dict):
    __getattr__ = dict.get
    __setattr__ = dict.__setitem__


class st:
    session_state = Estado(genero=os.getenv("VOZ") or "s")

    @staticmethod
    def toast(*a):
        pass


def secret(nombre, defecto=None):
    return os.environ.get(nombre) or defecto


def get_script_run_ctx():
    return None


def add_script_run_ctx(*a):
    pass


USER_ID = secret("SUPABASE_USER_ID")
FUNCIONES = {"get_client", "pedir_gemini", "voz_bytes", "imagen_ia", "guardar_video", "crear_video",
             "obtener_formato"}
arbol = ast.parse(open("streamlit_app.py", encoding="utf-8").read())
arbol.body = [n for n in arbol.body if isinstance(n, ast.FunctionDef) and n.name in FUNCIONES]
exec(compile(arbol, "streamlit_app.py", "exec"), globals())


def telegram(metodo, **datos):
    try:
        r = requests.post(f"https://api.telegram.org/bot{secret('TELEGRAM_BOT_TOKEN')}/{metodo}",
                          timeout=180, **datos)
    except requests.RequestException:
        sys.exit("No pude conectar con Telegram")
    if not r.ok:
        sys.exit(f"Telegram {r.status_code}: {r.json().get('description')}")


def hechos():
    try:
        res = (get_client().table("jarvis_conversaciones").select("text").eq("user_id", USER_ID)
               .eq("role", "video_hecho").order("id", desc=True).limit(30).execute())
        return [x["text"] for x in res.data or []]
    except Exception:
        return []


def guion(formato):
    pedido = (
        "Crea un video corto ORIGINAL en español dominicano sobre un tema de gran interés (tecnología, "
        "dinero, negocios, mentalidad o curiosidades). No inventes datos ni prometas ganancias.\n"
        f"Sigue este formato: {formato}\nNo repitas estos temas: {'; '.join(hechos()) or 'ninguno'}\n"
        'Responde JSON: {"tema": "", "narracion": "unas 110 palabras", '
        '"escenas": ["8 descripciones de imagen en inglés, sin texto"], "descripcion": "con hashtags"}'
    )
    r = pedir_gemini(secret("GEMINI_MODEL", "gemini-3.5-flash-lite"),
                     headers={"x-goog-api-key": secret("GEMINI_API_KEY")},
                     json={"contents": [{"role": "user", "parts": [{"text": pedido}]}],
                           "generationConfig": {"responseMimeType": "application/json"}},
                     timeout=120)
    r.raise_for_status()
    return json.loads(r.json()["candidates"][0]["content"]["parts"][0]["text"])


def main():
    g = guion(obtener_formato())
    for _ in range(2):
        resultado = crear_video(g["escenas"], g["narracion"], "OGEXEIS", 45)
        if "video" in st.session_state:
            break
    if "video" not in st.session_state:
        telegram("sendMessage", data={"chat_id": secret("TELEGRAM_CHAT_ID"),
                                      "text": "Hoy no pude crear el video: " + resultado[:500]})
        sys.exit(resultado)
    telegram("sendVideo", data={"chat_id": secret("TELEGRAM_CHAT_ID"),
                                "caption": f"{g['tema']}\n\n{g.get('descripcion', '')}"[:1000]},
             files={"video": ("ogexeis.mp4", st.session_state.video, "video/mp4")})
    try:
        get_client().table("jarvis_conversaciones").insert(
            {"user_id": USER_ID, "role": "video_hecho", "text": g["tema"][:200]}).execute()
    except Exception:
        pass
    print("Video enviado")


if __name__ == "__main__":
    main()
