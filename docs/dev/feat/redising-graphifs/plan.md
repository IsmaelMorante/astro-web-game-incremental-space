---
id: plan
rama: feat/redising-graphifs
---

# Plan de Hitos: Órbita Titán v2 (Rediseño Gráfico, Minerales y Árbol de Habilidades)

## 1. Visión general y trazabilidad con R-ids

Este documento establece el plan de hitos detallado dividido en 9 hitos principales (H1–H6, H7, H8, H99) y sus subhitos para la implementación de Órbita Titán v2, incorporando los 16 minerales por cuadrante, el árbol de habilidades de 24 nodos, las 3 mecánicas de enganche, fondos pixel art de sectores, iconos UI, transiciones, drops de combate rediseñados y revisión de audio ambiental.

---

## 2. Tablas de contratos numéricos

### 2.1 Mejoras sin tope y Minerales (R13)
- Fórmula de coste exponencial: `cost(lv) = round(baseCost * growth^lv)`
- Crecimiento (`growth`): `1.18` para cañón, cadencia y dron; `1.16` para casco y imán. Multiplicador ×2.0 en niveles 10, 20, 30, 40 y 50.
- 16 Minerales: 4 comunes globales (`Hierro`, `Silicio`, `Titanio`, `Cristal`), 6 raros únicos por sector (S1 `Ferro-Núcleo`, S2 `Cobalto Puro`, S3 `Plasma Sólido`, S4 `Isótopo Solar`, S5 `Gravitonita`, S6 `Cristal Crono`) y 6 épicos únicos por sector (S1 `Corazón Titán`, S2 `Reliquia Cobalto`, S3 `Arco Etéreo`, S4 `Corona Estelar`, S5 `Núcleo Abisal`, S6 `Singularidad`).
- Protección de Auto-Refinado: Raros y épicos protegidos por defecto; comunes autovendibles con +15% de bonificación.

### 2.2 Árbol de Habilidades (R14) y Mecánicas (R15)
- Árbol de 24 Nodos: 4 ramas (`Armamento`, `Defensa`, `Flota`, `Minería`), 6 nodos por rama (T1–T3 + Keystone), costes cruzados entre cuadrantes, botón de acceso rápido «Ir al Sector X» y rastreador fijado en el HUD de arena.
- 3 Mecánicas de Enganche (R15):
  - *Maestría de Sector*: Rangos 1–5 por cuadrante, persiste al prestigio, otorga +15% de drop Raro/Épico y bono global en Rango 5.
  - *Fiebre Mineral*: Foco rotativo cada 10 min con duplicación (`×2`) de drop Raro/Épico.
  - *Contratos de Cuadrante*: Eventos de 90–120 s con recompensas directas de minerales.

---

## 3. Hitos y subhitos detallados

### H1: Motor v2, economía, 16 minerales, 6 sectores y guardado v2 (HECHO)
- **Estado**: hecho
- **Traza**: R2, R13
- **Criterio**: Motor inicializado con `SaveDataV2`, economía de 16 minerales y protección de Auto-Refinado activa (`pnpm check` exit 0, `pnpm test` 64/64 pasados).
- **Objetivo**: Establecer el núcleo lógico, persistencia v2 y contratos de minerales.
- **Frontera**: Aísla la lógica eliminando la compatibilidad con v1 e incorpora la tipación de minerales y Auto-Refinado.
- **Depende de**: Ninguno.
- **Cota**: 4 subhitos.

#### H1.1: Tipados y guardado SaveDataV2 (HECHO)
- **GOAL**: Definir los tipos principales y la estructura de guardado v2.
- **OUTCOME**: Fichero `src/features/orbita-titan/game/types.ts` con `SaveDataV2`, soporte para 16 minerales y exclusión de `ShipStance`.
- **SCOPE**: `src/features/orbita-titan/game/types.ts`, `engine.ts`.
- **CONSTRAINTS**: No mantener compatibilidad con guardados v1.
- **ACCEPTANCE**: El motor compila y persiste correctamente la estructura v2.
- **VERIFY**: `pnpm check`

#### H1.2: Progresión sin techo y multiplicadores (HECHO)
- **GOAL**: Implementar las 5 mejoras núcleo sin límite superior y sus saltos de nivel.
- **OUTCOME**: Fórmulas exponenciales `cost(lv) = round(baseCost * growth^lv)` con multiplicadores ×2.0 en los niveles 10, 20, 30, 40 y 50.
- **SCOPE**: `src/features/orbita-titan/game/formulas.ts`.
- **CONSTRAINTS**: Respetar los factores de crecimiento específicos por mejora.
- **ACCEPTANCE**: Las mejoras calculan correctamente sus costes y bonificaciones.
- **VERIFY**: `pnpm check`

#### H1.3: Sistema de 16 Minerales y Auto-Refinado protegido (HECHO)
- **GOAL**: Programar el drop y gestión de los 16 minerales con protección de Auto-Refinado.
- **OUTCOME**: Lógica de minerales comunes, raros y épicos con autoventa de comunes (+15%) y protección por defecto de raros y épicos.
- **SCOPE**: `src/features/orbita-titan/game/engine.ts`, `entities.ts`.
- **CONSTRAINTS**: Aplicar exclusiones correctas en la lógica de refinado automático.
- **ACCEPTANCE**: Los minerales raros y épicos se acumulan en inventario mientras los comunes se venden automáticamente.
- **VERIFY**: `pnpm check`

