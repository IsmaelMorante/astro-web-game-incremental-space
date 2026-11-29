<div align="center">

<img src="assets/concept-art/readme-hero-banner.png" alt="Órbita Titán v2 — Banner principal" width="100%" />

<h1>Órbita Titán v2</h1>

<p><strong>Juego incremental espacial de pixel art táctico con combate orbital, 6 sectores y progresión sin techo.</strong></p>

<p>
  <img src="https://img.shields.io/badge/Phaser-3.90-22D3EE?style=for-the-badge&logo=phaser&logoColor=070B14" alt="Phaser 3.90" />
  <img src="https://img.shields.io/badge/TypeScript-5.7-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript 5.7" />
  <img src="https://img.shields.io/badge/Vite-6-A855F7?style=for-the-badge&logo=vite&logoColor=white" alt="Vite 6" />
  <img src="https://img.shields.io/badge/Vitest-3.2-34D399?style=for-the-badge&logo=vitest&logoColor=070B14" alt="Vitest" />
  <img src="https://img.shields.io/badge/pnpm-workspace-F59E0B?style=for-the-badge&logo=pnpm&logoColor=070B14" alt="pnpm" />
  <img src="https://img.shields.io/badge/v2-En%20desarrollo-FF5E3A?style=for-the-badge" alt="v2 En desarrollo" />
</p>

</div>

---

## Qué es Órbita Titán

**Órbita Titán** es un juego incremental de ciencia ficción táctica ambientado en una arena orbital de `900×600` píxeles lógicos. Tu estación defiende el centro del cuadrante de forma autónoma mientras interceptas objetivos con pulsos manuales y recolectas minerales.

- **6 sectores con modificadores**: avanza desde *Cinturón de Hierro* hasta *Distorsión Temporal* con dificultad y recompensas crecientes.
- **16 minerales y Auto-Refinado**: extrae 4 minerales comunes globales, 6 raros y 6 épicos únicos por sector con protección configurable.
- **5 mejoras núcleo sin tope**: escala cañón, cadencia, casco, dron y Reactor Imán con multiplicadores `×2,0` cada 10 niveles.
- **Árbol de habilidades de 24 nodos**: desbloquea mejoras visuales permanentes en 4 ramas tácticas con costes combinados de varios sectores.
- **Evolución en 5 chasis (T1–T5)**: transforma tu estación desde una sonda orbital hasta la Estación Singularidad con láser defensivo.
- **Flota de 4 clases y jefes tácticos**: despliega unidades Interceptor, Extractor, Escolta y Corbeta en 3 formaciones tácticas. Destruye puntos débiles de jefes y descarga la **Nova Orbital** de 360°.
- **Mezclador de audio de 3 canales**: ajusta por separado el volumen de Ambiente, Combate e interfaz de usuario (UI) desde el botón `SFX`.
- **Prestigio v2 (Salto Hiperespacial)**: reinicia la expedición tras el sector 4 para ganar Fragmentos de Singularidad (FS) y activar mejoras permanentes.

---

## Galería visual

<table>
  <tr>
    <td align="center" width="50%">
      <img src="assets/concept-art/concept-sectors-sheet.png" alt="6 Sectores y modificadores" width="100%" />
      <br />
      <sub><strong>6 Sectores y modificadores</strong> · Paletas tácticas y efectos ambientales</sub>
    </td>
    <td align="center" width="50%">
      <img src="assets/concept-art/concept-minerals-sheet.png" alt="16 Minerales y Auto-Refinado" width="100%" />
      <br />
      <sub><strong>16 Minerales y Auto-Refinado</strong> · 4 comunes, 6 raros y 6 épicos</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="assets/concept-art/concept-entities-sheet.png" alt="Evolución T1–T5, flota y jefes" width="100%" />
      <br />
      <sub><strong>Evolución T1–T5, flota y jefes</strong> · Chasis, escoltas y puntos débiles</sub>
    </td>
    <td align="center" width="50%">
      <img src="assets/concept-art/concept-ui-diegetic-desktop.png" alt="Interfaz semi-diegética en escritorio" width="100%" />
      <br />
      <sub><strong>Interfaz semi-diegética Arena-First</strong> · Vista de escritorio 66/34 con 6 pestañas</sub>
    </td>
  </tr>
</table>

<details>
<summary>Ver maquetas adicionales (móvil, árbol de habilidades de 24 nodos y flota de 4 clases)</summary>
<br />
<table>
  <tr>
    <td align="center" width="50%">
      <img src="assets/concept-art/concept-ui-diegetic-mobile.png" alt="Interfaz semi-diegética en móvil" width="100%" />
      <br />
      <sub><strong>Interfaz semi-diegética móvil</strong> · Arena superior, franja táctil y consola inferior</sub>
    </td>
    <td align="center" width="50%">
      <img src="assets/concept-art/concept-skill-tree-mockup.png" alt="Árbol de habilidades de 24 nodos" width="100%" />
      <br />
      <sub><strong>Árbol de habilidades (24 nodos)</strong> · 4 ramas con costes cruzados entre sectores</sub>
    </td>
  </tr>
  <tr>
    <td align="center" colspan="2">
      <img src="assets/concept-art/concept-fleet-sheet.png" alt="Flota aliada de 4 clases" width="75%" />
      <br />
      <sub><strong>Flota aliada (4 clases)</strong> · Interceptor, Extractor, Escolta y Corbeta</sub>
    </td>
  </tr>
