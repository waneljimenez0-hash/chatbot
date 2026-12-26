import base64
import io
import time
from datetime import datetime
from zoneinfo import ZoneInfo

import requests
import streamlit as st
import streamlit.components.v1 as components
from PIL import Image

st.set_page_config(page_title="JARVIS | OGEXEIS", page_icon="🤖", layout="wide")

# ---------- ESTILO GENERAL ----------
st.markdown("""
<style>
header[data-testid="stHeader"],#MainMenu,footer{visibility:hidden}
.stApp{background:radial-gradient(ellipse at 50% 75%,#062b70 0%,#020a24 50%,#01040f 100%);color:#f4f8ff}
.block-container{max-width:1100px;padding:.45rem .65rem 6rem}
.stApp p,.stApp label,.stApp h1,.stApp h2,.stApp h3,.stApp span{color:#f4f8ff}
[data-baseweb="tab-list"]{gap:0;border:2px solid #08aaff;border-radius:20px;background:#031338;box-shadow:0 0 16px #087cff;padding:3px}
button[data-baseweb="tab"]{flex:1 1 0;min-width:0;height:66px;padding:3px 1px}
button[data-baseweb="tab"] p{font-size:clamp(10px,1.5vw,15px);text-align:center;white-space:nowrap}
button[data-baseweb="tab"][aria-selected="true"]{border:2px solid #ffc933;background:linear-gradient(145deg,#443400,#171025);box-shadow:0 0 14px #ffc933}
[data-testid="stChatMessage"]{background:rgba(3,20,59,.92);border:1px solid #129bff;border-radius:18px;box-shadow:0 0 12px rgba(10,124,255,.5)}
[data-testid="stBottom"],[data-testid="stBottom"]>div{background:#01040f!important}
[data-testid="stChatInput"]{border:2px solid #129bff;border-radius:25px;box-shadow:0 0 16px #0a7cff;background:#04163f}
[data-testid="stChatInput"] textarea{color:#fff!important;-webkit-text-fill-color:#fff!important}
.stButton button,.stDownloadButton button,.stLinkButton a{background:#04163f;color:#fff;border:2px solid #129bff;border-radius:18px}
.jarvis-status{display:flex;align-items:center;gap:14px;margin:8px 0 18px}
.jarvis-avatar{width:76px;height:76px;border:3px solid #08baff;border-radius:50%;display:grid;place-items:center;font-size:42px;background:radial-gradient(circle,#0c4485,#02091f);box-shadow:0 0 18px #078cff}
.jarvis-status div:last-child{flex:1;padding:20px 18px;border:2px solid #078cff;border-radius:20px;background:rgba(2,15,52,.92);box-shadow:0 0 14px #087cff;font-size:clamp(16px,2.5vw,23px)}
@media(max-width:600px){.block-container{padding-left:.35rem;padding-right:.35rem;padding-top:.25rem}button[data-baseweb="tab"]{height:58px}.jarvis-avatar{width:58px;height:58px;font-size:32px}.jarvis-status div:last-child{padding:15px 13px;font-size:17px}[data-testid="stChatMessage"]{padding:12px}}
</style>
""", unsafe_allow_html=True)