#### H1.4: Sectores, Prestigio v2 y botón de Salto (HECHO)
- **GOAL**: Programar la progresión de 6 sectores, el Salto Hiperespacial y el desplazamiento entre sectores.
- **OUTCOME**: Curvas de HP/créditos, umbrales de jefe y Prestigio v2 con Fragmentos de Singularidad y acceso a sectores.
- **SCOPE**: `src/features/orbita-titan/game/engine.ts`, `formulas.ts`.
- **CONSTRAINTS**: Aplicar las fórmulas del contrato numérico.
- **ACCEPTANCE**: Los sectores escalan dificultad y el Prestigio otorga los Fragmentos de Singularidad esperados.
- **VERIFY**: `pnpm check`

---

### H2: Árbol de Habilidades (24 nodos), Maestría, Fiebre y Mecánicas (HECHO)
- **Estado**: hecho
- **Traza**: R3, R4, R14, R15
- **Criterio**: Árbol de 24 nodos operativo, Maestría de Sector, Fiebre Mineral, Contratos de Cuadrante, Chasis T1–T5, Jefes avanzados y Nova Orbital activos (`pnpm check` exit 0, `pnpm test` 79/79 pasados).
- **Objetivo**: Incorporar la profundidad de progresión y mecánicas de enganche.
- **Frontera**: Implementa la lógica del árbol de habilidades, rangos de maestría, eventos de Fiebre/Contratos y mecánicas avanzadas de combate.
- **Depende de**: H1.
- **Cota**: 3 subhitos.

#### H2.1: Árbol de Habilidades de 24 nodos (HECHO)
- **GOAL**: Programar las 4 ramas del árbol de habilidades con 6 nodos cada una y costes cruzados.
- **OUTCOME**: Estructura lógica para *Armamento*, *Defensa*, *Flota* y *Minería*, incluyendo nodos T1–T3 y Keystone.
- **SCOPE**: `src/features/orbita-titan/game/` (sistema de habilidades).
- **CONSTRAINTS**: Validar prerequisitos y consumo de recursos para desbloqueo.
- **ACCEPTANCE**: Los nodos otorgan las bonificaciones pasivas y activas correspondientes al ser adquiridos.
- **VERIFY**: `pnpm check && pnpm test`

#### H2.2: Maestría de Sector y Fiebre Mineral (HECHO)
- **GOAL**: Desarrollar los rangos de Maestría (1–5) por cuadrante y la rotación de Fiebre Mineral.
- **OUTCOME**: Sistema persistente de Maestría de Sector con +15% de drop y Fiebre Mineral rotativa cada 10 min (×2 drop).
- **SCOPE**: `src/features/orbita-titan/game/engine.ts`.
- **CONSTRAINTS**: Asegurar que la Maestría persiste tras realizar el Prestigio v2.
- **ACCEPTANCE**: Las subidas de rango de maestría y la activación de la Fiebre Mineral aplican sus bonificadores de drop.
- **VERIFY**: `pnpm check && pnpm test`

#### H2.3: Contratos de Cuadrante, Chasis T1–T5 y Jefes avanzados (HECHO)
- **GOAL**: Programar contratos de cuadrante (90–120 s), evolución de chasis y mecánicas de jefe.
- **OUTCOME**: Misiones temporales de minerales, 5 chasis evolutivos (con láser T3 de defensa cada 4.0 s) y jefes con puntos débiles y Fase 2, además de 6 modificadores de sector, Convoy Dorado y Nodos de Sobrecarga, 3 formaciones de flota y Nova Orbital de 360°.
- **SCOPE**: `src/features/orbita-titan/game/engine.ts`, `entities.ts`.
- **CONSTRAINTS**: Temporizadores precisos para contratos y eventos de combate.
- **ACCEPTANCE**: Los contratos entregan recompensas al finalizar y los jefes responden a las fases de combate.
- **VERIFY**: `pnpm check && pnpm test`

---

### H3: Iconos de minerales (16×16), sprites y atlas de efectos (HECHO)
- **Estado**: hecho
- **Traza**: R1, R13
- **Criterio**: 16 iconos de minerales integrados en `public/assets/ui/`, sprites y atlas de efectos validados (`pnpm check` exit 0, `pnpm build` exit 0, `pnpm test` 12 files / 81 tests passed, incluyendo `tests/orbita-titan/assets-manifest.test.ts` validando los 43 archivos de assets).
- **Objetivo**: Proveer el soporte gráfico completo y los iconos de los 16 minerales.
- **Frontera**: Gestiona los recursos gráficos y iconos en `public/assets/`.
- **Depende de**: H2.
- **Cota**: 3 subhitos.

#### H3.1: Iconos de los 16 Minerales (`16×16`) (HECHO)
- **GOAL**: Generar y ubicar los iconos gráficos de los 16 minerales en la paleta oficial.
- **OUTCOME**: Ficheros de iconos `16×16` px bajo `public/assets/ui/minerales/` para comunes, raros y épicos.
- **SCOPE**: `public/assets/ui/minerales/`.
- **CONSTRAINTS**: Respetar la paleta de colores y el estilo de píxeles nítidos.
- **ACCEPTANCE**: Los iconos de minerales cargan correctamente para su representación en inventario y HUD.
- **VERIFY**: `pnpm build && pnpm test`

#### H3.2: Sprites de entidades y atlas de efectos pixelfx (HECHO)
- **GOAL**: Organizar los sprites de chasis, drones, flota, asteroides y jefes, junto con los 6 atlas de efectos.
- **OUTCOME**: Recursos gráficos en `public/assets/sprites/` y atlas `.png` + `.json` en `public/assets/vfx/`.
- **SCOPE**: `public/assets/sprites/`, `public/assets/vfx/`.
- **CONSTRAINTS**: Mantener compatibilidad con los nombres de atlas requeridos por el motor.
- **ACCEPTANCE**: Todos los recursos gráficos y de efectos visuales son accesibles estáticamente.
- **VERIFY**: `pnpm build && pnpm test`

