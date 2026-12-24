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

**GitHub Pages:** https://tezy-creator.github.io/forasteros/  
*(Se actualiza con `npm run deploy`, que compila y publica `dist/` en la rama `gh-pages`.)*

## 🕹️ Controles

| Acción | Jugador 1 — Mara | Jugador 2 — Iker | Mando |
| --- | --- | --- | --- |
| Mover | `W` `A` `S` `D` | Flechas | Stick izquierdo / cruceta |
| Atacar (combo de 3) | `F` | `,` o `1` (teclado numérico) | `X` / `Cuadrado` |
| Esquivar (invulnerable) | `G` | `.` o `2` (teclado numérico) | `A` / `Cruz` |
| Pausa | `Esc` | — | `Start` |
| Silenciar | `M` | — | — |

**Mandos:** el mando 0 controla a Mara y el mando 1 a Iker. En solitario se juega con las teclas de Mara o con el mando 0.

**Pantallas táctiles:** en móvil y tableta aparecen un joystick virtual, botones de **atacar**, **esquivar** y **pausa**. Los controles táctiles solo se muestran en dispositivos con pantalla táctil durante la partida.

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

Un solo render Three.js (WebGL 2, PBR con `MeshStandardMaterial`, entorno HDR/IBL procedural, ACES, sombras, AO selectivo y postprocesado) con cuatro niveles de calidad y un modo automático. Las texturas PBR (color, normal, rugosidad y oclusión) se generan con **Blender** y el empedrado de la plaza usa relieve real en la geometría.

| Nivel | Resolución de render | Sombras | AO / reflejos | Postprocesado | Partículas / vegetación / niebla / antorchas |
| --- | --- | --- | --- | --- | --- |
| **ULTRA** | 1.0× (DPR hasta 2, MSAA 4×) | 2048, PCF | AO por contacto, reflejos HDR 100 % | Bloom, gradación, grano, viñeta, CA suave | 100 % / 100 % / 100 % / 6 |
| **ALTO** | 1.0× (DPR hasta 1.5, MSAA 2×) | 1536, PCF | AO por contacto, reflejos 80 % | Bloom y gradación | 85 % / 75 % / 80 % / 6 |
| **BALANCEADO** | 0.9× (DPR hasta 1.25, sin MSAA) | 1024, PCF | Sin AO, reflejos 50 % | Bloom suave y gradación | 65 % / 50 % / 55 % / 4 |
| **RENDIMIENTO** (LOW) | 0.68× (DPR 1) | 512, sombra básica | Sin AO, sin reflejos | Solo gradación (sin bloom ni grano) | 35 % / 25 % / 25 % / 3 |

- **Modo automático (por defecto):** el nivel inicial sale solo de pistas del dispositivo (memoria, pantalla táctil). Después, el ajuste se decide con tiempos de frame reales medidos con `requestAnimationFrame`: ventanas de 1,2 s, percentil 95, histéresis, rachas de ventanas buenas o malas y tiempos de espera entre cambios. Si el rendimiento baja, avisa con «Gráficos ajustados: …». No usa el modelo de GPU ni el user-agent para decidir los cambios.
- **Botón GRÁFICOS del menú:** AUTOMÁTICO → ULTRA → ALTO → BALANCEADO → RENDIMIENTO → AUTOMÁTICO.
- **URL:** `?calidad=ultra|alto|balanceado|rendimiento|auto` fija el nivel (también acepta `high`, `balanced`, `low`, `bajo`, `medio`…). `?fps=1` muestra un contador de FPS y milisegundos.
- **Vistas de depuración:** `?vista=mapa`, `?vista=personajes` y `?vista=armas`.
- **Texto y efectos:** HDR con bloom, gradación teal/carmesí, viñeta y borde rojo al recibir daño; sombras dinámicas, niebla por color, cielo procedural con luna de sangre, estrellas y nubes, y plaza amurallada completa.
- **Qué cambia cada nivel:** resolución de render, DPR, tipo y resolución de sombra, oclusión ambiental de contacto, reflejos (mapa de entorno y agua/charco), postprocesado, densidad de partículas, vegetación, niebla, luces de antorcha, capa lejana (LOD), complejidad del shader de cielo, anisotropía de texturas y mapas de detalle de superficie (bump/normal y rugosidad; en RENDIMIENTO se desactivan).