# ---------- CABECERA ANIMADA 3D ----------
ORBITA_HTML = r"""
<div id="jarvis-orbita">
 <header><div class="brand"><span class="logo">J</span><span><b>JARVIS</b><small>ANDROID NEO · OGEXEIS</small></span></div><span class="online"><i></i> EN LÍNEA</span></header>
 <div class="scene"><canvas id="world"></canvas><span class="sat-label a">SATÉLITES EN ÓRBITA</span><span class="sat-label b">PLANETA ACTIVO</span>
 <div class="location"><span>🇯🇵</span><span><b>Tokio, Japón</b><small>SEGUIMIENTO PLANETARIO</small></span></div>
 <div class="wave"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div></div>
 <footer><span>● SISTEMA PLANETARIO ACTIVO</span><span>ROTACIÓN EN TIEMPO REAL</span></footer>
</div>
<style>
*{box-sizing:border-box}html,body{margin:0;background:#020817;color:#eef7ff;font-family:Arial,sans-serif;overflow:hidden}
#jarvis-orbita{height:378px;width:100%;overflow:hidden;border:1px solid #087dff;border-radius:20px;background:radial-gradient(ellipse at 50% 48%,#09265a,#030c25 58%,#01040d);box-shadow:0 0 22px #006cff,inset 0 0 28px #063d9b}
header{height:76px;padding:9px 16px;display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #087dff;background:linear-gradient(90deg,#020a1b,#061d49,#020a1b)}
.brand{display:flex;align-items:center;gap:12px}.logo{width:55px;height:55px;border:3px solid #08dfff;border-radius:15px;color:#08eaff;display:grid;place-items:center;font-size:38px;font-weight:900;text-shadow:0 0 15px #08dfff;box-shadow:0 0 15px #008cff}
.brand b{display:block;font-size:34px;line-height:32px;font-style:italic;letter-spacing:1px;text-shadow:0 0 12px #65bfff}.brand small{display:block;color:#00eaff;font-size:12px;font-weight:800;letter-spacing:1.4px;margin-top:4px}
.online{border:1px solid #087dff;border-radius:22px;padding:9px 14px;color:#35ff88;font-size:12px;font-weight:800;white-space:nowrap}.online i{display:inline-block;width:10px;height:10px;border-radius:50%;background:#35ff65;box-shadow:0 0 12px #35ff65;margin-right:7px}
.scene{height:270px;position:relative;background-image:radial-gradient(#1c5ca8 .7px,transparent .7px);background-size:23px 23px}#world{width:100%;height:100%;display:block}
.location{position:absolute;right:12px;top:45%;transform:translateY(-50%);display:flex;align-items:center;gap:9px;padding:9px 12px;border:1px solid #087dff;border-radius:12px;background:rgba(1,8,28,.9);box-shadow:0 0 14px #006dff}.location>span:first-child{font-size:22px}.location b{display:block;font-size:14px}.location small{display:block;font-size:8px;letter-spacing:1px;color:#6fcaff;margin-top:3px}
.sat-label{position:absolute;top:13px;color:#63caff;font-size:8px;letter-spacing:1.5px;text-shadow:0 0 8px #008cff}.sat-label.a{left:14px}.sat-label.b{right:14px}
.wave{position:absolute;bottom:8px;left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:4px;height:28px}.wave i{width:3px;border-radius:4px;background:#13eaff;box-shadow:0 0 7px #00cfff;animation:pulse .75s ease-in-out infinite alternate}.wave i:nth-child(1),.wave i:nth-child(9){height:6px}.wave i:nth-child(2),.wave i:nth-child(8){height:13px}.wave i:nth-child(3),.wave i:nth-child(7){height:20px}.wave i:nth-child(4),.wave i:nth-child(6){height:25px}.wave i:nth-child(5){height:28px}
@keyframes pulse{to{transform:scaleY(.45);opacity:.55}}footer{height:30px;display:flex;align-items:center;justify-content:space-between;padding:0 14px;color:#4fbaff;font-size:8px;letter-spacing:1px;border-top:1px solid rgba(0,145,255,.35)}
@media(max-width:520px){#jarvis-orbita{height:350px;border-radius:14px}header{height:68px;padding:7px 10px}.logo{width:48px;height:48px;font-size:32px}.brand b{font-size:29px}.brand small{font-size:9px}.online{font-size:10px;padding:8px 9px}.scene{height:252px}.location{top:72%;right:8px;padding:7px 9px}.location b{font-size:12px}.sat-label{font-size:7px}footer{font-size:7px}}
</style>
<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>
<script>
(()=>{
 const canvas=document.getElementById('world');if(!canvas)return;
 const W=()=>canvas.clientWidth||600,H=()=>canvas.clientHeight||270;
 function fallback(){
  const ctx=canvas.getContext('2d');let t=0;
  function draw(){const d=devicePixelRatio||1,w=W(),h=H();if(canvas.width!==w*d||canvas.height!==h*d){canvas.width=w*d;canvas.height=h*d}
   ctx.setTransform(d,0,0,d,0,0);ctx.clearRect(0,0,w,h);t+=.012;const x=w*.45,y=h*.49,r=Math.min(h*.39,w*.27);
   const g=ctx.createRadialGradient(x-r*.35,y-r*.4,2,x,y,r);g.addColorStop(0,'#a8eaff');g.addColorStop(.35,'#176fc2');g.addColorStop(1,'#020c32');ctx.shadowBlur=25;ctx.shadowColor='#008cff';ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();ctx.save();ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.clip();ctx.translate(x,y);ctx.rotate(t*.5);ctx.strokeStyle='rgba(65,202,255,.42)';ctx.lineWidth=1;
   for(let i=-2;i<=2;i++){ctx.beginPath();ctx.ellipse(0,0,r*Math.cos(i*.24),r,0,0,Math.PI*2);ctx.stroke();ctx.beginPath();ctx.ellipse(0,i*r*.28,r*.96,r*.13,0,0,Math.PI*2);ctx.stroke()}
   ctx.fillStyle='#238a65';for(let n=0;n<12;n++){const a=n*2.4;ctx.beginPath();ctx.ellipse(Math.cos(a)*r*.48,Math.sin(a)*r*.43,r*.16,r*.09,a,0,Math.PI*2);ctx.fill()}ctx.restore();
   for(let n=0;n<3;n++){const a=t*(n%2?-.8:1)+n*2.1,rx=r*(1.5+n*.17),ry=r*.42;ctx.save();ctx.translate(x,y);ctx.rotate(-.25+n*.2);ctx.strokeStyle='rgba(0,160,255,.6)';ctx.beginPath();ctx.ellipse(0,0,rx,ry,0,0,Math.PI*2);ctx.stroke();const sx=rx*Math.cos(a),sy=ry*Math.sin(a);ctx.fillStyle='#bdeeff';ctx.shadowBlur=12;ctx.shadowColor='#00cfff';ctx.fillRect(sx-5,sy-3,10,6);ctx.fillStyle='#168fff';ctx.fillRect(sx-12,sy-2,6,4);ctx.fillRect(sx+6,sy-2,6,4);ctx.restore()}ctx.shadowBlur=0;requestAnimationFrame(draw)
  }draw()
 }
 if(!window.THREE){fallback();return}
 try{const T=window.THREE,renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio||1,2));renderer.setSize(W(),H(),false);renderer.outputEncoding=T.sRGBEncoding;
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(38,W()/H(),.1,100);camera.position.set(0,.06,4.75);scene.add(new T.AmbientLight(0x789ac8,.48));const sun=new T.DirectionalLight(0xffffff,.92);sun.position.set(-3,2,4);scene.add(sun);
  const globe=new T.Group();scene.add(globe);const loader=new T.TextureLoader();loader.crossOrigin='anonymous';const earth=new T.Mesh(new T.SphereGeometry(1,72,72),new T.MeshPhongMaterial({color:0xffffff,specular:0x182b48,shininess:10}));globe.add(earth);
  loader.load('https://threejs.org/examples/textures/planets/earth_atmos_2048.jpg',tex=>{tex.encoding=T.sRGBEncoding;earth.material.map=tex;earth.material.color.set(0xffffff);earth.material.needsUpdate=true},undefined,()=>{});
  const clouds=new T.Mesh(new T.SphereGeometry(1.012,48,48),new T.MeshPhongMaterial({color:0x8ccfff,transparent:true,opacity:.045,depthWrite:false}));globe.add(clouds);globe.add(new T.Mesh(new T.SphereGeometry(1.065,48,48),new T.MeshBasicMaterial({color:0x087dff,transparent:true,opacity:.18,side:T.BackSide})));
  const pinGeo=new T.SphereGeometry(.023,10,10),places=[[40,-74],[35,139],[48,2],[19,-70],[-23,-46],[30,31],[28,77],[-1,37],[-33,151],[52,13],[-12,-77],[37,-122],[55,37],[-26,28],[-8,-34]];
  places.forEach(([lat,lon])=>{const a=(90-lat)*Math.PI/180,b=(lon+180)*Math.PI/180,p=new T.Vector3(-Math.sin(a)*Math.cos(b),Math.cos(a),Math.sin(a)*Math.sin(b)).multiplyScalar(1.02),pin=new T.Mesh(pinGeo,new T.MeshBasicMaterial({color:0xff334f}));pin.position.copy(p);globe.add(pin)});
  const starGeo=new T.BufferGeometry(),coords=[];for(let i=0;i<1300;i++){const p=new T.Vector3((Math.random()-.5)*17,(Math.random()-.5)*9,(Math.random()-.5)*8);coords.push(p.x,p.y,p.z)}starGeo.setAttribute('position',new T.Float32BufferAttribute(coords,3));scene.add(new T.Points(starGeo,new T.PointsMaterial({color:0x8acaff,size:.012,transparent:true,opacity:.8})));
  function makeSat(){const g=new T.Group();g.add(new T.Mesh(new T.BoxGeometry(.11,.07,.08),new T.MeshStandardMaterial({color:0xc9e8ff,metalness:.8,roughness:.25})));const pm=new T.MeshStandardMaterial({color:0x1263b8,metalness:.55,roughness:.35,emissive:0x062a65});[-1,1].forEach(s=>{const p=new T.Mesh(new T.BoxGeometry(.25,.012,.13),pm);p.position.x=s*.21;g.add(p)});return g}
  const sats=[{r:1.52,s:.5,v:.006,tilt:.3},{r:1.7,s:2.2,v:-.004,tilt:-.48},{r:1.85,s:4.1,v:.003,tilt:.68}],meshes=[];
  sats.forEach(o=>{const curve=new T.EllipseCurve(0,0,o.r,o.r*.42,0,Math.PI*2,false,0),pts=curve.getPoints(140).map(p=>new T.Vector3(p.x,p.y,0)),ring=new T.LineLoop(new T.BufferGeometry().setFromPoints(pts),new T.LineBasicMaterial({color:0x087dff,transparent:true,opacity:.48}));ring.rotation.x=o.tilt;ring.rotation.y=.25;scene.add(ring);const sat=makeSat();scene.add(sat);meshes.push(sat)});
  const clock=new T.Clock();function resize(){renderer.setSize(W(),H(),false);camera.aspect=W()/H();camera.updateProjectionMatrix()}window.addEventListener('resize',resize);
  function animate(){requestAnimationFrame(animate);const dt=Math.min(clock.getDelta(),.05),t=clock.elapsedTime;earth.rotation.y+=dt*.18;clouds.rotation.y+=dt*.205;sats.forEach((o,i)=>{const a=t*o.v*22+o.s;meshes[i].position.set(Math.cos(a)*o.r,Math.sin(a)*o.r*.42*Math.cos(o.tilt),Math.sin(a)*o.r*.42*Math.sin(o.tilt));meshes[i].lookAt(0,0,0)});renderer.render(scene,camera)}animate()
 }catch(e){fallback()}
})();
</script>
"""