#### H3.3: Configuración de BootScene (HECHO)
- **GOAL**: Actualizar la escena de carga inicial para precargar iconos de minerales, sprites y atlas de efectos.
- **OUTCOME**: Archivo `BootScene.ts` actualizado cargando todos los nuevos recursos gráficos.
- **SCOPE**: `src/features/orbita-titan/phaser/BootScene.ts`.
- **CONSTRAINTS**: Rutas de assets correctas y sin errores de carga.
- **ACCEPTANCE**: El juego precarga todos los iconos de minerales y atlas sin fallos.
- **VERIFY**: `pnpm build && pnpm test`

---

### H4: Renderizador pixel art, sensación de juego y audio (HECHO)
- **Estado**: hecho
- **Traza**: R1, R5, R6
- **Criterio**: Arena lógica de 900×600 px, sacudida por trauma y jerarquía de audio con atenuación (`pnpm check` exit 0, `pnpm build` exit 0, `pnpm test` 13 files / 89 tests passed, incluyendo `tests/orbita-titan/h4-feel-audio.test.ts`).
- **Objetivo**: Configurar la presentación visual, kinestesia y mezcla de sonido.
- **Frontera**: Ajusta los parámetros de renderizado de Phaser, físicas de impacto y sistema de audio.
- **Depende de**: H3.
- **Cota**: 3 subhitos.

#### H4.1: Renderizador pixel art en Phaser (HECHO)
- **GOAL**: Configurar la resolución lógica y el filtrado de píxeles sin interpolación.
- **OUTCOME**: Arena lógica de `900×600` px (`types.ts:501-502`), rejilla de arte de `450×300`, escala 2×, `pixelArt: true`, `roundPixels: true` y filtro `NEAREST`.
- **SCOPE**: `src/features/orbita-titan/phaser/ArenaRenderer.ts`.
- **CONSTRAINTS**: No permitir suavizado bilinear.
- **ACCEPTANCE**: Renderizado nítido alineado a la rejilla entera.
- **VERIFY**: `pnpm build`

#### H4.2: Sensación de juego (HECHO)
- **GOAL**: Programar la retroalimentación kinestésica (*game feel*).
- **OUTCOME**: Sacudida por trauma (`trauma^2`), hit-stop de 28 a 95 ms, retroceso de nave con muelle (`k=180, d=18`), destello de impacto de 60 ms y muerte de jefe en 3 explosiones.
- **SCOPE**: `src/features/orbita-titan/phaser/ArenaRenderer.ts`.
- **CONSTRAINTS**: Rendimiento fluido a 60 FPS.
- **ACCEPTANCE**: Impactos y muertes muestran la respuesta especificada.
- **VERIFY**: `pnpm build`

#### H4.3: Jerarquía de audio y atenuación (HECHO)
- **GOAL**: Integrar escala pentatónica, polifonía y atenuación (*ducking*).
- **OUTCOME**: Audio dinámico con escala pentatónica, polifonía ≤ 4 y reducción de -4 dB en alertas y Nova.
- **SCOPE**: `src/features/orbita-titan/phaser/` (sistema de audio).
- **CONSTRAINTS**: Evitar saturación de canales.
- **ACCEPTANCE**: El sonido atenúa la música correctamente.
- **VERIFY**: `pnpm build && pnpm test`

---

### H5: Layout Opción A, entrada, puente por eventos y HUD de arena (HECHO)
- **Estado**: hecho
- **Traza**: R6, R14
- **Criterio**: Punto de corte en 768 px, conmutación de interfaces y rastreador fijado en HUD (`pnpm check` exit 0, `pnpm build` exit 0, `pnpm test` 14 files / 98 tests passed, incluyendo `tests/orbita-titan/layout.test.ts` y `tests/orbita-titan/h5-hud-input.test.ts`).
- **Objetivo**: Establecer la interfaz adaptativa con el rastreador de objetivos y eventos.
- **Frontera**: Modifica el punto de corte, estructura HTML y adaptadores del HUD.
- **Depende de**: H4.
- **Cota**: 3 subhitos.

#### H5.1: Punto de corte y marcado HTML base (HECHO)
- **GOAL**: Actualizar punto de corte responsivo y metaetiqueta viewport.
- **OUTCOME**: `LAYOUT_BREAKPOINT_PX` en `768` e `index.html` con `viewport-fit=cover`.
- **SCOPE**: `src/features/orbita-titan/phaser/layout.ts`, `index.html`.
- **CONSTRAINTS**: Respetar áreas seguras de pantallas móviles.
- **ACCEPTANCE**: Reconocimiento correcto del área de visualización.
- **VERIFY**: `pnpm build`

#### H5.2: Conmutación de interfaces vertical y horizontal (HECHO)
- **GOAL**: Programar adaptación dinámica entre layouts vertical y horizontal.
- **OUTCOME**: Layouts adaptativos con objetivos táctiles mínimos de `44×44 px`.
- **SCOPE**: `src/features/orbita-titan/phaser/layout.ts`, componentes HUD.
- **CONSTRAINTS**: Botones táctiles ≥ `44×44 px`.
- **ACCEPTANCE**: Conmutación fluida al cruzar los `768` px.
- **VERIFY**: `pnpm build`

