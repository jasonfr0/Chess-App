import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import { TeachPanel } from '../../src/ui/TeachPanel';
import type { CoachMessage } from '../../src/coach/coach';
import type { TeachOption } from '../../src/teach/options';
import type { TeachMode } from '../../src/types';
import type { Verdict } from '../../src/coach/classify';

afterEach(cleanup);

const OPTIONS: TeachOption[] = [
  {
    uci: 'e1g1', san: 'O-O', reason: 'It gets your king safe before anything opens up.',
    watch: [
      { uci: 'e1g1', san: 'O-O', fen: '8/8/8/8/8/8/8/K6k b - - 0 1', by: 'user' },
      { uci: 'g8f6', san: 'Nf6', fen: '8/8/8/8/8/8/8/K6k w - - 0 1', by: 'opponent' },
    ],
  },
  { uci: 'c2c3', san: 'c3', reason: 'It prepares to push d4 and take the centre.', watch: null },
];

const teach = (mode: TeachMode, options: TeachOption[] = OPTIONS, over: Partial<CoachMessage> = {}): CoachMessage => ({
  id: 'teach-1', kind: 'teach', source: 'template', arrows: [],
  explanation: { whatHappened: 'Their bishop now aims at f2.' },
  theirMove: 'Their bishop now aims at f2, next to your king.',
  questions: ['What does their last move attack?'],
  nudge: 'Look at your king.',
  teach: {
    topic: 'opening', mode, position: 'Their bishop now aims at f2.', options,
    optionsOpen: mode === 'show', inBook: true,
  },
  ...over,
});

const verdict: Verdict = {
  flagged: false, severity: 'ok', cpLoss: 0, area: 'opening', theme: 'other', recommendation: 'play_on',
  bestUci: 'g1f3', bestSan: 'Nf3', refutationSan: [],
};
const goodMove: CoachMessage = {
  id: 'post-1', kind: 'post_move', source: 'template', arrows: [], verdict, summary: '✓ Good move.',
  topKind: 'top', explained: true, explanation: { whatHappened: 'Nf3 was one of the options shown.' },
};

function renderPanel(message: CoachMessage, lastMove: CoachMessage | null = null) {
  const onShowOptions = vi.fn();
  const onWatch = vi.fn();
  render(<TeachPanel message={message} lastMove={lastMove} offline={false} onShowOptions={onShowOptions} onWatch={onWatch} />);
  return { onShowOptions, onWatch };
}

