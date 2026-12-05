import '@testing-library/jest-dom/vitest';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { ProgressBar } from '../../../src/ui/components/ProgressBar';

afterEach(cleanup);

describe('ProgressBar', () => {
  it('is a progressbar with its value, range and accessible name', () => {
    render(<ProgressBar value={2} max={4} label="Italian Game progress" />);
    const bar = screen.getByRole('progressbar', { name: 'Italian Game progress' });
    expect(bar).toHaveAttribute('aria-valuenow', '2');
    expect(bar).toHaveAttribute('aria-valuemin', '0');
    expect(bar).toHaveAttribute('aria-valuemax', '4');
  });

  it('clamps the value to [0, max]', () => {
    const { rerender } = render(<ProgressBar value={7} max={4} label="p" />);
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '4');
    rerender(<ProgressBar value={-3} max={4} label="p" />);
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0');
  });

  it('treats a max of 0 or less as an empty bar with a value in range', () => {
    const { rerender } = render(<ProgressBar value={3} max={0} label="p" />);
    const bar = screen.getByRole('progressbar');
    expect(bar).toHaveAttribute('aria-valuemax', '0');
    expect(bar).toHaveAttribute('aria-valuenow', '0');
    rerender(<ProgressBar value={3} max={-2} label="p" />);
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuemax', '0');
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0');
    expect((screen.getByRole('progressbar').firstChild as HTMLElement).style.width).toBe('0%');
  });
});
