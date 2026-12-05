import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { OptionTile } from '../../../src/ui/components/OptionTile';

afterEach(cleanup);

describe('OptionTile', () => {
  it('shows the move, the reason and the note', () => {
    render(<OptionTile san="Bc4" reason="Your bishop aims at f7." note="This is the Italian Game" />);
    expect(screen.getByText('Bc4')).toBeInTheDocument();
    expect(screen.getByText('Your bishop aims at f7.')).toBeInTheDocument();
    expect(screen.getByText('This is the Italian Game')).toBeInTheDocument();
  });

  it('has no Watch button without onWatch', () => {
    render(<OptionTile san="Bc4" reason="Your bishop aims at f7." watchLabel="Watch Bc4" />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('a Watch button named by watchLabel calls onWatch', () => {
    const onWatch = vi.fn();
    render(<OptionTile san="Bc4" reason="Your bishop aims at f7." onWatch={onWatch} watchLabel="Watch Bc4" />);
    fireEvent.click(screen.getByRole('button', { name: 'Watch Bc4' }));
    expect(onWatch).toHaveBeenCalledOnce();
  });
});
