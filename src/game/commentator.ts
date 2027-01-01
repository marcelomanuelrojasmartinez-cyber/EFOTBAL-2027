import { normalizeSpeechText } from './pronunciation';
import type { MatchEventItem, MatchStatus } from './types';

export type CommentatorSpeaker = 'mateo' | 'martin';
export type CommentatorEngineMode = 'neural' | 'local';
export type CommentaryIntensity = 'calm' | 'rising' | 'explosive' | 'dramatic' | 'celebration';

export type CommentaryCategory =
  | 'goal'
  | 'goal_penalty'
  | 'goal_free_kick'
  | 'post'
  | 'save'
  | 'penalty'
  | 'red_card'
  | 'yellow_card'
  | 'foul'
  | 'corner'
  | 'free_kick'
  | 'throw_in'
  | 'goal_kick'
  | 'offside'
  | 'advantage'
  | 'substitution'
  | 'added_time'
  | 'header'
  | 'volley'
  | 'shot'
  | 'danger'
  | 'counter'
  | 'key_pass'
  | 'tackle'
  | 'run'
  | 'kickoff'
  | 'halftime'
  | 'fulltime'
  | 'flow'
  | 'var_check'
  | 'var_confirmed'
  | 'var_overturned'
  | 'injury'
  | 'weather_change';

export interface CommentaryTurn {
  speaker: CommentatorSpeaker;
  text: string;
  style: string;
}

export interface CommentaryLine {
  category: CommentaryCategory;
  templateId: string;
  text: string;
  priority: number;
  rate: number;
  pitch: number;
  volumeScale: number;
  interrupt: boolean;
  intensity: CommentaryIntensity;
  mode: 'fast' | 'duo';
  turns: CommentaryTurn[];
  cacheKey?: string;
}

export interface CommentaryContext {
  minute: number;
  half: 1 | 2;
  status: MatchStatus;
  homeTeamName: string;
  awayTeamName: string;
  homeScore: number;
  awayScore: number;
  playerName?: string;
  teamName?: string;
  oppTeamName?: string;
  keeperName?: string;
  addedMinutes?: number;
  rawText?: string;
}

export interface CommentatorStatus {
  state: 'ready' | 'loading' | 'speaking' | 'error';
  engine: CommentatorEngineMode;
  message?: string;
}

interface RawTurnTemplate {
  speaker: CommentatorSpeaker;
  text: (c: CommentaryContext) => string;
  styleOverride?: string;
}

interface CategoryProfile {
  priority: number;
  intensity: CommentaryIntensity;
  rate: number;
  pitch: number;
  volumeScale: number;
  cooldownMs: number;
  interrupt: boolean;
  useDuo: boolean;
  cacheable?: boolean;
  scripts: Array<RawTurnTemplate[]>;
}

const MATEO_STYLES: Record<CommentaryIntensity, string> = {
  celebration:
    'Relator de fútbol latinoamericano de TV estallando de emoción pura, voz masculina vibrante gritando el gol con energía contagiosa, aliento natural, pausas dramáticas y ritmo explosivo.',
  explosive:
    'Relator deportivo latinoamericano de TV en vivo, voz masculina llena de adrenalina, ritmo vertiginoso y sorpresa auténtica, elevando el tono en el clímax de la jugada.',
  rising:
    'Relator de fútbol latinoamericano de TV, voz masculina ágil y firme aumentando la tensión poco a poco con expectativa real de gol.',
  dramatic:
    'Relator de fútbol latinoamericano en transmisión estelar nocturna, voz masculina potente, solemne y cargada de emoción.',
  calm:
    'Relator de fútbol latinoamericano de TV en un tramo pausado, voz masculina cálida, cercana, natural y relajada, sin sonar rígido.',
};

const MARTIN_STYLES: Record<CommentaryIntensity, string> = {
  celebration:
    'Analista deportivo latinoamericano de TV, exjugador con voz masculina más grave y cálida, reaccionando espontáneamente con asombro, pasión y ojo clínico.',
  explosive:
    'Analista táctico latinoamericano de TV, voz masculina grave y apasionada, sorprendido por la calidad técnica de la acción.',
  rising:
    'Comentarista táctico latinoamericano de TV, voz masculina serena y segura, lectura aguda del espacio y el ritmo del juego.',
  dramatic:
    'Analista deportivo latinoamericano en cabina de TV, voz masculina grave, reflexiva y llena de peso en el momento clave del partido.',
  calm:
    'Comentarista táctico latinoamericano de TV, voz masculina grave, relajada, conversacional y espontánea.',
};

function getTurnStyle(speaker: CommentatorSpeaker, intensity: CommentaryIntensity, lateDrama: boolean): string {
  const base = speaker === 'martin' ? MARTIN_STYLES[intensity] : MATEO_STYLES[intensity];
  if (lateDrama && intensity !== 'calm') {
    return `${base} Minutos finales de máxima tensión y dramatismo.`;
  }
  return base;
}

function cleanPlayer(name?: string): string {
  const n = (name ?? '').trim();
  return n || 'el atacante';
}

function cleanTeam(name?: string): string {
  const n = (name ?? '').trim();
  return n || 'el equipo';
}

function cleanKeeper(name?: string): string {
  const n = (name ?? '').trim();
  return n || 'el arquero';
}

function scorePhrase(c: CommentaryContext): string {
  return `${c.homeTeamName} ${c.homeScore}, ${c.awayTeamName} ${c.awayScore}`;
}

function winnerPhrase(c: CommentaryContext): string {
  if (c.homeScore > c.awayScore) {
    return `¡Victoria de ${c.homeTeamName}! ${scorePhrase(c)}.`;
  }
  if (c.awayScore > c.homeScore) {
    return `¡Triunfo enorme de ${c.awayTeamName}! ${scorePhrase(c)}.`;
  }
  return `Empate vibrante en el marcador final: ${scorePhrase(c)}.`;
}

