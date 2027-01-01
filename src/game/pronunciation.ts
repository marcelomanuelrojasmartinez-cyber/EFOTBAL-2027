/**
 * Spanish sports-broadcast phonetic normalizer for TTS output.
 * Applied ONLY to synthesized speech text — scoreboard/HUD labels stay untouched.
 */

const EXACT_PHONETICS: Array<[string, string]> = [
  // Multi-word players & clubs first (longest match priority)
  ['Marc-André ter Stegen', 'Marc André ter Shtégen'],
  ['Trent Alexander-Arnold', 'Trent Alexánder Árnold'],
  ['Dominic Calvert-Lewin', 'Dóminic Cálvert Lúin'],
  ['Jean-Philippe Mateta', 'Yan Filíp Mateta'],
  ['Emile Smith Rowe', 'Emíl Smit Rou'],
  ['Virgil van Dijk', 'Vírjil van Dáik'],
  ['Kevin De Bruyne', 'Kévin De Broine'],
  ['Alexis Mac Allister', 'Alexis Mac Álister'],
  ['Gabriel Magalhães', 'Gabriel Magalláes'],
  ['Antonio Rüdiger', 'Antonio Rúdiger'],
  ['Thibaut Courtois', 'Tibó Curtuá'],
  ['Kylian Mbappé', 'Kilian Embapé'],
  ['Jude Bellingham', 'Yud Bélinjam'],
  ['Robert Lewandowski', 'Róbert Levandovski'],
  ['Erling Haaland', 'Érling Jóland'],
  ['Vinícius Jr.', 'Vinicius Júnior'],
  ['Vinícius Jr', 'Vinicius Júnior'],
  ['Vinicius Jr.', 'Vinicius Júnior'],
  ['Martin Ødegaard', 'Mártin Ódegard'],
  ['Dominik Szoboszlai', 'Dóminik Soboslai'],
  ['Declan Rice', 'Déclan Ráis'],
  ['Bukayo Saka', 'Bucayo Saca'],
  ['Kai Havertz', 'Kai Jáverts'],
  ['Cole Palmer', 'Col Pálmer'],
  ['Reece James', 'Ris Yéims'],
  ['Jordan Pickford', 'Yórdan Pícford'],
  ['Jarrad Branthwaite', 'Yárrad Brántweit'],
  ['Ollie Watkins', 'Oli Uótkins'],
  ['Youri Tielemans', 'Yuri Tílemans'],
  ['Antoine Semenyo', 'Antuán Semeño'],
  ['Justin Kluivert', 'Yústin Klóivert'],
  ['Bryan Mbeumo', 'Bráian Embúmo'],
  ['Yoane Wissa', 'Yoán Uísa'],
  ['Mark Flekken', 'Marc Fléken'],
  ['Kaoru Mitoma', 'Caóru Mitoma'],
  ['Lewis Dunk', 'Lúis Dank'],
  ['Eberechi Eze', 'Eberechi Éze'],
  ['Marc Guéhi', 'Marc Guejí'],
  ['Bernardo Silva', 'Bernardo Silva'],
  ['Phil Foden', 'Fil Fóden'],
  ['Kobbie Mainoo', 'Cóbi Méinu'],
  ['Alejandro Garnacho', 'Alejandro Garnacho'],
  ['Nick Pope', 'Nic Póup'],
  ['Takefusa Kubo', 'Takefúsa Kubo'],
  ['Dodi Lukebakio', 'Dodi Lukebakio'],
  ['Loïc Badé', 'Loíc Badé'],
  ['Florian Lejeune', 'Florián Leyón'],
  ['ter Stegen', 'ter Shtégen'],
  ['van Dijk', 'van Dáik'],
  ['De Bruyne', 'De Broine'],
  ['Mac Allister', 'Mac Álister'],
  ['Alexander-Arnold', 'Alexánder Árnold'],
  ['Calvert-Lewin', 'Cálvert Lúin'],
  ['Smith Rowe', 'Smit Rou'],
  ['Crystal Palace', 'Crístal Pálas'],
  ['Aston Villa', 'Áston Vila'],
  ['Man. United', 'Mánchester Yunáited'],
  ['Man. City', 'Mánchester Síti'],
  ['Manchester United', 'Mánchester Yunáited'],
  ['Manchester City', 'Mánchester Síti'],
  ['Real Madrid', 'Real Madrid'],
  ['Real Betis', 'Real Betis'],
  ['Real Sociedad', 'Real Sociedad'],
  ['Racing de Santander', 'Racing de Santander'],
  ['Celta de Vigo', 'Celta de Vigo'],
  ['Brighton & Hove Albion', 'Bráiton'],
  ['Paris Saint-Germain', 'París San Yermán'],
  ['Bayern Munich', 'Báyern Múnich'],
  ['Bayern München', 'Báyern Múnich'],
  ['Borussia Dortmund', 'Borusia Dórtmund'],
  ['Inter Milan', 'Ínter de Milán'],
  ['AC Milan', 'Milán'],
  ['Estados Unidos', 'Estados Unidos'],
  ['Países Bajos', 'Países Bajos'],

  // Single-word star players
  ['Mbappé', 'Embapé'],
  ['Mbappe', 'Embapé'],
  ['Bellingham', 'Bélinjam'],
  ['Courtois', 'Curtuá'],
  ['Rüdiger', 'Rúdiger'],
  ['Lewandowski', 'Levandovski'],
  ['Haaland', 'Jóland'],
  ['Ødegaard', 'Ódegard'],
  ['Odegaard', 'Ódegard'],
  ['Szoboszlai', 'Soboslai'],
  ['Griezmann', 'Grisman'],
  ['Dembélé', 'Dembelé'],
  ['Tchouaméni', 'Chuamení'],
  ['Camavinga', 'Camavinga'],
  ['Kluivert', 'Klóivert'],
  ['Guéhi', 'Guejí'],
  ['Mbeumo', 'Embúmo'],
  ['Watkins', 'Uótkins'],
  ['Pickford', 'Pícford'],
  ['Havertz', 'Jáverts'],
  ['Foden', 'Fóden'],
  ['Mainoo', 'Méinu'],
  ['Salah', 'Salá'],
  ['Alisson', 'Álison'],
  ['Raphinha', 'Rafiña'],
  ['Yamal', 'Yamal'],
  ['Modrić', 'Módrich'],
  ['Gündoğan', 'Gundogán'],
  ['Kimmich', 'Kímich'],
  ['Musiala', 'Musiala'],
  ['Neuer', 'Nóier'],
  ['Sané', 'Sané'],
  ['Kane', 'Kein'],
  ['Vardy', 'Várdi'],
  ['Rashford', 'Ráshford'],
  ['Barella', 'Barela'],
  ['Chiesa', 'Kiesa'],
  ['Donnarumma', 'Donaruma'],
  ['Osimhen', 'Osimen'],
  ['Hakimi', 'Jakimi'],
  ['Ziyech', 'Síyech'],
  ['Pulisic', 'Púlisic'],
  ['Saka', 'Saca'],

  // Clubs & international teams
  ['Liverpool', 'Líverpul'],
  ['Manchester', 'Mánchester'],
  ['Newcastle', 'Niucásel'],
  ['Bournemouth', 'Bórnmaut'],
  ['Leicester', 'Léster'],
  ['Brentford', 'Bréntford'],
  ['Brighton', 'Bráiton'],
  ['Chelsea', 'Chélsi'],
  ['Arsenal', 'Ársenal'],
  ['Tottenham', 'Tótenam'],
  ['Everton', 'Éverton'],
  ['Fulham', 'Fúlam'],
  ['Ipswich', 'Ípswich'],
  ['Nottingham', 'Nótingam'],
  ['Wolverhampton', 'Uólverjampton'],
  ['Wolves', 'Uólvs'],
  ['Southampton', 'Sáuzampton'],
  ['West Ham', 'Uést Jam'],
  ['Bayern', 'Báyern'],
  ['Dortmund', 'Dórtmund'],
  ['Juventus', 'Yuventus'],
  ['Napoli', 'Nápoli'],
  ['PSG', 'Pesejé'],
  ['Málaga', 'Málaga'],
  ['Barça', 'Barsa'],
  ['England', 'Inglaterra'],
  ['France', 'Francia'],
  ['Germany', 'Alemania'],
  ['Brazil', 'Brasil'],
  ['Netherlands', 'Países Bajos'],
  ['Belgium', 'Bélgica'],
];

const COMPILED_RULES: Array<{ re: RegExp; replacement: string }> = EXACT_PHONETICS.map(
  ([from, to]) => ({
    re: new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegex(from)}(?![\\p{L}\\p{N}])`, 'giu'),
    replacement: to,
  }),
);

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Normalizes football names, clubs, and shorthand suffixes into natural Spanish
 * phonetic text while preserving punctuation and Gemini vocal tags (<breath>, <gasp>, |...|).
 */
export function normalizeSpeechText(input: string): string {
  if (!input) return '';
  let out = input;

  // Replace known names/clubs first
  for (const rule of COMPILED_RULES) {
    out = out.replace(rule.re, rule.replacement);
  }

  // Expand shorthand club/name suffixes that sound robotic when read literally
  out = out
    .replace(/\bMan\.\s*/gi, 'Mánchester ')
    .replace(/\bAtl\.\s*/gi, 'Atlético ')
    .replace(/\bJr\./gi, 'Júnior')
    .replace(/\b(?:FC|CF|UD|CD|AFC|RC|SC|AC|RB)\b/g, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([,.;!?¡¿])/g, '$1')
    .trim();

  return out;
}
