import type { Club, ClubKit, CrestPattern, FormationId, LeagueId, PlayerCard, Position } from '../game/types';
import { NATION_SEEDS } from './nations';

interface ClubSeed {
  id: string;
  name: string;
  shortName: string;
  abbr: string;
  league: LeagueId;
  stadium: string;
  city: string;
  budgetM: number;
  attack: number;
  midfield: number;
  defense: number;
  formation: FormationId;
  kit: ClubKit;
  crestColors: [string, string, string];
  crestShape: 'shield' | 'circle' | 'classic' | 'diamond' | 'flag';
  countryCode?: string;
  fifaRank?: number;
  stars: Array<{ name: string; num: number; pos: Position; ovr: number; age: number }>;
}

const SKIN_TONES = ['#f3d1b0', '#e8be96', '#d8a47a', '#b97e52', '#8f5934', '#633d24'];
const HAIR_COLORS = ['#1d1814', '#38291d', '#6e4f2f', '#a67b42', '#26211c', '#14110f'];

const FIRST_NAMES_ES = [
  'Mateo', 'Lucas', 'Diego', 'Sergio', 'Alejandro', 'Hugo', 'Daniel', 'Pablo',
  'Álvaro', 'Iker', 'Marcos', 'Carlos', 'Gavi', 'Nico', 'Javi', 'Rubén',
  'Iván', 'Adrián', 'Raúl', 'Unai', 'Martín', 'David', 'Miguel', 'Brais',
];

const LAST_NAMES_ES = [
  'García', 'Fernández', 'López', 'Martínez', 'Sánchez', 'Ruiz', 'Hernández', 'Navarro',
  'Domínguez', 'Vázquez', 'Ramos', 'Gil', 'Serrano', 'Molina', 'Ortega', 'Morales',
  'Castro', 'Delgado', 'Herrera', 'Medina', 'Romero', 'Torres', 'Vidal', 'Paredes',
];

const FIRST_NAMES_EN = [
  'Jack', 'Oliver', 'Harry', 'Ben', 'Liam', 'Mason', 'James', 'Callum',
  'Sam', 'Adam', 'Kieran', 'Marcus', 'Ethan', 'Noah', 'Tyler', 'Josh',
  'Ryan', 'Jake', 'Cole', 'Declan', 'Alex', 'Toby', 'Luke', 'Theo',
];

const LAST_NAMES_EN = [
  'Smith', 'Walker', 'Bennett', 'Hughes', 'Carter', 'Mitchell', 'Brooks', 'Turner',
  'Parker', 'Foster', 'Collins', 'Price', 'Watson', 'Bailey', 'Palmer', 'Ward',
  'Clarke', 'Reed', 'Cook', 'Morgan', 'Gray', 'Cooper', 'Hayes', 'Shaw',
];

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function makePlayer(
  clubId: string,
  league: LeagueId,
  slotIndex: number,
  position: Position,
  baseOvr: number,
  override?: { name: string; num: number; ovr: number; age: number },
): PlayerCard {
  const seed = hashString(`${clubId}-${slotIndex}-${position}`);
  const firsts = league === 'laliga' ? FIRST_NAMES_ES : FIRST_NAMES_EN;
  const lasts = league === 'laliga' ? LAST_NAMES_ES : LAST_NAMES_EN;
  const name = override?.name ?? `${firsts[seed % firsts.length]} ${lasts[(seed >> 4) % lasts.length]}`;
  const rating = Math.max(66, Math.min(94, override?.ovr ?? Math.round(baseOvr + ((seed % 7) - 3))));
  const age = override?.age ?? (19 + (seed % 13));
  const number = override?.num ?? (slotIndex === 0 ? 1 : 2 + slotIndex);
  const v = (offset: number) => Math.max(40, Math.min(97, Math.round(rating + offset + ((seed >> 3) % 7) - 3)));

  let pace = v(0), shooting = v(-4), passing = v(0), defending = v(-4), dribbling = v(0), physical = v(0);
  if (position === 'POR') { pace = v(-18); shooting = v(-35); passing = v(-8); defending = v(2); dribbling = v(-20); physical = v(1); }
  else if (position === 'DEF') { pace = v(-3); shooting = v(-18); passing = v(-4); defending = v(3); dribbling = v(-10); physical = v(3); }
  else if (position === 'MED') { pace = v(-1); shooting = v(-5); passing = v(4); defending = v(-4); dribbling = v(2); physical = v(-2); }
  else { pace = v(4); shooting = v(4); passing = v(-4); defending = v(-24); dribbling = v(3); physical = v(-1); }

  const ratingFactor = Math.pow(Math.max(0.5, (rating - 60) / 14), 2.8);
  const ageFactor = age <= 24 ? 1.25 : age <= 28 ? 1.05 : age <= 31 ? 0.72 : 0.42;
  const valueM = Math.max(2, Math.round(ratingFactor * 14 * ageFactor * 10) / 10);
  const salaryK = Math.max(18, Math.round((rating - 62) * 8.5));

  return {
    id: `${clubId}-p${slotIndex}`,
    name, number, position, rating, pace, shooting, passing, defending, dribbling, physical,
    age, valueM, salaryK, clubId, stamina: 94 + (seed % 7), goals: 0, assists: 0,
    skinTone: SKIN_TONES[seed % SKIN_TONES.length],
    hairColor: HAIR_COLORS[(seed >> 2) % HAIR_COLORS.length],
  };
}

const SQUAD_POSITIONS: Position[] = [
  'POR', 'DEF', 'DEF', 'DEF', 'DEF', 'MED', 'MED', 'MED', 'DEL', 'DEL', 'DEL',
  'POR', 'DEF', 'MED', 'DEL',
];

