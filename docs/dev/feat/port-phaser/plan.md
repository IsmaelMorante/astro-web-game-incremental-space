---
id: plan
rama: feat/port-phaser
estado: aprobado
responsable: Ismael
---

# Plan de Hitos: Migración de Órbita Titán a Phaser

## Prerrequisito de usuario

Al cerrar H1.1, el usuario ejecuta `pnpm install` para instalar `vite` y `phaser@^3.90.0` y regenerar `pnpm-lock.yaml`.

## Hitos

### H1 Base Vite + TypeScript + Phaser y limpieza heredada
- Estado: hecho
- Traza: R1, R4, R11, R12
- Criterio: `pnpm test` pasa sin Astro ni React tras ejecutar `pnpm install`.
- Objetivo: sustituir Astro, React y Tailwind por Vite + TypeScript + Phaser, retirar módulos heredados y desacoplar el motor de Canvas 2D.
- Frontera: el cambio de stack y la limpieza bloquean el compilador y las pruebas; se cierran antes de crear escenas Phaser.
- Depende de: ninguno · Cota: 8 ficheros clave (más bajas de carpetas heredadas), 4 subhitos

#### H1.1 Configuración de Vite, TypeScript y entrada HTML (`gamedev`)
- GOAL: migrar la configuración del proyecto a Vite + TypeScript + Phaser `^3.90.0`.
- OUTCOME: R1, R12.
- SCOPE: `package.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `index.html`.
- CONSTRAINTS: P1-P8; `base: '/astro-web-game-incremental-space/'`; Google Fonts (`Oxanium`, `DM Sans`, `JetBrains Mono`) en `index.html`; scripts `dev`, `check: "tsc --noEmit"`, `build: "tsc --noEmit && vite build"`, `test: "vitest run"`; no ejecutar `pnpm install` (prerrequisito de usuario justo tras H1.1).
- ACCEPTANCE: los ficheros declaran `vite`, `phaser@^3.90.0`, `typescript` y `vitest` sin Astro, React, Tailwind ni `lucide-react`.
- VERIFY: `node -e "const p=require('./package.json'); if(p.dependencies.astro||p.dependencies.react||!p.dependencies.phaser) process.exit(1)"`

#### H1.2 Retirada de Astro, React y módulos heredados (`gamedev`)
- GOAL: eliminar la capa Astro/React y los módulos heredados desconectados.
- OUTCOME: R1.
- SCOPE: `astro.config.mjs`, `src/pages/index.astro`, `src/pages/__tests__/index.test.ts`, `src/layouts/Layout.astro`, `src/styles/orbita-titan.css`, `src/components/`, `src/engine/`, `src/persistence/`, `src/render/`, `src/ui/`, `src/audio/`, `src/__tests__/`, `src/features/orbita-titan/OrbitTitanGame.tsx`, `src/features/orbita-titan/components/`.
- CONSTRAINTS: P1-P8; conservar intacto `src/features/orbita-titan/game/` (salvo `renderer.ts` en H1.3).
- ACCEPTANCE: solo permanece el núcleo `src/features/orbita-titan/game/` bajo `src/`.
- VERIFY: `node -e "const fs=require('fs'); for(const p of ['astro.config.mjs','src/pages','src/layouts','src/styles','src/audio','src/__tests__','src/features/orbita-titan/OrbitTitanGame.tsx']) if(fs.existsSync(p)) process.exit(1)"`

#### H1.3 Desacoplamiento de `engine.ts` respecto a `renderer.ts` (`gamedev`)
- GOAL: exponer `getRenderFrameState()` en `SpaceGameEngine` y retirar `engine.render()` y `renderer.ts`.
- OUTCOME: R1, R4.
- SCOPE: `src/features/orbita-titan/game/types.ts`, `src/features/orbita-titan/game/engine.ts`, `src/features/orbita-titan/game/renderer.ts`.
- CONSTRAINTS: P1-P8; mantener simulación pura en TypeScript sin importar Phaser ni Canvas 2D.
- ACCEPTANCE: `engine.ts` no importa `renderer.ts`, elimina `render()` y devuelve `RenderFrameState` completo.
- VERIFY: `node -e "const fs=require('fs'); const s=fs.readFileSync('src/features/orbita-titan/game/engine.ts','utf8'); if(s.includes('./renderer')||fs.existsSync('src/features/orbita-titan/game/renderer.ts')) process.exit(1)"`

#### H1.4 Adaptación de pruebas adversariales sin Astro ni React (`qa`)
- GOAL: adaptar `tests/orbita-titan/adversarial-h6.test.ts` al stack Vite + Phaser y ejecutar la suite.
- OUTCOME: R11, R12.
- SCOPE: `tests/orbita-titan/adversarial-h6.test.ts`.
- CONSTRAINTS: P1-P8; Depende de: H1.3 y `pnpm install` ejecutado por el usuario tras H1.1; conservar validaciones de `SaveDataV1` y dependencias excluidas.
- ACCEPTANCE: todas las pruebas de `tests/orbita-titan/` pasan sin depender de Astro ni React.
- VERIFY: `pnpm test`

---

### H2 Arranque Phaser, contrato de escenas, entrada y escena TITLE
- Estado: hecho
- Traza: R1, R2, R3, R7, R9, R10
- Criterio: `pnpm test` pasa con las pruebas de `layout.ts` e `InputRouter.ts` en verde.
- Objetivo: montar Phaser con `Phaser.Scale.RESIZE`, definir el puente entre escenas, el enrutador de teclado puro y la escena `TITLE`.
- Frontera: el contrato de coordinación, la geometría responsiva y la precedencia de teclado fijan la base común antes de crear `GameScene`, el panel y los modales.
- Depende de: H1 · Cota: 8 ficheros, 3 subhitos

#### H2.1 Arranque Phaser, layout responsivo, puente de escenas e `InputRouter` (`gamedev`)
- GOAL: crear el punto de entrada Phaser, el cálculo de layout, el contrato de coordinación entre escenas y el enrutador de teclado puro.
- OUTCOME: R1, R7, R9.
- SCOPE: `src/main.ts`, `src/features/orbita-titan/phaser/layout.ts`, `src/features/orbita-titan/phaser/sceneBridge.ts`, `src/features/orbita-titan/phaser/InputRouter.ts`.
- CONSTRAINTS: P1-P8; esperar `document.fonts.ready` antes de crear `Phaser.Game`; `Phaser.Scale.RESIZE`; breakpoint `640px`; ocultar panel en `TITLE`; `sceneBridge.ts` coordina `TitleScene`, `GameScene`, `ControlPanelScene` y `ModalScene`; `InputRouter.ts` en TypeScript puro sin importar Phaser (precedencia exacta: `Reset`/`Prestige` bloquean todo salvo `Esc`; `TalentDraft` captura `1/2/3` y bloquea `Esc`/posturas; `Esc` en `VICTORY` reanuda; `Enter` en `TITLE`).
- ACCEPTANCE: `layout.ts`, `sceneBridge.ts` e `InputRouter.ts` compilan en modo estricto y cubren todos los estados y atajos.
- VERIFY: `pnpm check`

#### H2.2 Escenas `BootScene` y `TitleScene` (`gamedev`)
- GOAL: implementar la escena de título con fondo orbital inactivo, resumen de guardado y desbloqueo de audio.
- OUTCOME: R2, R3, R10.
- SCOPE: `src/features/orbita-titan/phaser/BootScene.ts`, `src/features/orbita-titan/phaser/TitleScene.ts`.
- CONSTRAINTS: P1-P8; Depende de: H2.1; fondo orbital animado sin consumir tiempo ni disparar; título `ÓRBITA TITÁN`, emblema vectorial, leyenda de atajos, `Iniciar misión` o resumen (`Planeta`, `cr`, `Núcleos`, `Prestigio`, `MM:SS`) + `Continuar partida` / `Nueva partida`; invocar `spaceAudio.unlockFromUserGesture()` en cualquier primer gesto (clic o tecla); `Enter`/`Espacio` inicia.
- ACCEPTANCE: `TitleScene` muestra el estado correcto con o sin guardado, desbloquea audio al primer gesto y arranca el juego.
- VERIFY: `pnpm check`

#### H2.3 Pruebas de layout responsivo y precedencia de teclado (`qa`)
- GOAL: verificar `layout.ts` (apaisado, vertical, `640px`, `TITLE`) e `InputRouter.ts` (precedencia exacta de modales y atajos).
- OUTCOME: R1, R3, R7, R9.
- SCOPE: `tests/orbita-titan/layout.test.ts`, `tests/orbita-titan/input-router.test.ts`.
- CONSTRAINTS: P1-P8; Depende de: H2.1; pruebas puras en Node con Vitest sin jsdom ni canvas.
- ACCEPTANCE: las pruebas validan ambas orientaciones, la ocultación en `TITLE` y cada regla de precedencia de `InputRouter.ts`.
- VERIFY: `pnpm test`

---

### H3 Arena espacial vectorial, combate y HUD de arena
- Estado: hecho
- Traza: R2, R4, R5, R6, R10
- Criterio: `pnpm test` pasa con las pruebas de `RenderFrameState` y combate en verde.
- Objetivo: renderizar la arena 900x600 en Phaser, ejecutar el bucle de combate y mostrar la pantalla de información (HUD) sobre la arena.
- Frontera: la simulación y el renderizado de la arena funcionan de forma independiente al panel de mando.
- Depende de: H2 · Cota: 4 ficheros, 4 subhitos

#### H3.1 Renderizador vectorial de la arena (`gamedev`)
- GOAL: portar el renderizado vectorial 900x600 y todas las entidades de `RenderFrameState` a gráficos Phaser.
- OUTCOME: R4.
- SCOPE: `src/features/orbita-titan/phaser/ArenaRenderer.ts`.
- CONSTRAINTS: P1-P8; dibujar todas las entidades de `RenderFrameState` (nave con evolución visual, drones, escoltas, asteroides, enemigos, jefes, haces, proyectiles, orbes), rejilla elástica 19x13, 115 estrellas, 36 motas, anillos orbitales, paletas de 4 planetas + Anomalía Infinita, chispas, ondas, textos flotantes, sacudida de cámara e `hitstop`.
- ACCEPTANCE: `ArenaRenderer` dibuja cada entidad y efecto de `RenderFrameState` dentro del rectángulo de arena.
- VERIFY: `pnpm check`

#### H3.2 HUD sobre la arena en Phaser (`gamedev`)
- GOAL: construir el HUD superpuesto a la arena en Phaser.
- OUTCOME: R6.
- SCOPE: `src/features/orbita-titan/phaser/ArenaHud.ts`.
- CONSTRAINTS: P1-P8; Depende de: H3.1; barras de escudo y casco (`ESC`/`CAS`), postura, deflector, progreso planeta/oleada/jefe con marca 50 %, banner de evento, modo apuntado, alertas RACHA/SOBRECARGA/Bodega llena y barra de alerta inferior.
- ACCEPTANCE: `ArenaHud` refleja todos los campos de `HudSnapshot` en tiempo real sin elementos DOM (Document Object Model).
- VERIFY: `pnpm check`

#### H3.3 Escena principal `GameScene` (`gamedev`)
- GOAL: conectar `SpaceGameEngine`, `ArenaRenderer`, `ArenaHud`, `sceneBridge`, `InputRouter` y audio.
- OUTCOME: R2, R5, R10.
- SCOPE: `src/features/orbita-titan/phaser/GameScene.ts`.
- CONSTRAINTS: P1-P8; Depende de: H3.2; bucle a 60 fotogramas por segundo (FPS) con delta máx 0.1 s; clic fija objetivo y lanza pulso crítico (0.25 s); atracción magnética con puntero; `Tab`, `Espacio`, `1/2/3`, `Q/W/E`, `M`; autoguardado.
- ACCEPTANCE: `GameScene` actualiza la simulación en `PLAYING`, silencia audio con `M` y pausa el avance en estados modales.
- VERIFY: `pnpm check`

#### H3.4 Verificación de `RenderFrameState` y combate (`qa`)
- GOAL: confirmar que el estado de fotograma y el bucle de combate mantienen paridad 1:1.
- OUTCOME: R2, R4, R5, R6.
- SCOPE: `tests/orbita-titan/render-state.test.ts`.
- CONSTRAINTS: P1-P8; Depende de: H3.3.
- ACCEPTANCE: `getRenderFrameState()` expone entidades, rejilla, partículas, sacudida e `hitstop` tras avanzar la simulación.
- VERIFY: `pnpm test`

---

### H4 Panel de mando scrollable en Phaser
- Estado: hecho
- Traza: R7, R8, R10, R11
- Criterio: `pnpm test` pasa con las pruebas puras de `scrollMath.ts` en verde.
- Objetivo: construir el panel de mando dentro de Phaser con scroll vertical en ambas orientaciones y paridad completa de controles.
- Frontera: el panel consume `HudSnapshot` y despacha acciones mediante `sceneBridge`; separarlo de la arena evita acoplar la interfaz de usuario (UI) al combate.
- Depende de: H3 · Cota: 7 ficheros, 5 subhitos

#### H4.1 Lógica pura de scroll, contenedor scrollable y cabecera del panel (`gamedev`)
- GOAL: extraer el cálculo de scroll puro, crear el contenedor con máscara y construir la cabecera fija del panel.
- OUTCOME: R7, R10.
- SCOPE: `src/features/orbita-titan/phaser/scrollMath.ts`, `src/features/orbita-titan/phaser/ScrollContainer.ts`, `src/features/orbita-titan/phaser/PanelHeader.ts`.
- CONSTRAINTS: P1-P8; `scrollMath.ts` en TypeScript puro sin Phaser (límites, desplazamiento por rueda y arrastre); `ScrollContainer.ts` aplica máscara de recorte en apaisado y vertical; `PanelHeader.ts` incluye Créditos, Núcleos, prestigio, Audio/Pausa/Reiniciar, barra de experiencia (XP), daño por segundo (DPS), tiempo, bajas, posturas (1/2/3), deflector/fijar, 3 consumibles (Q/W/E) y bodega/Autoventa.
- ACCEPTANCE: el contenedor recorta y desplaza su contenido; la cabecera expone todos los indicadores y controles.
- VERIFY: `pnpm check`

#### H4.2 Pestañas `Mejoras` y `Tecnol.` (`gamedev`)
- GOAL: implementar las pestañas `Mejoras` (Alt+1) y `Tecnol.` (Alt+2) en Phaser.
- OUTCOME: R7, R8.
- SCOPE: `src/features/orbita-titan/phaser/tabs/UpgradesAndTechTabs.ts`.
- CONSTRAINTS: P1-P8; Depende de: H4.1; `Mejoras` incluye selector `×1/×5/MÁX`, sobremarcha (`SM +n`), hitos, contrato y evento; `Tecnol.` incluye matriz 3x3 de 7 nodos e inspector de nodo.
- ACCEPTANCE: ambas pestañas compran mejoras o tecnologías y actualizan costes y estados desde `HudSnapshot`.
- VERIFY: `pnpm check`

#### H4.3 Pestañas `Flota` y `Stats` con respaldo JSON (`gamedev`)
- GOAL: implementar las pestañas `Flota` (Alt+3) y `Stats` (Alt+4) con respaldo en formato de notación de objetos JavaScript (JSON).
- OUTCOME: R7, R8, R11.
- SCOPE: `src/features/orbita-titan/phaser/tabs/FleetAndStatsTabs.ts`.
- CONSTRAINTS: P1-P8; Depende de: H4.1; `Flota` incluye escoltas, sectores `P1–P4`, botón de jefe y Anomalía Infinita; `Stats` incluye estadísticas, botón de Salto Hiperespacial y respaldo JSON (`Copiar`, `Descargar` Blob `orbita-titan-save.json`, `Importar` con `<input type="file">` efímero).
- ACCEPTANCE: `Flota` gestiona naves y sectores; `Stats` ejecuta respaldo JSON y dispara la confirmación de prestigio.
- VERIFY: `pnpm check`

#### H4.4 Orquestador `ControlPanelScene` (`gamedev`)
- GOAL: ensamblar la cabecera, el selector de 4 pestañas (`Alt+1..4`) y el redimensionado dinámico.
- OUTCOME: R7.
- SCOPE: `src/features/orbita-titan/phaser/ControlPanelScene.ts`.
- CONSTRAINTS: P1-P8; Depende de: H4.2 y H4.3; ocultarse en `TITLE` y reubicarse según `layout.ts` en cada evento `RESIZE`.
- ACCEPTANCE: el panel responde a cambios de tamaño y cambia entre las 4 pestañas sin solapes.
- VERIFY: `pnpm check`

#### H4.5 Pruebas de lógica pura de scroll (`qa`)
- GOAL: verificar límites, rueda y arrastre de `scrollMath.ts` en Vitest sin DOM ni canvas.
- OUTCOME: R7.
- SCOPE: `tests/orbita-titan/scroll-math.test.ts`.
- CONSTRAINTS: P1-P8; Depende de: H4.1.
- ACCEPTANCE: las pruebas cubren contenido menor que la vista, tope superior, tope inferior, rueda y arrastre.
- VERIFY: `pnpm test`

---

### H5 Modales, respaldo en pausa y verificación final CI/CD
- Estado: hecho
- Traza: R8, R9, R11, R12
- Criterio: `pnpm build` genera `./dist` sin errores.
- Objetivo: implementar todos los modales conectados a `InputRouter`, verificar la paridad de prestigio y validar el build de despliegue.
- Frontera: los modales interceptan el flujo global y pausan la simulación; cerrarlos al final permite validar la paridad completa antes del build.
- Depende de: H4 · Cota: 4 ficheros, 4 subhitos

#### H5.1 Escena de modales `ModalScene` (`gamedev`)
- GOAL: implementar todos los modales conectados a `sceneBridge` e `InputRouter`.
- OUTCOME: R8, R9, R11.
- SCOPE: `src/features/orbita-titan/phaser/ModalScene.ts`.
- CONSTRAINTS: P1-P8; modal `PAUSED` con respaldo JSON (`Copiar`, `Descargar` Blob `orbita-titan-save.json`, `Importar` con `<input type="file">` efímero, D5/R11); confirmación de Salto Hiperespacial (conserva acceso a Anomalía Infinita); confirmación de Reiniciar; `TalentDraft` (3 cartas por clic o `1/2/3`); `VICTORY` (`Esc` reanuda).
- ACCEPTANCE: cada modal pausa la simulación, aplica la precedencia de `InputRouter` y ejecuta sus acciones.
- VERIFY: `pnpm check`

#### H5.2 Pruebas de paridad de prestigio y respaldo JSON (`qa`)
- GOAL: cubrir con pruebas la conservación de Anomalía Infinita al hacer prestigio y el flujo de respaldo JSON.
- OUTCOME: R8, R9, R11.
- SCOPE: `tests/orbita-titan/phaser-parity.test.ts`.
- CONSTRAINTS: P1-P8; Depende de: H5.1.
- ACCEPTANCE: las pruebas validan el estado tras Salto Hiperespacial y el rechazo seguro de JSON corrupto.
- VERIFY: `pnpm test`

#### H5.3 Verificación de build y despliegue CI/CD (`devops`)
- GOAL: verificar `.github/workflows/deploy.yml` y la salida `./dist` generada por Vite.
- OUTCOME: R12.
- SCOPE: `.github/workflows/deploy.yml`, `vite.config.ts`.
- CONSTRAINTS: P1-P8; Depende de: H5.2; solo verificación de flujo de integración y despliegue continuos (CI/CD) y `./dist`; sin comandos de despliegue ni publicación.
- ACCEPTANCE: `pnpm build` genera `./dist/index.html` con rutas bajo `/astro-web-game-incremental-space/` y el flujo coincide con `package.json`.
- VERIFY: `pnpm build`

#### H5.4 Revisión final de arquitectura y paridad (`reviewer`)
- GOAL: auditar límites de módulos, ausencia de ciclos, higiene y paridad 1:1 con `requisitos.md`.
- OUTCOME: R1, R2, R3, R4, R5, R6, R7, R8, R9, R10, R11, R12.
- SCOPE: `src/main.ts`, `src/features/orbita-titan/phaser/layout.ts`, `src/features/orbita-titan/phaser/sceneBridge.ts`, `src/features/orbita-titan/phaser/InputRouter.ts`, `src/features/orbita-titan/phaser/BootScene.ts`, `src/features/orbita-titan/phaser/TitleScene.ts`, `src/features/orbita-titan/phaser/ArenaRenderer.ts`, `src/features/orbita-titan/phaser/ArenaHud.ts`, `src/features/orbita-titan/phaser/GameScene.ts`, `src/features/orbita-titan/phaser/scrollMath.ts`, `src/features/orbita-titan/phaser/ScrollContainer.ts`, `src/features/orbita-titan/phaser/PanelHeader.ts`, `src/features/orbita-titan/phaser/tabs/UpgradesAndTechTabs.ts`, `src/features/orbita-titan/phaser/tabs/FleetAndStatsTabs.ts`, `src/features/orbita-titan/phaser/ControlPanelScene.ts`, `src/features/orbita-titan/phaser/ModalScene.ts`.
- CONSTRAINTS: P1-P8; Depende de: H5.3; solo lectura.
- ACCEPTANCE: sin hallazgos bloqueantes de arquitectura ni desviaciones respecto a `requisitos.md`.
- VERIFY: `pnpm check`

---

## Matriz de Trazabilidad

| R-id | hito | subhito | prueba (qa) | paso del GUIDE |
| --- | --- | --- | --- | --- |
| R1 | H1, H2 | H1.1, H1.2, H1.3, H2.1 | H1.4 (`adversarial-h6.test.ts`), H2.3 (`layout.test.ts`) | Verificar arranque en un solo `<canvas>` sin React |
| R2 | H2, H3 | H2.2, H3.3 | H3.4 (`render-state.test.ts`) | Comprobar fondo inactivo en `TITLE` y pausa en modales |
| R3 | H2 | H2.2 | H2.3 (`layout.test.ts`) | Probar pantalla `TITLE` con y sin guardado y tecla `Enter` |
| R4 | H1, H3 | H1.3, H3.1 | H3.4 (`render-state.test.ts`) | Observar rejilla, estrellas, nave, enemigos, jefes y efectos |
| R5 | H3 | H3.3 | H3.4 (`render-state.test.ts`) | Probar clic para fijar, `Tab`, `Espacio` y atracción de orbes |
| R6 | H3 | H3.2 | H3.4 (`render-state.test.ts`) | Revisar barras ESC/CAS, progreso 50 % y alertas |
| R7 | H2, H4 | H2.1, H4.1, H4.2, H4.3, H4.4 | H2.3 (`layout.test.ts`), H4.5 (`scroll-math.test.ts`) | Redimensionar bajo/sobre `640px` y probar scroll y 4 pestañas |
| R8 | H4, H5 | H4.2, H4.3, H5.1 | H5.2 (`phaser-parity.test.ts`) | Probar sectores `P1–P4`, talentos y Salto Hiperespacial |
| R9 | H2, H5 | H2.1, H5.1 | H2.3 (`input-router.test.ts`), H5.2 (`phaser-parity.test.ts`) | Probar precedencia de `Esc`, `1/2/3`, `Enter` y modales |
| R10 | H2, H3, H4 | H2.2, H3.3, H4.1 | H3.4 (`render-state.test.ts`) | Activar audio con primer gesto y alternar silencio con `M` o botón |
| R11 | H1, H4, H5 | H1.4, H4.3, H5.1 | H1.4 (`adversarial-h6.test.ts`), H5.2 (`phaser-parity.test.ts`) | Exportar, importar desde `Stats` y `PAUSED`, y validar rechazo de JSON corrupto |
| R12 | H1, H5 | H1.1, H1.4, H5.3 | H1.4 (`pnpm test`), H5.3 (`pnpm build`) | Ejecutar `pnpm check`, `pnpm test` y `pnpm build` |
