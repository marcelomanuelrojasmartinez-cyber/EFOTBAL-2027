# Cabina de Narración Neuronal en Vivo — EFOTBAL 26

Reemplazaremos la voz robótica del navegador por una cabina de transmisión deportiva profesional con **dos comentaristas neuronales en español latinoamericano** (**Mateo**, narrador explosivo, y **Martín**, analista táctico), usando síntesis de voz neuronal en streaming desde el servidor para lograr **emoción auténtica y respuesta casi instantánea** sin alterar ninguna mecánica del partido.

## Decisiones Confirmadas y Notas Clave

> [!IMPORTANT]
> Estas decisiones reflejan exactamente tus respuestas y definen el comportamiento de la nueva cabina de narración.

- **Estilo y acento confirmado**: Transmisión latinoamericana explosiva tipo TV (ritmo dinámico, emoción creciente en jugadas de peligro, pausas dramáticas y grito real en los goles).
- **Cabina de dos comentaristas confirmada**:
  - **Mateo (Narrador principal)**: Voz masculina enérgica y vibrante que relata cada acción, acelera en contraataques y estalla en goles y atajadas.
  - **Martín (Analista táctico)**: Voz masculina más grave y serena que aporta lectura táctica, reacciona con espontaneidad y complementa los momentos clave.
- **Prioridad confirmada (máxima velocidad e instantaneidad)**: Todas las locuciones se transmiten en **streaming de audio en bruto (PCM 24 kHz)** para empezar a sonar en cuanto llegan los primeros milisegundos, apoyadas por precarga en segundo plano y caché de frases frecuentes.
- **Nota de disponibilidad y seguridad**: La generación de voz neuronal se ejecuta de forma transparente desde el servidor integrado (sin pedir ni exponer claves en la interfaz). Si el dispositivo pierde conexión o se supera temporalmente la cuota del servicio, el usuario podrá verlo en el panel de Opciones/Pausa y cambiar manualmente a modo local del dispositivo para no quedarse sin audio.

---

## 1. Visión General y Propuesta de Valor

- **Qué ofrece**: Una experiencia sonora de televisión deportiva real dentro de cada partido de EFOTBAL 26. En lugar de leer frases planas con tono uniforme, el dúo analiza el contexto del encuentro (minuto, marcador, remontadas, agonía del final, contraataques veloces, tiros libres, penales, tarjetas y cambios) y adapta su energía, ritmo, respiraciones y entonación en cada intervención.
- **Para quién está pensado**: Jugadores en Android y navegador que buscan máxima inmersión de partido televisado sin latencia ni cortes en los controles.
- **Valor principal**: Salto radical en naturalidad vocal, emoción deportiva genuina, correcta pronunciación de estrellas y clubes internacionales, y cero impacto en los FPS o en la respuesta táctil/teclado.

---

## 2. Experiencia de Usuario y Diseño Visual

- **Flujo principal durante el partido**:
  1. Al iniciar un encuentro, la cabina prepara en segundo plano las primeras frases clave para que el pitido inicial y las primeras acciones suenen al instante.
  2. Durante el juego fluido, **Mateo** relata con ritmo ágil y directo; en recuperaciones, faltas, cambios o pausas tácticas entra **Martín** con un comentario breve y natural.
  3. En momentos culminantes (goles de jugada/penal/tiro libre, atajadas decisivas, palos, rojas, descanso y pitido final), ambos interactúan como en una transmisión de TV real con reacciones espontáneas, respiraciones y pausas.
  4. Al pausar, abrir el inspector 3D, salir al menú o minimizar la pestaña, la narración se detiene al instante y el audio del estadio vuelve a su nivel normal.
- **Integración visual discreta y fiel al estilo actual**:
  - La cancha y la pantalla de juego se mantienen completamente limpias (sin subtítulos invasivos ni banners nuevos sobre el campo).
  - En la **barra superior del partido**, el botón de micrófono existente sigue encendiendo y apagando la cabina al instante.
  - En el **menú de Pausa** y en **Opciones**, la tarjeta actual de *Narrador en Vivo* se enriquece ligeramente con:
    - Control de volumen independiente (`0–100%`).
    - Selector de motor: **Voz Neuronal TV (Recomendado)** / **Voz Local**.
    - Selector de cabina: **Dúo (Mateo y Martín)** / **Solo Mateo**.
    - Indicador compacto de estado de voz **solo dentro de la tarjeta de ajustes** (p. ej., lista o error de conexión si falla el servidor), manteniendo limpio el HUD en juego.
- **Mezcla sonora profesional (estilo transmisión TV)**:
  - Ecualización sutil de presencia y compresor suave para que las voces suenen claras y cálidas por encima del ambiente del estadio.
  - **Atenuación automática de la multitud (*ducking*)**: cuando Mateo o Martín hablan, el murmullo de la grada baja suavemente y recupera su volumen al terminar la frase.

---

## 3. Decisiones Clave de Producto y Compromisos

- **Streaming de audio PCM frente a descarga de archivos completos**
  - *Enfoque elegido*: Reproducir el audio neuronal en **flujo continuo (streaming)** directamente mediante Web Audio API conforme llegan los fragmentos del servidor.
  - *Por qué*: Cumple tu prioridad de **respuesta instantánea**, reduciendo drásticamente el tiempo de espera antes de escuchar la primera sílaba, especialmente en redes móviles Android.
  - *Alternativa descartada*: Esperar a descargar un archivo WAV completo antes de reproducirlo añadía pausas perceptibles en jugadas rápidas.

