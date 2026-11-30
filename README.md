# EVORA Studio

A static marketing site for EVORA Studio, built with HTML, CSS, and JavaScript.

## Project files

- `index.html` — page markup, styling, interactions, and contact form.
- `assets/images/` — site photography and visual assets.

## Live site

[Open EVORA Studio](https://evora-publish.vercel.app/)

The Vercel project is connected to this repository's `main` branch and deploys new commits automatically. No build step is required.

## Dentro del avión (`/aviones/`)

Explorador 3D de un avión de pasillo único, de la cabina de mando al galley y los baños traseros. Está hecho con Three.js (incluido en `aviones/vendor/`, sin paso de build) y funciona como página estática.

- **Recorrido**: primera persona. W A S D para caminar, arrastrar para mirar, joystick en móvil, y 7 paradas guiadas.
- **Vista en corte**: el avión visto desde fuera, con el techo recortado.
- 17 puntos de información numerados, y un plano clicable.

El interior es un modelo genérico y procedural (`aviones/main.js`). Los textos de las paradas y los puntos están en `aviones/data.js`.

