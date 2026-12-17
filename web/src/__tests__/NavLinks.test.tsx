import { render, screen } from '@testing-library/react';
import { NavLinks } from '@/components/NavLinks';

jest.mock('next/navigation', () => ({ usePathname: () => '/tickets' }));

describe('NavLinks (role-based rendering)', () => {
  it('hides the admin-only Users link from customers', () => {
    render(<NavLinks role="customer" />);
    expect(screen.getByRole('link', { name: 'Dashboard' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Tickets' })).toHaveAttribute('aria-current', 'page');
    expect(screen.queryByRole('link', { name: 'Users' })).not.toBeInTheDocument();
  });

  it('hides it from agents as well', () => {
    render(<NavLinks role="agent" />);
    expect(screen.queryByRole('link', { name: 'Users' })).not.toBeInTheDocument();
  });

  it('shows the Users link to admins', () => {
    render(<NavLinks role="admin" />);
    expect(screen.getByRole('link', { name: 'Users' })).toHaveAttribute('href', '/admin/users');
  });
});