</table>
</details>

---

## Finalidad del proyecto

> [!NOTE]
> **Experimento real de desarrollo con inteligencia artificial (IA)**
>
> Este proyecto nace como prueba real de creación asistida por IA. Los modelos **Gemini 4 de Google** generan la arquitectura, el código, las mecánicas, las pruebas, el pixel art y la documentación.
>
> El objetivo consiste en comprobar si una IA sostiene desarrollos extensos y coherentes de principio a fin. Para lograrlo, el flujo parte de una base sólida, dirección clara y toma de decisiones estructurada.

Este repositorio desarrolla un juego web completo con estándares claros de ingeniería y arte técnico:

1. **Lógica desacoplada del renderizado**: todo el motor, las fórmulas matemáticas y la persistencia viven en TypeScript puro sin depender de Phaser.
2. **Pixel art reproducible**: la dirección visual combina una rejilla de arte de `450×300` a escala `2×` con atlas de efectos generados mediante `pixelfx` y `codixel`.
3. **Experiencia de usuario (UX) adaptativa**: la interfaz conmuta de forma fluida en `768 px` entre diseño vertical táctil para móvil y panel lateral para escritorio.
4. **Verificación continua**: cada cambio de comportamiento cuenta con comprobación estática (`tsc --noEmit`) y pruebas automatizadas con Vitest.

---

## Cómo está construido

| Capa | Tecnología | Responsabilidad |
|---|---|---|
| **Simulación y reglas** | TypeScript 5.7 (estricto) | Motor `SpaceGameEngine`, progresión sin tope, minerales y guardado `SaveDataV2` |
| **Render y escenas** | Phaser 3.90 | Bucle de escenas, dibujo pixel art, audio Web Audio y paneles de control |
| **Empaquetado** | Vite 6 + pnpm | Servidor de desarrollo rápido y compilación de producción |
| **Pruebas** | Vitest 3.2 | Pruebas unitarias de fórmulas, guardado, paridad de escena y diseño |
| **Arte y efectos** | `pixelfx` / `codixel` | Hojas de sprites, iconos `16×16` y atlas de efectos visuales |

```mermaid
flowchart LR
  Game["src/features/orbita-titan/game/ (Motor puro, fórmulas y guardado v2)"]
  Phaser["src/features/orbita-titan/phaser/ (Escenas, render pixel art, audio e interfaz)"]
  PublicAssets["public/assets/ (Sprites, fondos, UI y atlas de efectos)"]
  ConceptArt["assets/concept-art/ (Concept art, hojas y maquetas UI)"]
  Tests["tests/ (Suite Vitest de motor y paridad)"]

  Game <-->|"Snapshot y acciones"| Phaser
  PublicAssets -->|"Carga en tiempo de ejecución"| Phaser
  ConceptArt -.->|"Dirección visual y referencia"| PublicAssets
  Game -->|"Validación unitaria"| Tests
  Phaser -->|"Paridad y diseño"| Tests
```

---

## Cómo ejecutarlo

### Requisitos previos

- **Node.js 18+**
- **pnpm**

### Comandos principales

```bash
# Instalar dependencias
pnpm install

# Iniciar servidor de desarrollo
pnpm dev

# Comprobar tipado TypeScript
pnpm check

# Ejecutar suite de pruebas Vitest
pnpm test

# Compilar build de producción
pnpm build
```

### Controles rápidos

| Acción | Escritorio (teclado y ratón) | Móvil (táctil) |
|---|---|---|
| Fijar objetivo y pulso manual | Clic izquierdo sobre el objetivo | Toque sobre el objetivo |
| Recolección con imán de cursor | Mover el puntero sobre los orbes | Deslizar el dedo sobre los orbes |
| Pulso Deflector | `Espacio` o `D` | Botón táctil **Deflector** |
| Nova Orbital | `R` | Botón táctil **Nova** |
| Alternar formación de flota | `F` | Botón táctil **Flota** |
| Cambiar objetivo fijado | `Tab` o `T` | Botón táctil **Objetivo** |
| Activar módulos consumibles | `Q` / `W` / `E` | Botones en franja táctil / cajón |
| Cambiar pestaña del panel | `Alt + 1..6` (Mejoras, Árbol, Carga, Sectores, Flota, Stats) | Selector de 6 pestañas del cajón |
| Pausa y audio | `Esc` / `P` (pausa) · `M` (silencio global) · Botón **SFX** (mezclador de 3 canales) | Botones en barra superior |