function stripSpeechTags(text: string): string {
  return text
    .replace(/<[^>]+>/g, '')
    .replace(/\|([^|]+)\|/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

const PROFILES: Record<CommentaryCategory, CategoryProfile> = {
  goal: {
    priority: 100,
    intensity: 'celebration',
    rate: 1.16,
    pitch: 1.22,
    volumeScale: 1.0,
    cooldownMs: 800,
    interrupt: true,
    useDuo: true,
    scripts: [
      [
        {
          speaker: 'mateo',
          text: (c) =>
            `¡Le pegó... <breath> ¡GOOOOOOOOL! ¡GOOOOOOOL de ${cleanPlayer(c.playerName)}! ¡Qué locura para ${cleanTeam(c.teamName)}!`,
        },
        {
          speaker: 'martin',
          text: (c) =>
            `<gasp> |¡Qué definición!| Qué frialdad en el área chica, Mateo. Imposible para el portero. ${scorePhrase(c)}.`,
        },
      ],
      [
        {
          speaker: 'mateo',
          text: (c) =>
            `¡GOOOOOOL, GOOOOOOL, GOOOOOOL! <breath> ¡Se rompe el arco! ${cleanPlayer(c.playerName)} desata la locura en el estadio.`,
        },
        {
          speaker: 'martin',
          text: (c) =>
            `¡Una obra de arte de ${cleanTeam(c.teamName)}! Así se castiga el mínimo espacio. Ahora ${scorePhrase(c)}.`,
        },
      ],
      [
        {
          speaker: 'mateo',
          text: (c) =>
            `¡Adentrooooo! ¡GOOOOOOOLAZO de ${cleanPlayer(c.playerName)}! ¡No lo puede creer la defensa rival!`,
        },
        {
          speaker: 'martin',
          text: (c) =>
            `<laugh> |¡Qué barbaridad!| Le pegó con el alma. ${scorePhrase(c)}.`,
        },
      ],
      [
        {
          speaker: 'mateo',
          text: (c) =>
            `¡La clava ${cleanPlayer(c.playerName)}! <breath> ¡GOOOOOOOL de ${cleanTeam(c.teamName)}! ¡Qué clase mundial!`,
        },
        {
          speaker: 'martin',
          text: () =>
            `El desmarque fue perfecto y la ejecución aún mejor. Un golpe tremendo en el partido.`,
        },
      ],
    ],
  },
  goal_penalty: {
    priority: 100,
    intensity: 'celebration',
    rate: 1.15,
    pitch: 1.2,
    volumeScale: 1.0,
    cooldownMs: 800,
    interrupt: true,
    useDuo: true,
    scripts: [
      [
        {
          speaker: 'mateo',
          text: (c) =>
            `Corre ${cleanPlayer(c.playerName)}... <breath> ¡GOOOOOOOL! ¡No perdona desde los once metros para ${cleanTeam(c.teamName)}!`,
        },
        {
          speaker: 'martin',
          text: (c) =>
            `Qué temple de acero. Esperó el movimiento del arquero y lo mandó al otro palo. ${scorePhrase(c)}.`,
        },
      ],
      [
        {
          speaker: 'mateo',
          text: (c) =>
            `¡Engaña al portero y la guarda! <breath> ¡GOOOOOOOL de penal de ${cleanPlayer(c.playerName)}!`,
        },
        {
          speaker: 'martin',
          text: (c) =>
            `|Exacto| Cuando tienes esa sangre fría, no hay presión que te doblegue. ${scorePhrase(c)}.`,
        },
      ],
    ],
  },
  goal_free_kick: {
    priority: 100,
    intensity: 'celebration',
    rate: 1.18,
    pitch: 1.24,
    volumeScale: 1.0,
    cooldownMs: 800,
    interrupt: true,
    useDuo: true,
    scripts: [
      [
        {
          speaker: 'mateo',
          text: (c) =>
            `¡Por encima de la barrera!... <breath> ¡GOOOOOOOLAZO! ¡Qué pegada mágica de ${cleanPlayer(c.playerName)}!`,
        },
        {
          speaker: 'martin',
          text: (c) =>
            `<gasp> |¡No me lo creo!| La colgó del ángulo, Mateo. Directo al museo del fútbol. ${scorePhrase(c)}.`,
        },
      ],
      [
        {
          speaker: 'mateo',
          text: (c) =>
            `¡Pura poesía! ¡GOOOOOOOL de tiro libre para ${cleanTeam(c.teamName)}! Lo firma ${cleanPlayer(c.playerName)}.`,
        },
        {
          speaker: 'martin',
          text: () =>
            `La curva, la altura, la violencia del disparo... absolutamente inatajable.`,
        },
      ],
    ],
  },
  post: {
    priority: 88,
    intensity: 'explosive',
    rate: 1.14,
    pitch: 1.16,
    volumeScale: 0.96,
    cooldownMs: 1800,
    interrupt: true,
    useDuo: true,
    cacheable: true,
    scripts: [
      [
        {
          speaker: 'mateo',
          text: () => `¡AL PALO! <gasp> ¡Se salva milagrosamente! ¡Qué zapatazo a la madera!`,
        },
        {
          speaker: 'martin',
          text: () => `¡Por centímetros! Todavía está vibrando el poste en el estadio.`,
        },
      ],
      [
        {
          speaker: 'mateo',
          text: () => `¡Uuuuuy, al travesaño! ¡Se ahoga el grito de gol en la tribuna!`,
        },
        {
          speaker: 'martin',
          text: () => `|Qué susto| El arquero ya estaba completamente vencido en esa jugada.`,
        },
      ],
    ],
  },
  save: {
    priority: 86,
    intensity: 'explosive',
    rate: 1.13,
    pitch: 1.15,
    volumeScale: 0.96,
    cooldownMs: 1800,
    interrupt: false,
    useDuo: true,
    scripts: [
      [
        {
          speaker: 'mateo',
          text: (c) =>
            `¡ATAAJADÓN de ${cleanKeeper(c.keeperName)}! <breath> ¡Qué vuelo espectacular bajo los tres palos!`,
        },
        {
          speaker: 'martin',
          text: (c) =>
            `¡Mano milagrosa! Mantiene con vida a ${cleanTeam(c.teamName)} con reflejos de otro planeta.`,
        },
      ],
      [
        {
          speaker: 'mateo',
          text: (c) =>
            `¡La saca ${cleanKeeper(c.keeperName)}! ¡Qué oportunidad clarísima acaba de evitar!`,
        },
        {
          speaker: 'martin',
          text: () => `Achicó perfecto el ángulo. Una atajada que vale tanto como un gol.`,
        },
      ],
      [
        {
          speaker: 'mateo',
          text: (c) =>
            `¡Tremendo ${cleanKeeper(c.keeperName)}! ¡Se queda con ese balón imposible!`,
        },
        {
          speaker: 'martin',
          text: () => `|¡Uf!| Seguridad total en el momento más caliente del ataque.`,
        },
      ],
    ],
  },
  penalty: {
    priority: 95,
    intensity: 'dramatic',
    rate: 1.1,
    pitch: 1.14,
    volumeScale: 0.98,
    cooldownMs: 1500,
    interrupt: true,
    useDuo: true,
    scripts: [
      [
        {
          speaker: 'mateo',
          text: (c) =>
            `¡Atención, pita el árbitro!... <breath> ¡PENAL para ${cleanTeam(c.teamName)}! Se paraliza el estadio.`,
        },
        {
          speaker: 'martin',
          text: () =>
            `Duelo total de nervios ahora. El portero va a intentar meterse en la cabeza del lanzador.`,
        },
      ],
      [
        {
          speaker: 'mateo',
          text: (c) =>
            `¡Pena máxima a favor de ${cleanTeam(c.teamName)}! Oportunidad de oro desde el punto penal.`,
        },
        {
          speaker: 'martin',
          text: () =>
            `Llega tarde el defensor dentro del área. No le quedó duda al colegiado.`,
        },
      ],
    ],
  },
  red_card: {
    priority: 93,
    intensity: 'dramatic',
    rate: 1.08,
    pitch: 1.08,
    volumeScale: 0.96,
    cooldownMs: 1500,
    interrupt: true,
    useDuo: true,
    scripts: [
      [
        {
          speaker: 'mateo',
          text: (c) =>
            `¡TARJETA ROJA para ${cleanPlayer(c.playerName)}! <gasp> ¡Se va expulsado y deja con diez a ${cleanTeam(c.teamName)}!`,
        },
        {
          speaker: 'martin',
          text: () => `Esto cambia por completo el guion táctico del partido. Habrá que reacomodar todo.`,
        },
      ],
      [
        {
          speaker: 'mateo',
          text: (c) =>
            `¡Expulsión directa! Afuera ${cleanPlayer(c.playerName)}. Drama total para ${cleanTeam(c.teamName)}.`,
        },
        {
          speaker: 'martin',
          text: () => `Fue demasiado fuerte a la disputa. El árbitro no dudó ni un segundo.`,
        },
      ],
    ],
  },
  yellow_card: {
    priority: 74,
    intensity: 'rising',
    rate: 1.02,
    pitch: 1.0,
    volumeScale: 0.9,
    cooldownMs: 2000,
    interrupt: false,
    useDuo: false,
    scripts: [
      [
        {
          speaker: 'martin',
          text: (c) =>
            `Amarilla clara para ${cleanPlayer(c.playerName)}. Ahora tendrá que medir mucho cada entrada en ${cleanTeam(c.teamName)}.`,
        },
      ],
      [
        {
          speaker: 'mateo',
          text: (c) =>
            `El árbitro corta la jugada y le muestra la cartulina amarilla a ${cleanPlayer(c.playerName)}.`,
        },
      ],
    ],
  },
  foul: {
    priority: 64,
    intensity: 'calm',
    rate: 1.0,
    pitch: 0.98,
    volumeScale: 0.86,
    cooldownMs: 3200,
    interrupt: false,
    useDuo: false,
    scripts: [
      [
        {
          speaker: 'mateo',
          text: (c) => `Falta sobre el césped. Infracción de ${cleanPlayer(c.playerName)}.`,
        },
      ],
      [
        {
          speaker: 'martin',
          text: () => `Llega tarde en la presión... tiro libre y pausa para respirar.`,
        },
      ],
      [
        {
          speaker: 'mateo',
          text: (c) => `Pitazo del árbitro, falta cometida por ${cleanPlayer(c.playerName)}.`,
        },
      ],
      [
        {
          speaker: 'martin',
          text: (c) => `Buena falta táctica para cortar el ritmo de ${cleanTeam(c.oppTeamName)}.`,
        },
      ],
    ],
  },
  corner: {
    priority: 62,
    intensity: 'rising',
    rate: 1.02,
    pitch: 1.02,
    volumeScale: 0.88,
    cooldownMs: 2600,
    interrupt: false,
    useDuo: false,
    scripts: [
      [
        {
          speaker: 'mateo',
          text: (c) => `¡Saque de esquina para ${cleanTeam(c.teamName)}! Suben todos los rematadores al área.`,
        },
      ],
      [
        {
          speaker: 'martin',
          text: (c) => `Córner peligroso para ${cleanTeam(c.teamName)}. Ojo al primer palo.`,
        },
      ],
      [
        {
          speaker: 'mateo',
          text: (c) => `La manda afuera la zaga. Tiro de esquina a favor de ${cleanTeam(c.teamName)}.`,
        },
      ],
    ],
  },
  free_kick: {
    priority: 62,
    intensity: 'rising',
    rate: 1.03,
    pitch: 1.03,
    volumeScale: 0.9,
    cooldownMs: 2600,
    interrupt: false,
    useDuo: false,
    scripts: [
      [
        {
          speaker: 'mateo',
          text: (c) => `Tiro libre para ${cleanTeam(c.teamName)}. Ya se acomoda la barrera...`,
        },
      ],
      [
        {
          speaker: 'martin',
          text: (c) => `Linda distancia para pegarle o buscar el centro cerrado a favor de ${cleanTeam(c.teamName)}.`,
        },
      ],
      [
        {
          speaker: 'mateo',
          text: (c) => `Balón parado peligroso para ${cleanTeam(c.teamName)}. Se prepara el cobrador.`,
        },
      ],
    ],
  },
  throw_in: {
    priority: 44,
    intensity: 'calm',
    rate: 0.99,
    pitch: 0.96,
    volumeScale: 0.8,
    cooldownMs: 4800,
    interrupt: false,
    useDuo: false,
    scripts: [
      [{ speaker: 'mateo', text: (c) => `Lateral que repone ${cleanTeam(c.teamName)}.` }],
      [{ speaker: 'martin', text: (c) => `Saque de banda para ${cleanTeam(c.teamName)}, buscando aire por el costado.` }],
      [{ speaker: 'mateo', text: (c) => `Se escapa por la banda... saca ${cleanTeam(c.teamName)}.` }],
    ],
  },
  goal_kick: {
    priority: 42,
    intensity: 'calm',
    rate: 0.97,
    pitch: 0.95,
    volumeScale: 0.78,
    cooldownMs: 5200,
    interrupt: false,
    useDuo: false,
    scripts: [
      [{ speaker: 'mateo', text: (c) => `Saque de meta para ${cleanTeam(c.teamName)}, saliendo desde el fondo.` }],
      [{ speaker: 'martin', text: (c) => `Respira la defensa de ${cleanTeam(c.teamName)}. Reanudan desde el área chica.` }],
    ],
  },
  offside: {
    priority: 62,
    intensity: 'rising',
    rate: 1.02,
    pitch: 1.0,
    volumeScale: 0.86,
    cooldownMs: 2600,
    interrupt: false,
    useDuo: false,
    scripts: [
      [{ speaker: 'mateo', text: (c) => `¡Bandera arriba! Fuera de juego de ${cleanPlayer(c.playerName)}.` }],
      [{ speaker: 'martin', text: (c) => `Arrancó medio paso adelantado ${cleanPlayer(c.playerName)}. Bien tirada la línea.` }],
    ],
  },
  advantage: {
    priority: 52,
    intensity: 'rising',
    rate: 1.04,
    pitch: 1.03,
    volumeScale: 0.84,
    cooldownMs: 3600,
    interrupt: false,
    useDuo: false,
    scripts: [
      [{ speaker: 'mateo', text: (c) => `¡Sigue el juego! Ley de la ventaja para ${cleanTeam(c.teamName)}.` }],
      [{ speaker: 'martin', text: () => `Qué buen criterio del árbitro dejando correr la jugada.` }],
    ],
  },
  substitution: {
    priority: 65,
    intensity: 'calm',
    rate: 0.99,
    pitch: 0.97,
    volumeScale: 0.88,
    cooldownMs: 2200,
    interrupt: false,
    useDuo: false,
    scripts: [
      [
        {
          speaker: 'martin',
          text: (c) =>
            c.rawText
              ? `Mueve el banco ${cleanTeam(c.teamName)}. ${c.rawText}`
              : `Piernas frescas para ${cleanTeam(c.teamName)} en este tramo.`,
        },
      ],
    ],
  },
  added_time: {
    priority: 64,
    intensity: 'dramatic',
    rate: 1.0,
    pitch: 1.0,
    volumeScale: 0.88,
    cooldownMs: 4500,
    interrupt: false,
    useDuo: false,
    scripts: [
      [
        {
          speaker: 'mateo',
          text: (c) => `¡Arriba el tablero! Se añaden ${c.addedMinutes ?? 2} minutos de adición.`,
        },
      ],
      [
        {
          speaker: 'martin',
          text: (c) => `Quedan ${c.addedMinutes ?? 2} minutos más... cualquier error se paga carísimo.`,
        },
      ],
    ],
  },
  header: {
    priority: 72,
    intensity: 'explosive',
    rate: 1.1,
    pitch: 1.1,
    volumeScale: 0.92,
    cooldownMs: 2600,
    interrupt: false,
    useDuo: false,
    scripts: [
      [{ speaker: 'mateo', text: (c) => `¡Cabezazo de ${cleanPlayer(c.playerName)}! ¡Se eleva por encima de todos!` }],
      [{ speaker: 'mateo', text: (c) => `¡Frentazo tremendo de ${cleanPlayer(c.playerName)} buscando el ángulo!` }],
    ],
  },
  volley: {
    priority: 76,
    intensity: 'explosive',
    rate: 1.12,
    pitch: 1.13,
    volumeScale: 0.94,
    cooldownMs: 2600,
    interrupt: false,
    useDuo: false,
    scripts: [
      [{ speaker: 'mateo', text: (c) => `¡Volea espectacular de ${cleanPlayer(c.playerName)}! ¡Qué recurso!` }],
      [{ speaker: 'mateo', text: (c) => `¡La engancha de aire ${cleanPlayer(c.playerName)}! ¡Tremendo remate!` }],
    ],
  },
  shot: {
    priority: 72,
    intensity: 'explosive',
    rate: 1.12,
    pitch: 1.12,
    volumeScale: 0.92,
    cooldownMs: 2800,
    interrupt: false,
    useDuo: false,
    scripts: [
      [{ speaker: 'mateo', text: (c) => `¡Le pegó ${cleanPlayer(c.playerName)}!... <breath> ¡Busca la escuadra!` }],
      [{ speaker: 'mateo', text: (c) => `¡Suelta el bombazo ${cleanPlayer(c.playerName)}! ¡Tensión en el área!` }],
      [{ speaker: 'mateo', text: (c) => `¡Disparo de ${cleanPlayer(c.playerName)}! ¡Va con veneno al arco de ${cleanTeam(c.oppTeamName)}!` }],
      [{ speaker: 'martin', text: (c) => `¡Qué remate de ${cleanPlayer(c.playerName)}! Apenas le dieron medio metro.` }],
    ],
  },
  danger: {
    priority: 58,
    intensity: 'rising',
    rate: 1.09,
    pitch: 1.08,
    volumeScale: 0.88,
    cooldownMs: 4200,
    interrupt: false,
    useDuo: false,
    scripts: [
      [{ speaker: 'mateo', text: (c) => `¡Ojo que se mete ${cleanPlayer(c.playerName)}! ¡Peligro serio en el área!` }],
      [{ speaker: 'martin', text: (c) => `Está sufriendo la zaga ahí. ${cleanTeam(c.teamName)} huele el gol.` }],
      [{ speaker: 'mateo', text: (c) => `¡Cuidado ${cleanTeam(c.oppTeamName)}! Aparece con espacio ${cleanPlayer(c.playerName)}.` }],
      [{ speaker: 'martin', text: (c) => `¡Mucho peligro! ${cleanPlayer(c.playerName)} pisa la zona de definición.` }],
    ],
  },
  counter: {
    priority: 56,
    intensity: 'rising',
    rate: 1.11,
    pitch: 1.08,
    volumeScale: 0.88,
    cooldownMs: 4800,
    interrupt: false,
    useDuo: false,
    cacheable: true,
    scripts: [
      [{ speaker: 'mateo', text: () => `¡Ojo a la contra! ¡Salen a toda velocidad con espacios por delante!` }],
      [{ speaker: 'martin', text: (c) => `¡Transición rapidísima de ${cleanTeam(c.teamName)}! Queda mal parada la defensa.` }],
      [{ speaker: 'mateo', text: (c) => `¡Contraataque feroz de ${cleanTeam(c.teamName)}! ¡Acelera ${cleanPlayer(c.playerName)}!` }],
      [{ speaker: 'mateo', text: () => `¡Qué transición tan rápida! ¡Se desordena el rival!` }],
    ],
  },
  key_pass: {
    priority: 48,
    intensity: 'rising',
    rate: 1.04,
    pitch: 1.02,
    volumeScale: 0.84,
    cooldownMs: 4200,
    interrupt: false,
    useDuo: false,
    scripts: [
      [{ speaker: 'mateo', text: (c) => `¡Qué pase filtrado para ${cleanPlayer(c.playerName)}! Encara al defensor.` }],
      [{ speaker: 'martin', text: (c) => `Gran lectura de juego ahí. Recibe con ventaja ${cleanPlayer(c.playerName)}.` }],
      [{ speaker: 'mateo', text: (c) => `Buena pared de ${cleanTeam(c.teamName)}, busca romper líneas.` }],
      [{ speaker: 'martin', text: (c) => `Excelente toque en corto de ${cleanTeam(c.teamName)}. Empiezan a abrir espacios.` }],
      [{ speaker: 'mateo', text: (c) => `La recibe ${cleanPlayer(c.playerName)} y levanta la cabeza buscando socio.` }],
    ],
  },
  tackle: {
    priority: 48,
    intensity: 'rising',
    rate: 1.05,
    pitch: 1.03,
    volumeScale: 0.82,
    cooldownMs: 4500,
    interrupt: false,
    useDuo: false,
    cacheable: true,
    scripts: [
      [{ speaker: 'martin', text: () => `¡Qué cierre tan limpio! Recuperación de oro en defensa.` }],
      [{ speaker: 'mateo', text: (c) => `¡Se impone ${cleanPlayer(c.playerName)} y se queda con el esférico!` }],
      [{ speaker: 'martin', text: (c) => `Muy atento en el anticipo ${cleanPlayer(c.playerName)}. Corta el ataque.` }],
    ],
  },
  run: {
    priority: 38,
    intensity: 'calm',
    rate: 1.01,
    pitch: 0.99,
    volumeScale: 0.8,
    cooldownMs: 5600,
    interrupt: false,
    useDuo: false,
    scripts: [
      [{ speaker: 'mateo', text: (c) => `Conduce ${cleanPlayer(c.playerName)} buscando el hueco en campo rival.` }],
      [{ speaker: 'martin', text: (c) => `Paciencia en la circulación de ${cleanTeam(c.teamName)}. Están moviendo al rival de lado a lado.` }],
      [{ speaker: 'mateo', text: (c) => `Avanza decidido ${cleanPlayer(c.playerName)} con el balón pegado al pie.` }],
      [{ speaker: 'martin', text: (c) => `Me gusta cómo ${cleanTeam(c.teamName)} no regala la pelota en la salida.` }],
      [{ speaker: 'mateo', text: (c) => `Toca y se muestra ${cleanTeam(c.teamName)}. La pide ${cleanPlayer(c.playerName)}.` }],
    ],
  },
  kickoff: {
    priority: 86,
    intensity: 'dramatic',
    rate: 1.06,
    pitch: 1.06,
    volumeScale: 0.95,
    cooldownMs: 2500,
    interrupt: true,
    useDuo: true,
    scripts: [
      [
        {
          speaker: 'mateo',
          text: (c) =>
            c.half === 2
              ? `¡Arranca el segundo tiempo! ${scorePhrase(c)}.`
              : `¡Pitido inicial! <breath> ¡Ya rueda el balón entre ${c.homeTeamName} y ${c.awayTeamName}!`,
        },
        {
          speaker: 'martin',
          text: (c) =>
            c.half === 2
              ? `Vamos a ver quién ajusta mejor en estos cuarenta y cinco minutos definitivos.`
              : `¡Qué ambientazo! Dos estilos frente a frente, se viene un partidazo.`,
        },
      ],
    ],
  },
  halftime: {
    priority: 90,
    intensity: 'dramatic',
    rate: 1.0,
    pitch: 1.01,
    volumeScale: 0.94,
    cooldownMs: 2500,
    interrupt: true,
    useDuo: true,
    scripts: [
      [
        {
          speaker: 'mateo',
          text: (c) => `¡Final de la primera parte! Nos vamos al descanso con ${scorePhrase(c)}.`,
        },
        {
          speaker: 'martin',
          text: () => `Toca ajustar piezas en el vestuario. El segundo tiempo promete todavía más emociones.`,
        },
      ],
    ],
  },
  fulltime: {
    priority: 96,
    intensity: 'dramatic',
    rate: 1.06,
    pitch: 1.1,
    volumeScale: 0.98,
    cooldownMs: 2500,
    interrupt: true,
    useDuo: true,
    scripts: [
      [
        {
          speaker: 'mateo',
          text: (c) => `¡SE TERMINA EL PARTIDO! <breath> ${winnerPhrase(c)}`,
        },
        {
          speaker: 'martin',
          text: () => `Qué espectáculo nos regalaron hoy sobre el césped. Gracias por vivirlo con nosotros.`,
        },
      ],
      [
        {
          speaker: 'mateo',
          text: (c) => `¡Pitido final en el estadio! ${winnerPhrase(c)}`,
        },
        {
          speaker: 'martin',
          text: () => `Noventa minutos intensos de principio a fin. Qué gran noche de fútbol.`,
        },
      ],
    ],
  },
  flow: {
    priority: 32,
    intensity: 'calm',
    rate: 0.98,
    pitch: 0.97,
    volumeScale: 0.78,
    cooldownMs: 6500,
    interrupt: false,
    useDuo: false,
    cacheable: true,
    scripts: [
      [{ speaker: 'martin', text: () => `Tramo muy táctico ahora... los equipos se respetan y esperan el error.` }],
      [{ speaker: 'mateo', text: (c) => `Minuto ${c.minute}. Todo muy parejo, ${scorePhrase(c)}.` }],
      [{ speaker: 'martin', text: () => `Qué ambiente espectacular en las gradas, cada balón se pelea al límite.` }],
      [{ speaker: 'mateo', text: (c) => `Partido vibrante entre ${c.homeTeamName} y ${c.awayTeamName}. Nadie regala nada.` }],
      [{ speaker: 'martin', text: () => `Fíjate en la presión en el mediocampo, Mateo. Cuesta muchísimo filtrar un pase limpio.` }],
      [{ speaker: 'mateo', text: (c) => `Seguimos en vivo en el minuto ${c.minute}. La intensidad no baja ni un segundo.` }],
      [{ speaker: 'martin', text: () => `Los entrenadores ya miran al banquillo pensando en posibles ajustes.` }],
    ],
  },
  var_check: {
    priority: 94,
    intensity: 'dramatic',
    rate: 1.02,
    pitch: 1.04,
    volumeScale: 0.96,
    cooldownMs: 2500,
    interrupt: true,
    useDuo: true,
    scripts: [
      [
        { speaker: 'mateo', text: (c) => `¡Atención! El árbitro se lleva la mano al oído. <breath> ¡REVISIÓN DEL VAR! ${c.rawText ? c.rawText : 'Jugada muy dudosa.'}` },
        { speaker: 'martin', text: () => `Están trazando líneas y revisando todos los ángulos en la sala VOR. Máxima tensión en la cancha.` },
      ],
      [
        { speaker: 'mateo', text: () => `¡Se detiene el juego! El colegiado consulta el monitor del VAR.` },
        { speaker: 'martin', text: () => `Decisión trascendental para el desarrollo del partido. Vamos a ver la repetición.` },
      ],
    ],
  },
  var_confirmed: {
    priority: 92,
    intensity: 'rising',
    rate: 1.08,
    pitch: 1.1,
    volumeScale: 0.96,
    cooldownMs: 2000,
    interrupt: true,
    useDuo: true,
    scripts: [
      [
        { speaker: 'mateo', text: () => `¡CONFIRMA el árbitro tras revisar el VAR! La decisión original se mantiene firme.` },
        { speaker: 'martin', text: () => `Bien resuelto con la tecnología. Ahora se reanuda el espectáculo sin dudas.` },
      ],
    ],
  },
  var_overturned: {
    priority: 96,
    intensity: 'explosive',
    rate: 1.14,
    pitch: 1.16,
    volumeScale: 0.98,
    cooldownMs: 2000,
    interrupt: true,
    useDuo: true,
    scripts: [
      [
        { speaker: 'mateo', text: () => `¡Giro dramático! <gasp> ¡EL VAR CAMBIA LA DECISIÓN! Se anula la jugada anterior.` },
        { speaker: 'martin', text: () => `Tremendo impacto en el partido, Mateo. Las imágenes fueron clarísimas.` },
      ],
    ],
  },
  injury: {
    priority: 82,
    intensity: 'rising',
    rate: 0.98,
    pitch: 0.98,
    volumeScale: 0.92,
    cooldownMs: 4000,
    interrupt: false,
    useDuo: true,
    scripts: [
      [
        { speaker: 'mateo', text: (c) => `Ojo que ${cleanPlayer(c.playerName)} queda tendido en el césped con gestos de dolor.` },
        { speaker: 'martin', text: () => `Pide entrada el cuerpo médico. Habrá que ver si puede seguir o preparan cambio.` },
      ],
    ],
  },
  weather_change: {
    priority: 62,
    intensity: 'calm',
    rate: 1.0,
    pitch: 1.0,
    volumeScale: 0.88,
    cooldownMs: 12000,
    interrupt: false,
    useDuo: true,
    scripts: [
      [
        { speaker: 'mateo', text: (c) => `Cambia el clima sobre el estadio. ${c.rawText ? c.rawText : 'Condiciones exigentes en el césped.'}` },
        { speaker: 'martin', text: () => `Con el balón más rápido o pesado, los pases y los tiros van a pedir máxima precisión.` },
      ],
    ],
  },
};

/**
 * Pure commentary scriptwriter, alternation coordinator & anti-repetition selector
 * (unit-testable without browser APIs).
 */
export class CommentaryEngine {
  private seenEventIds = new Set<string>();
  private recentByCategory = new Map<CommentaryCategory, number[]>();
  private lastSpokenByCategory = new Map<CommentaryCategory, number>();
  private lastAnySpokenAt = -1e9;
  private lastOpeningSpeaker: CommentatorSpeaker | null = null;
  private rng: () => number;
  private duoEnabled = true;

  constructor(rng: () => number = Math.random) {
    this.rng = rng;
  }

  public setDuoEnabled(enabled: boolean): void {
    this.duoEnabled = enabled;
  }

  public reset(): void {
    this.seenEventIds.clear();
    this.recentByCategory.clear();
    this.lastSpokenByCategory.clear();
    this.lastAnySpokenAt = -1e9;
    this.lastOpeningSpeaker = null;
  }

  public pickLine(
    category: CommentaryCategory,
    ctx: CommentaryContext,
    nowMs: number,
    options?: { force?: boolean },
  ): CommentaryLine | null {
    const profile = PROFILES[category];
    const lastCat = this.lastSpokenByCategory.get(category) ?? -1e9;
    if (!options?.force && nowMs - lastCat < profile.cooldownMs) {
      return null;
    }
    if (!options?.force && profile.priority < 65 && nowMs - this.lastAnySpokenAt < 2600) {
      return null;
    }

    const total = profile.scripts.length;
    const recent = this.recentByCategory.get(category) ?? [];
    let candidates: number[] = [];
    for (let i = 0; i < total; i++) {
      if (!recent.includes(i)) candidates.push(i);
    }
    if (candidates.length === 0) {
      candidates = Array.from({ length: total }, (_, i) => i);
    }

    // Alternate Mateo <-> Martín when duo mode is enabled and the category has both voices
    if (this.duoEnabled && this.lastOpeningSpeaker !== null) {
      const preferredSpeaker: CommentatorSpeaker = this.lastOpeningSpeaker === 'mateo' ? 'martin' : 'mateo';
      const alternating = candidates.filter((idx) => profile.scripts[idx][0]?.speaker === preferredSpeaker);
      if (alternating.length > 0) {
        candidates = alternating;
      }
    }

    const chosenIdx = candidates[Math.floor(this.rng() * candidates.length)] ?? 0;
    const templateId = `${category}:${chosenIdx}`;

    // Keep per-category history bounded to ~60% of available scripts so rotation stays lively
    const maxRecent = Math.max(1, total - 1);
    const nextRecent = [...recent.filter((idx) => idx !== chosenIdx), chosenIdx];
    while (nextRecent.length > maxRecent) nextRecent.shift();
    this.recentByCategory.set(category, nextRecent);

    this.lastSpokenByCategory.set(category, nowMs);
    this.lastAnySpokenAt = nowMs;

    const lateDrama = ctx.minute >= 85 && Math.abs(ctx.homeScore - ctx.awayScore) <= 1;
    const rawTurns = profile.scripts[chosenIdx];
    const selectedTurns = this.duoEnabled ? rawTurns : [rawTurns[0]];
    const mode: 'fast' | 'duo' = this.duoEnabled && profile.useDuo && selectedTurns.length >= 2 ? 'duo' : 'fast';

    this.lastOpeningSpeaker = selectedTurns[selectedTurns.length - 1]?.speaker ?? selectedTurns[0].speaker;

    const turns: CommentaryTurn[] = selectedTurns.map((t) => ({
      speaker: t.speaker,
      text: normalizeSpeechText(t.text(ctx)),
      style: t.styleOverride ?? getTurnStyle(t.speaker, profile.intensity, lateDrama),
    }));

    const plainText = selectedTurns
      .map((t) => stripSpeechTags(t.text(ctx)))
      .join(' ');

    const isGeneric =
      Boolean(profile.cacheable) &&
      !plainText.includes(ctx.homeTeamName) &&
      !plainText.includes(ctx.awayTeamName) &&
      (!ctx.playerName || !plainText.includes(ctx.playerName));

    return {
      category,
      templateId,
      text: plainText,
      priority: profile.priority,
      rate: profile.rate,
      pitch: profile.pitch,
      volumeScale: profile.volumeScale,
      interrupt: profile.interrupt,
      intensity: profile.intensity,
      mode,
      turns,
      cacheKey: isGeneric ? `${mode}:${templateId}:${turns[0].speaker}` : undefined,
    };
  }

  public getPrewarmLines(): CommentaryLine[] {
    const dummy: CommentaryContext = {
      minute: 12,
      half: 1,
      status: 'playing',
      homeTeamName: 'Local',
      awayTeamName: 'Visitante',
      homeScore: 0,
      awayScore: 0,
    };
    const items: CommentaryLine[] = [];
    const post = this.pickLine('post', dummy, 0, { force: true });
    if (post?.cacheKey) items.push(post);
    const counter = this.pickLine('counter', dummy, 0, { force: true });
    if (counter?.cacheKey) items.push(counter);
    const tackle = this.pickLine('tackle', dummy, 0, { force: true });
    if (tackle?.cacheKey) items.push(tackle);
    this.reset();
    return items;
  }

  public consumeMatchEvent(
    event: MatchEventItem,
    ctx: Omit<CommentaryContext, 'playerName' | 'teamName' | 'oppTeamName' | 'keeperName' | 'rawText'>,
    nowMs: number,
  ): CommentaryLine | null {
    if (this.seenEventIds.has(event.id)) return null;
    this.seenEventIds.add(event.id);
    if (this.seenEventIds.size > 250) {
      const first = this.seenEventIds.values().next().value;
      if (first) this.seenEventIds.delete(first);
    }

    const teamName = event.team === 'home' ? ctx.homeTeamName : event.team === 'away' ? ctx.awayTeamName : undefined;
    const oppTeamName = event.team === 'home' ? ctx.awayTeamName : event.team === 'away' ? ctx.homeTeamName : undefined;

    let category: CommentaryCategory | null = null;
    switch (event.type) {
      case 'goal':
        category = event.goalKind === 'penalty'
          ? 'goal_penalty'
          : event.goalKind === 'free_kick'
            ? 'goal_free_kick'
            : 'goal';
        break;
      case 'post': category = 'post'; break;
      case 'save': category = 'save'; break;
      case 'penalty': category = 'penalty'; break;
      case 'red_card': category = 'red_card'; break;
      case 'yellow_card': category = 'yellow_card'; break;
      case 'foul': category = 'foul'; break;
      case 'corner': category = 'corner'; break;
      case 'free_kick': category = 'free_kick'; break;
      case 'throw_in': category = 'throw_in'; break;
      case 'goal_kick': category = 'goal_kick'; break;
      case 'offside': category = 'offside'; break;
      case 'advantage': category = 'advantage'; break;
      case 'substitution': category = 'substitution'; break;
      case 'added_time': category = 'added_time'; break;
      case 'header': category = 'header'; break;
      case 'volley': category = 'volley'; break;
      case 'kickoff':
        if (/cambia a /i.test(event.text)) return null;
        category = 'kickoff';
        break;
      case 'halftime': category = 'halftime'; break;
      case 'fulltime': category = 'fulltime'; break;
      case 'var_check': category = 'var_check'; break;
      case 'var_confirmed': category = 'var_confirmed'; break;
      case 'var_overturned': category = 'var_overturned'; break;
      case 'injury': category = 'injury'; break;
      case 'weather_change': category = 'weather_change'; break;
      default: return null;
    }

    const addedMatch = event.text.match(/\+(\d+)/);
    const fullCtx: CommentaryContext = {
      ...ctx,
      playerName: event.playerName,
      teamName,
      oppTeamName,
      keeperName: event.type === 'save' ? event.playerName : undefined,
      addedMinutes: addedMatch ? Number(addedMatch[1]) : undefined,
      rawText:
        event.type === 'substitution' || event.type === 'var_check' || event.type === 'weather_change'
          ? event.text
          : undefined,
    };

    return this.pickLine(category, fullCtx, nowMs);
  }
}

export interface LiveNarrationState {
  status: MatchStatus;
  minute: number;
  half: 1 | 2;
  homeTeamName: string;
  awayTeamName: string;
  homeScore: number;
  awayScore: number;
  possession: 'home' | 'away' | 'loose';
  ballOwnerName?: string;
  ballOwnerTeam?: 'home' | 'away';
  ballSpeedKmh: number;
  ballX: number;
  ballZ: number;
  attackGoalZForOwner?: number;
  recentEvents: MatchEventItem[];
  tackleEvent?: boolean;
  shotEvent?: boolean;
  passEvent?: boolean;
  demoMode: boolean;
}

const PCM_SAMPLE_RATE = 24000;
const CLIENT_CACHE_MAX = 36;
const FETCH_TIMEOUT_MS = 10_000;

interface NeuralPlayResult {
  ok: boolean;
  aborted?: boolean;
  status?: number;
  quotaExhausted?: boolean;
  error?: string;
}

/**
 * Low-latency Web Audio API broadcast streamer for 24 kHz mono 16-bit LE PCM chunks
 * produced by Gemini 3.8 TTS (/api/commentary/stream) with strict anti-deadlock watchdogs.
 */
class NeuralBroadcastPlayer {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private hpFilter: BiquadFilterNode | null = null;
  private presenceEq: BiquadFilterNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private volume = 0.9;
  private activeAbort: AbortController | null = null;
  private activeSources = new Set<AudioBufferSourceNode>();
  private nextStartTime = 0;
  private currentPriority = 0;
  private busy = false;
  private cache = new Map<string, Uint8Array>();
  private speakingCb: ((speaking: boolean) => void) | null = null;
  private idleCb: (() => void) | null = null;
  private statusCb: ((s: { state: 'ready' | 'loading' | 'speaking' | 'error'; message?: string }) => void) | null = null;
  private generationSeq = 0;
  private watchdogTimer: number | null = null;
  private totalScheduledDuration = 0;

  public setSpeakingListener(cb: ((speaking: boolean) => void) | null): void {
    this.speakingCb = cb;
  }

  public setIdleListener(cb: (() => void) | null): void {
    this.idleCb = cb;
  }

  public setStatusListener(cb: ((s: { state: 'ready' | 'loading' | 'speaking' | 'error'; message?: string }) => void) | null): void {
    this.statusCb = cb;
  }

  private clearWatchdog(): void {
    if (this.watchdogTimer !== null) {
      clearTimeout(this.watchdogTimer);
      this.watchdogTimer = null;
    }
  }

  private armWatchdog(seq: number, extraMs: number): void {
    this.clearWatchdog();
    const waitMs = Math.max(2000, Math.min(20000, extraMs));
    this.watchdogTimer = window.setTimeout(() => {
      if (seq !== this.generationSeq) return;
      // AudioContext stalled or onended dropped (Android/Chrome background quirk) -> self-heal!
      this.stop(true);
    }, waitMs);
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (this.ctx && this.ctx.state === 'closed') {
      this.ctx = null;
      this.hpFilter = null;
      this.presenceEq = null;
      this.compressor = null;
      this.masterGain = null;
    }
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      const ctx = new AudioCtx();
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 105;

      const eq = ctx.createBiquadFilter();
      eq.type = 'peaking';
      eq.frequency.value = 2800;
      eq.Q.value = 1.05;
      eq.gain.value = 2.6;

      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -18;
      comp.knee.value = 12;
      comp.ratio.value = 3.5;
      comp.attack.value = 0.008;
      comp.release.value = 0.14;

      const gain = ctx.createGain();
      gain.gain.value = this.volume;

      hp.connect(eq);
      eq.connect(comp);
      comp.connect(gain);
      gain.connect(ctx.destination);

      this.ctx = ctx;
      this.hpFilter = hp;
      this.presenceEq = eq;
      this.compressor = comp;
      this.masterGain = gain;
    }
    return this.ctx;
  }

  public unlock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => { /* ignore until next gesture */ });
    }
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx && this.ctx.state !== 'closed') {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.04);
    }
  }

  public isBusy(): boolean {
    return this.busy;
  }

  public getCurrentPriority(): number {
    return this.currentPriority;
  }

  private finishPlayback(seq: number): void {
    if (seq !== this.generationSeq) return;
    this.clearWatchdog();
    this.activeAbort = null;
    this.busy = false;
    this.currentPriority = 0;
    this.nextStartTime = 0;
    this.totalScheduledDuration = 0;
    this.speakingCb?.(false);
    this.statusCb?.({ state: 'ready' });
    this.idleCb?.();
  }

  public stop(notifyIdle = false): void {
    this.generationSeq++;
    this.clearWatchdog();
    if (this.activeAbort) {
      this.activeAbort.abort();
      this.activeAbort = null;
    }
    for (const src of this.activeSources) {
      try {
        src.onended = null;
        src.stop();
        src.disconnect();
      } catch {
        // ignore stopped nodes
      }
    }
    this.activeSources.clear();
    this.nextStartTime = 0;
    this.totalScheduledDuration = 0;
    this.currentPriority = 0;
    if (this.busy) {
      this.busy = false;
      this.speakingCb?.(false);
    }
    if (notifyIdle) {
      this.statusCb?.({ state: 'ready' });
      this.idleCb?.();
    }
  }

  private getCached(key: string): Uint8Array | null {
    const hit = this.cache.get(key);
    if (!hit) return null;
    this.cache.delete(key);
    this.cache.set(key, hit);
    return hit;
  }

  private setCached(key: string, bytes: Uint8Array): void {
    if (!key || bytes.length === 0 || bytes.length > 384 * 1024) return;
    if (this.cache.has(key)) this.cache.delete(key);
    this.cache.set(key, bytes);
    while (this.cache.size > CLIENT_CACHE_MAX) {
      const oldest = this.cache.keys().next().value;
      if (oldest) this.cache.delete(oldest);
      else break;
    }
  }

  private schedulePcmChunk(pcmBytes: Uint8Array, volumeScale: number, seq: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.hpFilter || !this.masterGain || ctx.state === 'closed') return;
    const sampleCount = Math.floor(pcmBytes.byteLength / 2);
    if (sampleCount <= 0) return;

    const buffer = ctx.createBuffer(1, sampleCount, PCM_SAMPLE_RATE);
    const channel = buffer.getChannelData(0);
    const view = new DataView(pcmBytes.buffer, pcmBytes.byteOffset, sampleCount * 2);
    for (let i = 0; i < sampleCount; i++) {
      channel[i] = Math.max(-1, Math.min(1, view.getInt16(i * 2, true) / 32768));
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const chunkGain = ctx.createGain();
    chunkGain.gain.value = Math.max(0.1, Math.min(1.15, volumeScale));

    src.connect(chunkGain);
    chunkGain.connect(this.hpFilter);

    const now = ctx.currentTime;
    const startAt = Math.max(now + 0.025, this.nextStartTime);
    this.nextStartTime = startAt + buffer.duration;
    this.totalScheduledDuration += buffer.duration;

    this.activeSources.add(src);
    src.onended = () => {
      this.activeSources.delete(src);
      try { chunkGain.disconnect(); } catch { /* ignore */ }
      if (seq === this.generationSeq && this.activeSources.size === 0 && !this.activeAbort) {
        this.finishPlayback(seq);
      }
    };
    src.start(startAt);

    // Keep watchdog ahead of the remaining scheduled audio duration
    const remainingMs = Math.max(0, (this.nextStartTime - ctx.currentTime) * 1000);
    this.armWatchdog(seq, remainingMs + 1800);
  }

  public async prewarm(line: CommentaryLine): Promise<void> {
    if (!line.cacheKey || this.cache.has(line.cacheKey) || typeof fetch === 'undefined') return;
    const ac = new AbortController();
    const timer = window.setTimeout(() => ac.abort(), 8000);
    try {
      const resp = await fetch('/api/commentary/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: line.mode,
          turns: line.turns,
          cacheKey: line.cacheKey,
          intensity: line.intensity,
        }),
        signal: ac.signal,
      });
      if (!resp.ok) return;
      const arr = new Uint8Array(await resp.arrayBuffer());
      if (arr.length > 0) this.setCached(line.cacheKey, arr);
    } catch {
      // ignore pre-warm network miss silently
    } finally {
      clearTimeout(timer);
    }
  }

  public async play(line: CommentaryLine): Promise<NeuralPlayResult> {
    if (typeof fetch === 'undefined') return { ok: false, error: 'Fetch no disponible.' };
    this.unlock();
    const ctx = this.ctx;
    if (!ctx) return { ok: false, error: 'Audio no disponible en este navegador.' };

    // Wait briefly if AudioContext is still waking up on Android
    if (ctx.state === 'suspended') {
      try {
        await Promise.race([
          ctx.resume(),
          new Promise<void>((resolve) => window.setTimeout(resolve, 250)),
        ]);
      } catch {
        // continue gracefully
      }
    }

    if (this.busy) {
      this.stop(false);
    }

    const seq = ++this.generationSeq;
    this.busy = true;
    this.currentPriority = line.priority;
    this.nextStartTime = ctx.currentTime + 0.02;
    this.totalScheduledDuration = 0;

    // Instant cached playback (< 10ms)
    if (line.cacheKey) {
      const cached = this.getCached(line.cacheKey);
      if (cached) {
        this.speakingCb?.(true);
        this.statusCb?.({ state: 'speaking' });
        this.schedulePcmChunk(cached, line.volumeScale, seq);
        return { ok: true };
      }
    }

    const controller = new AbortController();
    this.activeAbort = controller;
    const timeoutId = window.setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    this.armWatchdog(seq, FETCH_TIMEOUT_MS + 2500);
    this.statusCb?.({ state: 'loading' });

    const collected: Uint8Array[] = [];
    let carryByte: number | null = null;
    let startedSpeaking = false;

    try {
      const resp = await fetch('/api/commentary/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: line.mode,
          turns: line.turns,
          cacheKey: line.cacheKey,
          intensity: line.intensity,
        }),
        signal: controller.signal,
      });

      if (!resp.ok) {
        clearTimeout(timeoutId);
        let errorMsg = `Error de voz (${resp.status})`;
        let quotaExhausted = false;
        try {
          const data = (await resp.json()) as { error?: string; quotaExhausted?: boolean };
          if (data.error) errorMsg = data.error;
          if (data.quotaExhausted) quotaExhausted = true;
        } catch {
          // ignore non-JSON error
        }
        if (seq === this.generationSeq) {
          this.clearWatchdog();
          this.activeAbort = null;
          this.busy = false;
          this.currentPriority = 0;
          this.speakingCb?.(false);
          this.statusCb?.({ state: 'error', message: errorMsg });
        }
        return { ok: false, status: resp.status, quotaExhausted, error: errorMsg };
      }

      const reader = resp.body?.getReader();
      if (!reader) {
        const arr = new Uint8Array(await resp.arrayBuffer());
        clearTimeout(timeoutId);
        if (seq === this.generationSeq && arr.length > 0) {
          startedSpeaking = true;
          this.speakingCb?.(true);
          this.statusCb?.({ state: 'speaking' });
          this.schedulePcmChunk(arr, line.volumeScale, seq);
          if (line.cacheKey) this.setCached(line.cacheKey, arr);
        }
      } else {
        while (true) {
          const { done, value } = await reader.read();
          if (done || seq !== this.generationSeq) break;
          if (!value || value.byteLength === 0) continue;

          let merged = value;
          if (carryByte !== null) {
            merged = new Uint8Array(value.byteLength + 1);
            merged[0] = carryByte;
            merged.set(value, 1);
            carryByte = null;
          }
          if (merged.byteLength % 2 === 1) {
            carryByte = merged[merged.byteLength - 1];
            merged = merged.subarray(0, merged.byteLength - 1);
          }
          if (merged.byteLength === 0) continue;

          if (!startedSpeaking) {
            startedSpeaking = true;
            clearTimeout(timeoutId);
            this.speakingCb?.(true);
            this.statusCb?.({ state: 'speaking' });
          }

          if (line.cacheKey) {
            collected.push(merged.slice());
          }
          this.schedulePcmChunk(merged, line.volumeScale, seq);
        }

        clearTimeout(timeoutId);

        if (seq === this.generationSeq && line.cacheKey && collected.length > 0) {
          const totalLen = collected.reduce((sum, c) => sum + c.byteLength, 0);
          const full = new Uint8Array(totalLen);
          let off = 0;
          for (const c of collected) {
            full.set(c, off);
            off += c.byteLength;
          }
          this.setCached(line.cacheKey, full);
        }
      }

      if (seq === this.generationSeq) {
        this.activeAbort = null;
        if (!startedSpeaking) {
          this.finishPlayback(seq);
          return { ok: false, error: 'Respuesta de audio vacía.' };
        }
        if (this.activeSources.size === 0) {
          this.finishPlayback(seq);
        } else {
          const remainingMs = Math.max(400, (this.nextStartTime - (this.ctx?.currentTime ?? 0)) * 1000);
          this.armWatchdog(seq, remainingMs + 1600);
        }
      }
      return { ok: true };
    } catch (err: unknown) {
      clearTimeout(timeoutId);
      const isAbort = err instanceof DOMException && err.name === 'AbortError';
      if (seq !== this.generationSeq) {
        return { ok: false, aborted: true };
      }
      this.clearWatchdog();
      this.activeAbort = null;
      this.busy = false;
      this.currentPriority = 0;
      if (startedSpeaking) this.speakingCb?.(false);
      const errorMsg = isAbort
        ? 'Tiempo de espera agotado al generar audio.'
        : 'No se pudo conectar con la voz neuronal.';
      this.statusCb?.({ state: 'error', message: errorMsg });
      return { ok: false, error: errorMsg };
    }
  }

  public dispose(): void {
    this.stop(false);
    this.cache.clear();
    if (this.ctx) {
      void this.ctx.close().catch(() => { /* ignore */ });
      this.ctx = null;
    }
    this.hpFilter = null;
    this.presenceEq = null;
    this.compressor = null;
    this.masterGain = null;
  }
}

