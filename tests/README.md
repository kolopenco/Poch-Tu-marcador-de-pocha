# Pruebas

- `node tests/engine.test.js`: reglas, puntos, desempates y copias (web).
- **Grupos en la web, con varios móviles simulados** (Playwright para Python): lanzar en segundo plano `node tests/mock-firebase.js 8792` y `python3 -m http.server 8791 --bind 127.0.0.1` dentro de `web/`; después, dentro de `tests/moviles/`, `python3 grupos.py`, `python3 grupos2.py` y `python3 conv.py`.
- **Lógica de Android sin SDK**: `sh tests/java/run.sh <carpeta de JSON-java>` (código de github.com/stleary/JSON-java), con el simulador en el puerto 8792. Compara 4.000 partidas al azar con la web y prueba los grupos y las copias.
