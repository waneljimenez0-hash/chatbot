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

## WhatsApp

La PWA puede abrir WhatsApp con `wa.me/<numero>?text=<mensaje>`. Esta integración no envía mensajes automáticamente: el dueño confirma cada mensaje desde WhatsApp.

## Alexa

Alexa requiere una cuenta, un Alexa Developer Skill y un servidor HTTPS público. Amazon no ofrece acceso directo a datos locales del teléfono. Para completar Alexa hay que crear una Skill y conectar el servidor mediante API.

## Publicación GitHub Pages

1. Crea un repositorio público o privado.
2. Sube `tienda-app`.
3. Activa Pages desde `Settings > Pages`.
4. En `Branch`, selecciona la rama principal y la carpeta `/` o `/docs`.
