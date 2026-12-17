import type { ReactNode } from 'react';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useTickets } from '@/hooks/useTickets';

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

const page = {
  data: [{ id: 'a'.repeat(24), ticketNumber: 7, title: 'Printer on fire', status: 'open', priority: 'high' }],
  meta: { page: 2, limit: 10, total: 11, totalPages: 2 },
};

describe('useTickets (data hook with a mocked API)', () => {
  it('builds the query string from the filters and returns the page plus the X-Cache value', async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: { get: (h: string) => (h.toLowerCase() === 'x-cache' ? 'HIT' : null) },
      json: async () => page,
    });
    global.fetch = fetchMock;

    const { result } = renderHook(() => useTickets({ status: 'open', priority: '', q: ' printer ', page: 2 }), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(fetchMock).toHaveBeenCalledWith('/api/bff/tickets?status=open&q=printer&page=2&limit=10', expect.objectContaining({ method: 'GET' }));
    expect(result.current.data?.data[0].title).toBe('Printer on fire');
    expect(result.current.data?.meta.total).toBe(11);
    expect(result.current.data?.cache).toBe('HIT');
  });

  it('exposes the API error message when the request fails', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 500,
      headers: { get: () => null },
      json: async () => ({ error: { status: 500, code: 'INTERNAL_ERROR', message: 'Something went wrong' } }),
    });
    const { result } = renderHook(() => useTickets({}), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error?.message).toBe('Something went wrong');
  });
});
