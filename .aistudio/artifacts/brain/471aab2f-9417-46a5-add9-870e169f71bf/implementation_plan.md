# EFOTBAL 2026 — Rediseño Completo e Interfaces 3D

Reconstruiremos desde código el **Menú Principal** y la **Pantalla de Selección de Equipos** de **EFOTBAL 2026** siguiendo fielmente la identidad visual azul, roja y verde neón de tus dos imágenes de referencia (inspirada en la presentación clásica de fútbol móvil), conservando íntegros el motor 3D 11 vs 11, la física avanzada del balón, los 40 escudos reales, el Modo Carrera con Mercado de Fichajes y el Multijugador Online.

---

## Revisión del Usuario y Decisiones Clave

> [!IMPORTANT]
> Como no se enviaron respuestas al cuestionario previo, el plan adopta las opciones recomendadas por defecto. Si deseas ajustar alguna antes de ejecutar, indícalo en tu respuesta.

- **Torneos (botón nuevo)**: Copa eliminatoria **Copa EFOTBAL 2026** de 8 equipos (mezcla de LaLiga y Premier League o filtrada por liga) con cuadro visual (*Cuartos → Semifinal → Final*), opción de jugar cada partido en 3D o simularlo, y progreso guardado localmente.
- **Escudos y banderas**: Conservamos los **40 escudos PNG reales** ya integrados con fondo transparente y añadimos **banderas vectoriales nítidas** (`España` e `Inglaterra`) que cambian automáticamente según la liga del club seleccionado.
- **Formación**: Un selector único que aplica la formación elegida a tu equipo local (`4-3-3`, `4-4-2`, `4-2-3-1`, `3-5-2`, `4-1-4-1` y `5-3-2`), manteniendo una formación equilibrada automática para el rival.
- **Botón Salir**: Abre un diálogo de confirmación que guarda las preferencias, sale del modo pantalla completa si está activo y lleva a una pantalla limpia de reposo con botón para reanudar inmediatamente (los navegadores no permiten cerrar pestañas por código).
- **Sin selector de estadios ni momento del día**: En la pantalla de selección de equipos **se elimina completamente** cualquier selector de estadio o clima; los partidos arrancan siempre en el estadio 3D nocturno cinematográfico de las referencias.

---

## 1. Visión General y Concepto

- **Qué ofrece**: Una experiencia comercial completa de fútbol 3D 11 vs 11 con marca propia **EFOTBAL 2026 — Fútbol Sin Límites**, donde tanto el menú principal como el selector de equipos combinan escenas 3D en tiempo real, transiciones fluidas, efectos de brillo metálico y sonidos de interfaz sintetizados.
- **Público objetivo**: Jugadores de navegador y teléfonos Android (en orientación horizontal y modo pantalla completa) que buscan partidos rápidos, modo carrera de mánager, copas eliminatorias y duelos online.
- **Valor principal**: Cada botón visible ejecuta un modo o acción real (cero elementos decorativos muertos), y cambiar equipos actualiza de forma instantánea el **jugador 3D de cuerpo completo**, uniforme, escudo, nombre, bandera, estadísticas y brillo del panel.

---

## 2. Experiencia de Usuario y Diseño Visual

### Flujos Principales
1. **Menú Principal → Jugar**: Estadio 3D nocturno en vivo con gradas iluminadas y balón 3D de gran escala en primer plano derecho. Al tocar **JUGAR**, suena un clic deportivo y se abre la pantalla azul/roja de selección de equipos.
2. **Selección de Equipos → Presentación Previa → Partido 11 vs 11**:
   - El usuario elige liga abajo (**LALIGA** o **PREMIER LEAGUE**) y cambia independientemente el equipo **Local (azul)** o **Visitante (rojo)** con sus flechas.
   - Configura únicamente **Formación**, **Duración (4/5/6/8/10 min)** y **Dificultad de IA (Fácil / Amateur / Profesional / Leyenda)**.
   - Al pulsar el botón azul **INICIAR PARTIDO**, se valida que los dos clubes sean distintos, se carga el estadio 3D nocturno, se reproduce una **presentación previa animada** con ambos escudos, banderas, nombres y `VS`, y comienza el partido 11 vs 11.