#### H5.3: Puente por eventos, rastreador HUD y pruebas (HECHO)
- **GOAL**: Conectar el HUD por eventos, el rastreador fijado en HUD y actualizar tests.
- **OUTCOME**: Eventos a 10 Hz, rastreador de misión/objetivo fijado en HUD y tests en `tests/orbita-titan/layout.test.ts`.
- **SCOPE**: `src/features/orbita-titan/phaser/ControlPanelScene.ts`, `tests/orbita-titan/layout.test.ts`.
- **CONSTRAINTS**: Evitar sondeos continuos (*polling*).
- **ACCEPTANCE**: Pruebas de diseño pasan correctamente.
- **VERIFY**: `pnpm test`

---

### H6: Árbol de habilidades (24 nodos), cajón de ingeniería y título (HECHO)
- **Estado**: hecho
- **Traza**: R1–R6, R14
- **Criterio**: Pestaña del Árbol de Habilidades de 24 nodos con botón «Ir al Sector X», cajón desplegable y pantalla de título (`pnpm check` exit 0, `pnpm build` exit 0, `pnpm test` 15 files / 102 tests passed, incluyendo `tests/orbita-titan/h6-ui-wiring.test.ts`).
- **Objetivo**: Concluir la interfaz interactiva completa de la versión 2.
- **Frontera**: Implementa la pestaña de habilidades, cajón inferior desplegable y pantalla de inicio.
- **Depende de**: H5.
- **Cota**: 4 subhitos.

#### H6.1: Pestaña del Árbol de Habilidades (24 nodos) y botón de Salto (HECHO)
- **GOAL**: Desarrollar la interfaz visual de la pestaña de habilidades con 24 nodos y botón «Ir al Sector X».
- **OUTCOME**: Panel dedicado al árbol de habilidades de 4 ramas con interactividad y acceso rápido de salto de sector.
- **SCOPE**: `src/features/orbita-titan/phaser/tabs/SkillsTab.ts`, componentes HUD.
- **CONSTRAINTS**: Claridad visual en pantallas móviles y de escritorio.
- **ACCEPTANCE**: Permite desbloquear habilidades y navegar directamente al sector seleccionado.
- **VERIFY**: `pnpm build`

#### H6.2: Cajón inferior desplegable y panel lateral (HECHO)
- **GOAL**: Programar cajón desplegable en vertical (40%–65%) y panel lateral en horizontal (34%).
- **OUTCOME**: Navegación por pestañas fluida y solape sobre la arena superior.
- **SCOPE**: `src/features/orbita-titan/phaser/tabs/`.
- **CONSTRAINTS**: Permitir colapsar tocando la arena superior.
- **ACCEPTANCE**: Despliegue y ocultación correctos sin interferir en la jugabilidad.
- **VERIFY**: `pnpm build`

#### H6.3: Franja central de control táctil y pantalla de título (HECHO)
- **GOAL**: Desarrollar franja central de 64 px (`48×48 px` botones) y pantalla de inicio v2.
- **OUTCOME**: Controles táctiles rápidos y escena de título conectada al motor v2.
- **SCOPE**: `src/features/orbita-titan/phaser/ControlPanelScene.ts`, `TitleScene.ts`.
- **CONSTRAINTS**: Estética pixel art desde el inicio.
- **ACCEPTANCE**: Inicio correcto y respuesta táctil precisa.
- **VERIFY**: `pnpm build`

#### H6.4: Verificación de aceptación integral (HECHO)
- **GOAL**: Realizar comprobación final de criterios de aceptación en todos los bloques.
- **OUTCOME**: Validación completa de los requisitos R1 a R15.
- **SCOPE**: Conjunto completo de ficheros de Órbita Titán v2.
- **CONSTRAINTS**: Cumplir estrictamente con criterios de verificación manual.
- **ACCEPTANCE**: Todos los bloques superan la validación funcional y técnica.
- **VERIFY**: `pnpm build && pnpm test`

---

### H7: Fondos pixel art de sectores (S1–S6), iconos UI y transiciones (HECHO)
- **Estado**: hecho
- **Traza**: R1, R6
- **Criterio**: 6 fondos de sectores integrados, iconos UI actualizados y transiciones visuales de evolución y salto hiperespacial (`pnpm check` exit 0, `pnpm build` exit 0, `pnpm test` 15 files / 103 tests passed, 59 asset files verified).
- **Objetivo**: Dotar a cada sector de su fondo pixel art específico, mejorar la iconografía de la interfaz y añadir transiciones fluidas.
- **Frontera**: Afecta a recursos de assets, renderizado de fondos en arena y pantallas de transición.
- **Depende de**: H6.
- **Cota**: 3 subhitos.

#### H7.1: Fondos de sectores y nuevos iconos UI (`pixel-artist`) (HECHO)
- **GOAL**: Generar 6 fondos pixel art `450×300` en `public/assets/backgrounds/sector-1..6.png` fieles a `assets/concept-art/concept-sectors-sheet.png` + iconos UI pixel art `16×16` en `public/assets/ui/`.
- **OUTCOME**: Archivos de imagen de fondo por sector e iconos de créditos, deflector, nova, formaciones, candado de auto-refinado y ramas del árbol.
- **SCOPE**: `public/assets/backgrounds/`, `public/assets/ui/`.
- **CONSTRAINTS**: Fidelidad estricta al concept art y coherencia cromática.
- **ACCEPTANCE**: Los fondos y los iconos se generan correctamente en sus rutas finales.
- **VERIFY**: `pnpm build`