const KIT = (
  primary: string, secondary: string, accent: string, shorts: string, socks: string,
  pattern: CrestPattern, gkPrimary = '#10b981', gkSecondary = '#064e3b',
): ClubKit => ({ primary, secondary, accent, shorts, socks, pattern, gkPrimary, gkSecondary });

const CLUB_SEEDS: ClubSeed[] = [
  // PREMIER LEAGUE 2024/2025 (20 clubs)
  { id: 'arsenal', name: 'Arsenal', shortName: 'Arsenal', abbr: 'ARS', league: 'premier', stadium: 'Emirates Stadium', city: 'Londres', budgetM: 145, attack: 86, midfield: 86, defense: 87, formation: '4-3-3', kit: KIT('#d91920', '#ffffff', '#c7a44a', '#ffffff', '#d91920', 'solid', '#d4ef29', '#1f2937'), crestColors: ['#d91920', '#c7a44a', '#ffffff'], crestShape: 'shield', stars: [{ name: 'David Raya', num: 22, pos: 'POR', ovr: 85, age: 29 }, { name: 'William Saliba', num: 2, pos: 'DEF', ovr: 88, age: 24 }, { name: 'Gabriel Magalhães', num: 6, pos: 'DEF', ovr: 86, age: 27 }, { name: 'Declan Rice', num: 41, pos: 'MED', ovr: 88, age: 26 }, { name: 'Martin Ødegaard', num: 8, pos: 'MED', ovr: 89, age: 26 }, { name: 'Bukayo Saka', num: 7, pos: 'DEL', ovr: 89, age: 23 }, { name: 'Kai Havertz', num: 29, pos: 'DEL', ovr: 84, age: 25 }] },
  { id: 'aston-villa', name: 'Aston Villa', shortName: 'Aston Villa', abbr: 'AVL', league: 'premier', stadium: 'Villa Park', city: 'Birmingham', budgetM: 88, attack: 82, midfield: 82, defense: 80, formation: '4-2-3-1', kit: KIT('#670e36', '#95bfe5', '#f1d14b', '#ffffff', '#95bfe5', 'solid', '#111827', '#eab308'), crestColors: ['#670e36', '#95bfe5', '#f1d14b'], crestShape: 'shield', stars: [{ name: 'Emiliano Martínez', num: 23, pos: 'POR', ovr: 87, age: 32 }, { name: 'Pau Torres', num: 14, pos: 'DEF', ovr: 83, age: 28 }, { name: 'Youri Tielemans', num: 8, pos: 'MED', ovr: 82, age: 27 }, { name: 'Ollie Watkins', num: 11, pos: 'DEL', ovr: 85, age: 29 }] },
  { id: 'bournemouth', name: 'AFC Bournemouth', shortName: 'Bournemouth', abbr: 'BOU', league: 'premier', stadium: 'Vitality Stadium', city: 'Bournemouth', budgetM: 52, attack: 77, midfield: 76, defense: 76, formation: '4-2-3-1', kit: KIT('#c8102e', '#111111', '#d4af37', '#111111', '#111111', 'stripes', '#22c55e', '#14532d'), crestColors: ['#c8102e', '#111111', '#ffffff'], crestShape: 'shield', stars: [{ name: 'Antoine Semenyo', num: 24, pos: 'DEL', ovr: 79, age: 25 }, { name: 'Justin Kluivert', num: 19, pos: 'DEL', ovr: 78, age: 25 }, { name: 'Illia Zabarnyi', num: 27, pos: 'DEF', ovr: 79, age: 22 }] },
  { id: 'brentford', name: 'Brentford', shortName: 'Brentford', abbr: 'BRE', league: 'premier', stadium: 'Gtech Community', city: 'Londres', budgetM: 56, attack: 78, midfield: 76, defense: 76, formation: '4-3-3', kit: KIT('#e30613', '#ffffff', '#111111', '#111111', '#111111', 'stripes', '#06b6d4', '#164e63'), crestColors: ['#e30613', '#ffffff', '#f59e0b'], crestShape: 'circle', stars: [{ name: 'Bryan Mbeumo', num: 19, pos: 'DEL', ovr: 82, age: 25 }, { name: 'Yoane Wissa', num: 11, pos: 'DEL', ovr: 80, age: 28 }, { name: 'Mark Flekken', num: 1, pos: 'POR', ovr: 79, age: 31 }] },
  { id: 'brighton', name: 'Brighton & Hove Albion', shortName: 'Brighton', abbr: 'BHA', league: 'premier', stadium: 'Amex Stadium', city: 'Brighton', budgetM: 76, attack: 80, midfield: 80, defense: 78, formation: '4-2-3-1', kit: KIT('#0057b8', '#ffffff', '#f1c40f', '#0057b8', '#ffffff', 'stripes', '#84cc16', '#365314'), crestColors: ['#0057b8', '#ffffff', '#f1c40f'], crestShape: 'circle', stars: [{ name: 'Kaoru Mitoma', num: 22, pos: 'DEL', ovr: 83, age: 27 }, { name: 'João Pedro', num: 9, pos: 'DEL', ovr: 81, age: 23 }, { name: 'Lewis Dunk', num: 5, pos: 'DEF', ovr: 80, age: 33 }] },
  { id: 'chelsea', name: 'Chelsea', shortName: 'Chelsea', abbr: 'CHE', league: 'premier', stadium: 'Stamford Bridge', city: 'Londres', budgetM: 160, attack: 84, midfield: 83, defense: 81, formation: '4-2-3-1', kit: KIT('#034694', '#1d6ec9', '#dba111', '#034694', '#ffffff', 'solid', '#f97316', '#7c2d12'), crestColors: ['#034694', '#ffffff', '#dba111'], crestShape: 'circle', stars: [{ name: 'Cole Palmer', num: 20, pos: 'MED', ovr: 87, age: 22 }, { name: 'Enzo Fernández', num: 8, pos: 'MED', ovr: 83, age: 24 }, { name: 'Moisés Caicedo', num: 25, pos: 'MED', ovr: 84, age: 23 }, { name: 'Nicolas Jackson', num: 15, pos: 'DEL', ovr: 81, age: 23 }, { name: 'Reece James', num: 24, pos: 'DEF', ovr: 82, age: 25 }] },
  { id: 'crystal-palace', name: 'Crystal Palace', shortName: 'Crystal Palace', abbr: 'CRY', league: 'premier', stadium: 'Selhurst Park', city: 'Londres', budgetM: 60, attack: 78, midfield: 77, defense: 77, formation: '3-5-2', kit: KIT('#1b458f', '#c4122e', '#facc15', '#1b458f', '#c4122e', 'stripes', '#f59e0b', '#78350f'), crestColors: ['#1b458f', '#c4122e', '#facc15'], crestShape: 'classic', stars: [{ name: 'Eberechi Eze', num: 10, pos: 'MED', ovr: 82, age: 26 }, { name: 'Marc Guéhi', num: 6, pos: 'DEF', ovr: 81, age: 24 }, { name: 'Jean-Philippe Mateta', num: 14, pos: 'DEL', ovr: 79, age: 27 }] },
  { id: 'everton', name: 'Everton', shortName: 'Everton', abbr: 'EVE', league: 'premier', stadium: 'Goodison Park', city: 'Liverpool', budgetM: 48, attack: 75, midfield: 76, defense: 77, formation: '4-4-2', kit: KIT('#003399', '#ffffff', '#e5c158', '#ffffff', '#ffffff', 'solid', '#10b981', '#065f46'), crestColors: ['#003399', '#ffffff', '#cbd5e1'], crestShape: 'shield', stars: [{ name: 'Jordan Pickford', num: 1, pos: 'POR', ovr: 82, age: 30 }, { name: 'Jarrad Branthwaite', num: 32, pos: 'DEF', ovr: 80, age: 22 }, { name: 'Dominic Calvert-Lewin', num: 9, pos: 'DEL', ovr: 77, age: 27 }] },
  { id: 'fulham', name: 'Fulham', shortName: 'Fulham', abbr: 'FUL', league: 'premier', stadium: 'Craven Cottage', city: 'Londres', budgetM: 64, attack: 78, midfield: 78, defense: 77, formation: '4-2-3-1', kit: KIT('#f5f5f5', '#111111', '#cc0000', '#111111', '#f5f5f5', 'solid', '#eab308', '#422006'), crestColors: ['#f5f5f5', '#111111', '#cc0000'], crestShape: 'shield', stars: [{ name: 'Bernd Leno', num: 1, pos: 'POR', ovr: 81, age: 32 }, { name: 'Antonee Robinson', num: 33, pos: 'DEF', ovr: 81, age: 27 }, { name: 'Emile Smith Rowe', num: 32, pos: 'MED', ovr: 79, age: 24 }, { name: 'Raúl Jiménez', num: 7, pos: 'DEL', ovr: 78, age: 33 }] },
  { id: 'ipswich', name: 'Ipswich Town', shortName: 'Ipswich', abbr: 'IPS', league: 'premier', stadium: 'Portman Road', city: 'Ipswich', budgetM: 38, attack: 73, midfield: 72, defense: 72, formation: '4-2-3-1', kit: KIT('#0052a5', '#ffffff', '#e31b23', '#ffffff', '#0052a5', 'solid', '#ec4899', '#831843'), crestColors: ['#0052a5', '#e31b23', '#ffffff'], crestShape: 'shield', stars: [{ name: 'Liam Delap', num: 19, pos: 'DEL', ovr: 76, age: 22 }, { name: 'Omari Hutchinson', num: 20, pos: 'DEL', ovr: 75, age: 21 }] },
  { id: 'leicester', name: 'Leicester City', shortName: 'Leicester', abbr: 'LEI', league: 'premier', stadium: 'King Power Stadium', city: 'Leicester', budgetM: 44, attack: 75, midfield: 75, defense: 74, formation: '4-3-3', kit: KIT('#003090', '#fdbe11', '#ffffff', '#003090', '#003090', 'solid', '#14b8a6', '#115e59'), crestColors: ['#003090', '#fdbe11', '#ffffff'], crestShape: 'circle', stars: [{ name: 'Jamie Vardy', num: 9, pos: 'DEL', ovr: 78, age: 37 }, { name: 'James Justin', num: 2, pos: 'DEF', ovr: 77, age: 26 }, { name: 'Wilfred Ndidi', num: 6, pos: 'MED', ovr: 78, age: 28 }] },
  { id: 'liverpool', name: 'Liverpool', shortName: 'Liverpool', abbr: 'LIV', league: 'premier', stadium: 'Anfield', city: 'Liverpool', budgetM: 165, attack: 88, midfield: 86, defense: 86, formation: '4-3-3', kit: KIT('#c8102e', '#f6eb61', '#00b2a9', '#c8102e', '#c8102e', 'solid', '#111827', '#10b981'), crestColors: ['#c8102e', '#00b2a9', '#f6eb61'], crestShape: 'classic', stars: [{ name: 'Alisson Becker', num: 1, pos: 'POR', ovr: 89, age: 32 }, { name: 'Virgil van Dijk', num: 4, pos: 'DEF', ovr: 89, age: 33 }, { name: 'Trent Alexander-Arnold', num: 66, pos: 'DEF', ovr: 86, age: 26 }, { name: 'Alexis Mac Allister', num: 10, pos: 'MED', ovr: 86, age: 26 }, { name: 'Dominik Szoboszlai', num: 8, pos: 'MED', ovr: 84, age: 24 }, { name: 'Mohamed Salah', num: 11, pos: 'DEL', ovr: 90, age: 32 }, { name: 'Luis Díaz', num: 7, pos: 'DEL', ovr: 85, age: 28 }] },
  { id: 'man-city', name: 'Manchester City', shortName: 'Man. City', abbr: 'MCI', league: 'premier', stadium: 'Etihad Stadium', city: 'Mánchester', budgetM: 195, attack: 90, midfield: 89, defense: 85, formation: '4-3-3', kit: KIT('#6cabdd', '#1c2c5b', '#ffffff', '#ffffff', '#6cabdd', 'solid', '#f59e0b', '#1c2c5b'), crestColors: ['#6cabdd', '#1c2c5b', '#ffc659'], crestShape: 'circle', stars: [{ name: 'Ederson', num: 31, pos: 'POR', ovr: 87, age: 31 }, { name: 'Rúben Dias', num: 3, pos: 'DEF', ovr: 88, age: 27 }, { name: 'Rodri', num: 16, pos: 'MED', ovr: 91, age: 28 }, { name: 'Kevin De Bruyne', num: 17, pos: 'MED', ovr: 89, age: 33 }, { name: 'Phil Foden', num: 47, pos: 'DEL', ovr: 88, age: 24 }, { name: 'Erling Haaland', num: 9, pos: 'DEL', ovr: 91, age: 24 }, { name: 'Bernardo Silva', num: 20, pos: 'MED', ovr: 87, age: 30 }] },
  { id: 'man-united', name: 'Manchester United', shortName: 'Man. United', abbr: 'MUN', league: 'premier', stadium: 'Old Trafford', city: 'Mánchester', budgetM: 150, attack: 81, midfield: 82, defense: 80, formation: '4-2-3-1', kit: KIT('#da291c', '#fbe122', '#111111', '#ffffff', '#111111', 'solid', '#22c55e', '#111827'), crestColors: ['#da291c', '#fbe122', '#111111'], crestShape: 'classic', stars: [{ name: 'André Onana', num: 24, pos: 'POR', ovr: 82, age: 28 }, { name: 'Lisandro Martínez', num: 6, pos: 'DEF', ovr: 83, age: 27 }, { name: 'Bruno Fernandes', num: 8, pos: 'MED', ovr: 87, age: 30 }, { name: 'Kobbie Mainoo', num: 37, pos: 'MED', ovr: 80, age: 19 }, { name: 'Alejandro Garnacho', num: 17, pos: 'DEL', ovr: 81, age: 20 }] },
  { id: 'newcastle', name: 'Newcastle United', shortName: 'Newcastle', abbr: 'NEW', league: 'premier', stadium: "St. James' Park", city: 'Newcastle', budgetM: 112, attack: 83, midfield: 83, defense: 81, formation: '4-3-3', kit: KIT('#111111', '#ffffff', '#41b6e6', '#111111', '#111111', 'stripes', '#a855f7', '#3b0764'), crestColors: ['#111111', '#ffffff', '#41b6e6'], crestShape: 'shield', stars: [{ name: 'Nick Pope', num: 22, pos: 'POR', ovr: 82, age: 32 }, { name: 'Bruno Guimarães', num: 39, pos: 'MED', ovr: 86, age: 27 }, { name: 'Alexander Isak', num: 14, pos: 'DEL', ovr: 86, age: 25 }, { name: 'Anthony Gordon', num: 10, pos: 'DEL', ovr: 83, age: 23 }] },
  { id: 'nottingham-forest', name: 'Nottingham Forest', shortName: 'Nott. Forest', abbr: 'NFO', league: 'premier', stadium: 'City Ground', city: 'Nottingham', budgetM: 68, attack: 79, midfield: 79, defense: 79, formation: '4-2-3-1', kit: KIT('#dd0000', '#ffffff', '#facc15', '#ffffff', '#dd0000', 'solid', '#06b6d4', '#164e63'), crestColors: ['#dd0000', '#ffffff', '#fca5a5'], crestShape: 'classic', stars: [{ name: 'Morgan Gibbs-White', num: 10, pos: 'MED', ovr: 82, age: 25 }, { name: 'Chris Wood', num: 11, pos: 'DEL', ovr: 80, age: 33 }, { name: 'Murillo', num: 5, pos: 'DEF', ovr: 81, age: 22 }] },
  { id: 'southampton', name: 'Southampton', shortName: 'Southampton', abbr: 'SOU', league: 'premier', stadium: "St Mary's Stadium", city: 'Southampton', budgetM: 42, attack: 73, midfield: 74, defense: 73, formation: '3-5-2', kit: KIT('#d71920', '#ffffff', '#130c0e', '#130c0e', '#d71920', 'stripes', '#facc15', '#713f12'), crestColors: ['#d71920', '#ffffff', '#16a34a'], crestShape: 'shield', stars: [{ name: 'Aaron Ramsdale', num: 30, pos: 'POR', ovr: 80, age: 26 }, { name: 'Tyler Dibling', num: 33, pos: 'MED', ovr: 74, age: 18 }] },
  { id: 'tottenham', name: 'Tottenham Hotspur', shortName: 'Tottenham', abbr: 'TOT', league: 'premier', stadium: 'Tottenham Stadium', city: 'Londres', budgetM: 128, attack: 84, midfield: 83, defense: 81, formation: '4-3-3', kit: KIT('#f5f5f5', '#132257', '#d4af37', '#132257', '#f5f5f5', 'solid', '#facc15', '#132257'), crestColors: ['#132257', '#f5f5f5', '#94a3b8'], crestShape: 'classic', stars: [{ name: 'Guglielmo Vicario', num: 1, pos: 'POR', ovr: 83, age: 28 }, { name: 'Cristian Romero', num: 17, pos: 'DEF', ovr: 84, age: 26 }, { name: 'Micky van de Ven', num: 37, pos: 'DEF', ovr: 83, age: 23 }, { name: 'James Maddison', num: 10, pos: 'MED', ovr: 84, age: 28 }, { name: 'Son Heung-min', num: 7, pos: 'DEL', ovr: 86, age: 32 }] },
  { id: 'west-ham', name: 'West Ham United', shortName: 'West Ham', abbr: 'WHU', league: 'premier', stadium: 'London Stadium', city: 'Londres', budgetM: 82, attack: 79, midfield: 79, defense: 78, formation: '4-2-3-1', kit: KIT('#7a263a', '#1bb1e7', '#f3d459', '#ffffff', '#7a263a', 'band', '#22c55e', '#064e3b'), crestColors: ['#7a263a', '#f3d459', '#1bb1e7'], crestShape: 'shield', stars: [{ name: 'Jarrod Bowen', num: 20, pos: 'DEL', ovr: 83, age: 28 }, { name: 'Mohammed Kudus', num: 14, pos: 'MED', ovr: 82, age: 24 }, { name: 'Lucas Paquetá', num: 10, pos: 'MED', ovr: 82, age: 27 }] },
  { id: 'wolves', name: 'Wolverhampton', shortName: 'Wolves', abbr: 'WOL', league: 'premier', stadium: 'Molineux Stadium', city: 'Wolverhampton', budgetM: 58, attack: 78, midfield: 76, defense: 75, formation: '3-5-2', kit: KIT('#fdb913', '#231f20', '#ffffff', '#231f20', '#fdb913', 'solid', '#0ea5e9', '#0c4a6e'), crestColors: ['#fdb913', '#231f20', '#ffffff'], crestShape: 'diamond', stars: [{ name: 'Matheus Cunha', num: 10, pos: 'DEL', ovr: 82, age: 25 }, { name: 'Rayan Aït-Nouri', num: 3, pos: 'DEF', ovr: 79, age: 23 }, { name: 'João Gomes', num: 8, pos: 'MED', ovr: 79, age: 24 }] },

  // LALIGA 2026/2027 (20 clubs)
  { id: 'athletic', name: 'Athletic Club', shortName: 'Athletic', abbr: 'ATH', league: 'laliga', stadium: 'San Mamés', city: 'Bilbao', budgetM: 76, attack: 82, midfield: 81, defense: 82, formation: '4-2-3-1', kit: KIT('#ee2523', '#ffffff', '#111111', '#111111', '#111111', 'stripes', '#22c55e', '#111827'), crestColors: ['#ee2523', '#ffffff', '#111111'], crestShape: 'shield', stars: [{ name: 'Unai Simón', num: 1, pos: 'POR', ovr: 84, age: 27 }, { name: 'Oihan Sancet', num: 8, pos: 'MED', ovr: 82, age: 24 }, { name: 'Nico Williams', num: 10, pos: 'DEL', ovr: 86, age: 22 }, { name: 'Iñaki Williams', num: 9, pos: 'DEL', ovr: 82, age: 30 }] },
  { id: 'atletico', name: 'Atlético de Madrid', shortName: 'Atlético', abbr: 'ATM', league: 'laliga', stadium: 'Riyadh Air Metropolitano', city: 'Madrid', budgetM: 140, attack: 86, midfield: 84, defense: 84, formation: '4-4-2', kit: KIT('#cb3524', '#ffffff', '#272e61', '#272e61', '#cb3524', 'stripes', '#facc15', '#111827'), crestColors: ['#cb3524', '#ffffff', '#272e61'], crestShape: 'shield', stars: [{ name: 'Jan Oblak', num: 13, pos: 'POR', ovr: 88, age: 32 }, { name: 'José María Giménez', num: 2, pos: 'DEF', ovr: 83, age: 30 }, { name: 'Rodrigo De Paul', num: 5, pos: 'MED', ovr: 84, age: 30 }, { name: 'Antoine Griezmann', num: 7, pos: 'DEL', ovr: 86, age: 33 }, { name: 'Julián Álvarez', num: 19, pos: 'DEL', ovr: 86, age: 25 }] },
  { id: 'osasuna', name: 'CA Osasuna', shortName: 'Osasuna', abbr: 'OSA', league: 'laliga', stadium: 'El Sadar', city: 'Pamplona', budgetM: 42, attack: 77, midfield: 76, defense: 76, formation: '4-3-3', kit: KIT('#d91a21', '#0a346f', '#c9a44a', '#0a346f', '#0a346f', 'solid', '#84cc16', '#14532d'), crestColors: ['#d91a21', '#0a346f', '#c9a44a'], crestShape: 'shield', stars: [{ name: 'Ante Budimir', num: 17, pos: 'DEL', ovr: 80, age: 33 }, { name: 'Aimar Oroz', num: 10, pos: 'MED', ovr: 79, age: 23 }] },
  { id: 'elche', name: 'Elche CF', shortName: 'Elche', abbr: 'ELC', league: 'laliga', stadium: 'Martínez Valero', city: 'Elche', budgetM: 32, attack: 73, midfield: 73, defense: 73, formation: '4-4-2', kit: KIT('#f5f5f5', '#007a3d', '#c9a44a', '#f5f5f5', '#007a3d', 'band', '#f97316', '#7c2d12'), crestColors: ['#007a3d', '#d91a21', '#c9a44a'], crestShape: 'shield', stars: [{ name: 'Nico Fernández', num: 10, pos: 'MED', ovr: 76, age: 24 }, { name: 'Agustín Álvarez', num: 9, pos: 'DEL', ovr: 75, age: 23 }] },
  { id: 'alaves', name: 'Deportivo Alavés', shortName: 'Alavés', abbr: 'ALA', league: 'laliga', stadium: 'Mendizorroza', city: 'Vitoria', budgetM: 35, attack: 74, midfield: 74, defense: 75, formation: '4-2-3-1', kit: KIT('#0761af', '#ffffff', '#1d3557', '#0761af', '#ffffff', 'stripes', '#a855f7', '#3b0764'), crestColors: ['#0761af', '#ffffff', '#1d3557'], crestShape: 'flag', stars: [{ name: 'Antonio Sivera', num: 1, pos: 'POR', ovr: 77, age: 28 }, { name: 'Kike García', num: 17, pos: 'DEL', ovr: 76, age: 35 }] },
  { id: 'espanyol', name: 'RCD Espanyol', shortName: 'Espanyol', abbr: 'ESP', league: 'laliga', stadium: 'RCDE Stadium', city: 'Barcelona', budgetM: 39, attack: 74, midfield: 74, defense: 75, formation: '4-4-2', kit: KIT('#007fc8', '#ffffff', '#e31837', '#007fc8', '#ffffff', 'stripes', '#eab308', '#422006'), crestColors: ['#007fc8', '#e31837', '#f5c518'], crestShape: 'circle', stars: [{ name: 'Joan García', num: 1, pos: 'POR', ovr: 80, age: 23 }, { name: 'Javi Puado', num: 7, pos: 'DEL', ovr: 78, age: 26 }] },
  { id: 'barcelona', name: 'FC Barcelona', shortName: 'Barcelona', abbr: 'FCB', league: 'laliga', stadium: 'Spotify Camp Nou', city: 'Barcelona', budgetM: 175, attack: 90, midfield: 88, defense: 85, formation: '4-3-3', kit: KIT('#a50044', '#004d98', '#edbb00', '#004d98', '#004d98', 'halves', '#14b8a6', '#111827'), crestColors: ['#a50044', '#004d98', '#edbb00'], crestShape: 'shield', stars: [{ name: 'Marc-André ter Stegen', num: 1, pos: 'POR', ovr: 88, age: 32 }, { name: 'Pau Cubarsí', num: 2, pos: 'DEF', ovr: 82, age: 18 }, { name: 'Ronald Araújo', num: 4, pos: 'DEF', ovr: 85, age: 25 }, { name: 'Pedri', num: 8, pos: 'MED', ovr: 88, age: 22 }, { name: 'Gavi', num: 6, pos: 'MED', ovr: 84, age: 20 }, { name: 'Lamine Yamal', num: 19, pos: 'DEL', ovr: 88, age: 18 }, { name: 'Raphinha', num: 11, pos: 'DEL', ovr: 87, age: 28 }, { name: 'Robert Lewandowski', num: 9, pos: 'DEL', ovr: 88, age: 36 }] },
  { id: 'getafe', name: 'Getafe CF', shortName: 'Getafe', abbr: 'GET', league: 'laliga', stadium: 'Coliseum', city: 'Getafe', budgetM: 38, attack: 74, midfield: 75, defense: 77, formation: '4-4-2', kit: KIT('#005999', '#003e6b', '#facc15', '#005999', '#005999', 'solid', '#ef4444', '#7f1d1d'), crestColors: ['#005999', '#d91a21', '#16a34a'], crestShape: 'circle', stars: [{ name: 'David Soria', num: 13, pos: 'POR', ovr: 79, age: 31 }, { name: 'Borja Mayoral', num: 9, pos: 'DEL', ovr: 79, age: 27 }, { name: 'Luis Milla', num: 5, pos: 'MED', ovr: 78, age: 30 }] },
  { id: 'levante', name: 'Levante UD', shortName: 'Levante', abbr: 'LEV', league: 'laliga', stadium: 'Ciutat de València', city: 'Valencia', budgetM: 34, attack: 74, midfield: 74, defense: 73, formation: '4-4-2', kit: KIT('#004b87', '#b50938', '#f5c518', '#004b87', '#b50938', 'stripes', '#10b981', '#064e3b'), crestColors: ['#004b87', '#b50938', '#111111'], crestShape: 'shield', stars: [{ name: 'Carlos Álvarez', num: 24, pos: 'MED', ovr: 77, age: 21 }, { name: 'José Luis Morales', num: 11, pos: 'DEL', ovr: 76, age: 37 }] },
  { id: 'malaga', name: 'Málaga CF', shortName: 'Málaga', abbr: 'MAL', league: 'laliga', stadium: 'La Rosaleda', city: 'Málaga', budgetM: 36, attack: 74, midfield: 74, defense: 74, formation: '4-2-3-1', kit: KIT('#0090d4', '#ffffff', '#d4af37', '#0090d4', '#ffffff', 'stripes', '#f59e0b', '#78350f'), crestColors: ['#0090d4', '#ffffff', '#c9a44a'], crestShape: 'shield', stars: [{ name: 'Alfonso Herrero', num: 1, pos: 'POR', ovr: 77, age: 30 }, { name: 'Dioni Villalba', num: 17, pos: 'DEL', ovr: 75, age: 35 }] },
  { id: 'racing', name: 'Racing de Santander', shortName: 'Racing', abbr: 'RAC', league: 'laliga', stadium: 'El Sardinero', city: 'Santander', budgetM: 30, attack: 73, midfield: 73, defense: 72, formation: '4-2-3-1', kit: KIT('#00923f', '#ffffff', '#111111', '#111111', '#00923f', 'solid', '#06b6d4', '#164e63'), crestColors: ['#00923f', '#ffffff', '#c9a44a'], crestShape: 'circle', stars: [{ name: 'Andrés Martín', num: 11, pos: 'DEL', ovr: 76, age: 25 }, { name: 'Iñigo Vicente', num: 10, pos: 'MED', ovr: 77, age: 27 }] },
  { id: 'rayo', name: 'Rayo Vallecano', shortName: 'Rayo', abbr: 'RAY', league: 'laliga', stadium: 'Estadio de Vallecas', city: 'Madrid', budgetM: 40, attack: 76, midfield: 76, defense: 76, formation: '4-2-3-1', kit: KIT('#f5f5f5', '#e30613', '#111111', '#f5f5f5', '#f5f5f5', 'sash', '#111827', '#e30613'), crestColors: ['#e30613', '#f5f5f5', '#c9a44a'], crestShape: 'shield', stars: [{ name: 'Isi Palazón', num: 7, pos: 'DEL', ovr: 80, age: 30 }, { name: 'Álvaro García', num: 18, pos: 'DEL', ovr: 79, age: 32 }, { name: 'Florian Lejeune', num: 24, pos: 'DEF', ovr: 78, age: 33 }] },
  { id: 'celta', name: 'RC Celta de Vigo', shortName: 'Celta', abbr: 'CEL', league: 'laliga', stadium: 'Abanca-Balaídos', city: 'Vigo', budgetM: 48, attack: 78, midfield: 77, defense: 75, formation: '3-5-2', kit: KIT('#8ac3ee', '#ffffff', '#c8102e', '#ffffff', '#8ac3ee', 'solid', '#facc15', '#713f12'), crestColors: ['#8ac3ee', '#c8102e', '#ffffff'], crestShape: 'diamond', stars: [{ name: 'Iago Aspas', num: 10, pos: 'DEL', ovr: 82, age: 37 }, { name: 'Óscar Mingueza', num: 3, pos: 'DEF', ovr: 79, age: 25 }, { name: 'Fran Beltrán', num: 8, pos: 'MED', ovr: 78, age: 25 }] },
  { id: 'valladolid', name: 'Real Valladolid', shortName: 'Valladolid', abbr: 'VLL', league: 'laliga', stadium: 'José Zorrilla', city: 'Valladolid', budgetM: 31, attack: 73, midfield: 72, defense: 73, formation: '4-3-3', kit: KIT('#5d2b8a', '#ffffff', '#c9a44a', '#ffffff', '#5d2b8a', 'stripes', '#10b981', '#065f46'), crestColors: ['#5d2b8a', '#ffffff', '#c9a44a'], crestShape: 'circle', stars: [{ name: 'Raúl Moro', num: 11, pos: 'DEL', ovr: 76, age: 22 }, { name: 'Mamadou Sylla', num: 7, pos: 'DEL', ovr: 74, age: 30 }] },
  { id: 'betis', name: 'Real Betis', shortName: 'Real Betis', abbr: 'BET', league: 'laliga', stadium: 'Benito Villamarín', city: 'Sevilla', budgetM: 72, attack: 80, midfield: 81, defense: 79, formation: '4-2-3-1', kit: KIT('#00954c', '#ffffff', '#d4af37', '#ffffff', '#00954c', 'stripes', '#0ea5e9', '#0c4a6e'), crestColors: ['#00954c', '#ffffff', '#d4af37'], crestShape: 'shield', stars: [{ name: 'Isco', num: 22, pos: 'MED', ovr: 84, age: 32 }, { name: 'Giovani Lo Celso', num: 20, pos: 'MED', ovr: 83, age: 28 }, { name: 'Marc Bartra', num: 5, pos: 'DEF', ovr: 79, age: 34 }] },
  { id: 'real-madrid', name: 'Real Madrid', shortName: 'Real Madrid', abbr: 'RMA', league: 'laliga', stadium: 'Santiago Bernabéu', city: 'Madrid', budgetM: 210, attack: 91, midfield: 89, defense: 87, formation: '4-3-3', kit: KIT('#f5f6f4', '#d4af37', '#1e293b', '#f5f6f4', '#f5f6f4', 'solid', '#f97316', '#111827'), crestColors: ['#f5f6f4', '#d4af37', '#00529f'], crestShape: 'circle', stars: [{ name: 'Thibaut Courtois', num: 1, pos: 'POR', ovr: 90, age: 32 }, { name: 'Antonio Rüdiger', num: 22, pos: 'DEF', ovr: 87, age: 31 }, { name: 'Dani Carvajal', num: 2, pos: 'DEF', ovr: 85, age: 33 }, { name: 'Jude Bellingham', num: 5, pos: 'MED', ovr: 90, age: 21 }, { name: 'Federico Valverde', num: 8, pos: 'MED', ovr: 88, age: 26 }, { name: 'Vinícius Jr.', num: 7, pos: 'DEL', ovr: 91, age: 24 }, { name: 'Kylian Mbappé', num: 9, pos: 'DEL', ovr: 92, age: 26 }, { name: 'Rodrygo', num: 11, pos: 'DEL', ovr: 86, age: 24 }] },
  { id: 'real-sociedad', name: 'Real Sociedad', shortName: 'Real Sociedad', abbr: 'RSO', league: 'laliga', stadium: 'Reale Arena', city: 'San Sebastián', budgetM: 74, attack: 80, midfield: 82, defense: 80, formation: '4-3-3', kit: KIT('#0067b1', '#ffffff', '#c9a44a', '#ffffff', '#0067b1', 'stripes', '#a855f7', '#3b0764'), crestColors: ['#0067b1', '#ffffff', '#d4af37'], crestShape: 'flag', stars: [{ name: 'Álex Remiro', num: 1, pos: 'POR', ovr: 83, age: 29 }, { name: 'Martín Zubimendi', num: 4, pos: 'MED', ovr: 84, age: 26 }, { name: 'Takefusa Kubo', num: 14, pos: 'DEL', ovr: 83, age: 23 }, { name: 'Mikel Oyarzabal', num: 10, pos: 'DEL', ovr: 82, age: 27 }] },
  { id: 'sevilla', name: 'Sevilla FC', shortName: 'Sevilla', abbr: 'SEV', league: 'laliga', stadium: 'Ramón Sánchez-Pizjuán', city: 'Sevilla', budgetM: 58, attack: 78, midfield: 78, defense: 77, formation: '4-3-3', kit: KIT('#f5f5f5', '#d4002a', '#c9a44a', '#f5f5f5', '#111111', 'solid', '#10b981', '#064e3b'), crestColors: ['#d4002a', '#ffffff', '#c9a44a'], crestShape: 'shield', stars: [{ name: 'Dodi Lukebakio', num: 11, pos: 'DEL', ovr: 80, age: 27 }, { name: 'Loïc Badé', num: 22, pos: 'DEF', ovr: 80, age: 24 }, { name: 'Saúl Ñíguez', num: 17, pos: 'MED', ovr: 79, age: 30 }] },
  { id: 'valencia', name: 'Valencia CF', shortName: 'Valencia', abbr: 'VAL', league: 'laliga', stadium: 'Mestalla', city: 'Valencia', budgetM: 54, attack: 76, midfield: 77, defense: 76, formation: '4-4-2', kit: KIT('#f5f5f5', '#111111', '#ff6600', '#111111', '#f5f5f5', 'solid', '#facc15', '#111827'), crestColors: ['#facc15', '#d91a21', '#111111'], crestShape: 'shield', stars: [{ name: 'Pepelu', num: 18, pos: 'MED', ovr: 79, age: 26 }, { name: 'José Gayà', num: 14, pos: 'DEF', ovr: 81, age: 29 }, { name: 'Hugo Duro', num: 9, pos: 'DEL', ovr: 78, age: 25 }] },
  { id: 'villarreal', name: 'Villarreal CF', shortName: 'Villarreal', abbr: 'VIL', league: 'laliga', stadium: 'Estadio de la Cerámica', city: 'Villarreal', budgetM: 78, attack: 82, midfield: 81, defense: 79, formation: '4-4-2', kit: KIT('#ffe600', '#005187', '#d91a21', '#ffe600', '#ffe600', 'solid', '#111827', '#06b6d4'), crestColors: ['#ffe600', '#005187', '#d91a21'], crestShape: 'circle', stars: [{ name: 'Álex Baena', num: 16, pos: 'MED', ovr: 84, age: 23 }, { name: 'Gerard Moreno', num: 7, pos: 'DEL', ovr: 82, age: 32 }, { name: 'Ayoze Pérez', num: 22, pos: 'DEL', ovr: 81, age: 31 }] },
];

