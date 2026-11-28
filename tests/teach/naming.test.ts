import { describe, it, expect } from 'vitest';
import { family, displayName, openingNote } from '../../src/teach/naming';
import { loadNames } from '../../src/openings/names';
import { findJargon, BANNED_TERMS } from '../../src/coach/jargon';

const italian = { name: 'Italian Game', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'] };
const base = {
  familiesBefore: [] as string[],
  repertoireName: null as string | null,
  table: null as { name: string; moves: string[] } | null,
  gameMoves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'],
  backToRepertoire: null as { name: string | null } | null,
};

describe('family', () => {
  it('is the text before the first colon, trimmed', () => {
    expect(family('Italian Game: Giuoco Piano')).toBe('Italian Game');
    expect(family('Sicilian Defense')).toBe('Sicilian Defense');
    expect(family('A : B: C')).toBe('A');
  });
});

describe('displayName', () => {
  const banned = BANNED_TERMS[0];
  it('shows a clean name as is', () => {
    expect(displayName('Italian Game: Giuoco Piano')).toBe('Italian Game: Giuoco Piano');
  });
  it('falls back to the family when the full name fails findJargon', () => {
    expect(displayName(`Italian Game: ${banned} Variation`)).toBe('Italian Game');
  });
  it('is null when the family fails too', () => {
    expect(displayName(`${banned} Opening: Main Line`)).toBeNull();
  });
  it('passes findJargon for every name in the table', async () => {
    const table = await loadNames();
    for (const { name } of Object.values(table)) {
      const shown = displayName(name);
      if (shown !== null) expect(findJargon(shown)).toEqual([]);
    }
  });
});

describe('openingNote', () => {
  it('rule 1: back to the repertoire by a different move order', () => {
    expect(openingNote({ ...base, table: italian, backToRepertoire: { name: 'Italian Game' } }))
      .toBe('This gets back to your Italian Game by a different move order.');
  });
  it('rule 1 without a name of the user\'s own: "your openings"', () => {
    expect(openingNote({ ...base, table: italian, backToRepertoire: { name: null } }))
      .toBe('This gets back to your openings by a different move order.');
    expect(openingNote({ ...base, backToRepertoire: { name: null } }))
      .toBe('This gets back to your openings by a different move order.');
  });
  it('rule 2: a new family reached by a different move order', () => {
    expect(openingNote({ ...base, table: italian, gameMoves: ['Nf3', 'Nc6', 'e4', 'e5', 'Bc4'] }))
      .toBe('This reaches the Italian Game by a different move order.');
  });
  it('rule 3: a new family reached in the table order', () => {
    expect(openingNote({ ...base, table: italian })).toBe('This is the Italian Game.');
  });
  it('rule 3 also applies without a table entry when the repertoire names the move', () => {
    expect(openingNote({ ...base, repertoireName: 'Italian Game' })).toBe('This is the Italian Game.');
  });
  it('rule 4: a named variation inside the same family', () => {
    expect(openingNote({ ...base, familiesBefore: ['Italian Game'], repertoireName: 'Italian Game: Giuoco Piano', table: italian }))
      .toBe('This is the Italian Game: Giuoco Piano.');
  });
  it('stays quiet inside the same family', () => {
    expect(openingNote({ ...base, familiesBefore: ['Italian Game'], table: { name: 'Italian Game: Giuoco Piano', moves: [] } })).toBeNull();
  });
  it('stays quiet when the shown family matches any family the game was in', () => {
    // The repertoire calls the position the Giuoco Piano, the table calls it the Italian Game.
    const table = { name: 'Italian Game: Classical Variation, Giuoco Pianissimo', moves: [] };
    expect(openingNote({ ...base, familiesBefore: ['Giuoco Piano', 'Italian Game'], table })).toBeNull();
    expect(openingNote({ ...base, familiesBefore: ['Giuoco Piano'], table })).toBe('This reaches the Italian Game: Classical Variation, Giuoco Pianissimo by a different move order.');
  });
  it('is null when there is nothing to show', () => {
    expect(openingNote(base)).toBeNull();
  });
  it('is null when the shown name fails the jargon check', () => {
    expect(openingNote({ ...base, table: { name: `${BANNED_TERMS[0]} Opening`, moves: [] } })).toBeNull();
  });
});