interface QueuedCommentaryItem {
  line: CommentaryLine;
  enqueuedAt: number;
  retried?: boolean;
}

const QUEUE_MAX_ITEMS = 5;
const QUEUE_STALE_MS = 8500;
const HEARTBEAT_QUIET_MS = 5200;

/**
 * Dual-mode Latin American sports commentator booth (Mateo & Martín)
 * with priority playback queue, anti-deadlock watchdogs, and automatic recovery
 * so narration remains continuously active across all 90+ minutes.
 */
export class MatchCommentator {
  private engine = new CommentaryEngine();
  private neural = new NeuralBroadcastPlayer();
  private enabled = true;
  private volume = 0.9;
  private mode: CommentatorEngineMode = 'neural';
  private duoEnabled = true;
  private unlocked = false;
  private spanishVoice: SpeechSynthesisVoice | null = null;
  private voicesBound = false;
  private prevPossession: 'home' | 'away' | 'loose' = 'loose';
  private prevOwnerName = '';
  private prevStatus: MatchStatus | null = null;
  private lastEvalAt = 0;
  private lastAudioActivityAt = 0;
  private localBusy = false;
  private localPriority = 0;
  private localSpeakingUntil = 0;
  private localWatchdog: number | null = null;
  private localKeepAlive: number | null = null;
  private initializedEvents = false;
  private queue: QueuedCommentaryItem[] = [];
  private draining = false;
  private consecutiveNeuralErrors = 0;
  private neuralFallbackUntil = 0;
  private prewarmTimer: number | null = null;
  private prewarmed = false;
  private statusCb: ((status: CommentatorStatus) => void) | null = null;
  private speakingCb: ((speaking: boolean) => void) | null = null;
  private lastStatus: CommentatorStatus = { state: 'ready', engine: 'neural' };
  private disposed = false;

