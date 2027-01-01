# Plan de Implementación — Actualización Integral de Realismo EFOTBAL 2026

Actualización completa del motor de partido, la inteligencia artificial, el reglamento arbitral y la presentación de retransmisión de **EFOTBAL 2026**, integrando las 10 mejoras solicitadas en una sola versión cohesiva sin eliminar ni alterar los 40 clubes con sus escudos reales, las 60 selecciones del Ranking FIFA, los menús principales, los controles táctiles de Android, el estadio nocturno ni los modos existentes.

> [!IMPORTANT]
> **Decisiones Clave Confirmadas**
> - **Alcance de la entrega**: Todo integrado en una sola actualización completa dentro del juego actual.
> - **Ejecución de balón parado**: Control manual con flecha de dirección y espera en tu equipo para córners, tiros libres, penales y saques de meta; la IA rival respeta la pausa y posicionamiento antes de ejecutar.
> - **Rigor arbitral**: Reglamento completo activo durante todo el partido (faltas, tarjetas amarillas y rojas, penales, fuera de juego, saques de banda, córners, saques de meta, tiempo añadido, descanso, final y ley de la ventaja).
> - **Cambios y táctica en partido**: Panel de titulares, banquillo, suplentes calentando y cambio de formación en vivo desde la pausa, acompañado de una animación visible en la banda donde el jugador sustituido sale hacia el banquillo y el suplente entra al campo *(se completó la frase final cortada de tu respuesta asumiendo esta animación lateral de entrada/salida con cartel del cuarto árbitro)*.
> - **Compatibilidad y rendimiento**: Preservación total del contenido existente y optimización geométrica ligera para mantener FPS fluidos en Android y navegadores.

---

## 1. Visión General y Concepto Principal

El objetivo es llevar la sensación de partido de **EFOTBAL 2026** al nivel de una simulación deportiva moderna: cada interrupción del juego respira como un partido real, las decisiones arbitrales son claras y justas, el portero responde de forma humana y equilibrada, y el equipo rival lee el marcador para ajustar su estilo.

### Pilares de la Experiencia
- **Ritmo de partido auténtico**: Desde la animación de entrada al campo hasta el pitido final con tiempo añadido anunciado por el cuarto árbitro.
- **Control total en jugadas clave**: Al pitarse córner, tiro libre, penal o saque de meta, el campo entero se ordena, los defensores marcan y tu jugador espera tu apuntado con flecha y confirmación antes de poner el balón en movimiento.
- **Realismo justo y entretenido**: Un motor de porteros **70/30** condicionado al alcance real del tiro, combinado con física de balón con efecto (comba), rebotes naturales y colisiones sólidas.
- **Lectura táctica viva**: La fatiga se nota en carrera y postura; podrás ver a los suplentes calentando en la banda, hacer cambios con animación real de entrada/salida y modificar tu formación sin salir del partido.

---

## 2. Experiencia de Usuario y Diseño Visual

Se mantiene estrictamente la identidad visual actual estilo retransmisión nocturna: fondo obsidiana `#04070d`, acentos **Hyper-Volt** `#00ff85` para equipo local/acciones activas y **Coral** `#ff385c` para equipo rival/alertas, tipografía deportiva condensada con numerales tabulares en marcadores y cronómetros, y controles táctiles amplios (`>= 44px`) en móvil sin sobrecargar la pantalla (sin efectos de desenfoque pesado sobre el lienzo 3D).

### Elementos Visuales y de Interfaz en Partido
- **Marcador de retransmisión mejorado**: Cronómetro real con minutos, segundos, indicador de mitad (`1T` / `2T`), añadido dinámico (`+X'`), tarjetas rojas activas por equipo y escudos/banderas intactos.
- **Cartel luminoso del cuarto árbitro**: Panel lateral animado estilo retransmisión que aparece al anunciar el tiempo añadido o al realizarse una sustitución (dorsal saliente en rojo y dorsal entrante en verde).
- **Indicador de ley de la ventaja y tarjetas**: Pequeño emblema arbitral en esquina superior cuando rige la ventaja o se muestra tarjeta amarilla/roja, con silbato y breve pausa cinematográfica.
- **Flecha 3D de balón parado**: Guía direccional y de potencia/altura sobre el césped para córners, tiros libres, penales y saques de meta del usuario, con barra de carga intuitiva apta para PC y Android.
- **Repetición instantánea de gol**: Tras la celebración específica del equipo, una repetición automática breve desde ángulo cinematográfico con cámara lenta y opción táctil/tecla para omitirla al instante.
- **Panel de Táctica y Banquillo (dentro de Pausa)**:
  - Vista clara de los **11 titulares** con barra de fatiga real (verde, ámbar, rojo) y tarjetas.
  - Lista de **suplentes** (con estado de calentamiento) y botón de cambio directo por posición.
  - Selector de **formación en vivo** (`4-3-3`, `4-4-2`, `4-2-3-1`, `3-5-2`, `4-1-4-1`, `5-3-2`) que reubica de inmediato las zonas tácticas de los jugadores.
  - Pestaña de **estadísticas completas** del partido: posesión, tiros totales y a puerta, córners, faltas, amarillas/rojas, fuera de juego y cambios realizados.