- **Estrategia de doble modelo neuronal de Gemini para voz**
  - *Enfoque elegido*: Usar **Gemini 3.8 Flash Lite TTS** en streaming para jugadas rápidas (alternando las voces masculinas `Fenrir` para Mateo y `Charon` para Martín) y **Gemini 3.8 Flash TTS** en streaming para escenas de dúo expresivo con respiraciones (`<breath>`), asombro (`<gasp>`) y reacciones cruzadas en goles, atajadas épicas, expulsiones, descanso y final.
  - *Por qué*: Combina la menor latencia posible en pleno ritmo de partido con la máxima expresividad teatral en los momentos que deciden el encuentro.
  - *Alternativa descartada*: Usar solo el modelo pesado en cada pase habría saturado la cola de audio; usar solo el navegador local mantenía el timbre robótico.

- **Diccionario fonético para nombres de fútbol internacional**
  - *Enfoque elegido*: Aplicar una capa de normalización fonética en español únicamente al texto que se envía al sintetizador (sin alterar cómo se escriben los nombres en el marcador o las tarjetas). Cubrirá apellidos complejos (como Mbappé, Courtois, Rüdiger, Lewandowski, Ter Stegen, Haaland, Griezmann, De Bruyne), clubes (Liverpool, Manchester, Arsenal, Chelsea, Bayern, PSG) y siglas que suenan artificiales al leerse literalmente (`FC`, `CF`, `UD`).
  - *Por qué*: Garantiza pronunciación natural y creíble de transmisión televisiva latinoamericana.

- **Caché inteligente y precarga sin afectar la mecánica**
  - *Enfoque elegido*: Caché en memoria acotada en servidor y cliente para locuciones reutilizables frecuentes, más precarga asíncrona al arrancar el partido.
  - *Por qué*: Cero latencia al repetir situaciones genéricas de ritmo y menor consumo de solicitudes.

- **Preservación total del juego**
  - *Enfoque elegido*: No se modifica la simulación física, la inteligencia artificial, los porteros, el sistema de esqueletos PBR, el inspector 3D, los estadios ni los controles táctiles/teclado.

---

## 4. Arquitectura Técnica y Estrategia de Datos

```text
┌──────────────────────────────────────────────────────────────────────┐
│                       JUEGO 3D (Navegador / Android)                 │
│                                                                      │
│  MatchSimulation (eventos reales, marcador, minuto, posesión, tiro)  │
│         │                                                            │
│         ▼                                                            │
│  Guionista Deportivo (Mateo & Martín)                                │
│  • Selección de ritmo (calma / subida / explosiva / celebración)     │
│  • Antirrepetición amplia + conciencia de marcador y minuto          │
│  • Normalizador fonético (jugadores, clubes, selecciones)            │
│         │                                                            │
│         ▼                                                            │
│  Reproductor Broadcast (Web Audio API) ◄──► Ducking audio de estadio │
│  • Cola por prioridad (un gol interrumpe al instante un comentario)  │
│  • Caché cliente + precarga inicial                                  │
│  • Filtro de presencia vocal y compresión suave                      │
│  • Modo manual alternativo: voz local del dispositivo                │
└─────────────────────────────────┬────────────────────────────────────┘
                                  │ HTTP Streaming (PCM 24 kHz)
                                  ▼
┌──────────────────────────────────────────────────────────────────────┐
│                    SERVIDOR INTEGRADO (Express)                      │
│                                                                      │
│  /api/commentary/stream                                              │
│  • Validación estricta, límites de longitud y protección anti-abuso  │
│  • Caché LRU en memoria para frases repetibles                       │
│  • Cliente audioAi dedicado (apiVersion: "v1beta", clave en servidor)│
│      ├── Jugada rápida  ──► gemini-3.8-flash-lite-tts (streaming)    │
│      └── Dúo expresivo  ──► gemini-3.8-flash-tts (streaming)         │
│  • Propagación transparente de errores HTTP (403/429/500)            │
└──────────────────────────────────────────────────────────────────────┘
```

- **Modelo de estado y preferencias persistidas**:
  - Se conservan `commentatorEnabled` y `commentatorVolume`, y se añaden preferencias opcionales con valores seguros por defecto: `commentatorEngine` (`'neural'` | `'local'`) y `commentatorDuo` (`boolean`, activado por defecto).
  - Un guion estructurado define cada intervención con: categoría, prioridad, nivel de intensidad, interrumpible, lista de turnos (`speaker: 'mateo' | 'martin'`, `text`, `style`), y clave opcional de caché.
- **Flujo de interacción y recuperación de errores**:
  - **Prioridad e interrupción**: Cuando cae un gol, una roja o un penal, el reproductor cancela la petición en vuelo (`AbortController`), vacía la cola de baja prioridad y dispara el relato de celebración de inmediato.
  - **Control de congestión**: Se evita lanzar múltiples peticiones simultáneas de baja prioridad; si el audio de una jugada menor ya quedó obsoleto por el avance rápido del balón, se descarta automáticamente para que el comentarista nunca hable del pasado.
  - **Controles de usuario**: Cambiar volumen actúa al instante sobre el `GainNode` maestro; desactivar la cabina o pausar el partido cancela el streaming activo y restaura el volumen del estadio.
  - **Errores reales y visibles**: Si el servidor responde con error (cuota agotada, falta de red o clave inválida), el cliente muestra el aviso breve dentro del panel de Opciones/Pausa y permite cambiar a voz local con un solo toque, sin enmascarar fallos ni bloquear el partido.
- **Plan de verificación**:
  - Pruebas unitarias del guionista (turnos de dúo Mateo/Martín, intensidad por marcador/minuto, antirrepetición y diccionario fonético).
  - Pruebas del endpoint de streaming en el servidor y validación de compilación limpia y verificación de tipos.
  - Prueba real del partido confirmando audio fluido, controles independientes en barra superior/Pausa/Opciones y cero impacto en los controles del juego.
