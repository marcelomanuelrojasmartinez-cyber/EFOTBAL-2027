# EFOTBAL 2026 — Corrección de Dificultad y Mejora de IA Rival

Este plan corrige los problemas raíz que hoy hacen que incluso la dificultad **Profesional** sea demasiado fácil y que los rivales casi nunca marquen goles. Se implementará un perfil táctico real y diferenciado para las cuatro dificultades (**Fácil, Amateur, Profesional y Leyenda**), manteniendo intactos el motor 3D, la física del balón, los controles, los equipos, la pantalla de **Final del Partido** y todos los modos de juego.

## Revisión del Usuario y Decisiones Confirmadas

> [!IMPORTANT]
> Se incorporan las tres preferencias confirmadas y todas las reglas del pedido original sin eliminar ninguna función existente.

- **Exigencia en Profesional (Confirmado)**: Muy duro — la IA domina tácticamente, corre a ritmo competitivo real, cierra espacios, presiona con criterio y obliga al jugador a jugar bien para ganar.
- **Equilibrio de porteros (Confirmado)**: Sistema realista compartido para **ambos equipos**, gobernado por sus atributos reales, colocación, altura, velocidad y ángulo del disparo (con reflejos y lectura afinados según dificultad en el equipo controlado por la IA, sin muros invencibles ni goles regalados).
- **Estilo ofensivo rival (Confirmado)**: Dinámico según el marcador — equilibrado al empatar, arriesgado con presión alta y contraataques rápidos al ir perdiendo, y bloque ordenado con transiciones directas al ir ganando.

## 1. Diagnóstico y Concepto Central

Al revisar la simulación actual aparecieron cinco fallos concretos que explicaban por qué los rivales no exigían ni anotaban:

1. **Velocidad frenada en Profesional**: la escala de velocidad rival estaba fijada por debajo del equipo local en `Profesional`, haciendo que incluso trotando el jugador superara fácilmente a la defensa y atacantes rivales.
2. **Enfriamiento global compartido**: ambos equipos compartían un solo temporizador de decisiones de IA; cada pase o intervención del equipo local bloqueaba las reacciones del rival.
3. **Diferencias casi inexistentes entre dificultades**: el nivel elegido apenas variaba una ligera dispersión de tiro; no cambiaba tiempos de reacción, precisión de pase, presión defensiva, lectura de desmarques, contraataques ni tiros libres/penales.
4. **Falta de variedad y hambre de gol**: los rivales no atacaban rebotes tras paradas, apenas ejecutaban voleas/cabeceos oportunistas ni variaban entre tiro colocado, tiro potente, disparo lejano y centro inteligente. Además, en tiros libres lejanos disparaban siempre a portería sin valorar si estaban en rango.
5. **Porteros planos entre dificultades**: la reacción al salir a centros, cerrar mano a mano y leer tiros lejanos no aprovechaba completamente los atributos y contexto real de cada jugada.

El objetivo es que cada partido se sienta genuinamente distinto y competitivo: resultados orgánicos variados (0-0, 1-0, 1-1, 2-1, 3-1, 3-2, etc.) producto exclusivamente de jugadas reales, sin trampas ni resultados artificiales.

## 2. Perfiles Reales de las 4 Dificultades

Cada nivel transforma de verdad el comportamiento de los 11 futbolistas controlados por la IA:

| Parámetro | Fácil | Amateur | Profesional (Muy duro) | Leyenda |
| :--- | :--- | :--- | :--- | :--- |
| **Ritmo y velocidad** | Moderado / lento | Competitivo medio | Rápido y pleno (sin freno) | Máxima intensidad táctica |
| **Tiempo de reacción** | Lento (ventanas amplias) | Medio | Rápido e independiente | Instantáneo y anticipativo |
| **Error en pases** | Frecuente | Moderado | Bajo y progresivo | Mínimo, aprovecha errores |
| **Precisión y variedad de tiros** | Baja, menos lejanos | Media, coloca en área | Alta, potencia/colocado/lejano | Élite incluso bajo presión |
| **Presión y defensa** | Pasiva, deja espacios | Ordenada con coberturas | Constante, doble presión útil | Coordinada, corta líneas de pase |
| **Desmarques y contraataque** | Escasos | Ocasionales | Constantes tras recuperar | Verticales y letales |
| **Toma de decisiones a balón parado** | Básica | Equilibrada | Precisa en tiro libre/penal/córner | Muy peligrosa en cada falta |

## 3. Arquitectura y Flujo de la IA

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                    PERFIL DE DIFICULTAD (4 NIVELES)                     │
│  Fácil · Amateur · Profesional (Muy duro) · Leyenda                     │
│  Define: ritmo, reacción, error pase, puntería, presión, contraataque   │
└────────────────────────────────────┬────────────────────────────────────┘
                                     │
         ┌───────────────────────────┴───────────────────────────┐
         ▼                                                       ▼