- **Reacciones del estadio**: Aumento dinámico de ruido, flashes y oleadas de luz en las gradas tras goles, grandes atajadas, entradas duras, penales pitados y final del encuentro.

---

## 3. Decisiones Clave de Producto y Compromisos Técnicos

| Área | Decisión Adoptada | Por qué funciona mejor |
| :--- | :--- | :--- |
| **Balón parado** | Congelar disputa del balón y ubicar a todos los jugadores en sus roles (marcaje, barrera, portero, lanzador) hasta el momento exacto del golpeo | Evita carreras absurdas hacia el balón antes del saque y permite jugadas tácticas reales tanto para tu equipo como para el rival |
| **Porteros 70/30** | Evaluar primero si el disparo está dentro del radio alcanzable; solo entonces aplicar 70% de probabilidad de atajada (modulada por dificultad, colocación, fatiga y distancia) y 30% de gol/desvío | Cumple fielmente el 70/30 sin generar atajadas imposibles ni fallos irreales en tiros suaves a las manos |
| **Animaciones y FPS en Android** | Animación articulada procedural ligera sobre los muñecos 3D existentes (cabezazos, voleas, barridas, caídas, protestas, cansancio, celebraciones, saques, atajadas y árbitro con tarjeta) | Aporta toda la riqueza visual solicitada sin cargar esqueletos pesados ni reducir los FPS en dispositivos Android |
| **Árbitro y fuera de juego** | Instantánea de posiciones en el milisegundo exacto del pase; ventana temporal de ley de la ventaja que se revierte a falta si no hay progreso ofensivo | Garantiza decisiones consistentes de fuera de juego, faltas y ventaja sin interrumpir ataques prometedores |
| **Cambios con animación** | Reutilizar los 4 suplentes reales ya existentes en cada uno de los 100 equipos (40 clubes + 60 selecciones), mostrándolos calentando en banda y ejecutando la animación de salida/entrada | Cero datos faltantes en ningún club o selección y coherencia visual total con las plantillas actuales |
| **Repeticiones de gol** | Búfer circular en memoria de los últimos segundos de posiciones de jugadores y balón | Repeticiones suaves y precisas sin consumo extra de GPU ni grabación de vídeo pesada |

---

## 4. Arquitectura Técnica y Estrategia de Datos *(Referencia Técnica)*

### Arquitectura Modular del Motor

```text
┌──────────────────────────────────────────────────────────────────────┐
│                     Interfaz y HUD de Retransmisión                  │
│  Marcador + Cronómetro │ Cartel 4º Árbitro │ Táctica/Banquillo │ Stats│
│  Botones Táctiles Android / Teclado PC │ Overlay Repetición y Tarjeta│
└──────────────────────────────────┬───────────────────────────────────┘
                                   │ Comandos + Snapshot Inmutable
                                   ▼
┌──────────────────────────────────────────────────────────────────────┐
│                   Escena 3D y Presentación (Three.js)                │
│  Motor de Animación Procedural (Celebración, Barrida, Cabezazo,      │
│  Volea, Protesta, Fatiga, Portero, Árbitro, Suplentes en Banda)      │
│  Flecha 3D Balón Parado │ Cámara Damping + Replay │ Audio Estadio    │
└──────────────────────────────────┬───────────────────────────────────┘
                                   │ Lectura por frame (sin recrear objetos)
                                   ▼
┌──────────────────────────────────────────────────────────────────────┐
│                Simulación de Partido Desacoplada (Headless)          │
│ ┌─────────────────┐ ┌─────────────────┐ ┌──────────────────────────┐ │
│ │ Máquina Estados │ │ Motor Arbitral  │ │ Física Balón con Efecto  │ │
│ │ Balón Parado    │ │ Ventaja/Offside │ │ Comba Magnus + Rebotes   │ │
│ │ Entrada/Replay  │ │ Tarjetas/Añadido│ │ Colisión Césped y Cuerpo │ │
│ └─────────────────┘ └─────────────────┘ └──────────────────────────┘ │
│ ┌─────────────────┐ ┌─────────────────┐ ┌──────────────────────────┐ │
│ │ Porteros 70/30  │ │ IA 11v11 + Táct.│ │ Fatiga y Sustituciones   │ │
│ │ Alcance Real    │ │ Espacios/Presión│ │ Bancos + Formación Viva  │ │
│ └─────────────────┘ └─────────────────┘ └──────────────────────────┘ │
└──────────────────────────────────────────────────────────────────────┘
```

