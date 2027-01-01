import assert from 'node:assert/strict';
import test from 'node:test';
import { CommentaryEngine } from './commentator';
import { normalizeSpeechText } from './pronunciation';
import type { MatchEventItem } from './types';

function makeBaseCtx(overrides: Partial<{
  minute: number;
  half: 1 | 2;
  status: 'kickoff' | 'playing' | 'halftime' | 'fulltime';
  homeTeamName: string;
  awayTeamName: string;
  homeScore: number;
  awayScore: number;
}> = {}) {
  return {
    minute: 42,
    half: 1 as 1 | 2,
    status: 'playing' as const,
    homeTeamName: 'Real Madrid',
    awayTeamName: 'Barcelona',
    homeScore: 1,
    awayScore: 0,
    ...overrides,
  };
}

function makeEvent(overrides: Partial<MatchEventItem> & Pick<MatchEventItem, 'id' | 'type'>): MatchEventItem {
  return {
    minute: 42,
    text: 'Evento',
    ...overrides,
  };
}

test('normalizes tricky player, club, and suffix pronunciations without stripping tags', () => {
  assert.match(normalizeSpeechText('¡GOOL de Kylian Mbappé! <breath>'), /Kilian Embapé/);
  assert.match(normalizeSpeechText('¡GOOL de Kylian Mbappé! <breath>'), /<breath>/);
  assert.match(normalizeSpeechText('Paradón de Thibaut Courtois para Real Madrid CF'), /Tibó Curtuá/);
  assert.doesNotMatch(normalizeSpeechText('Paradón de Thibaut Courtois para Real Madrid CF'), /\bCF\b/);
  assert.match(normalizeSpeechText('Man. City visita a Liverpool FC'), /Mánchester Síti/);
  assert.match(normalizeSpeechText('Man. City visita a Liverpool FC'), /Líverpul/);
  assert.match(normalizeSpeechText('Ataja Marc-André ter Stegen frente a Erling Haaland'), /ter Shtégen/);
  assert.match(normalizeSpeechText('Ataja Marc-André ter Stegen frente a Erling Haaland'), /Érling Jóland/);
  assert.match(normalizeSpeechText('Pase de Martin Ødegaard para Kevin De Bruyne'), /Ódegard/);
  assert.match(normalizeSpeechText('Pase de Martin Ødegaard para Kevin De Bruyne'), /De Broine/);
});

test('narrates goals in dual-speaker celebration mode with phonetic turns and clean display text', () => {
  const engine = new CommentaryEngine(() => 0);
  const openGoal = engine.consumeMatchEvent(
    makeEvent({ id: 'ev-1', type: 'goal', team: 'home', playerName: 'Kylian Mbappé', goalKind: 'open' }),
    makeBaseCtx({ homeScore: 1, awayScore: 0 }),
    1000,
  );
  assert.ok(openGoal);
  assert.equal(openGoal.category, 'goal');
  assert.equal(openGoal.mode, 'duo');
  assert.equal(openGoal.intensity, 'celebration');
  assert.equal(openGoal.turns.length, 2);
  assert.equal(openGoal.turns[0].speaker, 'mateo');
  assert.equal(openGoal.turns[1].speaker, 'martin');
  assert.match(openGoal.turns[0].text, /Embapé/);
  assert.match(openGoal.text, /Mbappé/);
  assert.doesNotMatch(openGoal.text, /<breath>|<gasp>/);
  assert.equal(openGoal.interrupt, true);

  const penGoal = engine.consumeMatchEvent(
    makeEvent({ id: 'ev-2', type: 'goal', team: 'away', playerName: 'Lewandowski', goalKind: 'penalty' }),
    makeBaseCtx({ homeScore: 1, awayScore: 1 }),
    4000,
  );
  assert.ok(penGoal);
  assert.equal(penGoal.category, 'goal_penalty');
  assert.equal(penGoal.mode, 'duo');
  assert.match(penGoal.text, /Lewandowski/);
  assert.match(penGoal.turns[0].text, /Levandovski/);

  const fkGoal = engine.consumeMatchEvent(
    makeEvent({ id: 'ev-3', type: 'goal', team: 'home', playerName: 'Bellingham', goalKind: 'free_kick' }),
    makeBaseCtx({ homeScore: 2, awayScore: 1 }),
    7000,
  );
  assert.ok(fkGoal);
  assert.equal(fkGoal.category, 'goal_free_kick');
  assert.match(fkGoal.turns[0].text, /Bélinjam/);
});

