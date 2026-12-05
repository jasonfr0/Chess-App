import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, within, cleanup } from '@testing-library/react';
import { BottomNav } from '../../../src/ui/components/BottomNav';
import type { IconName } from '../../../src/ui/components/Icon';

type Id = 'play' | 'openings' | 'patterns' | 'settings';
const ITEMS: { id: Id; label: string; icon: IconName }[] = [
  { id: 'play', label: 'Play', icon: 'play' }, { id: 'openings', label: 'Openings', icon: 'book' },
  { id: 'patterns', label: 'Patterns', icon: 'chart' }, { id: 'settings', label: 'Settings', icon: 'gear' },
];

afterEach(cleanup);

describe('BottomNav', () => {
  it('renders a button for each item, named by its label', () => {
    render(<BottomNav items={ITEMS} current="play" onSelect={() => {}} />);
    const nav = screen.getByRole('navigation', { name: 'Sections' });
    expect(within(nav).getAllByRole('button').map((b) => b.textContent)).toEqual(['Play', 'Openings', 'Patterns', 'Settings']);
    expect(screen.getByRole('button', { name: 'Openings' })).toBeInTheDocument();
  });

  it('marks only the current item with aria-current="page"', () => {
    render(<BottomNav items={ITEMS} current="patterns" onSelect={() => {}} />);
    expect(screen.getByRole('button', { name: 'Patterns' })).toHaveAttribute('aria-current', 'page');
    for (const name of ['Play', 'Openings', 'Settings']) {
      expect(screen.getByRole('button', { name })).not.toHaveAttribute('aria-current');
    }
  });

  it('calls onSelect with the item id', () => {
    const onSelect = vi.fn();
    render(<BottomNav items={ITEMS} current="play" onSelect={onSelect} />);
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    expect(onSelect).toHaveBeenCalledWith('settings');
  });
});