3. **Menú Principal → Modos Complementarios**:
   - **MODO CARRERA**: Conserva la clasificación, calendario, plantilla, entrenamiento y mercado de fichajes existentes.
   - **MULTIJUGADOR**: Conserva las salas online con código, chat y sincronización en tiempo real.
   - **TORNEOS**: Abre el bracket de la **Copa EFOTBAL 2026** (8 clubes, eliminación directa en 3D o simulada).
   - **OPCIONES**: Abre el panel real de sonido, efectos de interfaz, cámara predeterminada, calidad gráfica (`Alta` / `Media` / `Android Ligera`), controles táctiles y pantalla completa.
   - **Icono Estadísticas (arriba derecha)**: Muestra el historial real acumulado de partidos, victorias, empates, derrotas, goles y racha.
   - **Icono Controles (arriba derecha en selector)**: Muestra una guía rápida de teclado y controles táctiles.
   - **SALIR**: Confirmación elegante con salida de pantalla completa y opción de volver a entrar.

### Identidad Visual (Fiel a las dos referencias)
- **Paleta y atmósfera**:
  - *Fondo dominante*: Noche de estadio profunda (`#050d1d` → `#0c1b36`) con iluminación cinematográfica de reflectores fríos y haces azul/rojo sutiles.
  - *Acento primario (JUGAR)*: Verde neón deportivo (`#16d947` / `#0aa833`) con borde luminoso y barrido de brillo al interactuar.
  - *Panel Local y Botón Iniciar Partido*: Azul eléctrico metálico (`#0a2b66` → `#0e67e8` / borde `#22a7ff`).
  - *Panel Visitante y Año `2026`*: Rojo carmesí competitivo (`#5a0c18` → `#d91b2c` / borde `#ff3b4d`).
  - *Metales y emblema*: Blanco/plata cromado para el logotipo `EFOTBAL` y dorado (`#f5b82e` / `#ffe07d`) para la corona del escudo personalizado.
- **Tipografía**:
  - Display deportiva inclinada y condensada (`Barlow Condensed` en peso 800, con estilo atlético para titulares y marcadores) + sans limpia (`DM Sans`) para controles y métricas tabulares (`tabular-nums`).
- **Componentes e iconografía**:
  - Botones laterales en forma de paralelogramo inclinado con bisel luminoso superior, icono blanco nítido a la izquierda y respuesta táctil de escala + brillo en menos de `200ms`.
  - **Escudo personalizado de EFOTBAL 2026** dibujado en SVG vectorial con corona dorada, estrellas laterales y balón clásico.
  - **Barra inferior del menú**: Franja limpia con `"Disfruta del mejor fútbol en 3D"` a la izquierda y `"¡Vive la pasión del fútbol!"` con corte diagonal rojo a la derecha.
  - **Selector de equipos**: Dos paneles biselados con bordes luminosos (azul izquierda, rojo derecha), cada uno flanqueado por un **jugador 3D real de cuerpo completo** vestido con el uniforme del club elegido (camiseta, pantalón, medias, tono de piel y peinado del jugador estrella), escudo real, bandera, barras de `ATA`/`MED`/`DEF` y flechas activas. En el centro, un **`VS`** metálico grande con destello vertical azul/rojo animado.

### Interacción y Rendimiento
- Efectos de sonido de interfaz (hover suave, clic metálico, cambio de equipo, confirmación y arranque de partido) integrados en el motor de audio existente y controlados desde **Opciones**.
- Respeto estricto por `prefers-reduced-motion`, objetivos táctiles amplios para Android, y soporte de **pantalla completa** (`Fullscreen API`) + orientación horizontal amigable en móvil.
- Un único canvas 3D principal para el estadio y un visor 3D ligero compartido para los dos jugadores de cuerpo completo (evitando múltiples contextos WebGL innecesarios en teléfonos Android).