### Máquina de Estados del Partido

```text
[ENTRADA AL CAMPO] ──► [SAQUE INICIAL] ──► [EN JUEGO]
                                              │
        ┌──────────────┬──────────────┬───────┴────────┬──────────────┐
        ▼              ▼              ▼                ▼              ▼
  [VENTAJA]     [CÓRNER / TIRO  [PENAL]       [SAQUE META /   [GOL + CELEBR.]
     │           LIBRE+BARRERA]    │           SAQUE BANDA]           │
     │ (si no          │           │                │                 ▼
     │ progresa)       ▼           ▼                ▼           [REPETICIÓN]
     └──────────► [ESPERA CON FLECHA / IA] ──► [EJECUCIÓN] ──►        │
                                                                      ▼
  [CAMBIO EN BANDA] ◄── (desde Pausa o interrupción) ────────► [DESCANSO / FINAL]
```

### Detalle de los 10 Subsistemas

1. **Sistema de Jugadas a Balón Parado**:
   - **Córners**: Todos detienen la carrera al balón; atacantes atacan primer/segundo palo y punto penal; defensores marcan al hombre; portero se ubica ligeramente adelantado junto al palo largo/centro; lanzador espera en el vértice con flecha manual (usuario) o espera breve (rival); liberación total de movimiento solo al impactar el balón.
   - **Tiros libres**: Detención inmediata; colocación automática de barrera defensiva a distancia reglamentaria cuando la falta es frontal/peligrosa; rivales bloqueados de robar antes del toque; lanzador espera indicación y ejecuta pase, centro o disparo con efecto.
   - **Saques de meta y de banda**: Distribución táctica del equipo poseedor y bloque compacto del rival; nadie persigue el balón hasta la ejecución del saque; animación dedicada de saque con manos en banda.
   - **Penales**: Duelo 1 contra 1 desde los once metros con flecha manual de colocación para tu equipo y elección de lado del portero si defiendes.

2. **Sistema de Porteros 70/30**:
   - Clasificación del tiro al momento del impacto y aproximación a puerta: **inalcanzable** (esquina extrema a máxima potencia/corta distancia), **razonable** (dentro del cono y tiempo de reacción del guardameta) o **sencillo**.
   - En oportunidades razonables: **70% de atajada** (ajustada ligeramente por atributos, fatiga y ángulo) y **30% de gol o error natural ocasional**.
   - Catálogo de respuestas animadas: estirada lateral, salto alto, atajada baja, despeje lateral en disparos peligrosos, blocaje seguro en tiros fáciles, reacción inmediata a rebotes, salida a cortar centros altos, achique mano a mano y levantamiento progresivo tras caer.
   - Idéntico comportamiento y justicia para ambos equipos.

3. **IA Inteligente de Jugadores de Campo**:
   - Fuerza de repulsión suave **anti-amontonamiento** para mantener líneas y amplitud real.
   - Roles diferenciados: delanteros tirando desmarques a la espalda, extremos buscando el uno contra uno por banda, laterales doblando al ataque cuando el balón está en su carril, mediocampistas escalonados apoyando en ataque y defensa, y centrales realizando coberturas cruzadas.
   - Generación activa de líneas de pase libres para el poseedor y repliegue inmediato hacia la formación al perder la posesión.

