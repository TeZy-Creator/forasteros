# FORASTEROS — Vado Negro, 1897

Juego 3D de acción cooperativa local (1 o 2 jugadores) hecho con **Three.js + Vite**.
Mara e Iker solo querían arreglar el eje roto de su carreta. El herrero les pidió las carteras y, cuando dijeron que no, Vado Negro cerró el portón. Ahora tienen que abrirse paso a golpes, ronda tras ronda, hasta el alcalde Bartolo.

> **Nadie sale del pueblo gratis.**

## 🎮 Cómo jugar

```bash
npm install
npm run dev        # http://127.0.0.1:5173
```

Compilar para producción:

```bash
npm run build      # genera dist/
npm run preview    # sirve dist/ en http://127.0.0.1:4173
```

## 🌐 Versión en vivo

**GitHub Pages:** https://tezylover.github.io/forasteros/  
*(Se despliega automáticamente con `npm run deploy`; la primera vez requiere `gh repo create` y habilitar Pages en el repositorio.)*

## 🕹️ Controles

| Acción | Jugador 1 — Mara | Jugador 2 — Iker | Mando |
| --- | --- | --- | --- |
| Mover | `W` `A` `S` `D` | Flechas | Stick izquierdo / cruceta |
| Atacar (combo de 3) | `F` | `,` o `1` (teclado numérico) | `X` / `Cuadrado` |
| Esquivar (invulnerable) | `G` | `.` o `2` (teclado numérico) | `A` / `Cruz` |
| Pausa | `Esc` | — | `Start` |
| Silenciar | `M` | — | — |

**Mandos:** el mando 0 controla a Mara y el mando 1 a Iker. En solitario se juega con las teclas de Mara o con el mando 0.

## 📜 Rondas y armas (campaña de 6 rondas + modo infinito)

| Ronda | Título | Arma |
| --- | --- | --- |
| 1 | El recibimiento | Puños |
| 2 | Leña y rencor | Espada de madera |
| 3 | El turno de las hachas | Hacha del leñador |
| 4 | La turba | Lanza del pozo |
| 5 | Fuego de fragua | Martillo de guerra |
| 6 | El precio del pueblo | Filo de brasas |

**Modo infinito:** rondas sin fin que se generan proceduralmente a partir de la ronda 7. Cada asedio trae más turba y alcaldes de regreso. No hay victoria, solo intentar llegar lo más lejos posible. El récord se guarda en `localStorage` con la clave `forasteros.endless.best`.

- **Enemigos:** vecinos (cuerpo a cuerpo), lanzadores (botellas a distancia), brutos (garrote) y el jefe final.
- **Alcalde Bartolo:** mazazo circular con telegrafía en el suelo, embestida en línea y dos invocaciones de esbirros al 66 % y al 33 % de vida. Al caer, arrastra consigo al resto de la turba.
- **Daño enemigo:** crece de forma progresiva hasta la ronda 13, luego se estanca mientras la vida sigue subiendo.
- **Cooperativo:** si un forastero cae, el otro puede aguantar 7 s hasta que se incorpora solo; si caen los dos a la vez, se acaba la partida. En solitario Mara tiene más vida y recibe menos daño.
- **Entre rondas:** la plaza se despeja, ambos recuperan vida y obtienen el arma siguiente.
- **Frascos:** algunos vecinos sueltan un frasco que cura al recogerlo (desaparece a los 16 s).

## 📊 Gráficos y rendimiento

- Render HDR con postprocesado: bloom, gradación teal/carmesí, viñeta, grano y borde rojo al recibir daño.
- Sombras dinámicas, niebla volumétrica por color, cielo procedural con luna de sangre, estrellas y nubes, y plaza amurallada completa (iglesia, casas, pozo, puesto, carreta, faroles y hogueras).
- El botón **GRÁFICOS** del menú alterna entre *Altos* y *Rendimiento* (menos resolución, sin MSAA y con menos luces). También se puede forzar con `?calidad=rendimiento`.
- Vistas de depuración con `?vista=mapa`, `?vista=personajes` y `?vista=armas`.

## 🏗️ Estructura del proyecto