---

## 3. Decisiones Clave de Producto y Compromisos

1. **Un solo renderer 3D eficiente para los dos jugadores del selector**
   - *Enfoque*: Reutilizar el modelo articulado existente (mejorado con proporciones más estilizadas, cuello/dorsal en la camiseta y pose heroica de cuerpo completo) dentro de un escenario 3D dedicado para la vista previa de **Local vs Visitante**, con cámara e iluminación azul/roja de dos puntos.
   - *Por qué*: Cumple el requisito de **jugadores 3D reales de cuerpo completo** que actualizan su uniforme al instante sin saturar la memoria WebGL de teléfonos Android.
   - *Alternativa descartada*: Usar dos canvases WebGL separados (alto riesgo de pérdida de contexto en Android) o imágenes estáticas (prohibido por el usuario).

2. **Balón 3D gigante en primer plano en el Menú Principal**
   - *Enfoque*: Posicionar un balón 3D de alta resolución con textura personalizada `EFOTBAL 2026` (corona, líneas azules/rojas y costuras) sobre el césped nocturno iluminado en el tercio inferior derecho del estadio, con rotación sutil e iluminación cinematográfica.
   - *Por qué*: Recrea el impacto visual exacto de la referencia sin bloquear los 6 botones laterales ni impedir que el estadio y la afición brillen detrás.

3. **Solamente dos ligas visibles en el Selector (`LALIGA` y `PREMIER LEAGUE`)**
   - *Enfoque*: Dos botones grandes con estilo metálico (activo resaltado en azul luminoso) que filtran los clubes disponibles al usar las flechas de Local/Visitante o elegir directamente desde una vista desplegable rápida si se desea. Se excluye cualquier otra liga.
   - *Por qué*: Cumple exactamente la regla de mostrar únicamente **LALIGA** y **PREMIER LEAGUE** con máxima claridad visual.

4. **Persistencia local de Opciones, Torneos y Estadísticas**
   - *Enfoque*: Guardar en `localStorage` las preferencias de audio/calidad/cámara, el progreso de la **Copa EFOTBAL 2026** y el historial estadístico de partidos (manteniendo intacto el guardado actual del Modo Carrera).
   - *Por qué*: Cero fricción para el jugador, funciona sin login y persiste entre recargas tanto en navegador como en Android.

---

## 4. Arquitectura Técnica y Estrategia de Datos

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                    EFOTBAL 2026 (Estado Global App)                     │
│  screen: title | team-select | pre-match | playing | career |           │
│          multiplayer | tournament | exit                                │
│  modals: options | stats | controls                                     │
└───────┬───────────────────────────┬───────────────────────────┬─────────┘
        │                           │                           │
        ▼                           ▼                           ▼
┌───────────────────┐     ┌────────────────────┐     ┌────────────────────┐
│ Escena 3D Estadio │     │  Interfaz React    │     │  Persistencia      │
│ (Three.js único)  │     │                    │     │  localStorage      │
│                   │     │ • Menú Principal   │     │                    │
│ • Estadio noche   │     │   (6 botones real) │     │ • Opciones y audio │
│ • Césped + gradas │     │ • Selector Dual    │     │ • Estadísticas     │
│ • Balón 3D hero   │     │   (Local/Rival +   │     │ • Copa EFOTBAL     │
│ • 2 Jugadores 3D  │     │    VS + 2 ligas +  │     │ • Modo Carrera     │
│   en vitrina azul │     │    3 ajustes)      │     │                    │
│   y roja          │     │ • Intro Pre-Partido│     └────────────────────┘
│ • Partido 11v11   │     │ • HUD Partido      │
│   con física real │     │ • Torneos / Opcion.│     ┌────────────────────┐
└───────────────────┘     └────────────────────┘     │ Servidor Online    │
                                                     │ Express + WS       │
                                                     │ (Salas existentes) │
                                                     └────────────────────┘