4. **Física Realista del Balón**:
   - Vector de efecto/giro (**efecto Magnus**) que curva centros, tiros de calidad y tiros libres.
   - Perfiles de golpeo diferenciados: pase raso tenso, pase elevado/globo, centro curvo al área, disparo de colocación (baja potencia, alta comba/precisión) y disparo de potencia.
   - Rebotes con amortiguación dependiente del tipo de impacto (césped húmedo nocturno vs. postes vs. cuerpos), evitando atravesar el terreno o los modelos de jugadores.

5. **Animaciones Procedurales Completas**:
   - **En campo**: cabezazos en salto, voleas de primera, barridas con inclinación, entradas defensivas, caídas y recuperación, postura encorvada y respiración agitada por fatiga, protestas con brazos alzados al árbitro.
   - **Balón parado y portería**: gesto de espera y lanzamiento en córner, tiro libre, penal, saque de meta y saque de banda con manos; atajadas, despejes y levantarse.
   - **Broadcast y banquillo**: entrada al campo en formación inicial, celebraciones específicas según el equipo/estilo (puño al aire, deslizamiento de rodillas, abrazo grupal) y suplentes calentando en la banda ejecutando el trote de cambio entrada/salida.

6. **Árbitro y Reglamento Completo**:
   - Figura visible del árbitro siguiendo el juego a distancia media con gesto de tarjeta amarilla/roja.
   - Detección de faltas por fuerza y dirección del impacto, ventaja temporal antes de pitar, penales dentro del área, **fuera de juego** evaluado al instante del pase, saques de banda, córners, saques de meta, descanso, final y cálculo automático de **tiempo añadido** (goles, faltas, tarjetas y cambios).

7. **Fatiga, Cambios y Táctica en Vivo**:
   - Desgaste de resistencia progresivo según sprints, presión, entradas y minutos jugados, degradando gradualmente velocidad punta, aceleración y precisión de pase/tiro.
   - Gestión de cambios desde el menú de Pausa (máximo 5 cambios por partido en ventanas reglamentarias), con animación real en banda donde el sustituido sale y el suplente entra, acompañado del cartel luminoso del cuarto árbitro.
   - Cambio de formación en tiempo real que redistribuye las posiciones de ataque y defensa sin reiniciar el partido.

8. **IA Rival Táctica**:
   - Lectura constante del marcador y el minuto: **perdiendo** (adelanta líneas, presión alta, sube laterales, busca gol con más riesgo), **empatando** (bloque equilibrado y contraataques por banda), **ganando** (bloque compacto, protege ventaja, pases seguros y transiciones rápidas).
   - Ejecución realista de córners y tiros libres rivales, más probabilidad calibrada de errores naturales ocasionales (control largo, pase desviado) según la dificultad seleccionada.

9. **Detalles de Retransmisión y Ambiente**:
   - Celebraciones diferenciadas por equipo, cronómetro completo con tiempo añadido, cartel del cuarto árbitro, repeticiones de gol con búfer circular, entrada al campo al inicio y estadísticas ampliadas (posesión, tiros, tiros a puerta, córners, faltas, amarillas, rojas, fuera de juego y cambios).
   - Reacciones dinámicas de público en audio sintetizado e iluminación ambiental en gradas ante goles, atajadas, faltas graves y final del partido.

10. **Preservación y Optimización**:
    - Cero eliminación o modificación destructiva de los 40 clubes (con sus escudos PNG reales), las 60 selecciones FIFA (con sus banderas y ranking), las ligas, el Modo Carrera, Torneos, Multijugador, menús, estadio ni controles táctiles de Android.
    - Reutilización de vectores/matrices en el ciclo de renderizado y mantenimiento del modo ligero para GPUs móviles/software.

### Plan de Verificación y Calidad
- **Pruebas unitarias de simulación** (sin interfaz gráfica): validar congelación y liberación en córners, tiros libres con barrera y saques de meta; verificar estadísticamente la calibración **70/30** en ocasiones razonables sin afectar tiros imposibles; probar detección de fuera de juego, ventaja, tarjetas, penales, fatiga, sustituciones, física con efecto y preservación de goles válidos.
- **Compilación y revisión estática**: garantizar cero errores de tipos o importaciones.
- **Verificación visual e interactiva en navegador (escritorio y móvil)**: recorrer entrada al campo, juego activo, balón parado manual con flecha, panel de táctica/banquillo/formación en pausa, cambios animados con cartel del cuarto árbitro, repetición de gol, estadísticas y comprobar que los 40 clubes y 60 selecciones siguen funcionando sin errores de consola.
