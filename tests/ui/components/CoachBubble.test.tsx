import '@testing-library/jest-dom/vitest';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { CoachBubble } from '../../../src/ui/components/CoachBubble';

afterEach(cleanup);

describe('CoachBubble', () => {
  it('renders its children', () => {
    render(<CoachBubble><p>Get your bishop out.</p></CoachBubble>);
    expect(screen.getByText('Get your bishop out.')).toBeInTheDocument();
  });
});