components.html(ORBITA_HTML, height=382, scrolling=False)

# ---------- ESTADO DE SESIÓN ----------
if "chat" not in st.session_state:
    st.session_state.chat = []
if "inventario" not in st.session_state:
    st.session_state.inventario = [{"Producto": "", "Cantidad": 0, "Precio RD$": 0.0}]

# La clave se introduce desde el panel de la propia aplicación.
# No se lee st.secrets, no se guarda en GitHub ni se escribe en el código.
with st.expander("⚙️ Configuración de conexión con Gemini", expanded=False):
    st.caption("Pega aquí tu clave API de Google AI Studio. Se mantiene solo durante esta sesión.")
    st.text_input(
        "Clave API de Gemini",
        type="password",
        key="gemini_api_key",
        placeholder="Pega tu clave API aquí"
    )

def obtener_clave():
    return (st.session_state.get("gemini_api_key") or "").strip()

def consultar_gemini(texto, adjuntos=None):
    api_key = obtener_clave()
    if not api_key:
        return "Falta la clave API. Abre «Configuración de conexión con Gemini» y pégala allí."
    partes = [{"text": texto or "Analiza el audio o archivo adjunto y responde en español."}]
    for archivo in adjuntos or []:
        datos = archivo.getvalue()
        if len(datos) > 14_000_000:
            return f"El archivo {archivo.name} supera el límite de 14 MB."
        partes.append({
            "inline_data": {
                "mime_type": getattr(archivo, "type", None) or "application/octet-stream",
                "data": base64.b64encode(datos).decode("utf-8")
            }
        })
    historial = [
        {"role": "user" if rol == "user" else "model", "parts": [{"text": contenido}]}
        for rol, contenido in st.session_state.chat[-10:]
        if contenido
    ]
    cuerpo = {
        "system_instruction": {"parts": [{"text":
            "Eres JARVIS, asistente de OGEXEIS. Habla en español natural, claro y profesional. "
            "Sé útil, no inventes datos y explica cuando no sepas algo."}]},
        "contents": historial + [{"role": "user", "parts": partes}],
        "generationConfig": {"temperature": 0.7, "maxOutputTokens": 2048}
    }
    # Modelo fijado en el código: no depende de Secrets ni de configuración externa.
    modelo_configurado = "gemini-3.5-flash-lite"
    modelos = [modelo_configurado]

    for modelo in modelos:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{modelo}:generateContent"
        cambiar_modelo = False
        for intento in range(3):
            try:
                resp = requests.post(url, headers={"x-goog-api-key": api_key},
                                     json=cuerpo, timeout=90)
                if resp.status_code == 404 and modelo != modelos[-1]:
                    cambiar_modelo = True
                    break
                if resp.status_code in (429, 500, 502, 503, 504) and intento < 2:
                    time.sleep(1.5 * (2 ** intento))
                    continue
                if not resp.ok:
                    try:
                        detalle = resp.json().get("error", {}).get("message", "")
                    except Exception:
                        detalle = resp.text[:300]
                    if resp.status_code == 404:
                        return ("Gemini no reconoce el modelo gemini-3.5-flash-lite para esta clave o proyecto. "
                                "Revisa los modelos disponibles en Google AI Studio.")
                    if resp.status_code == 503:
                        return "Gemini sigue temporalmente sobrecargado (503). Espera un momento y vuelve a intentarlo."
                    if resp.status_code in (401, 403):
                        return "Gemini rechazó la clave API (401/403). Comprueba que la clave API pegada en la configuración de esta app sea correcta."
                    if resp.status_code == 429:
                        return "Gemini alcanzó un límite de solicitudes (429). Espera un poco."
                    return f"Error de Gemini {resp.status_code}: {detalle or 'Sin detalles del servidor.'}"
                candidatos = resp.json().get("candidates") or []
                if not candidatos:
                    return "Gemini no devolvió una respuesta. Intenta otra vez."
                partes_resp = candidatos[0].get("content", {}).get("parts", [])
                salida = "\n".join(p.get("text", "") for p in partes_resp if p.get("text"))
                return salida or "Gemini no devolvió texto."
            except requests.Timeout:
                if intento < 2:
                    time.sleep(1.5 * (2 ** intento))
                    continue
                return "Gemini tardó demasiado en responder. Intenta de nuevo."
            except requests.RequestException as exc:
                if intento < 2:
                    time.sleep(1.5 * (2 ** intento))
                    continue
                return f"No pude conectar con Gemini: {exc}"
        if cambiar_modelo:
            continue
    return "No se pudo completar la solicitud."