function buildClub(seed: ClubSeed): Club {
  const starsByPos: Record<Position, typeof seed.stars> = { POR: [], DEF: [], MED: [], DEL: [] };
  for (const s of seed.stars) starsByPos[s.pos].push(s);
  const players = SQUAD_POSITIONS.map((pos, i) => {
    const baseOvr = pos === 'DEL' ? seed.attack : pos === 'MED' ? seed.midfield : seed.defense;
    return makePlayer(seed.id, seed.league, i, pos, baseOvr, starsByPos[pos].shift());
  });
  const avgRating = Math.round(players.slice(0, 11).reduce((s, p) => s + p.rating, 0) / 11);
  return {
    id: seed.id, name: seed.name, shortName: seed.shortName, abbr: seed.abbr, league: seed.league,
    stadium: seed.stadium, city: seed.city, budgetM: seed.budgetM, attack: seed.attack,
    midfield: seed.midfield, defense: seed.defense, rating: avgRating, formation: seed.formation,
    kit: seed.kit, crestColors: seed.crestColors, crestShape: seed.crestShape,
    countryCode: seed.countryCode, fifaRank: seed.fifaRank, players,
  };
}

const NATION_CLUB_SEEDS: ClubSeed[] = NATION_SEEDS.map((n) => ({
  id: n.id,
  name: n.name,
  shortName: n.shortName,
  abbr: n.abbr,
  league: 'nations',
  stadium: n.stadium,
  city: n.city,
  budgetM: Math.max(40, Math.round(210 - n.rank * 2.4)),
  attack: n.attack,
  midfield: n.midfield,
  defense: n.defense,
  formation: n.formation,
  kit: n.kit,
  crestColors: n.crestColors,
  crestShape: 'flag',
  countryCode: n.countryCode,
  fifaRank: n.rank,
  stars: n.stars,
}));

export const PREMIER_CLUBS: Club[] = CLUB_SEEDS.filter((c) => c.league === 'premier').map(buildClub);
export const LALIGA_CLUBS: Club[] = CLUB_SEEDS.filter((c) => c.league === 'laliga').map(buildClub);
export const NATIONS_CLUBS: Club[] = NATION_CLUB_SEEDS.map(buildClub);
export const CLUBS: Club[] = [...PREMIER_CLUBS, ...LALIGA_CLUBS, ...NATIONS_CLUBS];
export const CLUB_MAP: Record<string, Club> = Object.fromEntries(CLUBS.map((c) => [c.id, c]));
export function getClubById(id: string): Club { return CLUB_MAP[id] ?? CLUBS[0]; }