  constructor() {
    this.bindVoices();
    this.neural.setStatusListener((s) => {
      this.emitStatus({ ...s, engine: this.mode });
    });
    this.neural.setSpeakingListener((active) => {
      if (active) this.lastAudioActivityAt = performance.now();
      this.speakingCb?.(active);
    });
    this.neural.setIdleListener(() => {
      this.lastAudioActivityAt = performance.now();
      this.scheduleDrain(90);
    });
  }

  private emitStatus(next: CommentatorStatus): void {
    this.lastStatus = next;
    this.statusCb?.(next);
  }

  public setStatusListener(cb: ((status: CommentatorStatus) => void) | null): void {
    this.statusCb = cb;
    cb?.(this.lastStatus);
  }

  public setSpeakingListener(cb: ((speaking: boolean) => void) | null): void {
    this.speakingCb = cb;
  }

  private get synth(): SpeechSynthesis | null {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
    return window.speechSynthesis;
  }

  private bindVoices() {
    const s = this.synth;
    if (!s || this.voicesBound) return;
    this.voicesBound = true;
    this.pickSpanishVoice();
    s.addEventListener?.('voiceschanged', this.pickSpanishVoice);
  }

  private pickSpanishVoice = () => {
    const s = this.synth;
    if (!s) return;
    try {
      const voices = s.getVoices();
      const esVoices = voices.filter((v) => /^es\b/i.test(v.lang));
      if (esVoices.length === 0) {
        this.spanishVoice = null;
        return;
      }
      const scoreVoice = (v: SpeechSynthesisVoice) => {
        let sc = 0;
        const n = v.name.toLowerCase();
        const l = v.lang.toLowerCase();
        if (l.startsWith('es-mx') || l.startsWith('es-ar') || l.startsWith('es-us') || l.startsWith('es-419')) sc += 20;
        else if (l.startsWith('es-es')) sc += 14;
        else sc += 8;
        if (n.includes('natural') || n.includes('neural') || n.includes('online')) sc += 25;
        if (n.includes('google')) sc += 18;
        if (n.includes('jorge') || n.includes('alonso') || n.includes('diego') || n.includes('carlos') || n.includes('raul') || n.includes('enrique') || n.includes('pablo')) sc += 12;
        if (!v.localService) sc += 4;
        return sc;
      };
      esVoices.sort((a, b) => scoreVoice(b) - scoreVoice(a));
      this.spanishVoice = esVoices[0] ?? null;
    } catch {
      this.spanishVoice = null;
    }
  };

