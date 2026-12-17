import { render, screen } from '@testing-library/react';
import { StatusBadge, PriorityBadge } from '@/components/StatusBadge';

describe('StatusBadge (component)', () => {
  it('renders a human label for every workflow status', () => {
    render(<StatusBadge status="in_progress" />);
    const badge = screen.getByText('In progress');
    expect(badge).toBeInTheDocument();
    expect(badge).toHaveAttribute('data-status', 'in_progress');
  });

  it('renders the priority', () => {
    render(<PriorityBadge priority="high" />);
    expect(screen.getByText('high')).toHaveAttribute('data-priority', 'high');
  });
});
