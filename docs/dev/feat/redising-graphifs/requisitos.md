---
id: requisitos
rama: feat/redising-graphifs
---

# Requisitos: Órbita Titán v2 (Rediseño Gráfico y Sistémico)

## 1. Objetivo y alcance

### Objetivo
Llevar Órbita Titán (Phaser 3.90 + Vite + TypeScript) a la versión 2, incorporando dirección visual de pixel art táctico de ciencia ficción, escalado y progresión v2 limpia, evolución sistémica, tres mecánicas nuevas, sensación de juego (*game feel*) mejorada y experiencia de usuario adaptativa para móvil y escritorio.

### Alcance (In / Out)
- **In:**
  - Dirección visual de pixel art táctico con arena lógica de `900×600` (`types.ts:501-502`), rejilla de arte de `450×300` (1 px de arte = 2 unidades lógicas), renderizado a escala 2× con `pixelArt: true`, `roundPixels: true`, filtro `NEAREST` y paleta oficial aprobada en `assets/concept-art/orbita-titan-visual-direction-board.png` reemplazando los colores previos de `PALETTE` y `PLANETS`.
  - Integración de 6 efectos visuales de compilación (*build-time*) exportados como atlas `.png` + `.json` desde `pixelfx` bajo `assets/`: `vfx-allied-laser-bolt`, `vfx-enemy-plasma-shot`, `vfx-reactor-explosion`, `vfx-deflector-implosion`, `vfx-ion-zap-hit` y `vfx-loot-collect-burst`.
  - Escalado y progresión v2 con 5 mejoras núcleo sin límite superior según la fórmula `cost(lv) = round(baseCost * growth^lv)` (crecimiento de `1.18` para daño de cañón, cadencia y dron de apoyo; `1.16` para casco de escudo y reactor imán). Saltos multiplicativos de ×2.0 en los niveles 10, 20, 30, 40 y 50.
  - Reactor Magnético que sustituye la capacidad de bodega y la autoventa, aportando `+18 px` de radio de imán y `+12%` de valor de orbe por nivel, con auto-refinado desbloqueado al nivel 5 y sobremarcha activa.
  - Seis sectores con curvas de puntos de impacto (HP) y créditos, umbrales de jefe (`20 + 5*(s-1)` bajas), botón manual de invocación de jefe y Prestigio v2 (*Salto Hiperespacial*) con Fragmentos de Singularidad (FS) y árbol de 4 nodos (*Eco de Flota*, *Capacitor Doble*, *Resonancia Crítica*, *Acelerador*). Guardado limpio en formato `astro-incremental-save-v2` (`localStorage`).
  - Cinco niveles de chasis de estación según los niveles totales (T1 Sonda Orbital, T2 Corbeta de Defensa, T3 Crucero Titán con láser de defensa puntual cada 4.0 s, T4 Acorazado Estelar y T5 Estación Singularidad).
  - Seis sectores con modificadores ambientales (*Cinturón de Hierro*, *Viento Magnético*, *Descarga Estática*, *Llamarada Solar*, *Pozo de Gravedad*, *Distorsión Temporal*) y dos eventos tácticos operativos (*Convoy Dorado* y *Nodos de Sobrecarga*).
  - Tres mecánicas nuevas: jefes con 2–3 puntos débiles destructibles y Fase 2 con rayo telegrafiado de 1.2 s contrarrestable con Pulso Deflector; 3 formaciones de flota (*Vanguardia*, *Escolta*, *Enjambre*); y barra Nova Orbital (0–100%) con barrido de 360°, atracción 3× y cámara lenta de 0.6× durante 2.0 s.
  - Sensación de juego con sacudida por trauma (`trauma ∈ [0,1]`, decaimiento de `1.8/s`, desplazamiento de `14 px * trauma^2`), hit-stop de 28 a 95 ms, retroceso de nave con muelle (`k=180, d=18`), destello de impacto de 60 ms, muerte de jefe en 3 explosiones escalonadas, escala pentatónica en orbes, polifonía de disparos ≤ 4 y atenuación (*ducking*) de -4 dB en alertas y Nova.
  - Adaptabilidad de interfaz con punto de corte de diseño `LAYOUT_BREAKPOINT_PX` en `768`, layout vertical (*portrait*) con arena superior del 52%, franja central de 64 px con botones táctiles de `48×48 px` y cajón inferior desplegable (40%–65%), layout horizontal (*landscape*) con arena del 66% y panel lateral compacto del 34%, objetivos táctiles mínimos de `44×44 px`, áreas seguras y HUD dirigido por eventos (`resources:changed`, `boss:updated`, `cooldowns:tick` a 10 Hz).