  public unlock(): void {
    this.unlocked = true;
    this.neural.unlock();
    this.pickSpanishVoice();
  }

  private schedulePrewarm(): void {
    if (this.prewarmed || !this.enabled || this.mode !== 'neural' || this.disposed) return;
    if (this.prewarmTimer !== null) return;
    // Delay pre-warm slightly so it never contends with the kickoff duo audio
    this.prewarmTimer = window.setTimeout(() => {
      this.prewarmTimer = null;
      if (this.disposed || !this.enabled || this.mode !== 'neural' || this.prewarmed) return;
      this.prewarmed = true;
      void this.prewarmCommonLines();
    }, 2800);
  }

  private async prewarmCommonLines(): Promise<void> {
    const lines = this.engine.getPrewarmLines();
    for (const line of lines) {
      if (this.disposed || !this.enabled || this.mode !== 'neural') return;
      if (this.neuralFallbackUntil > performance.now()) return;
      await this.neural.prewarm(line);
    }
  }

  public setEngine(mode: CommentatorEngineMode): void {
    if (this.mode === mode) return;
    this.stop();
    this.mode = mode;
    this.consecutiveNeuralErrors = 0;
    this.neuralFallbackUntil = 0;
    this.emitStatus({ state: 'ready', engine: mode });
    if (mode === 'neural' && this.enabled && this.unlocked && !this.prewarmed) {
      this.schedulePrewarm();
    }
  }

