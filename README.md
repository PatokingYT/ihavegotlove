# ♥ ihavegotlove — Calendario de Adviento Romántico Personalizable

Una aplicación web full-stack para diseñar, personalizar y regalar calendarios de adviento románticos con **editor visual estilo Canva**, **RGB/RGBA Color Picker**, **coloreado parcial de texto**, **animaciones 3D vivas**, **fondos con Imagen / GIF / Video** y **contraseña obligatoria por cada enlace compartido**.

## Características Principales

- **Sistema de Cuentas Completo:** Registro e inicio de sesión (PBKDF2-SHA256 + sesiones en SQLite).
- **Contraseña Obligatoria en cada Enlace (`/c/<slug>`):** Cada calendario que compartas pide su contraseña propia antes de mostrar las sorpresas.
- **Editor Visual Tipo Canva por Día:**
  - Arrastra, redimensiona (8 tiradores), rota, ordena capas, duplica y usa `Ctrl+Z` / `Ctrl+Y`.
  - **RGB / RGBA Color Picker completo** (barras R, G, B, A + cuadro 2D + barra arcoíris + HEX/RGB).
  - **Coloreado parcial de texto:** resalta palabras específicas dentro de cualquier texto y dales su propio color RGB.
  - **Multimedia total:** Fotos Polaroid con filtros, canciones MP3 en vinilo giratorio, grabación de notas de voz desde el micrófono, Spotify/YouTube, videos MP4/WebM, stickers y cupones de amor canjeables.
- **Estética Minimalista Blanca + Animaciones Vivas:**
  - Dashboard estilo Bento en blanco puro y adaptación completa para dispositivos móviles.
  - Tarjetas con Tilt 3D interactivo, efecto máquina de escribir (typewriter), estela de cursor y fondos con Imagen, GIF animado o Video en bucle.

## Ejecutar en Local

```bash
pip install -r requirements.txt
python server.py
```
Abre [http://localhost:8080](http://localhost:8080) (o haz doble clic en `start.bat`).

## Publicar como Página Web Oficial (GitHub + Hosting)

> **Nota importante:** GitHub Pages solo sirve archivos estáticos (HTML/CSS/JS) y no ejecuta Python ni guarda archivos subidos. Para que funcionen las cuentas, contraseñas y multimedia, despliega este repositorio en un servidor Python/Docker conectado a GitHub:

### Opción 1: Railway (Recomendada para guardar SQLite + fotos/videos permanentemente)
1. Sube este proyecto a un repositorio en tu GitHub (`ihavegotlove`).
2. Entra a [railway.app](https://railway.app) → **New Project** → **Deploy from GitHub Repo** → selecciona `ihavegotlove`.
3. En tu servicio, agrega un **Volume** montado en `/data` y crea la variable de entorno `DATA_DIR=/data` (así tus fotos, videos, canciones y cuentas nunca se borran al reiniciar).
4. En **Settings → Networking → Generate Domain** obtendrás tu URL oficial HTTPS (y puedes conectar un dominio propio como `ihavegotlove.com`).

### Opción 2: Render (Gratis con 1 clic desde GitHub)
1. Sube este proyecto a GitHub.
2. Entra a [render.com](https://render.com) → **New** → **Blueprint** → conecta tu repo `ihavegotlove` (detectará automáticamente `render.yaml`).
3. *Nota del plan gratuito de Render:* el disco gratuito se reinicia al dormir/redesplegar; para persistencia permanente de fotos/videos y base de datos añade un Persistent Disk (plan Starter) montado en `/opt/render/project/src/data`.