```
index.html            Menú, HUD, pausa, derrota, victoria y carga
src/main.js           Arranque, bucle de render, carga de fuentes, parámetros de URL
src/game.js           Flujo de partida, rondas, entrada, cámara, IA de spawn y API de depuración
src/ui.js             HUD, barras, cartel de ronda, avisos, números de daño y etiquetas
src/styles.css        Interfaz (western folclórico maldito)
src/core/             Render y cielo, texturas procedurales, VFX y audio sintetizado
src/entities/         Armas, rigs y animaciones, arquetipos y lógica de jugadores/enemigos
src/world/            Kit de construcción, iglesia, casas, atrezo y ensamblaje del pueblo
scripts/              Automatización con Playwright (verificación y capturas)
progreso/             Capturas reales del juego
dist/                 Build de producción (npm run build)
```

## 🧪 Pruebas y capturas

Los scripts usan Playwright con Chrome instalado en `C:/Program Files/Google/Chrome/Application/chrome.exe` y esperan el servidor de desarrollo en `http://127.0.0.1:5173/` (se puede cambiar con la variable `BASE`).

```bash
npm run dev
npm run verify     # 85 comprobaciones funcionales (combate, rondas, jefe, coop, pausa, infinito, audio, UI)
npm run capture    # regenera las imágenes de progreso/
```

`scripts/verify.mjs` cubre: carga del menú, inicio en coop y en solitario, movimiento y ataque con teclado real, combinación de rondas y armas, invocaciones y muerte del jefe, victoria, derrota y reintento, reanimación cooperativa, frascos, pausa, botones de calidad y sonido, vistas de depuración, modo infinito (2P y 1P), progresión de rondas generadas, jefe cíclico, record persistence, y mucho más.

`scripts/capture.mjs` admite `ONLY=X` (o varios dígitos, p. ej. `ONLY=46`) para regenerar solo algunas capturas.

## 📸 Imágenes de progreso

Están en `progreso/` a 1600×900 y son capturas reales del juego renderizado, no ilustraciones:

| Archivo | Contenido |
| --- | --- |
| `01-mapa-vado-negro.png` | Vista aérea de la plaza amurallada, la iglesia y el atrezo |
| `02-habitantes.png` | Mara, Iker, cuatro vecinos y el alcalde Bartolo con sus etiquetas |
| `03-armas.png` | Las seis armas de la progresión en manos de los protagonistas |
| `04-portada.png` | Menú principal con el portón, la iglesia y la luna |
| `05-combate.png` | Combate cooperativo en la ronda 4 con lanzas, HUD y números de daño |
| `06-alcalde-bartolo.png` | Jefe final: telegrafía del mazazo, esbirros y barra de jefe |
| `07-infinito.png` | Modo infinito, ronda 13 generada: HUD "RONDA 13 · INFINITA", título y enemigos |

La generación de arte conceptual con IA no estaba disponible (sin saldo en la API), así que el progreso visual se documenta con renders del propio juego.

## 🎵 Notas

- Los rótulos, nombres y textos están en español.
- El audio es 100 % sintetizado con **Tone.js** (licencia MIT): música adaptativa por rondas, golpes, gruñidos, campanas, viento y pad drone; se activa con el primer clic o pulsación.
- `window.__game` y `window.__sys` quedan expuestos para depuración y para los scripts de pruebas.
- Arte de personajes: geometría densa con mapas de bump procedurales tejidos, curtidos, piel, cabello, barbas, sombreros, aretes, plumas, borlas, botones, remaches, faldones, satchel (bolsillo), etc.
- Modo infinito: 4 tarjetas en el menú (2P, 1P), récord en localStorage, round 6+ generados por `makeEndlessRound(i)`, boss every 4 tier, daño enemigo estancado tras la ronda 13, vida que sigue creciendo, `maxAlive` y `spawnInterval` que escalan con el tier, arma siempre `ember`.
- GitHub Pages: `vite.config.js` con `base: '/forasteros/'`; despliegue con `gh-pages -d dist`; repositorio público `TeZy-Creator/forasteros`.

## 📦 Dependencias

- `three` ^0.188.0 (MIT)
- `tone` ^15.1.22 (MIT) — audio sintetizado y procedural
- `gh-pages` ^6.3.0 (MIT) — despliegue a GitHub Pages
- `@fontsource/alfa-slab-one` ^5.3.1 (OFL-1.1) —isplay font
- `@fontsource/barlow-condensed` ^5.3.1 (OFL-1.1) — HUD font
- `@fontsource/special-elite` ^5.3.1 (Apache-2.0) — narrativa font
- `playwright` ^1.66.1 (Apache-2.0) — pruebas automatizadas
- `vite` ^8.4.6 (MIT) — build tool