# ---------- PESTAÑAS ----------
t1, t2, t3, t4, t5, t6 = st.tabs(
    ["Asistente", "Mapa", "Cámaras", "Inventario", "Memoria", "Tienda"]
)

with t1:
    with st.container():
        st.markdown(
            '<div class="jarvis-status"><div class="jarvis-avatar">🤖</div>'
            '<div>Esperando sus órdenes...</div></div>',
            unsafe_allow_html=True
        )
        for rol, contenido in st.session_state.chat:
            with st.chat_message(rol):
                st.write(contenido)

with t2:
    st.subheader("Mapa de seguimiento")
    ciudades = {
        "Santo Domingo": (18.49, -69.93, "America/Santo_Domingo"),
        "Tokio": (35.68, 139.69, "Asia/Tokyo"),
        "Nueva York": (40.71, -74.01, "America/New_York"),
        "Madrid": (40.42, -3.70, "Europe/Madrid"),
    }
    ciudad = st.selectbox("Ubicación", list(ciudades), key="mapa_ciudad")
    lat, lon, zona = ciudades[ciudad]
    try:
        clima = requests.get(
            "https://api.open-meteo.com/v1/forecast",
            params={"latitude": lat, "longitude": lon, "current": "temperature_2m"},
            timeout=8
        ).json()["current"]["temperature_2m"]
    except Exception:
        clima = "--"
    st.write(f"📍 {ciudad} · {clima} °C · {datetime.now(ZoneInfo(zona)):%I:%M %p}")
    st.map({"lat": [v[0] for v in ciudades.values()],
            "lon": [v[1] for v in ciudades.values()]}, color="#ff3030", size=120000)