describe('TeachPanel', () => {
  it("a good move's tick line pops once per move", () => {
    const props = { message: null, offline: false, onShowOptions: vi.fn(), onWatch: vi.fn() };
    const { rerender } = render(<TeachPanel lastMove={goodMove} {...props} />);
    const first = screen.getByText('✓ Good move.');
    expect(first).toHaveClass('summary', 'tick');
    rerender(<TeachPanel lastMove={{ ...goodMove }} {...props} />);
    expect(screen.getByText('✓ Good move.')).toBe(first);
    rerender(<TeachPanel lastMove={{ ...goodMove, id: 'post-2' }} {...props} />);
    expect(screen.getByText('✓ Good move.')).not.toBe(first);
  });

  const THINKING = 'The coach is looking at the position…';
  it('shows a muted thinking line while the turn is being prepared', () => {
    const props = { lastMove: null, offline: false, onShowOptions: vi.fn(), onWatch: vi.fn() };
    const { rerender } = render(<TeachPanel message={null} pending {...props} />);
    const line = screen.getByText(THINKING);
    expect(line).toHaveClass('muted');
    expect(line.closest('.now')).not.toBeNull();
    rerender(<TeachPanel message={teach('guide')} pending={false} {...props} />);
    expect(screen.queryByText(THINKING)).not.toBeInTheDocument();
    rerender(<TeachPanel message={null} {...props} />);
    expect(screen.queryByText(THINKING)).not.toBeInTheDocument();
  });

  it('lists options with reasons and Watch buttons', () => {
    const { onWatch } = renderPanel(teach('show'));
    expect(screen.getByText('Computer played')).toBeInTheDocument();
    expect(screen.getByText('Their bishop now aims at f2, next to your king.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'The position' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Good options' })).toBeInTheDocument();
    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent('O-O – It gets your king safe before anything opens up.');
    expect(items[1]).toHaveTextContent('c3 – It prepares to push d4 and take the centre.');
    expect(screen.getAllByRole('button', { name: /^Watch option/ })).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Watch option 2' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Watch option 1' }));
    expect(onWatch).toHaveBeenCalledWith(0);
    expect(screen.queryByRole('button', { name: 'Show me options' })).not.toBeInTheDocument();
    expect(screen.queryByText('Need a nudge?')).not.toBeInTheDocument();
  });

  it("an option's opening note follows its reason", () => {
    const noted: TeachOption[] = [{ ...OPTIONS[0], note: 'This is the Italian Game.' }, OPTIONS[1]];
    renderPanel(teach('show', noted));
    const items = screen.getAllByRole('listitem');
    expect(items[0].querySelector('.option-tile')?.textContent)
      .toBe('O-O – It gets your king safe before anything opens up. This is the Italian Game.');
    // No note: nothing after the reason, not even a space.
    expect(items[1].querySelector('.option-tile')?.textContent).toBe('c3 – It prepares to push d4 and take the centre.');
  });

  it('options render as tiles inside the ordered list with reason, note chip and Watch option {n}', () => {
    const noted: TeachOption[] = [OPTIONS[1], { ...OPTIONS[0], note: 'This is the Italian Game.' }];
    const { onWatch } = renderPanel(teach('show', noted));
    const list = screen.getByRole('list');
    expect(list.tagName).toBe('OL');
    expect(list).toHaveClass('options');
    const items = within(list).getAllByRole('listitem');
    expect(items.map((li) => li.querySelector('.option-tile .tile-move')?.textContent)).toEqual(['c3', 'O-O']);
    expect(within(items[0]).getByText('It prepares to push d4 and take the centre.')).toBeInTheDocument();
    expect(items[0].querySelector('.chip')).toBeNull();
    expect(within(items[1]).getByText('This is the Italian Game.')).toHaveClass('chip');
    expect(within(items[0]).queryByRole('button')).not.toBeInTheDocument();
    fireEvent.click(within(items[1]).getByRole('button', { name: 'Watch option 2' }));
    expect(onWatch).toHaveBeenCalledWith(1);
  });

  it('the position text sits in the coach bubble under its heading', () => {
    renderPanel(teach('show'));
    const bubble = screen.getByText('Their bishop now aims at f2.').closest('.coach-bubble');
    expect(bubble).not.toBeNull();
    expect(screen.getByRole('heading', { name: 'The position' })).toBeInTheDocument();
  });

  it('guide mode shows questions and Show me options, no option text', () => {
    const { onShowOptions } = renderPanel(teach('guide'));
    expect(screen.getByText('What does their last move attack?')).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/O-O|\bc3\b/);
    expect(document.body.textContent).not.toContain('king safe before');
    expect(document.body.textContent).not.toContain('push d4');
    expect(screen.queryByRole('heading', { name: 'Good options' })).not.toBeInTheDocument();
    expect(screen.queryByText('Need a nudge?')).not.toBeInTheDocument();
    expect(screen.queryByText('Look at your king.')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show me options' }));
    expect(onShowOptions).toHaveBeenCalledTimes(1);
  });

  it('no options shows the fallback line', () => {
    renderPanel(teach('show', []));
    expect(screen.getByText('The coach has no checked options for this position. Play the move you think is best.')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Good options' })).not.toBeInTheDocument();
  });

  it('omits "Computer played" when there is no last move to describe', () => {
    renderPanel(teach('show', OPTIONS, { theirMove: null }));
    expect(screen.queryByText('Computer played')).not.toBeInTheDocument();
  });

  it('shows a good move\'s confirmation under "Your last move" with no Explain buttons', () => {
    renderPanel(teach('show'), goodMove);
    expect(screen.getByText('Your last move')).toBeInTheDocument();
    expect(screen.getByText('✓ Good move.')).toBeInTheDocument();
    expect(screen.getByText('Nf3 was one of the options shown.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Explain it' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Yes, I got it' })).not.toBeInTheDocument();
  });
});
