import '@testing-library/jest-dom/vitest';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { EvalBar } from '../../../src/ui/components/EvalBar';
import { evalFraction } from '../../../src/coach/evalLabel';

afterEach(cleanup);

const fill = (bar: HTMLElement) => bar.querySelector<HTMLElement>('.eval-fill');

describe('EvalBar', () => {
  it('is an image named by its label, with the label shown beside the bar', () => {
    render(<EvalBar evaluation={{ cp: 450, mate: null }} pending={false} />);
    const bar = screen.getByRole('img', { name: "You're ahead" });
    expect(bar).toHaveTextContent("You're ahead");
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it("fills the user's share from the fraction", () => {
    const e = { cp: -150, mate: null };
    render(<EvalBar evaluation={e} pending={false} />);
    const width = fill(screen.getByRole('img'))!.style.width;
    expect(parseFloat(width)).toBeCloseTo(evalFraction(e) * 100, 3);
    expect(width.endsWith('%')).toBe(true);
  });

  it('names a forced mate', () => {
    render(<EvalBar evaluation={{ cp: null, mate: 2 }} pending={false} />);
    expect(screen.getByRole('img', { name: 'You can force checkmate in 2' })).toBeInTheDocument();
    expect(fill(screen.getByRole('img'))!.style.width).toBe('95%');
  });

  it('shows the track and "No evaluation yet" with no fill when there is no value', () => {
    render(<EvalBar evaluation={null} pending={false} />);
    const bar = screen.getByRole('img', { name: 'No evaluation yet' });
    expect(bar).toHaveTextContent('No evaluation yet');
    expect(bar.querySelector('.eval-track')).not.toBeNull();
    expect(fill(bar)).toBeNull();
  });

  it('blank keeps the row (same height) with no value, nothing to read and no fill', () => {
    const { container } = render(<EvalBar evaluation={{ cp: 450, mate: null }} pending={false} blank />);
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    const row = container.querySelector('.eval-bar')!;
    expect(row).toHaveAttribute('aria-hidden', 'true');
    expect(row).toHaveClass('blank');
    expect(row.querySelector('.eval-track')).not.toBeNull();
    expect(row.querySelector('.eval-fill')).toBeNull();
  });

  it('pending dims the bar and keeps the last label', () => {
    const e = { cp: 0, mate: null };
    const { rerender } = render(<EvalBar evaluation={e} pending={false} />);
    expect(screen.getByRole('img', { name: 'Even' })).not.toHaveClass('pending');
    rerender(<EvalBar evaluation={e} pending />);
    const bar = screen.getByRole('img', { name: 'Even' });
    expect(bar).toHaveClass('pending');
    expect(fill(bar)!.style.width).toBe('50%');
  });
});
