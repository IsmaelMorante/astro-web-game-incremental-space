---
id: orbita-titan-phaser
modulo: orbita-titan-phaser
rama: feat/port-phaser
responsable: Ismael
actualizado: 2026-11-29
---

# Nota de Módulo: Migración de Órbita Titán a Phaser

## Descripción General

El módulo de juego **Órbita Titán** ha sido portado íntegramente a **Vite + TypeScript + Phaser (^3.90.0)**, eliminando por completo la dependencia previa de Astro, React, Tailwind y módulos heredados desconectados. Toda la interfaz de usuario (UI), cabecera, pestañas, modales y renderizado vectorial de combate operan directamente dentro del ecosistema de Phaser con paridad funcional 1:1.

## Arquitectura y Componentes Clave

1. **Núcleo de Simulación (`src/features/orbita-titan/game/`)**:
   - Lógica pura de juego desacoplada de DOM y renderizadores específicos.
   - `SpaceGameEngine` expone `getRenderFrameState()` y `getHudSnapshot()` para alimentar de forma reactiva las escenas de Phaser.
   - Preservación íntegra de fórmulas de combate, economía, árboles tecnológicos, contratos, eventos, talentos y persistencia `SaveDataV1` (`astro-incremental-save-v1`).

2. **Escenas de Phaser (`src/features/orbita-titan/phaser/`)**:
   - `BootScene`: Carga inicial segura asegurando `document.fonts.ready` antes de instanciar textos y gráficos.
   - `TitleScene`: Pantalla de título interactiva con fondo orbital inactivo, resumen de guardado, atajos e inicio por gesto/tecla.
   - `GameScene`: Orquestador principal del bucle de combate a 60 FPS, entrada táctil y de ratón, ondas, partículas y audio procedural Web Audio.
   - `ControlPanelScene`: Panel de mando lateral (apaisado) o inferior (vertical) con contenedor scrollable (`ScrollContainer.ts` + `scrollMath.ts`), cabecera fija y 4 pestañas (`Mejoras`, `Tecnol.`, `Flota`, `Stats`).
   - `ModalScene`: Gestión centralizada de modales (`PAUSED`, confirmaciones de Salto Hiperespacial y Reiniciar, `TalentDraft` de talentos por XP, y `VICTORY`).

3. **Coordinación y Entrada**:
   - `sceneBridge.ts`: Contrato de comunicación y eventos entre escenas.
   - `InputRouter.ts`: Enrutador de teclado puro con reglas estrictas de precedencia para evitar conflictos entre modales, atajos globales y posturas.

4. **Pruebas y Verificación**:
   - Suite completa en `tests/orbita-titan/` ejecutada mediante Vitest.
   - Verificación estática con TypeScript (`pnpm check`) y compilación de producción para GitHub Pages (`pnpm build`).