#### H7.2: Precarga, integración parallax y transiciones (`gamedev`) (HECHO)
- **GOAL**: Precargar assets en `BootScene.ts` / `assetKeys.ts`, integrar renderizado parallax en `ArenaBackdrop.ts`, iconos en HUD/`TitleScene.ts` v2 y transiciones T1–T5 / salto.
- **OUTCOME**: Lógica de renderizado de fondo por sector con efecto parallax sutil y secuencias de transición visuales.
- **SCOPE**: `src/features/orbita-titan/phaser/`, `BootScene.ts`, `assetKeys.ts`, `ArenaBackdrop.ts`.
- **CONSTRAINTS**: Rendimiento fluido a 60 FPS sin tirones de carga.
- **ACCEPTANCE**: Los fondos cambian al saltar de sector y las transiciones se ejecutan correctamente.
- **VERIFY**: `pnpm build`

#### H7.3: Actualización de manifiesto y pruebas de integración (`qa`) (HECHO)
- **GOAL**: Actualizar `tests/orbita-titan/assets-manifest.test.ts` y validar pruebas completas.
- **OUTCOME**: Suite de pruebas actualizada que verifica la existencia de los nuevos fondos e iconos.
- **SCOPE**: `tests/orbita-titan/assets-manifest.test.ts`.
- **CONSTRAINTS**: Mantener al 100% el éxito de la suite de pruebas.
- **ACCEPTANCE**: `pnpm check && pnpm test && pnpm build` pasan sin errores.
- **VERIFY**: `pnpm check && pnpm test && pnpm build`

---

### H8: Rediseño pixel art de drops de combate (XP, créditos y minerales) (HECHO)
- **Estado**: hecho
- **Traza**: R1, R2, R13
- **Criterio**: Sprites pixel art dedicados para drops de XP, créditos y minerales en la arena con pulso sutil (`pnpm check` exit 0, `pnpm build` exit 0, `pnpm test` 15 files / 104 tests passed, 64 asset files verified).
- **Objetivo**: Reemplazar los indicadores procedurales actuales por sprites pixel art de producción coherentes con el estilo táctico.
- **Frontera**: Afecta a la hoja de conceptos, recursos de sprites y renderizador de entidad de drop.
- **Depende de**: H7.
- **Cota**: 3 subhitos.

#### H8.1: Hoja de concepto y sprites de producción (`pixel-artist`) (HECHO)
- **GOAL**: Crear concept sheet (`assets/concept-art/concept-drops-sheet.png`) y sprites pixel art en `public/assets/sprites/` para XP/energía, créditos y minerales.
- **OUTCOME**: Sprites individuales y hojas de sprites para drops de combate con lectura clara en tamaño pequeño.
- **SCOPE**: `public/assets/sprites/`.
- **CONSTRAINTS**: Estilo Tactical Sci-Fi coherente con los elementos existentes.
- **ACCEPTANCE**: Sprites guardados en formato PNG transparente y estructurados.
- **VERIFY**: `pnpm build`

#### H8.2: Precarga y renderizado con pulso en arena (`gamedev`) (HECHO)
- **GOAL**: Precargar los sprites de drops en `BootScene.ts` y renderizarlos con animación de pulso sutil en `ArenaRenderer.ts`.
- **OUTCOME**: Sustitución de los orbes geométricos procedurales por los nuevos sprites animados en la arena.
- **SCOPE**: `src/features/orbita-titan/phaser/BootScene.ts`, `ArenaRenderer.ts`.
- **CONSTRAINTS**: Animaciones ligeras y optimizadas para múltiples drops simultáneos.
- **ACCEPTANCE**: Los drops aparecen en la arena con su sprite y efecto de pulso visual.
- **VERIFY**: `pnpm build`

#### H8.3: Actualización de pruebas de assets y verificación (`qa`) (HECHO)
- **GOAL**: Actualizar `tests/orbita-titan/assets-manifest.test.ts` y verificar integridad general.
- **OUTCOME**: Test de manifiesto actualizado incorporando los sprites de drops.
- **SCOPE**: `tests/orbita-titan/assets-manifest.test.ts`.
- **CONSTRAINTS**: Cobertura completa de pruebas unitarias y de integración.
- **ACCEPTANCE**: `pnpm check && pnpm test && pnpm build` ejecutados con éxito.
- **VERIFY**: `pnpm check && pnpm test && pnpm build`

---

### H99: Revisión de audio ambiental, árbol visual 4×6 y verificación integral (HECHO)
- **Estado**: hecho
- **Traza**: R1, R5, R14
- **Criterio**: Audio ambiental espacial suave sin zumbido, árbol de habilidades visual conectado 4×6 en `SkillsTab.ts`, retirada de pestaña redundante `Tecnol.` en `ControlPanelScene.ts` y verificación integral (`pnpm check` exit 0, `pnpm build` exit 0, `pnpm test` 15 files / 104 tests passed).
- **Objetivo**: Perfeccionar la experiencia sonora, conectar visualmente el árbol de habilidades y validar el cierre de los hitos actuales.
- **Frontera**: Módulo de audio, interfaz de habilidades en Phaser y validación integral.
- **Depende de**: H8.
- **Cota**: 3 subhitos.

#### H99.1: Revisión de audio y eliminación de zumbido (`gamedev`) (HECHO)
- **GOAL**: Revisar `src/features/orbita-titan/game/audio.ts` — eliminar zumbido monótono, implementar ambientación espacial suave/musical (silenciable), equilibrar volúmenes SFX y comprobar ducking `-4 dB`.
- **OUTCOME**: Sistema de audio refinado con atmósfera limpia y sin fatiga auditiva.
- **SCOPE**: `src/features/orbita-titan/game/audio.ts`.
- **CONSTRAINTS**: Cero distorsión y respuesta inmediata a controles de silencio.
- **ACCEPTANCE**: El sonido ambiental es agradable y los efectos respetan la jerarquía y el ducking.
- **VERIFY**: `pnpm build && pnpm test`

