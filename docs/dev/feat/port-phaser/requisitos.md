---
id: requisitos
rama: feat/port-phaser
responsable: Ismael
estado: aprobado
actualizado: 2026-11-29
---

# Requisitos: Migración de Órbita Titán a Phaser

> [!IMPORTANT]
> Aprobado por Ismael.

## Resultado Propuesto

El juego Órbita Titán funciona en Vite, TypeScript y Phaser (^3.90.0) sin Astro, React ni Tailwind. Toda la interfaz de usuario y la pantalla de información corren dentro de Phaser con paridad funcional 1:1 respecto al juego actual.

## Decisiones Cerradas

- **D1**: `phaser@^3.90.0` (versión estable).
- **D2**: `Phaser.Scale.RESIZE` dinámico. El panel de mando se oculta en modo `TITLE` (ocupando el lienzo completo). En juego, apaisado sitúa arena a la izquierda y panel scrollable a la derecha; vertical sitúa arena arriba y panel abajo. El panel scrollable permite desplazamiento vertical (rueda de ratón, arrastre táctil y máscara de recorte) en ambas orientaciones.
- **D3**: Mantener compatibilidad exacta con `SaveDataV1`, clave `astro-incremental-save-v1` y formato `orbita-titan-save.json`.
- **D4**: Eliminar los módulos heredados desconectados (`src/components/*`, `src/engine/*`, `src/persistence/*`, `src/render/*`, `src/ui/*`, `src/audio/*`, `src/__tests__/*`, `src/pages/*`, `src/styles/*`, `src/pages/__tests__/index.test.ts`).
- **D5**: Botones en Phaser que invocan Clipboard API, descarga Blob y `<input type="file">` efímero en memoria al pulsar Importar (sin DOM visible permanente).
- **D6**: Configurar `base: '/astro-web-game-incremental-space/'` en `vite.config.ts`, conservar Google Fonts (`Oxanium`, `DM Sans`, `JetBrains Mono`) en `index.html`, scripts `check: "tsc --noEmit"` y `build: "tsc --noEmit && vite build"`, y regenerar `pnpm-lock.yaml`.

## Alcance

### Alcance IN
- Sustitución de Astro, React y Tailwind por Vite, TypeScript y Phaser 3.90.
- Eliminación de módulos heredados desconectados.
- Escenas Phaser (`TITLE`, `PLAYING`, `PAUSED`, `VICTORY`, selección de talentos, confirmaciones).
- Arena vectorial 900x600, entidades, partículas, ondas, textos flotantes y HUD de arena en Phaser.
- Panel de mando scrollable en Phaser con controles interactivos (`×1/×5/MÁX`, `SM +n`, hitos, contrato/evento, sectores `P1–P4`/jefe/Anomalía, inspector de nodo en Tecnol., cabecera, posturas, tácticas, bodega y 4 pestañas).
- Paridad 1:1 de mecánicas, fórmulas, audio procedural Web Audio, guardado `SaveDataV1` (`astro-incremental-save-v1`), respaldo JSON y pruebas Vitest.
- Build GitHub Pages en `./dist`.

### Alcance OUT
- Nuevas mecánicas, planetas, naves, mejoras, talentos o tecnologías ausentes en `src/features/orbita-titan/`.
- Backend, cuentas de usuario, telemetría o base de datos remota.
- Activos gráficos rasterizados o pistas de audio externas.

## Datos Personales

- **Datos personales**: no (solo estado de juego y preferencias de audio en almacenamiento local).

## Módulos Afectados

- `package.json`, `pnpm-lock.yaml`, `tsconfig.json`, `vitest.config.ts`, `.github/workflows/deploy.yml`, `index.html`, `vite.config.ts`, `src/main.ts`.
- Retirada de archivos Astro, React, Tailwind y estilos heredados (`src/pages/*`, `src/layouts/*`, `src/styles/*`, `src/components/*`, etc.).
- Retirada de módulos heredados desconectados (`src/audio/*`, `src/__tests__/*`, etc.).
- Núcleo reutilizable (`src/features/orbita-titan/game/types.ts`, `formulas.ts`, `entities.ts`, `particles.ts`, `audio.ts`, `storage.ts`, `engine.ts` adaptado para exponer `getRenderFrameState()` sin requerir `renderer.ts`).
- Nuevas escenas y UI Phaser en reemplazo de componentes React.
- Pruebas en `tests/orbita-titan/` (incluyendo adaptación o reemplazo de `tests/orbita-titan/adversarial-h6.test.ts` para ejecución directa en Vitest sin dependencias de Astro o React).