with t3:
    st.subheader("Cámaras")
    foto = st.camera_input("Tomar una fotografía", key="jarvis_camera")
    if foto and st.button("Analizar imagen"):
        with st.spinner("JARVIS está analizando la imagen..."):
            respuesta = consultar_gemini(
                "Describe lo que aparece en esta imagen.",
                [foto]
            )
        st.session_state.chat.extend([
            ("user", "Analiza esta imagen."),
            ("assistant", respuesta)
        ])
        st.rerun()

with t4:
    st.subheader("Inventario")
    tabla = st.data_editor(
        st.session_state.inventario, num_rows="dynamic",
        key="inventario_editor", use_container_width=True
    )
    st.session_state.inventario = tabla
    csv = "Producto,Cantidad,Precio RD$\n" + "\n".join(
        f'"{fila.get("Producto") or ""}",{fila.get("Cantidad") or 0},{fila.get("Precio RD$") or 0}'
        for fila in tabla
    )
    st.download_button("Descargar inventario CSV", csv,
                       file_name="inventario_ogexeis.csv", mime="text/csv")

with t5:
    st.subheader("Memoria de conversación")
    st.write(f"Mensajes guardados en esta sesión: {len(st.session_state.chat)}")
    historial = "\n\n".join(
        f"{rol.upper()}: {texto}" for rol, texto in st.session_state.chat
    ) or "Todavía no hay conversaciones."
    st.download_button("Descargar conversación", historial,
                       file_name="memoria_jarvis.txt", mime="text/plain")
    if st.button("Limpiar conversación", key="limpiar_memoria"):
        st.session_state.chat = []
        st.rerun()