#### H99.2: Verificación final integral y ejecución de pruebas (`qa`) (HECHO)
- **GOAL**: Ejecutar verificación final integral de compilación, comprobación estática y pruebas (`pnpm check && pnpm test && pnpm build`).
- **OUTCOME**: Entregable validado de punta a punta con 15 ficheros y 104 pruebas superadas.
- **SCOPE**: Todo el repositorio del entregable.
- **CONSTRAINTS**: Todas las pruebas y compilaciones deben retornar código de salida 0.
- **ACCEPTANCE**: Pruebas completas superadas sin incidencias.
- **VERIFY**: `pnpm check && pnpm test && pnpm build`

#### H99.3: Árbol de habilidades visual conectado 4×6 y retirada de pestaña `Tecnol.` (`frontend` / `gamedev`) (HECHO)
- **GOAL**: Conectar visualmente el árbol de habilidades 4×6 en `SkillsTab.ts` y retirar la pestaña redundante `Tecnol.` de `ControlPanelScene.ts`.
- **OUTCOME**: Estructura de pestañas optimizada y árbol de habilidades renderizado interactivamente en el panel de control.
- **SCOPE**: `src/features/orbita-titan/phaser/tabs/SkillsTab.ts`, `ControlPanelScene.ts`.
- **CONSTRAINTS**: Mantener la interfaz limpia y sin elementos duplicados o redundantes.
- **ACCEPTANCE**: Pestaña `Tecnol.` eliminada y árbol de habilidades 4×6 operativo y visualmente conectado.
- **VERIFY**: `pnpm build && pnpm test`

---

### H9: Control granular de audio (3 canales + persistencia) (HECHO)
- **Estado**: hecho
- **Traza**: R5
- **Criterio**: 3 canales independientes en `audio.ts` (`Ambientación`, `Combate/SFX`, `Alertas/UI`) + volumen general (`master`) + silencio por canal, persistido en `localStorage`, con panel/popover de mezcla accesible desde el HUD y `TitleScene` (`pnpm check` exit 0, `pnpm build` exit 0, `pnpm test` 16 archivos, 110 tests pasados, incluyendo `tests/orbita-titan/h9-audio-mixer.test.ts`).
- **Objetivo**: Proveer control granular del audio para el usuario con persistencia de preferencias de volumen y silencio.
- **Frontera**: Módulo de audio y paneles de configuración/popover de la interfaz.
- **Depende de**: H99.
- **Cota**: 2 subhitos.

#### H9.1: Canales independientes, volumen y persistencia (`gamedev`) (HECHO)
- **GOAL**: Implementar 3 canales en `audio.ts` (`Ambientación`, `Combate/SFX`, `Alertas/UI`), control master y silencio por canal, persistidos en `localStorage`, junto con el panel/popover accesible desde HUD y `TitleScene`.
- **OUTCOME**: Sistema de audio modular con persistencia y controles accesibles de mezcla (`src/features/orbita-titan/game/audio.ts`, `src/features/orbita-titan/phaser/AudioMixerPopover.ts`, `ArenaHud.ts`).
- **SCOPE**: `src/features/orbita-titan/game/audio.ts`, `src/features/orbita-titan/phaser/AudioMixerPopover.ts`, `ArenaHud.ts`.
- **CONSTRAINTS**: Cero pérdida de estado al recargar y sincronización instantánea con los reproductores de audio.
- **ACCEPTANCE**: El usuario puede ajustar volúmenes o silenciar canales individualmente y la preferencia persiste.
- **VERIFY**: `pnpm check && pnpm test && pnpm build`

#### H9.2: Pruebas unitarias de mezcla y verificación integral (`qa`) (HECHO)
- **GOAL**: Añadir pruebas unitarias para canales, mezcla y persistencia de audio, ejecutando la validación completa.
- **OUTCOME**: Tests específicos de audio en la suite (`tests/orbita-titan/h9-audio-mixer.test.ts`) y ejecución correcta de las comprobaciones.
- **SCOPE**: `tests/orbita-titan/h9-audio-mixer.test.ts`.
- **CONSTRAINTS**: Cobertura robusta de los nuevos canales y persistencia.
- **ACCEPTANCE**: `pnpm check && pnpm test && pnpm build` exitosos.
- **VERIFY**: `pnpm check && pnpm test && pnpm build`

---

### H10: Rediseño integral de la Flota (arte pixel art + vista táctica) (HECHO)
- **Estado**: hecho
- **Traza**: R1, R2, R4
- **Criterio**: Lámina de concepto, sprites pixel art diferenciados por clase de nave/dron en `public/assets/sprites/` (`fleet-interceptor.png`, `fleet-extractor.png`, `fleet-escort.png`, `fleet-corvette.png`), renderizado en `ArenaRenderer.ts` y vista táctica interactiva de formaciones (*Vanguardia*, *Escolta*, *Enjambre*) en `FleetTab.ts` (`pnpm check` exit 0, `pnpm build` exit 0, `pnpm test` 16 archivos, 112 tests pasados).
- **Objetivo**: Elevar la calidad visual y la interactividad táctica de la flota desplegada.
- **Frontera**: Concept art, sprites de flota, renderizado en arena y pestaña de flota.
- **Depende de**: H9.
- **Cota**: 3 subhitos.

