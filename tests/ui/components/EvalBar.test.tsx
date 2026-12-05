import '@testing-library/jest-dom/vitest';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { EvalBar, EvalCaption } from '../../../src/ui/components/EvalBar';
import { evalFraction } from '../../../src/coach/evalLabel';

afterEach(cleanup);

/** The bar's two parts, top to bottom, as [colour, height style]. */
const parts = (bar: Element) => [...bar.querySelectorAll<HTMLElement>('.eval-part')]
  .map((p) => [p.classList.contains('white') ? 'white' : 'black', p.style.height] as const);

describe('EvalBar', () => {
  it('is an image named by the colour-named label', () => {
    render(<EvalBar evaluation={{ cp: 450, mate: null }} pending={false} userColor="w" />);
    expect(screen.getByRole('img', { name: 'White is ahead' })).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it("the white part's share is the fraction from White's side", () => {
    const e = { cp: -150, mate: null };
    render(<EvalBar evaluation={e} pending={false} userColor="w" />);
    const [black, white] = parts(screen.getByRole('img', { name: 'Black is a little ahead' }));
    expect(white[0]).toBe('white');
    expect(parseFloat(white[1])).toBeCloseTo(evalFraction(e) * 100, 3);
    expect(parseFloat(white[1])).toBeLessThan(50);
    expect(black[0]).toBe('black');
  });

  it("the user's colour is at the bottom, for either colour", () => {
    const e = { cp: 0, mate: null };
    const { rerender } = render(<EvalBar evaluation={e} pending={false} userColor="w" />);
    expect(parts(screen.getByRole('img')).map(([c]) => c)).toEqual(['black', 'white']);
    rerender(<EvalBar evaluation={e} pending={false} userColor="b" />);
    expect(parts(screen.getByRole('img')).map(([c]) => c)).toEqual(['white', 'black']);
    expect(parts(screen.getByRole('img')).find(([c]) => c === 'white')![1]).toBe('50%'); // even = half and half
  });

  it('playing Black with White clearly ahead: the white part is the larger one, at the top', () => {
    const e = { cp: 600, mate: null };
    render(<EvalBar evaluation={e} pending={false} userColor="b" />);
    const [top, bottom] = parts(screen.getByRole('img', { name: 'White is ahead' }));
    expect(top[0]).toBe('white');
    expect(bottom[0]).toBe('black');
    expect(parseFloat(top[1])).toBeGreaterThan(50);
  });

  it('a forced mate leaves the losing colour a sliver', () => {
    render(<EvalBar evaluation={{ cp: null, mate: -2 }} pending={false} userColor="b" />);
    const bar = screen.getByRole('img', { name: 'Black can force checkmate in 2' });
    expect(parts(bar).find(([c]) => c === 'white')![1]).toBe('5%');
  });

  it('pending dims the bar and keeps the last value', () => {
    const e = { cp: 0, mate: null };
    const { rerender } = render(<EvalBar evaluation={e} pending={false} userColor="w" />);
    expect(screen.getByRole('img', { name: 'Even' })).not.toHaveClass('pending');
    rerender(<EvalBar evaluation={e} pending userColor="w" />);
    const bar = screen.getByRole('img', { name: 'Even (updating)' });
    expect(bar).toHaveClass('pending');
    expect(parts(bar)).toHaveLength(2);
  });

  it('with no value: a neutral empty strip named "No evaluation yet"', () => {
    render(<EvalBar evaluation={null} pending={false} userColor="w" />);
    const bar = screen.getByRole('img', { name: 'No evaluation yet' });
    expect(bar).toHaveClass('empty');
    expect(parts(bar)).toEqual([]);
  });

  it('a viewed (non-live) position with no value: named "No evaluation for this position"', () => {
    render(<EvalBar evaluation={null} pending={false} userColor="w" viewing />);
    const bar = screen.getByRole('img', { name: 'No evaluation for this position' });
    expect(bar).toHaveClass('empty');
    expect(screen.queryByRole('img', { name: 'No evaluation yet' })).not.toBeInTheDocument();
  });

  it('a viewed position with a value is named by it as usual', () => {
    render(<EvalBar evaluation={{ cp: 0, mate: null }} pending={false} userColor="w" viewing />);
    expect(screen.getByRole('img', { name: 'Even' })).toBeInTheDocument();
  });

  it('blank keeps the strip with no value and nothing for a screen reader', () => {
    const { container } = render(<EvalBar evaluation={{ cp: 450, mate: null }} pending={false} userColor="w" blank />);
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    const bar = container.querySelector('.eval-bar')!;
    expect(bar).toHaveAttribute('aria-hidden', 'true');
    expect(bar).toHaveClass('blank');
    expect(parts(bar)).toEqual([]);
  });
});

describe('EvalCaption', () => {
  it('shows the label, hidden from assistive tech (the bar carries it)', () => {
    const { container } = render(<EvalCaption evaluation={{ cp: null, mate: 3 }} pending={false} />);
    const caption = container.querySelector('.eval-caption')!;
    expect(caption).toHaveTextContent('White can force checkmate in 3');
    expect(caption).toHaveAttribute('aria-hidden', 'true');
  });

  it('No evaluation yet with no value; blank keeps its space but shows nothing', () => {
    const { container, rerender } = render(<EvalCaption evaluation={null} pending={false} />);
    expect(container.querySelector('.eval-caption')).toHaveTextContent('No evaluation yet');
    rerender(<EvalCaption evaluation={{ cp: 0, mate: null }} pending={false} blank />);
    expect(container.querySelector('.eval-caption')).toHaveClass('blank');
  });

  it('a viewed position with no value: No evaluation for this position', () => {
    const { container } = render(<EvalCaption evaluation={null} pending={false} viewing />);
    expect(container.querySelector('.eval-caption')).toHaveTextContent(/^No evaluation for this position$/);
  });

  it('pending is marked too', () => {
    const { container } = render(<EvalCaption evaluation={{ cp: 0, mate: null }} pending />);
    expect(container.querySelector('.eval-caption')).toHaveClass('pending');
  });
});
