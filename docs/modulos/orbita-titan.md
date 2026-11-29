---
id: orbita-titan
modulo: orbita-titan
estado: activo
version: 2.0.0
actualizado: 2026-11-29
---

# Módulo: Órbita Titán v2

## 1. Visión general
Órbita Titán v2 es un juego web incremental espacial basado en Phaser 3.90 y TypeScript, estructurado como un simulador de puente de mando táctico (*idle incremental / tactical clicker*). Presenta un rediseño gráfico completo en pixel art de ciencia ficción, una economía profunda de 16 minerales, un árbol de habilidades de 24 nodos, gestión avanzada de flota de 4 clases y una interfaz semi-diegética interactiva.

## 2. Arquitectura y componentes principales

### 2.1 Motor puro y persistencia (`src/features/orbita-titan/game/`)
- **`types.ts`**: Define los tipos de datos principales, incluyendo `SaveDataV2`, estructuras de recursos, mineralogía de 16 tipos y estado de chasis y flota.
- **`formulas.ts`**: Contiene las fórmulas de progresión exponencial sin techo `cost(lv) = round(baseCost * growth^lv)` con saltos multiplicativos de ×2.0 en los niveles 10, 20, 30, 40 y 50.
- **`engine.ts`**: Lógica central del motor de juego, gestión de sectores (S1 a S6), cálculo de producción de minerales, eventos de combate y bucle incremental.
- **`entities.ts`**: Definición de entidades de combate, enemigos, jefes con puntos débiles y Fase 2, y naves de flota.
- **`audio.ts`**: Sistema de audio modular con 3 canales independientes (`Ambientación`, `Combate/SFX`, `Alertas/UI`), volumen maestro, control de silencio por canal y persistencia en `localStorage`.

### 2.2 Renderizador y interfaz Phaser (`src/features/orbita-titan/phaser/`)
- **`ArenaRenderer.ts`**: Renderizador pixel art con resolución lógica de `900×600` px, rejilla de arte de `450×300`, escala 2×, `pixelArt: true`, `roundPixels: true` y filtro `NEAREST`. Incorpora sensación de juego con sacudida por trauma (`trauma^2`), hit-stop, retroceso con muelle y destellos.
- **`ArenaHud.ts`**: HUD semi-diegético superior e inferior (visor táctico, telemetría de sector, recursos, barra de casco/escudo y botones de deflector y nova).
- **`ControlPanelScene.ts`**: Consola de navegación central y pestañas (`MEJORAS`, `ÁRBOL`, `CARGA`, `SECTORES`, `FLOTA`, `STATS`) con diseño adaptativo.
- **`pixelUi.ts`**: Módulo de estilo visual para la interfaz semi-diegética (paneles metálicos, biseles tácticos, estética CRT y tipografía `Silkscreen` + `JetBrains Mono` con resolución 2).
- **`AudioMixerPopover.ts`**: Popover interactivo de mezcla de audio para los 3 canales y control de temblor de pantalla (`TEMBLOR PANTALLA: ON/OFF`).

## 3. Características sistémicas v2

### 3.1 Economía de 16 Minerales y Auto-Refinado
- **Minerales**: 4 comunes globales (`Hierro`, `Silicio`, `Titanio`, `Cristal`), 6 raros únicos por sector (`Ferro-Núcleo`, `Cobalto Puro`, `Plasma Sólido`, `Isótopo Solar`, `Gravitonita`, `Cristal Crono`) y 6 épicos únicos por sector (`Corazón Titán`, `Reliquia Cobalto`, `Arco Etéreo`, `Corona Estelar`, `Núcleo Abisal`, `Singularidad`).
- **Auto-Refinado**: Sistema protegido por defecto para raros y épicos; venta automática de comunes con bonificación del +15%.

### 3.2 Árbol de Habilidades de 24 Nodos
- Estructura de 4 ramas (`Armamento`, `Defensa`, `Flota`, `Minería`) con 6 nodos cada una (T1–T3 y Keystone), costes cruzados y acceso directo a saltos de sector.

### 3.3 Flota y Combate
- **Flota de 4 clases**: `Interceptor`, `Extractor`, `Escolta` y `Corbeta` con formaciones tácticas (`Vanguardia`, `Escolta`, `Enjambre`).
- **Jefes**: Enemigos avanzados con 2–3 puntos débiles y Fase 2 con rayo telegrafiado.

## 4. Verificación y pruebas
- **Suite de pruebas**: 17 archivos de prueba / 122 tests ejecutados y superados en verde mediante `pnpm test`.
- **Verificación estática y compilación**: `pnpm check` y `pnpm build` ejecutados con éxito sin errores de tipos ni de empaquetado.
