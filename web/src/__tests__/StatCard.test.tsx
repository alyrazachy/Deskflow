import { render, screen } from '@testing-library/react';
import { StatCard } from '@/components/StatCard';

describe('StatCard (component)', () => {
  it('shows the count, the status label and the share of all tickets', () => {
    render(<StatCard status="open" value={3} total={12} />);
    expect(screen.getByTestId('stat-open')).toHaveTextContent('3');
    expect(screen.getByText('Open')).toBeInTheDocument();
    expect(screen.getByText('25% of all tickets')).toBeInTheDocument();
  });

  it('does not divide by zero when there are no tickets', () => {
    render(<StatCard status="closed" value={0} total={0} />);
    expect(screen.getByText('0% of all tickets')).toBeInTheDocument();
  });
});