  public getEngine(): CommentatorEngineMode {
    return this.mode;
  }

  public setDuoEnabled(enabled: boolean): void {
    this.duoEnabled = enabled;
    this.engine.setDuoEnabled(enabled);
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) this.stop();
    else {
      this.emitStatus({ state: 'ready', engine: this.mode });
      this.lastAudioActivityAt = performance.now();
    }
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    this.neural.setVolume(this.volume);
    if (this.volume <= 0.01) this.stop();
  }

  public getVolume(): number {
    return this.volume;
  }

  private isBusy(): boolean {
    return this.neural.isBusy() || this.localBusy;
  }

  private getCurrentPriority(): number {
    if (this.neural.isBusy()) return this.neural.getCurrentPriority();
    if (this.localBusy) return this.localPriority;
    return 0;
  }

  private clearLocalTimers(): void {
    if (this.localWatchdog !== null) {
      clearTimeout(this.localWatchdog);
      this.localWatchdog = null;
    }
    if (this.localKeepAlive !== null) {
      clearInterval(this.localKeepAlive);
      this.localKeepAlive = null;
    }
  }

  private finishLocal(): void {
    this.clearLocalTimers();
    this.localBusy = false;
    this.localPriority = 0;
    this.localSpeakingUntil = 0;
    this.lastAudioActivityAt = performance.now();
    this.speakingCb?.(false);
    this.emitStatus({ state: 'ready', engine: this.mode });
    this.scheduleDrain(80);
  }

  public reset(): void {
    this.engine.reset();
    this.engine.setDuoEnabled(this.duoEnabled);
    this.prevPossession = 'loose';
    this.prevOwnerName = '';
    this.prevStatus = null;
    this.lastEvalAt = 0;
    this.lastAudioActivityAt = performance.now();
    this.initializedEvents = false;
    this.queue = [];
    this.consecutiveNeuralErrors = 0;
    this.neuralFallbackUntil = 0;
    this.prewarmed = false;
    if (this.prewarmTimer !== null) {
      clearTimeout(this.prewarmTimer);
      this.prewarmTimer = null;
    }
    this.stop();
    this.emitStatus({ state: 'ready', engine: this.mode });
    this.schedulePrewarm();
  }

  public stop(): void {
    this.queue = [];
    this.neural.stop(false);
    this.clearLocalTimers();
    const s = this.synth;
    if (s) {
      try {
        s.cancel();
      } catch {
        // ignore WebView SpeechSynthesis quirks
      }
    }
    this.localBusy = false;
    this.localPriority = 0;
    this.localSpeakingUntil = 0;
    this.speakingCb?.(false);
  }

  private enqueue(line: CommentaryLine): void {
    if (!this.enabled || this.volume <= 0.01 || this.disposed) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    if (!this.unlocked) return;

    const now = performance.now();

    // Critical broadcast events (goals, penalties, red cards, halftime, fulltime) interrupt cleanly
    if (line.interrupt && line.priority >= 88) {
      this.queue = this.queue.filter((item) => item.line.priority >= 88);
      if (this.isBusy() && line.priority >= this.getCurrentPriority()) {
        this.neural.stop(false);
        this.clearLocalTimers();
        try { this.synth?.cancel(); } catch { /* ignore */ }
        this.localBusy = false;
        this.localPriority = 0;
      }
      this.queue.unshift({ line, enqueuedAt: now });
      this.scheduleDrain(0);
      return;
    }

    // Deduplicate same category waiting in queue (keep fresher line)
    const dupIdx = this.queue.findIndex((item) => item.line.category === line.category);
    if (dupIdx !== -1) {
      this.queue[dupIdx] = { line, enqueuedAt: now };
    } else {
      this.queue.push({ line, enqueuedAt: now });
    }

    // Keep highest-priority lines first while preserving FIFO inside same priority
    this.queue.sort((a, b) => b.line.priority - a.line.priority || a.enqueuedAt - b.enqueuedAt);
    while (this.queue.length > QUEUE_MAX_ITEMS) {
      this.queue.pop();
    }

    if (!this.isBusy()) {
      this.scheduleDrain(0);
    }
  }

  private scheduleDrain(delayMs: number): void {
    if (this.draining || this.disposed) return;
    if (delayMs <= 0) {
      void this.drainQueue();
      return;
    }
    window.setTimeout(() => {
      if (!this.disposed) void this.drainQueue();
    }, delayMs);
  }

  private async drainQueue(): Promise<void> {
    if (this.draining || this.disposed || !this.enabled || this.volume <= 0.01) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    if (this.isBusy()) return;

    const now = performance.now();
    // Prune stale low-priority lines so commentary never lags behind the match
    this.queue = this.queue.filter((item) => item.line.priority >= 80 || now - item.enqueuedAt <= QUEUE_STALE_MS);

    const next = this.queue.shift();
    if (!next) return;

    this.draining = true;
    try {
      const useNeural = this.mode === 'neural' && now >= this.neuralFallbackUntil;
      if (useNeural) {
        const res = await this.neural.play(next.line);
        if (res.ok) {
          this.consecutiveNeuralErrors = 0;
          this.lastAudioActivityAt = performance.now();
        } else if (!res.aborted) {
          this.consecutiveNeuralErrors++;
          const isConfigErr = res.status === 403 || res.status === 503;
          const isQuotaErr = Boolean(res.quotaExhausted);

          // Retry critical events once right away on transient failures only
          if (!isConfigErr && !isQuotaErr && !next.retried && next.line.priority >= 84) {
            this.queue.unshift({ line: next.line, enqueuedAt: now, retried: true });
            this.draining = false;
            this.scheduleDrain(350);
            return;
          }

          // Auto-recover via local Spanish voice immediately on quota/config error or repeated failures
          if (isQuotaErr || isConfigErr || this.consecutiveNeuralErrors >= 2) {
            this.neuralFallbackUntil = performance.now() + (isQuotaErr ? 10 * 60_000 : isConfigErr ? 60_000 : 18_000);
            this.consecutiveNeuralErrors = 0;
            this.emitStatus({
              state: 'error',
              engine: this.mode,
              message: isQuotaErr
                ? (res.error ?? 'Límite diario alcanzado; narrando con Voz Local.')
                : isConfigErr
                  ? (res.error ?? 'Voz neuronal no disponible; usando Voz Local automáticamente.')
                  : 'Voz neuronal ocupada; narrando con Voz Local mientras se recupera.',
            });
          }
          // Speak this line immediately using local voice so the user hears zero silent gap
          this.speakLocal(next.line);
        }
      } else {
        this.speakLocal(next.line);
      }
    } finally {
      this.draining = false;
      if (!this.isBusy() && this.queue.length > 0) {
        this.scheduleDrain(120);
      }
    }
  }

  private speakLocal(line: CommentaryLine): void {
    const s = this.synth;
    if (!s) {
      this.lastAudioActivityAt = performance.now();
      this.scheduleDrain(250);
      return;
    }

    const now = performance.now();
    // Unstick classic Chrome/Android bug where s.speaking stays true permanently
    if (s.speaking && now >= this.localSpeakingUntil + 1200) {
      try { s.cancel(); } catch { /* ignore */ }
    }

    this.clearLocalTimers();
    this.localBusy = true;
    this.localPriority = line.priority;
    this.lastAudioActivityAt = now;

    try {
      const u = new SpeechSynthesisUtterance(line.text);
      u.lang = this.spanishVoice?.lang || 'es-MX';
      if (this.spanishVoice) u.voice = this.spanishVoice;
      const isMartin = line.turns[0]?.speaker === 'martin';
      u.rate = Math.max(0.86, Math.min(1.36, line.rate * (isMartin ? 0.96 : 1.02)));
      u.pitch = Math.max(0.8, Math.min(1.38, line.pitch * (isMartin ? 0.88 : 1.04)));
      u.volume = Math.max(0, Math.min(1, this.volume * line.volumeScale));

      const estMs = Math.max(1500, (line.text.length / (12.5 * u.rate)) * 1000);
      this.localSpeakingUntil = now + estMs;

      u.onstart = () => {
        this.lastAudioActivityAt = performance.now();
        this.speakingCb?.(true);
        this.emitStatus({ state: 'speaking', engine: this.mode === 'local' ? 'local' : this.mode });
      };
      u.onend = () => {
        this.finishLocal();
      };
      u.onerror = () => {
        this.finishLocal();
      };

      // Hard watchdog in case Android/Chrome never fires onend
      this.localWatchdog = window.setTimeout(() => {
        try { s.cancel(); } catch { /* ignore */ }
        this.finishLocal();
      }, estMs + 1800);

      // Keep-alive pulse prevents Chrome from freezing long speechSynthesis sessions
      this.localKeepAlive = window.setInterval(() => {
        if (!this.localBusy) {
          this.clearLocalTimers();
          return;
        }
        try {
          if (s.speaking) {
            s.pause();
            s.resume();
          }
        } catch {
          // ignore
        }
      }, 8500);

      s.speak(u);
    } catch {
      this.finishLocal();
    }
  }

  public update(state: LiveNarrationState): void {
    if (state.demoMode || this.disposed) return;
    if (!this.enabled || this.volume <= 0.01) return;

    const now = performance.now();
    if (!this.initializedEvents) {
      this.initializedEvents = true;
      this.lastAudioActivityAt = now;
      for (let i = 1; i < state.recentEvents.length; i++) {
        this.engine.consumeMatchEvent(
          state.recentEvents[i],
          {
            minute: state.minute,
            half: state.half,
            status: state.status,
            homeTeamName: state.homeTeamName,
            awayTeamName: state.awayTeamName,
            homeScore: state.homeScore,
            awayScore: state.awayScore,
          },
          now - 60000,
        );
      }
    }

    const baseCtx = {
      minute: state.minute,
      half: state.half,
      status: state.status,
      homeTeamName: state.homeTeamName,
      awayTeamName: state.awayTeamName,
      homeScore: state.homeScore,
      awayScore: state.awayScore,
    };

    // Process ALL fresh match events chronologically so none are silently skipped
    const freshEvents = state.recentEvents.slice(0, 6).reverse();
    for (const ev of freshEvents) {
      const line = this.engine.consumeMatchEvent(ev, baseCtx, now);
      if (line) {
        this.enqueue(line);
      }
    }

    if (this.prevStatus !== state.status) {
      if (state.status === 'kickoff' && this.prevStatus === 'entrance') {
        const line = this.engine.pickLine('kickoff', baseCtx, now);
        if (line) this.enqueue(line);
      }
      this.prevStatus = state.status;
    }

    if (now - this.lastEvalAt < 280) return;
    this.lastEvalAt = now;

    // Drain any queued line if player became idle
    if (!this.isBusy() && this.queue.length > 0) {
      this.scheduleDrain(0);
    }

    if (state.status !== 'playing') {
      this.prevPossession = state.possession;
      this.prevOwnerName = state.ballOwnerName ?? '';
      return;
    }

    const ownerName = state.ballOwnerName ?? '';
    const ownerTeam = state.ballOwnerTeam;
    const teamName = ownerTeam === 'home' ? state.homeTeamName : ownerTeam === 'away' ? state.awayTeamName : undefined;
    const oppTeamName = ownerTeam === 'home' ? state.awayTeamName : ownerTeam === 'away' ? state.homeTeamName : undefined;
    const playCtx: CommentaryContext = {
      ...baseCtx,
      playerName: ownerName || undefined,
      teamName,
      oppTeamName,
    };

    const goalZ = state.attackGoalZForOwner;
    const distToGoal = goalZ !== undefined ? Math.hypot(state.ballX, state.ballZ - goalZ) : 999;

    // Active play-by-play event detection (enqueued safely if narrator is already talking)
    if (state.shotEvent && state.ballSpeedKmh >= 48) {
      const line = this.engine.pickLine('shot', playCtx, now);
      if (line) this.enqueue(line);
    } else if (state.tackleEvent && ownerTeam) {
      const line = this.engine.pickLine('tackle', playCtx, now);
      if (line) this.enqueue(line);
    } else if (
      this.prevPossession !== 'loose' &&
      ownerTeam &&
      ownerTeam !== this.prevPossession &&
      Math.abs(state.ballZ) < 30
    ) {
      const line = this.engine.pickLine('counter', playCtx, now);
      if (line) this.enqueue(line);
    } else if (ownerTeam && distToGoal < 24 && Math.abs(state.ballX) < 22) {
      const line = this.engine.pickLine('danger', playCtx, now);
      if (line) this.enqueue(line);
    } else if (
      (state.passEvent || (ownerName && ownerName !== this.prevOwnerName && ownerTeam === this.prevPossession)) &&
      ownerTeam &&
      distToGoal < 44
    ) {
      const line = this.engine.pickLine('key_pass', playCtx, now);
      if (line) this.enqueue(line);
    } else if (!this.isBusy() && this.queue.length === 0 && now - this.lastAudioActivityAt > HEARTBEAT_QUIET_MS) {
      // Continuous broadcast heartbeat guarantees Mateo & Martín stay lively for all 90 minutes
      const fallbackCat: CommentaryCategory = ownerTeam && ownerName ? 'run' : 'flow';
      const line = this.engine.pickLine(fallbackCat, playCtx, now);
      if (line) this.enqueue(line);
    }

    this.prevPossession = state.possession;
    this.prevOwnerName = ownerName;
  }

  public dispose(): void {
    this.disposed = true;
    if (this.prewarmTimer !== null) {
      clearTimeout(this.prewarmTimer);
      this.prewarmTimer = null;
    }
    this.stop();
    this.neural.dispose();
    const s = this.synth;
    if (s && this.voicesBound) {
      s.removeEventListener?.('voiceschanged', this.pickSpanishVoice);
      this.voicesBound = false;
    }
  }
}