┌─────────────────────────────┐                 ┌─────────────────────────────────┐
│   TEMPORIZADOR POR EQUIPO   │                 │   MENTALIDAD SEGÚN MARCADOR     │
│  homeAiCooldown independiente│                │  Empate: equilibrado            │
│  awayAiCooldown independiente│                │  Perdiendo: presión + contra    │
│  (sin bloquearse entre sí)  │                 │  Ganando: bloque compacto       │
└──────────────┬──────────────┘                 └────────────────┬────────────────┘
               │                                                 │
               └────────────────────────┬────────────────────────┘
                                        ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                     CEREBRO TÁCTICO OFENSIVO / DEFENSIVO                │
│                                                                         │
│  Ofensiva:                                                              │
│   • Conducción con esquiva y entrada al área                            │
│   • Selección real de remate: normal, potente, colocado, lejano,        │
│     volea, cabeceo, centro al área y remate de rebote tras parada       │
│   • Contraataque inmediato al recuperar balón (sprint vertical)         │
│   • Balón parado inteligente (disparo solo en rango, centro o pase)     │
│                                                                         │
│  Defensiva:                                                             │
│   • Presión primaria al poseedor + cobertura/segunda presión            │
│   • Cierre de líneas de pase y repliegue coordinado por línea           │
│   • Lectura de errores del jugador para interceptar y salir rápido      │
└────────────────────────────────────┬────────────────────────────────────┘
                                     │
                                     ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                  PORTEROS REALISTAS (AMBOS EQUIPOS)                     │
│  Atajadas · Estiradas · Rechaces con rebote · Bloqueos · Salidas        │
│  Evalúan atributos reales, ángulo, velocidad, altura y distancia        │
│  Sin ser invencibles ni regalar goles                                   │
└────────────────────────────────────┬────────────────────────────────────┘
                                     │
                                     ▼
┌─────────────────────────────────────────────────────────────────────────┐
│              ESTADÍSTICAS REALES → FINAL DEL PARTIDO                    │
│  Goles (jugada/penal/TL), tiros, a puerta, posesión, pases, faltas,     │
│  córners, paradas, recuperaciones, bloqueos, amarillas y rojas          │
└─────────────────────────────────────────────────────────────────────────┘
```

## 4. Decisiones Clave y Ventajas

- **Temporizadores de IA separados por equipo**:
  - *Enfoque*: sustituir el temporizador global único por uno propio para el equipo local y otro para el visitante.
  - *Por qué*: elimina el bloqueo cruzado que hacía al rival quedarse congelado mientras el usuario tocaba el balón.
- **Porteros justos guiados por atributos**:
  - *Enfoque*: ambos porteros usan exactamente la misma física de evaluación (estirada a ambos lados, atrapada, despeje con puños, rebote natural, salida en centros y 1 contra 1). La dificultad afina la lectura/posicionamiento del arquero rival dentro de márgenes realistas, manteniendo sus atributos reales como base.
  - *Por qué*: garantiza duelos creíbles donde tanto tú como la IA pueden anotar y ver grandes atajadas.
- **Remates de rebote, contraataques y balón parado realista**:
  - *Enfoque*: cuando el portero rechaza un disparo dentro del área, los delanteros cercanos detectan el rebote al instante y cargan al primer toque; al recuperar posesión se activa una ventana breve de contraataque vertical; y en tiros libres el rival solo dispara si está en distancia de gol (de lo contrario centra al área o juega rápido).
  - *Por qué*: produce goles variados y auténticos (contraataques, centros, cabezazos, rebotes, tiros lejanos, tiros libres y penales) sin trampas.
- **Compatibilidad total con estadísticas y pantalla final**:
  - *Enfoque*: cada acción de la IA sigue pasando por los mismos registros reales de tiros, tiros a puerta, pases completados/intentados, paradas, córners, faltas, tarjetas, bloqueos, recuperaciones y cronología de goles.
  - *Por qué*: la pantalla **FINAL DEL PARTIDO** refleja fielmente cada batalla en el campo.

## 5. Plan de Pruebas y Verificación Obligatoria

Antes de cerrar la tarea se ejecutarán pruebas automatizadas de simulación real (partidos completos headless) verificando:

1. **Diferenciación real** entre `Fácil`, `Amateur`, `Profesional` y `Leyenda` (reacciones, ritmo, precisión de pase, disparos, presión y contraataques distintos).
2. **Capacidad goleadora rival**: que la IA genere tiros variados (normales, colocados, potentes, lejanos, centros/cabezazos, tiros libres, penales y rebotes) y consiga marcar goles reales.
3. **Ambos porteros activos**: que tanto el portero local como el visitante realicen paradas reales en los partidos simulados.
4. **Balance competitivo real**: que en simulaciones de partidos completos la IA rival pueda ganar partidos (especialmente en **Profesional** y **Leyenda**), que el jugador/local también pueda ganar (sobre todo en **Fácil** y **Amateur**) y que aparezcan marcadores variados.
5. **Compilación y tipos limpios** en todo el proyecto, sin romper ninguno de los 57 tests existentes.