## Requisitos y Criterios Verificables

- **R1**: Stack Vite + TypeScript + Phaser `^3.90.0` sin Astro, React, Tailwind ni `lucide-react`, y sin módulos heredados desconectados. `pnpm dev` arranca en un solo lienzo de Phaser sin React en el DOM.
  - *Estado*: aprobado.
- **R2**: Bucle de simulación a 60 FPS (delta máx 0.1 s); fondo orbital en `TITLE` sin consumir tiempo ni disparar; simulación pausada en `TalentDraft`, `PAUSED` y `VICTORY`.
  - *Estado*: aprobado.
- **R3**: Escena `TITLE` con título `ÓRBITA TITÁN`, emblema vectorial, descripción, leyenda de atajos, `Iniciar misión` o resumen (`Planeta`, `cr`, `Núcleos`, `Prestigio`, tiempo `MM:SS`) + `Continuar partida` y `Nueva partida` (con guardado); `Enter` / `Espacio` inicia y activa audio.
  - *Estado*: aprobado.
- **R4**: Arena espacial 900x600 en Phaser con rejilla elástica 19x13, 115 estrellas, 36 motas, anillos orbitales, evolución visual de nave/drones/escoltas, paletas de 4 planetas + Anomalía Infinita, chispas, ondas, textos flotantes, sacudida de cámara y `hitstop`.
  - *Estado*: aprobado.
- **R5**: Combate automático (jefe > enemigo > asteroide), fijación manual con clic + pulso crítico (0.25 s), `Tab` cíclico, `Espacio` onda deflectora (155 px, 8 s), atracción magnética de orbes con racha hasta x12, bodega / Autoventa y reparación automática al llegar casco a 0.
  - *Estado*: aprobado.
- **R6**: HUD sobre la arena en Phaser (barras ESC/CAS, postura, deflector; progreso planeta/oleada/jefe con marca 50 % y banner evento; modo apuntado y alertas RACHA / SOBRECARGA / Bodega llena; barra de alerta inferior).
  - *Estado*: aprobado.
- **R7**: Panel de mando scrollable en Phaser con `Phaser.Scale.RESIZE` (apaisado derecha, vertical abajo; oculto en `TITLE`): cabecera, posturas (1/2/3), deflector/fijar, 3 consumibles, bodega / Autoventa y 4 pestañas (`Mejoras` Alt+1 con botones `×1/×5/MÁX`, `Tecnol.` Alt+2 con matriz 3x3 de 7 nodos e inspector, `Flota` Alt+3 con `SM +n` e hitos, `Stats` Alt+4 con contrato / evento y sectores P1–P4). Desplazamiento vertical por rueda de ratón, arrastre táctil y máscara de recorte en ambas orientaciones.
  - *Estado*: aprobado.
- **R8**: Sectores P1–P4 (umbrales 25/35/45/50), jefes, `VICTORY` en Guardián Solar, Anomalía Infinita (oleadas de 15, Titán Anómalo cada 3, manteniendo acceso a Anomalía Infinita tras prestigio), contratos, eventos aleatorios, 3 cartas de talento por XP (clic o 1/2/3) y Salto Hiperespacial (prestigio conservando Núcleos, árbol, silencio, récord, stats y tiempo).
  - *Estado*: aprobado.
- **R9**: Modales y precedencia estricta de atajos: `Reset` / `Prestige` bloquean todos los atajos excepto `Esc`; `TalentDraft` captura `1/2/3` y bloquea `Esc` y posturas; `Esc` en `VICTORY` reanuda; `Enter` en `TITLE` inicia; atajos globales (`Esc`, `1/2/3`, `Espacio`, `Q/W/E`, `Tab`, `M`, `Alt+1..4`).
  - *Estado*: aprobado.
- **R10**: Audio procedural Web Audio activado en primer gesto, todos los efectos y silencio `M` / botón persistente, esperando `document.fonts.ready` antes de pintar textos en Phaser.
  - *Estado*: aprobado.
- **R11**: Persistencia `SaveDataV1` en almacenamiento local (`astro-incremental-save-v1`), respaldo JSON (`orbita-titan-save.json`) con portapapeles, archivo y rechazo seguro de JSON corrupto.
  - *Estado*: aprobado.
- **R12**: Pruebas adaptadas a Vitest sin dependencias de Astro o React (`tests/orbita-titan/adversarial-h6.test.ts`), `pnpm check` (`tsc --noEmit`), `pnpm build` (`tsc --noEmit && vite build`) y despliegue `.github/workflows/deploy.yml` verificados contra `./dist`.
  - *Estado*: aprobado.
