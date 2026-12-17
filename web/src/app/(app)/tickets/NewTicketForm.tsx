'use client';
// client boundary: form state (useActionState), instant zod feedback, toast after the Server Action
import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { createTicketAction, type CreateTicketState } from './actions';
import { ticketSchema, fieldErrors, type FieldErrors } from '@/lib/schemas';
import { useUsers } from '@/hooks/useUsers';
import type { Role } from '@/lib/types';
import { TextField, TextArea, SelectField } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';

const initial: CreateTicketState = { ok: false };

export function NewTicketForm({ role, onCreated }: { role: Role; onCreated?: () => void }) {
  const [state, formAction, pending] = useActionState(createTicketAction, initial);
  const [clientErrors, setClientErrors] = useState<FieldErrors>({});
  const formRef = useRef<HTMLFormElement>(null);
  const qc = useQueryClient();
  const isStaff = role !== 'customer';
  const customers = useUsers('customer', isStaff);

  useEffect(() => {
    if (!state.submittedAt) return;
    if (state.ok && state.ticket) {
      toast.success(`Ticket #${state.ticket.ticketNumber} created`);
      formRef.current?.reset();
      qc.invalidateQueries({ queryKey: ['tickets'] });
      onCreated?.();
    } else if (state.message && !state.fieldErrors) {
      toast.error(state.message);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.submittedAt]);

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    // We call the Server Action ourselves (instead of <form action>) so React does not
    // auto-reset the inputs when the server answers with validation errors.
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const parsed = ticketSchema.safeParse(Object.fromEntries(fd));
    if (!parsed.success) {
      setClientErrors(fieldErrors(parsed.error)); // never call the Server Action with invalid input
      return;
    }
    setClientErrors({});
    startTransition(() => formAction(fd));
  }

  const errors = { ...(state.fieldErrors ?? {}), ...clientErrors };

  return (
    <form ref={formRef} onSubmit={onSubmit} noValidate className="grid gap-4 md:grid-cols-2" aria-label="New ticket">
      <h2 className="text-lg font-semibold md:col-span-2">New ticket</h2>
      {state.message && !state.ok && state.fieldErrors && <Alert className="md:col-span-2">{state.message}</Alert>}
      <div className="md:col-span-2">
        <TextField label="Title" name="title" error={errors.title?.[0]} placeholder="Short summary of the problem" />
      </div>
      <div className="md:col-span-2">
        <TextArea label="Description" name="description" error={errors.description?.[0]} placeholder="What happened? What did you expect?" />
      </div>
      <SelectField label="Priority" name="priority" defaultValue="medium" error={errors.priority?.[0]}>
        <option value="low">Low</option>
        <option value="medium">Medium</option>
        <option value="high">High</option>
      </SelectField>
      {isStaff && (
        <SelectField label="Customer" name="customerId" defaultValue="" error={errors.customerId?.[0]}>
          <option value="" disabled>
            {customers.isLoading ? 'Loading customers…' : 'Choose a customer'}
          </option>
          {customers.data?.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} ({c.email})
            </option>
          ))}
        </SelectField>
      )}
      <div className="md:col-span-2">
        <Button type="submit" loading={pending}>
          Create ticket
        </Button>
      </div>
    </form>
  );
}
