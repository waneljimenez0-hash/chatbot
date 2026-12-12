# Jarvis Tienda PWA

Esta aplicación funciona sin claves ni servicios pagados. Los datos quedan en el teléfono.

## Abrir y instalar en Android

1. Publica esta carpeta en un sitio HTTPS, por ejemplo GitHub Pages.
2. Abre la dirección en Chrome para Android.
3. Pulsa el menú de Chrome y selecciona `Instalar aplicación` o `Agregar a pantalla principal`.

## Ejecutar localmente

```bash
cd /root/tienda-app
python3 -m http.server 8080
```

Abre `http://localhost:8080` en el teléfono solo si está en la misma red. Para instalar como PWA se recomienda HTTPS.

## Gemini, Shopify y respuesta automática por WhatsApp

La app móvil se sirve como sitio estático. Para que Gemini responda con lenguaje natural y WhatsApp conteste automáticamente, se necesita el backend privado que está en `whatsapp-backend/`. No pegues claves en el código, en el navegador ni en este chat.

### Publicar el backend en Render

1. En Render crea un **New Web Service** desde el repositorio `waneljimenez0-hash/chatbot`, rama `main`.
2. Usa **Root Directory** `whatsapp-backend`, runtime Python, **Build Command** `pip install -r requirements.txt` y **Start Command** `python server.py`.
3. En **Environment**, agrega los valores siguientes. Los valores marcados como secretos se obtienen en las plataformas correspondientes; nunca los compartas en el chat:

| Variable | Valor |
|---|---|
| `GEMINI_API_KEY` | Clave de Gemini API de Google AI Studio. La disponibilidad gratuita tiene límites que pueden cambiar. |
| `GEMINI_MODEL` | `gemini-2.5-flash` |
| `JARVIS_INSTRUCTIONS` | Reglas de respuesta del negocio; opcional. |
| `STORE_KNOWLEDGE` | Horarios, entregas, pagos, cambios y otra información confirmada del negocio. |
| `SHOPIFY_STORE_DOMAIN` | `ogexeis.myshopify.com` |
| `SHOPIFY_ACCESS_TOKEN` | Token privado de una app Shopify con permiso `read_products`. **Secreto.** |
| `SHOPIFY_API_VERSION` | `2026-07` |
| `WHATSAPP_TOKEN` | Token de WhatsApp Cloud API. **Secreto.** |
| `WHATSAPP_PHONE_NUMBER_ID` | ID del número que muestra Meta. |
| `WHATSAPP_VERIFY_TOKEN` | Frase aleatoria que tú eliges y volverás a usar en Meta. **Secreto.** |
| `WHATSAPP_APP_SECRET` | App Secret de Meta. **Secreto.** |
| `WHATSAPP_GRAPH_VERSION` | Versión vigente de Graph API indicada por Meta, por ejemplo `v25.0`. |
| `ALLOWED_ORIGINS` | `https://chatbot-l82o.onrender.com` |

4. Después del despliegue, Render mostrará la URL del backend. En la app abre **Ajustes > Conectores**, pega esa URL en **URL del backend seguro**, guarda y pulsa **Probar conexión**.
5. En Meta Developers configura el webhook con `https://TU-BACKEND.onrender.com/webhook`, usa el mismo `WHATSAPP_VERIFY_TOKEN`, guarda y suscribe el campo **messages**.
6. Verifica desde Meta con un mensaje de prueba. WhatsApp Cloud API exige que la cuenta, número, permisos y webhook estén aprobados/configurados por Meta.

### Información para enseñarle a Jarvis

En **Ajustes > Información del negocio para Gemini** escribe solo datos confirmados: horarios, zonas de entrega, métodos de pago, cambios y estilo de atención. Esa información se guarda en el teléfono y se envía al backend junto con la pregunta. Para que también la use WhatsApp, agrega esos mismos hechos a `STORE_KNOWLEDGE` en Render. El servicio no guarda conversaciones como memoria y no aprende por sí solo; actualiza esas instrucciones o ejemplos cuando cambie la información.

### Shopify

La app consulta los productos activos de Shopify desde el backend; no expone el token en la app pública. Para subir o editar productos de forma automática aún hace falta habilitar permisos de escritura y aprobación explícita; por ahora, las respuestas de clientes solo consultan el catálogo.

### Privacidad y límites

Los mensajes de voz escritos/transcritos y las preguntas se envían a Google Gemini si conectas el backend. Los mensajes entrantes de WhatsApp se procesan por Gemini y el catálogo de Shopify. No se guarda historial de clientes. El endpoint de chat tiene un límite diario local de 100 consultas y límite por IP. Los planes gratuitos pueden cambiar, tener cuotas, y los servicios gratuitos de Render pueden dormir entre solicitudes.

## Alexa

Alexa requiere una cuenta, un Alexa Developer Skill y un servidor HTTPS público. Amazon no ofrece acceso directo a datos locales del teléfono. Para completar Alexa hay que crear una Skill y conectar el servidor mediante API.

## Publicación GitHub Pages

1. Crea un repositorio público o privado.
2. Sube `tienda-app`.
3. Activa Pages desde `Settings > Pages`.
4. En `Branch`, selecciona la rama principal y la carpeta `/` o `/docs`.