test('solo mode collapses dual commentary into fast single-speaker Mateo turns', () => {
  const engine = new CommentaryEngine(() => 0);
  engine.setDuoEnabled(false);
  const goal = engine.consumeMatchEvent(
    makeEvent({ id: 'solo-1', type: 'goal', team: 'home', playerName: 'Vinícius Jr.' }),
    makeBaseCtx(),
    1000,
  );
  assert.ok(goal);
  assert.equal(goal.mode, 'fast');
  assert.equal(goal.turns.length, 1);
  assert.equal(goal.turns[0].speaker, 'mateo');
});

test('adds late-match drama style direction in close final minutes', () => {
  const engine = new CommentaryEngine(() => 0);
  const shot = engine.pickLine(
    'shot',
    { ...makeBaseCtx({ minute: 89, half: 2, homeScore: 2, awayScore: 2 }), playerName: 'Mbappé', oppTeamName: 'Barcelona' },
    2000,
    { force: true },
  );
  assert.ok(shot);
  assert.match(shot.turns[0].style, /Minutos finales/);
});

test('deduplicates repeated event IDs and skips formation-change kickoff messages', () => {
  const engine = new CommentaryEngine(() => 0.1);
  const ev = makeEvent({ id: 'ev-10', type: 'goal', team: 'home', playerName: 'Vinícius Jr.' });
  const first = engine.consumeMatchEvent(ev, makeBaseCtx(), 1000);
  const duplicate = engine.consumeMatchEvent(ev, makeBaseCtx(), 99999);
  assert.ok(first);
  assert.equal(duplicate, null);

  const formationChange = engine.consumeMatchEvent(
    makeEvent({ id: 'ev-11', type: 'kickoff', team: 'home', text: 'Real Madrid cambia a 4-4-2.' }),
    makeBaseCtx(),
    105000,
  );
  assert.equal(formationChange, null);
});

test('narrates saves, cards, fouls, set pieces, substitutions, halftime, and fulltime accurately', () => {
  const engine = new CommentaryEngine(() => 0);

  const save = engine.consumeMatchEvent(
    makeEvent({ id: 's1', type: 'save', team: 'home', playerName: 'Courtois' }),
    makeBaseCtx(),
    1000,
  );
  assert.ok(save && save.category === 'save' && save.mode === 'duo' && save.text.includes('Courtois'));
  assert.match(save.turns[0].text, /Curtuá/);

  const yellow = engine.consumeMatchEvent(
    makeEvent({ id: 's2', type: 'yellow_card', team: 'away', playerName: 'Gavi' }),
    makeBaseCtx(),
    5000,
  );
  assert.ok(yellow && yellow.category === 'yellow_card' && /amarilla/i.test(yellow.text) && yellow.text.includes('Gavi'));

  const red = engine.consumeMatchEvent(
    makeEvent({ id: 's3', type: 'red_card', team: 'away', playerName: 'Araujo' }),
    makeBaseCtx(),
    9000,
  );
  assert.ok(red && red.category === 'red_card' && red.mode === 'duo' && /roja/i.test(red.text) && red.text.includes('Araujo'));

  const sub = engine.consumeMatchEvent(
    makeEvent({ id: 's4', type: 'substitution', team: 'home', text: 'Sale Modrić, entra Camavinga.' }),
    makeBaseCtx(),
    13000,
  );
  assert.ok(sub && sub.category === 'substitution' && sub.text.includes('Camavinga'));

  const categories: Array<[MatchEventItem['type'], string]> = [
    ['foul', 'foul'],
    ['corner', 'corner'],
    ['free_kick', 'free_kick'],
    ['throw_in', 'throw_in'],
    ['goal_kick', 'goal_kick'],
    ['offside', 'offside'],
    ['penalty', 'penalty'],
    ['post', 'post'],
    ['added_time', 'added_time'],
  ];
  let t = 20000;
  for (const [type, expected] of categories) {
    const line = engine.consumeMatchEvent(
      makeEvent({ id: `c-${type}`, type, team: 'home', playerName: 'Rodrygo', text: '+3 minutos' }),
      makeBaseCtx(),
      t,
    );
    assert.ok(line, `Expected commentary line for ${type}`);
    assert.equal(line.category, expected);
    t += 7000;
  }

  const ht = engine.consumeMatchEvent(
    makeEvent({ id: 'ht', type: 'halftime' }),
    makeBaseCtx({ status: 'halftime', homeScore: 2, awayScore: 1 }),
    t + 5000,
  );
  assert.ok(ht && ht.mode === 'duo' && /primera parte|descanso/i.test(ht.text) && ht.text.includes('Real Madrid 2, Barcelona 1'));

  const ftHome = engine.consumeMatchEvent(
    makeEvent({ id: 'ft1', type: 'fulltime' }),
    makeBaseCtx({ status: 'fulltime', homeScore: 3, awayScore: 1 }),
    t + 10000,
  );
  assert.ok(ftHome && /Real Madrid/.test(ftHome.text) && /3/.test(ftHome.text));

  const ftDraw = engine.consumeMatchEvent(
    makeEvent({ id: 'ft2', type: 'fulltime' }),
    makeBaseCtx({ status: 'fulltime', homeScore: 2, awayScore: 2 }),
    t + 15000,
  );
  assert.ok(ftDraw && /empate/i.test(ftDraw.text));
});

