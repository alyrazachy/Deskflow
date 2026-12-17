import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RegisterForm } from '@/app/(auth)/register/RegisterForm';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace: jest.fn(), refresh: jest.fn(), push: jest.fn() }),
}));

describe('RegisterForm (form validation)', () => {
  beforeEach(() => {
    global.fetch = jest.fn();
  });

  it('validates every field on the client', async () => {
    render(<RegisterForm />);
    await userEvent.type(screen.getByLabelText('Company name'), 'A');
    await userEvent.type(screen.getByLabelText('Workspace slug'), 'Bad Slug!');
    await userEvent.type(screen.getByLabelText('Password'), 'short');
    await userEvent.click(screen.getByRole('button', { name: 'Create company' }));

    expect(await screen.findByText('Company name must be at least 2 characters')).toBeInTheDocument();
    expect(screen.getByText('3-40 characters: lowercase letters, digits and dashes')).toBeInTheDocument();
    expect(screen.getByText('Password must be at least 8 characters')).toBeInTheDocument();
    expect(screen.getByText('Email is required')).toBeInTheDocument();
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('maps an API conflict (slug taken) onto the slug field', async () => {
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: false,
      status: 409,
      json: async () => ({ error: { status: 409, code: 'TENANT_EXISTS', message: 'Tenant slug "acme" is already taken', details: { field: 'slug' } } }),
    });
    render(<RegisterForm />);
    await userEvent.type(screen.getByLabelText('Company name'), 'Acme');
    await userEvent.type(screen.getByLabelText('Your name'), 'Jane Doe');
    await userEvent.type(screen.getByLabelText('Work email'), 'jane@acme.test');
    await userEvent.type(screen.getByLabelText('Password'), 'Password123');
    await userEvent.click(screen.getByRole('button', { name: 'Create company' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('already taken');
    expect(screen.getByLabelText('Workspace slug')).toHaveAttribute('aria-invalid', 'true');
  });
});