with t6:
    st.subheader("OGEXEIS")
    st.write("Acceso al panel de administración de Shopify.")
    st.link_button("Abrir administración", "https://admin.shopify.com/")

# ---------- ENTRADA DE CHAT Y AUDIO ----------
try:
    envio = st.chat_input(
        "Escribe a JARVIS...",
        accept_file="multiple",
        accept_audio=True,
        key="jarvis_input"
    )
except TypeError:
    st.warning("Tu versión de Streamlit no admite audio en el chat. Actualiza requirements.txt.")
    envio = st.chat_input("Escribe a JARVIS...", accept_file="multiple", key="jarvis_input")

if envio:
    adjuntos = list(getattr(envio, "files", []) or [])
    audio = getattr(envio, "audio", None)
    if audio is not None:
        adjuntos.append(audio)
    texto = (getattr(envio, "text", "") or "").strip()
    if not texto and audio is not None:
        texto = "Escucha este audio y responde a lo que digo."
    elif not texto and adjuntos:
        texto = "Analiza el archivo adjunto y explícame su contenido."
    if texto or adjuntos:
        with st.spinner("JARVIS está pensando..."):
            respuesta = consultar_gemini(texto, adjuntos)
        st.session_state.chat.append(("user", texto or "Archivo adjunto"))
        st.session_state.chat.append(("assistant", respuesta))
        st.rerun()
