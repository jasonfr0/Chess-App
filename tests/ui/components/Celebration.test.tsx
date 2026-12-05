import '@testing-library/jest-dom/vitest';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { Celebration } from '../../../src/ui/components/Celebration';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

/** A stand-in for matchMedia that answers `matches` for the reduced-motion query only. */
const stubReducedMotion = (reduce: boolean) => {
  vi.stubGlobal('matchMedia', vi.fn((query: string) => ({
    matches: reduce && query === '(prefers-reduced-motion: reduce)', media: query,
    addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(),
  })));
};

const shapes = () => screen.getByTestId('celebration').querySelectorAll('.celebration-shape');

describe('Celebration', () => {
  it('is a burst of shapes hidden from screen readers', () => {
    stubReducedMotion(false);
    render(<Celebration size="small" />);
    const burst = screen.getByTestId('celebration');
    expect(burst).toHaveAttribute('aria-hidden', 'true');
    expect(burst).toHaveAttribute('data-size', 'small');
    expect(shapes().length).toBeGreaterThanOrEqual(14);
  });

  it('a large one has more shapes than a small one', () => {
    stubReducedMotion(false);
    render(<Celebration size="small" />);
    const small = shapes().length;
    cleanup();
    render(<Celebration size="large" />);
    expect(screen.getByTestId('celebration')).toHaveAttribute('data-size', 'large');
    expect(shapes().length).toBeGreaterThan(small);
    expect(shapes().length).toBeLessThanOrEqual(24);
  });

  it('renders nothing when the user asks for reduced motion', () => {
    stubReducedMotion(true);
    const { container } = render(<Celebration size="large" />);
    expect(container).toBeEmptyDOMElement();
  });

  it('plays without matchMedia', () => {
    vi.stubGlobal('matchMedia', undefined);
    render(<Celebration size="small" />);
    expect(screen.getByTestId('celebration')).toBeInTheDocument();
  });

  it('is removed once its own animation ends, not when a shape finishes', () => {
    stubReducedMotion(false);
    const { container } = render(<Celebration size="small" />);
    fireEvent.animationEnd(shapes()[0]);
    expect(screen.getByTestId('celebration')).toBeInTheDocument();
    fireEvent.animationEnd(screen.getByTestId('celebration'));
    expect(container).toBeEmptyDOMElement();
  });
});