test('rotates scripts without back-to-back repeats and exposes cacheable prewarm lines', () => {
  const engine = new CommentaryEngine(() => 0);
  const ctx = makeBaseCtx({ homeScore: 1, awayScore: 0 });
  const ids = new Set<string>();
  for (let i = 0; i < 4; i++) {
    const line = engine.pickLine('goal', { ...ctx, playerName: 'Mbappé', teamName: 'Real Madrid' }, i * 2000, {
      force: true,
    });
    assert.ok(line);
    ids.add(line.templateId);
  }
  assert.equal(ids.size, 4);

  const prewarm = engine.getPrewarmLines();
  assert.ok(prewarm.length >= 2);
  for (const item of prewarm) {
    assert.ok(item.cacheKey);
  }
});

test('alternates Mateo and Martín opening voices in duo mode across flow, run, and key_pass', () => {
  const engine = new CommentaryEngine(() => 0.15);
  engine.setDuoEnabled(true);
  const ctx = makeBaseCtx({ minute: 25, homeScore: 0, awayScore: 0 });
  const speakers = new Set<string>();
  const cats: Array<'flow' | 'run' | 'key_pass'> = ['flow', 'run', 'key_pass'];
  let prevSpeaker: string | null = null;
  let alternations = 0;

  for (let i = 0; i < 12; i++) {
    const cat = cats[i % cats.length];
    const line = engine.pickLine(
      cat,
      { ...ctx, minute: 20 + i * 2, playerName: 'Bellingham', teamName: 'Real Madrid', oppTeamName: 'Barcelona' },
      i * 12000,
      { force: true },
    );
    assert.ok(line, `Expected line for ${cat} at step ${i}`);
    const opening = line.turns[0].speaker;
    speakers.add(opening);
    if (prevSpeaker !== null && opening !== prevSpeaker) {
      alternations++;
    }
    prevSpeaker = opening;
  }

  assert.equal(speakers.has('mateo'), true);
  assert.equal(speakers.has('martin'), true);
  assert.ok(alternations >= 6, `Expected frequent Mateo/Martín alternation, got ${alternations}`);
});

test('stays continuously active across all 90 minutes without lockouts or back-to-back repeats', () => {
  let seed = 0.23;
  const rng = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };
  const engine = new CommentaryEngine(rng);
  engine.setDuoEnabled(true);

  const speakersSeen = new Set<string>();
  let prevTemplateId = '';
  let generated = 0;

  for (let minute = 1; minute <= 90; minute++) {
    const nowMs = minute * 7000;
    const half: 1 | 2 = minute <= 45 ? 1 : 2;
    const cat = minute % 3 === 0 ? 'run' : 'flow';
    const line = engine.pickLine(
      cat,
      {
        ...makeBaseCtx({ minute, half, homeScore: minute > 35 ? 1 : 0, awayScore: minute > 70 ? 1 : 0 }),
        playerName: minute % 2 === 0 ? 'Mbappé' : 'Vinícius Jr.',
        teamName: 'Real Madrid',
        oppTeamName: 'Barcelona',
      },
      nowMs,
    );
    assert.ok(line, `Expected non-null narration at minute ${minute} (${cat})`);
    assert.notEqual(line.templateId, prevTemplateId, `Repeated back-to-back template ${line.templateId} at minute ${minute}`);
    prevTemplateId = line.templateId;
    for (const turn of line.turns) speakersSeen.add(turn.speaker);
    generated++;
  }

  assert.equal(generated, 90);
  assert.equal(speakersSeen.has('mateo'), true);
  assert.equal(speakersSeen.has('martin'), true);
});