```

### Modelo de Datos y Estados Nuevos
- **Configuración de Opciones (`GameOptions`)**: volumen maestro, efectos de interfaz, cámara por defecto (`broadcast` / `tele` / `behind`), calidad gráfica (`high` / `medium` / `low`), controles táctiles en pantalla (`auto` / `on` / `off`).
- **Estadísticas Históricas (`PlayerStatsSummary`)**: partidos jugados, victorias, empates, derrotas, goles a favor/en contra, mejor racha y últimos 10 resultados.
- **Torneo (`TournamentState`)**: liga seleccionada (`laliga` / `premier` / `mixed`), 8 clubes participantes, llaves de *Cuartos → Semifinal → Final*, campeón y enlace directo para jugar cualquier llave pendiente en 3D.
- **Formaciones ampliadas (`FormationId`)**: se conservan `4-3-3`, `4-4-2`, `4-2-3-1`, `3-5-2` y se añaden `4-1-4-1` y `5-3-2`.
- **Dificultad ampliada (`Difficulty`)**: `easy` (*Fácil*), `amateur` (*Amateur*), `pro` (*Profesional*) y `legend` (*Leyenda*), todas conectadas al comportamiento real de la IA en la simulación.
- **Banderas y estrellas del club**: cada club recibe su país (`es` / `gb-eng`) y referencia a su jugador estrella para vestir y personalizar al instante al jugador 3D en el selector.

### Mapeo de Interacciones y Transiciones
- **Menú Principal**:
  - `JUGAR` → sonido UI → `team-select` (la escena 3D pasa automáticamente al encuadre de vitrina con los 2 jugadores 3D de cuerpo completo enfrentados en el estadio nocturno).
  - `MODO CARRERA` → `career` (existente intacto).
  - `MULTIJUGADOR` → `multiplayer` (existente intacto).
  - `TORNEOS` → `tournament` (permite crear copa, simular rondas o jugar tu partido en 3D).
  - `OPCIONES` / icono engranaje → abre panel modal de ajustes reales (con efecto inmediato en audio, calidad gráfica y controles).
  - Icono estadísticas → abre modal con historial real de partidos.
  - `SALIR` → confirmación → sale de pantalla completa y muestra pantalla de reposo con botón para volver.
- **Selector de Equipos**:
  - `ATRÁS` → vuelve al Menú Principal (`title`) con el balón 3D en primer plano.
  - Flechas `<` / `>` de **Local** y **Rival** → avanzan/retroceden por los clubes de la liga activa garantizando que nunca coincidan dos equipos iguales; actualizan al instante uniforme del jugador 3D, escudo, nombre, bandera, `ATA`/`MED`/`DEF` y sonido UI.
  - Botones `LALIGA` / `PREMIER LEAGUE` → filtran y muestran los equipos correspondientes de esa liga (sin otras competiciones). También permiten abrir la cuadrícula rápida con todos los clubes de la liga elegida si el usuario desea saltar directamente a uno específico.
  - Controles `Formación`, `Duración (min)` y `Dificultad IA` → selectores con flechas `<` / `>` o clic directo para ciclar rápidamente (optimizado para pulgares en Android).
  - Botón azul **`INICIAR PARTIDO`** → valida clubes distintos → transición **`pre-match`** (~2.6s con animación de ambos escudos, banderas, nombres, formación y `VS` sobre el estadio 3D iluminado) → arranque automático del **partido 11 vs 11**.
- **Controles táctiles opcionales en Android**: durante el partido, cuando está en pantalla táctil o activado en Opciones, se muestran controles limpios (joystick virtual izquierdo + botones `Pase`, `Disparo`, `Hueco`, `Entrada`) conectados al mismo estado de entrada del motor existente.
- **Verificación posterior a la ejecución**: pruebas unitarias de la lógica de torneos, formaciones y dificultades; compilación y lint limpios; inspección real en navegador (escritorio 1440×900 y móvil horizontal Android ~844×390) comprobando Menú Principal, Selector de Equipos, cambio real de ambos uniformes 3D, Torneos, Opciones, Presentación Previa y arranque del partido 11 vs 11.
