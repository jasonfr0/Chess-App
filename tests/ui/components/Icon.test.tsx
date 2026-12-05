import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { Icon } from '../../../src/ui/components/Icon';

afterEach(cleanup);

describe('Icon', () => {
  it('is a decorative svg of the given size', () => {
    const { container } = render(<Icon name="book" size={20} />);
    const svg = container.querySelector('svg')!;
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(svg.getAttribute('width')).toBe('20');
    expect(svg.getAttribute('height')).toBe('20');
  });
});