#### H10.1: Lámina de concepto y sprites pixel art de flota (`pixel-artist`) (HECHO)
- **GOAL**: Generar lámina de concepto (`assets/concept-art/concept-fleet-sheet.png`) y sprites pixel art diferenciados en `public/assets/sprites/` (`fleet-interceptor.png`, `fleet-extractor.png`, `fleet-escort.png`, `fleet-corvette.png`).
- **OUTCOME**: Recursos gráficos definidos para cada clase de nave y dron de la flota.
- **SCOPE**: `assets/concept-art/concept-fleet-sheet.png`, `public/assets/sprites/`.
- **CONSTRAINTS**: Estilo Tactical Sci-Fi coherente con la paleta de Órbita Titán.
- **ACCEPTANCE**: Sprites limpios y guardados en las rutas especificadas.
- **VERIFY**: `pnpm build`

#### H10.2: Precarga, renderizado y vista táctica en FleetTab (`gamedev`) (HECHO)
- **GOAL**: Precargar assets en `BootScene.ts` / `assetKeys.ts`, renderizar por clase en `ArenaRenderer.ts` y rediseñar `FleetTab.ts` con vista táctica interactiva de formaciones (*Vanguardia*, *Escolta*, *Enjambre*).
- **OUTCOME**: Visualización dedicada de la flota y gestión interactiva de formaciones tácticas.
- **SCOPE**: `src/features/orbita-titan/phaser/BootScene.ts`, `ArenaRenderer.ts`, `FleetTab.ts`.
- **CONSTRAINTS**: Fluidez visual y respuesta táctil precisa en la pestaña de flota.
- **ACCEPTANCE**: La flota muestra sus nuevos sprites según clase y permite alternar formaciones.
- **VERIFY**: `pnpm build`

#### H10.3: Actualización de manifiesto de assets y pruebas (`qa`) (HECHO)
- **GOAL**: Actualizar `tests/orbita-titan/assets-manifest.test.ts` y verificar compilación y pruebas.
- **OUTCOME**: Test de manifiesto actualizado y validación general superada.
- **SCOPE**: `tests/orbita-titan/assets-manifest.test.ts`.
- **CONSTRAINTS**: Mantener la integridad de toda la suite de pruebas.
- **ACCEPTANCE**: `pnpm check && pnpm test && pnpm build` completados sin errores.
- **VERIFY**: `pnpm check && pnpm test && pnpm build`

---

### H11: Concept art de UI semi-diegética (consola de navegación de la nave) (HECHO)
- **Estado**: hecho
- **Traza**: R1, R6
- **Criterio**: Concept art completo de la nueva interfaz semi-diegética tipo panel/puente de navegación en escritorio (`assets/concept-art/concept-ui-diegetic-desktop.png` 1280x720) y móvil (`assets/concept-art/concept-ui-diegetic-mobile.png` 540x960) para mejoras, saltos, carga y árbol de habilidades. (`pnpm build` exit 0, assets verificados).
- **Objetivo**: Prototipar y definir visualmente la interfaz semi-diegética inmersiva de la consola de navegación.
- **Frontera**: Generación exclusiva de concept art de UI bajo `assets/concept-art/`.
- **Depende de**: H10.
- **Cota**: 1 subhito.

#### H11.1: Concept art de interfaz semi-diegética de escritorio y móvil (`pixel-artist`) (HECHO)
- **GOAL**: Crear el concept art detallado de la interfaz semi-diegética tipo consola/puente de navegación para escritorio y móvil.
- **OUTCOME**: Ficheros `assets/concept-art/concept-ui-diegetic-desktop.png` (1280x720) y `assets/concept-art/concept-ui-diegetic-mobile.png` (540x960).
- **SCOPE**: `assets/concept-art/`.
- **CONSTRAINTS**: Estética de puente de mando táctico espacial inmersivo.
- **ACCEPTANCE**: Concept art entregado y aprobado por el usuario para proceder a la implementación (H12).
- **VERIFY**: Verificación de existencia y dimensiones de los ficheros de concept art.

---

### H12: Implementación de UI semi-diegética (Puente de Navegación) (HECHO)
- **Estado**: hecho
- **Traza**: R1, R6, R14
- **Criterio**: Visor táctico y HUD semi-diegético en `ArenaHud.ts` junto con la consola de navegación semi-diegética en `ControlPanelScene.ts` operativos y validados mediante tests y compilación (`pnpm check && pnpm test && pnpm build`).
- **Objetivo**: Construir la interfaz de usuario semi-diegética aprobada en el concept art, integrando visores, telemetría y consola de navegación adaptativa.
- **Frontera**: Código de interfaz Phaser y HUD para Órbita Titán v2.
- **Depende de**: H11.
- **Cota**: 6 subhitos.

#### H12.1: Visor táctico y HUD semi-diegético (`gamedev`) (HECHO)
- **GOAL**: Implementar el visor táctico y HUD semi-diegético en `ArenaHud.ts`.
- **OUTCOME**: Bisel de puente con esquinas tácticas, telemetría superior limpia con sector, recursos y efectos, barra inferior integrada de casco y escudo, y botones de deflector y nova en escritorio y móvil (`>= 44×44 px`).
- **SCOPE**: `src/features/orbita-titan/phaser/ArenaHud.ts`.
- **CONSTRAINTS**: Respetar dimensiones mínimas táctiles y claridad visual sobre el área de combate.
- **ACCEPTANCE**: El HUD semi-diegético muestra la telemetría y controles tácticos con fidelidad al concept art.
- **VERIFY**: `pnpm build`