### Hecho con Blender

Los mapas de superficie se generan con **Blender 5.4 en modo sin interfaz** (`scripts/blender/generate_pbr.py`, Python + numpy dentro de Blender). El script construye campos de altura procedurales y tileables (adoquines, tierra, hierba, sillería, tablones, teja curva, lino, revoco, paja, cuero, piel, pelo, metal y agua) y de ellos deriva color base, mapa normal en espacio tangente, rugosidad, oclusión ambiental y altura de desplazamiento. Los 45 archivos (~7,3 MB) se guardan en `public/textures/` y los carga `src/core/pbr.js`.

```bash
blender --background --python scripts/blender/generate_pbr.py
```

- **Suelo con profundidad real:** el empedrado es una malla de 220×84 segmentos desplazada con el mapa de altura de Blender, así que las piedras tienen volumen, sombras y normales propias; encima lleva color, normal, rugosidad y oclusión a 1024/512 px. La tierra y la hierba usan sus propios mapas normales y de rugosidad, y los charcos reflejan con un mapa normal de ondas en movimiento.
- **Mundo:** piedra, madera, teja, revoco, lino, paja y metal usan sus mapas PBR con color, normal, rugosidad y oclusión en lugar de los antiguos mapas de canvas.
- **Personajes y enemigos:** cada categoría de material (tela, cuero, piel, pelo, paja, metal) usa mapas normales y de rugosidad de Blender; además se añadieron rasgos modelados (mandíbula, pómulos, cuencas, párpados, fosas nasales, labios, orejas con hélice, mechones de pelo y barba, dedos en dos falanges con nudillos y uñas, pliegues de ropa, cordones y suela de las botas, remaches del cinturón) y un sombreado suave por vértice que oscurece las zonas bajas de cada pieza. Las armas también usan mapas normales y de rugosidad.
- No hay modelos externos: todo el arte sigue siendo procedural y el rig/animation de Three.js no cambió.

### Optimizaciones aplicadas

- Mundo estático fusionado por material: la aldea pasa de 2806 a ~258 mallas (137 lotes) y la capa lejana de 110 a 5.
- Brillos decorativos (ventanas, faroles, braseros): 143 sprites → un solo `Points` aditivo.
- Personajes: los materiales por color se consolidan en ~7 materiales por categoría con color por vértice, y cada articulación rígida se fusiona en una sola malla por categoría; el mayor detalle geométrico y los mapas normales no añaden llamadas de dibujo.
- Vegetación con `InstancedMesh` y LOD, shader de cielo con complejidad variable, entorno HDR generado con PMREM, partículas con tope de tamaño y densidad escalable, HUD limitado a ~12,5 Hz.
- Recursos con liberación explícita (geometrías fusionadas, materiales y armas al destruir enemigos).

### Rendimiento medido

Escritorio real: **AMD Radeon RX 550 4 GB**, Chrome headless 1600×900, DPR 1, vía `npm run benchmark` (ventanas de 5 s en menú y 8 s en partida). Medida tras añadir los mapas PBR de Blender y la nueva geometría:

| Nivel | Menú FPS | Partida FPS | 1 % low partida | p95 partida | CPU JS/frame | Draw calls | Triángulos |
| --- | --- | --- | --- | --- | --- | --- | --- |
| ULTRA | 46.0 | 38.6 | 20 | 49.9 ms | 2.4 ms | 588 | 1,26 M |
| ALTO | 50.2 | 41.1 | 20 | 35.8 ms | 2.8 ms | 579 | 1,27 M |
| BALANCEADO | 60.1 | 56.0 | 29.2 | 32.7 ms | 2.1 ms | 572 | 1,25 M |
| RENDIMIENTO | 60.2 | 54.1 | 29.2 | 17.7 ms | 1.9 ms | 565 | 1,24 M |
| AUTOMÁTICO | — | 60 | — | — | — | — | Terminó en RENDIMIENTO |
| AUTOMÁTICO | — | 60 | — | — | — | — | Terminó en RENDIMIENTO |