- **Out:**
  - Compatibilidad obligatoria con los archivos de guardado antiguos (`astro-incremental-save-v1`).
  - Multijugador en red o modo cooperativo en línea.
  - Soporte para motores distintos a Phaser 3.90.

---

## 2. Requisitos numerados y verificables

| ID | Bloque | Descripción | Criterio de verificación manual | Datos personales | Estado |
|---|---|---|---|---|---|
| **R1** | Dirección visual | Rejilla lógica de `900×600` px, arte de `450×300`, `pixelArt: true`, `roundPixels: true`, `NEAREST`, paleta de `assets/concept-art/orbita-titan-visual-direction-board.png` y 6 efectos visuales estáticos exportados desde `pixelfx`. | 1. Abre el juego. 2. Comprueba el renderizado a escala 2× con filtro `NEAREST`. 3. Valida la carga de los 6 atlas de efectos visuales sin errores en consola. | No | Borrador |
| **R2** | Escalado y progresión | 5 mejoras sin límite superior con crecimiento exponencial (`growth^lv`), multiplicadores de ×2.0 en múltiplos de 10 niveles, Reactor Magnético, 6 sectores con curvas v2, botón de invocación de jefe y Prestigio v2 con guardado `astro-incremental-save-v2`. | 1. Compra mejoras y verifica el incremento exponencial del coste. 2. Realiza un Salto Hiperespacial y comprueba el almacenamiento del guardado v2 en `localStorage`. | No | Borrador |
| **R3** | Evolución sistémica | 5 niveles de chasis de estación según niveles totales, 6 sectores con modificadores ambientales y 2 eventos tácticos operativos (*Convoy Dorado* y *Nodos de Sobrecarga*). | 1. Sube de nivel los módulos para desbloquear el Crucero Titán (T3). 2. Comprueba que el láser de defensa puntual dispara cada 4.0 s. 3. Valida la activación de los modificadores de sector. | No | Borrador |
| **R4** | Nuevas mecánicas | Jefes con 2–3 puntos débiles y Fase 2 con rayo de 1.2 s, 3 formaciones de flota (*Vanguardia*, *Escolta*, *Enjambre*) y barra Nova Orbital (0–100%) con barrido de 360°. | 1. Destruye los puntos débiles del jefe y comprueba la transición a Fase 2. 2. Cambia la formación de la flota. 3. Activa la Nova Orbital y comprueba la cámara lenta. | No | Borrador |
| **R5** | Sensación y audio | Sacudida por trauma (`trauma^2`), hit-stop de 28 a 95 ms, retroceso con muelle, destello de 60 ms, explosiones de jefe escalonadas y atenuación de audio de -4 dB. | 1. Derrota a un enemigo élite y observa el hit-stop. 2. Dispara el cañón y verifica la polifonía de audio y el retroceso de la nave. | No | Borrador |
| **R6** | Interfaz adaptativa | Layout vertical y horizontal con punto de corte en `768` px, objetivos táctiles mínimos de `44×44 px`, áreas seguras y HUD dirigido por eventos a 10 Hz. | 1. Cambia el ancho de ventana por debajo y por encima de `768` px. 2. Verifica la conmutación entre diseño vertical y horizontal y el funcionamiento del cajón desplegable. | No | Borrador |

---

## 3. Módulos afectados
- `src/features/orbita-titan/game/`: tipados (`types.ts`), fórmulas de progresión (`formulas.ts`), entidades (`entities.ts`), motor principal (`engine.ts`) y gestión de guardado v2.
- `src/features/orbita-titan/phaser/`: renderizado de arena (`ArenaRenderer.ts`), escena de control (`ControlPanelScene.ts`), cabecera (`PanelHeader.ts`), diseño adaptable (`layout.ts`) y pestañas del HUD (`tabs/`).
- `assets/`: recursos gráficos, sprites y atlas de efectos de la librería `pixelfx`.

---

## 4. Criterios de aceptación verificables
1. **Renderizado Pixel Art**: El juego arranca con `pixelArt: true`, `roundPixels: true` y filtro `NEAREST`, mostrando la arena lógica de `900×600` px.
2. **Progresión sin Techo**: Las mejoras incrementan su coste según la fórmula exponencial y otorgan un multiplicador de ×2.0 en cada hito de 10 niveles.
3. **Evolución y Modificadores**: La estación evoluciona al nivel T3 activando el láser de defensa puntual, y los sectores aplican correctamente sus modificadores ambientales.
4. **Combate de Jefes y Nova**: Los jefes exponen puntos débiles destructibles y activan la Fase 2 con rayo telegrafiado, mientras que la barra Nova ejecuta el barrido de 360°.
5. **Interfaz Adaptativa**: La interfaz conmuta entre diseño vertical y horizontal según el límite de `768` px, cumpliendo los tamaños mínimos táctiles de `44×44 px`.