#### H12.2: Consola de Navegación semi-diegética y pestañas (`gamedev`) (HECHO)
- **GOAL**: Programar la consola de navegación semi-diegética en `ControlPanelScene.ts` y sus pestañas.
- **OUTCOME**: Chasis metálico (`#0d1526`/`#1e2d4a`) con biseles y LEDs, barra rápida de salto de sector (`SALTAR S0X >`), pestañas limpias y chevrón retráctil en móvil.
- **SCOPE**: `src/features/orbita-titan/phaser/ControlPanelScene.ts`, pestañas de interfaz.
- **CONSTRAINTS**: Navegación fluida y adaptativa entre escritorio y móvil.
- **ACCEPTANCE**: La consola interactiva permite alternar pestañas y ejecutar saltos de sector correctamente.
- **VERIFY**: `pnpm build`

#### H12.3: Pase piel pixel-art `pixelUi.ts` (`gamedev`) (HECHO)
- **GOAL**: Implementar el módulo de estilo visual `pixelUi.ts` para componentes de interfaz con estética CRT, biseles tácticos y paneles metálicos.
- **OUTCOME**: Estilos reutilizables y contenedores gráficos con textura pixel art para botones, paneles y marcos de la consola.
- **SCOPE**: `src/features/orbita-titan/phaser/pixelUi.ts`.
- **CONSTRAINTS**: Consistencia visual absoluta con el resto del renderizador pixel art.
- **ACCEPTANCE**: Los elementos de UI adoptan la piel pixel art sin artefactos borrosos.
- **VERIFY**: `pnpm build`

#### H12.4: Tipografía `Silkscreen` + `JetBrains Mono` a `resolution: 2` (`gamedev`) (HECHO)
- **GOAL**: Configurar fuentes tipográficas nítidas (`Silkscreen` para títulos y `JetBrains Mono` para datos numéricos) con `resolution: 2` en el canvas de Phaser.
- **OUTCOME**: Textos perfectamente legibles y escalados sin pérdida de nitidez en alta resolución lógica.
- **SCOPE**: `src/features/orbita-titan/phaser/` configuración del juego y textos.
- **CONSTRAINTS**: Rendimiento óptimo en renderizado de texto.
- **ACCEPTANCE**: Las fuentes cargan y se renderizan con total nitidez.
- **VERIFY**: `pnpm build`

#### H12.5: Migración de `TitleScene` y modales (`gamedev`) (HECHO)
- **GOAL**: Migrar la escena de título (`TitleScene.ts`) y las ventanas modales (`ModalScene.ts`, `AudioMixerPopover.ts`) al nuevo lenguaje visual semi-diegético.
- **OUTCOME**: Experiencia de menú principal y modales coherente con el puente de navegación.
- **SCOPE**: `src/features/orbita-titan/phaser/TitleScene.ts`, `AudioMixerPopover.ts`.
- **CONSTRAINTS**: Transiciones limpias y cierre de modales táctiles preciso.
- **ACCEPTANCE**: Título y modales muestran la nueva estética de consola de puente.
- **VERIFY**: `pnpm build`

#### H12.6: Interruptor `TEMBLOR PANTALLA: ON/OFF` y verificación de QA (`qa`) (HECHO)
- **GOAL**: Añadir interruptor de configuración de temblor de pantalla (`TEMBLOR PANTALLA: ON/OFF`) persistido en opciones y ejecutar la verificación completa de QA.
- **OUTCOME**: Opción de accesibilidad/preferencias operativa y suite de pruebas (`pnpm check`, `pnpm build`, `pnpm test`) ejecutada con éxito en 17 archivos / 122 tests.
- **SCOPE**: `src/features/orbita-titan/game/`, `src/features/orbita-titan/phaser/`, `tests/`.
- **CONSTRAINTS**: Cero regresiones y total conformidad con los requisitos.
- **ACCEPTANCE**: `pnpm check && pnpm test && pnpm build` devuelven código de salida 0.
- **VERIFY**: `pnpm check && pnpm test && pnpm build`

---

## 4. Matriz de trazabilidad

| Requisito | Hitos asociados | Descripción breve |
|---|---|---|
| **R1** | H3, H4, H6, H7, H8 | Dirección visual pixel art, rejilla lógica `900×600`, arte `450×300`, fondos por sector, paleta oficial y efectos `pixelfx`. |
| **R2** | H1, H8 | Escalado y progresión v2 sin techo, Reactor Magnético, sectores, Prestigio v2, guardado v2 y drops de combate. |
| **R3** | H2 | Evolución de 5 chasis de estación, modificadores ambientales de sectores y 2 eventos tácticos. |
| **R4** | H2 | Jefes con puntos débiles y Fase 2, 3 formaciones de flota y barra Nova Orbital de 360°. |
| **R5** | H4, H99 | Sensación de juego con trauma, hit-stop, retroceso, destellos, explosiones de jefe y audio ambiental jerarquizado. |
| **R6** | H4, H5, H6, H7 | UX adaptativa con límite en `768` px, designs vertical y horizontal, objetivos táctiles, HUD por eventos e iconos UI. |
| **R13** | H1, H3, H8 | 16 minerales por cuadrante (4 comunes, 6 raros, 6 épicos), protección automática de Auto-Refinado y drops asociados. |
| **R14** | H2, H6 | Árbol de Habilidades de 24 nodos (4 ramas), botón «Ir al Sector X» y rastreador fijado en HUD. |
| **R15** | H2 | 3 Mecánicas de enganche: Maestría de Sector (Rangos 1–5), Fiebre Mineral rotativa y Contratos de Cuadrante. |