- Memoria JS: 70–83 MB (antes 47–67 MB; los mapas PBR añaden ~10–15 MB de texturas en GPU/CPU). Arranque: 3,1–6,9 s; 9,7 s la primera vez (carga de los 45 archivos de `public/textures/` y caché de shaders vacía).
- La medida se hizo con el equipo en uso (otras ventanas de Chrome abiertas en el mismo escritorio), igual que la ronda anterior con carga; por eso ULTRA/ALTO dan 38,6–41,1 fps y BALANCEADO/RENDIMIENTO 54–56 fps. El modo automático bajó de BALANCEADO a RENDIMIENTO a los 3,5 s y se quedó en 60 fps. Los valores dependen de la carga del equipo; en una medición previa con el equipo más libre, BALANCEADO y RENDIMIENTO daban ~59 fps.
- Los triángulos en partida suben a ~1,25 M por la geometría extra de personajes (antes no se medía este dato en la tabla); el coste de CPU JS por frame sigue en 2–3 ms.
- El tiempo de GPU no se reporta porque el navegador no lo expone de forma fiable; la columna de CPU es el tiempo JS del frame.
- **Móvil:** solo hay emulación (misma máquina, Chrome con CPU ralentizada ×4 y ventana 844×390 a DPR 2,5 vía `npm run benchmark:mobile`). Tras los mapas PBR dio 27–30 fps de media en partida (p95 de 67–83 ms, CPU JS 8,7–9,7 ms) en los niveles fijos; el modo automático terminó en BALANCEADO (54 fps en su ventana de medida). La emulación frena la CPU pero no la GPU, así que no predice el rendimiento de un teléfono real. **No se probó en ningún Android físico**; tampoco hay medida en portátil con GPU integrada.
- **Texturas Blender:** los mapas PBR (45 archivos, ~7,3 MB) se cargan una vez al arrancar; el empedrado suma ~18,5 k vértices con relieve real. Los mapas normales se desactivan en RENDIMIENTO y los tiempos de carga/GPU varían según el equipo.

## 🏗️ Estructura del proyecto

```
index.html            Menú, HUD, pausa, derrota, victoria y carga
src/main.js           Arranque, bucle de render, carga de fuentes, parámetros de URL
src/game.js           Flujo de partida, rondas, entrada, cámara, IA de spawn y API de depuración
src/ui.js             HUD, barras, cartel de ronda, avisos, números de daño y etiquetas
src/styles.css        Interfaz (western folclórico maldito)
src/core/             Render y cielo, texturas de efecto, carga PBR, VFX y audio sintetizado
src/entities/         Armas, rigs y animaciones, arquetipos y lógica de jugadores/enemigos
src/world/            Kit de construcción, iglesia, casas, atrezo y ensamblaje del pueblo
public/textures/      Mapas PBR generados con Blender (color, normal, rugosidad, oclusión, altura)
scripts/blender/      Generador de texturas PBR ejecutado con Blender sin interfaz
scripts/              Automatización con Playwright (verificación, capturas y benchmark)
progreso/             Capturas reales del juego
dist/                 Build de producción (npm run build)
```

## 🧪 Pruebas y capturas

Los scripts usan Playwright con Chrome instalado en `C:/Program Files/Google/Chrome/Application/chrome.exe` y esperan el servidor de desarrollo en `http://127.0.0.1:5173/` (se puede cambiar con la variable `BASE`).

```bash
npm run dev
npm run verify     # 85 comprobaciones funcionales (combate, rondas, jefe, coop, pausa, infinito, audio, UI)
npm run capture    # regenera las imágenes de progreso/
npm run benchmark        # FPS por nivel en escritorio (Chrome headless 1600×900)
npm run benchmark:mobile # emulación móvil (CPU ×4, DPR 2,5)
```

Los benchmarks guardan capturas equivalentes por nivel, `results.json` y el resultado del modo automático en `%TEMP%/forasteros-bench/desktop` y `%TEMP%/forasteros-bench/mobile-emulated`.

`scripts/verify.mjs` cubre: carga del menú, inicio en coop y en solitario, movimiento y ataque con teclado real, combinación de rondas y armas, invocaciones y muerte del jefe, victoria, derrota y reintento, reanimación cooperativa, frascos, pausa, botones de calidad y sonido, vistas de depuración, modo infinito (2P y 1P), progresión de rondas generadas, jefe cíclico, record persistence, y mucho más.

Las texturas PBR ya están incluidas en `public/textures/`; para regenerarlas hace falta Blender instalado y ejecutar el comando de la sección «Hecho con Blender».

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