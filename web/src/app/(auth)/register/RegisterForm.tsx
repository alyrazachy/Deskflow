'use client';
// client boundary: controlled inputs, instant zod validation and the submit handler
import { useRouter } from 'next/navigation';
import { useState, type ChangeEvent, type FormEvent } from 'react';
import { registerSchema, fieldErrors, type FieldErrors } from '@/lib/schemas';
import { TextField } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';

const EMPTY = { companyName: '', slug: '', name: '', email: '', password: '' };

export function RegisterForm() {
  const router = useRouter();
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setServerError(null);
    const parsed = registerSchema.safeParse(values);
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed.data),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        // map API field errors (e.g. slug taken) onto the form, show the message inline
        const field = body?.error?.details?.field as string | undefined;
        if (field) setErrors({ [field]: [body.error.message] });
        setServerError(body?.error?.message ?? 'Registration failed');
        return;
      }
      router.replace('/dashboard');
      router.refresh();
    } catch {
      setServerError('Network error - please try again');
    } finally {
      setBusy(false);
    }
  }

  const set = (k: keyof typeof EMPTY) => (e: ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setValues((v) => ({
      ...v,
      [k]: value,
      // suggest a slug from the company name until the user edits it
      ...(k === 'companyName' && v.slug === slugify(v.companyName) ? { slug: slugify(value) } : {}),
    }));
  };

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4" aria-label="Create your company">
      {serverError && <Alert>{serverError}</Alert>}
      <TextField label="Company name" name="companyName" value={values.companyName} onChange={set('companyName')} error={errors.companyName?.[0]} />
      <TextField
        label="Workspace slug"
        name="slug"
        value={values.slug}
        onChange={set('slug')}
        error={errors.slug?.[0]}
        hint="Lowercase letters, digits and dashes - e.g. acme-support"
      />
      <TextField label="Your name" name="name" autoComplete="name" value={values.name} onChange={set('name')} error={errors.name?.[0]} />
      <TextField label="Work email" name="email" type="email" autoComplete="email" value={values.email} onChange={set('email')} error={errors.email?.[0]} />
      <TextField
        label="Password"
        name="password"
        type="password"
        autoComplete="new-password"
        value={values.password}
        onChange={set('password')}
        error={errors.password?.[0]}
        hint="At least 8 characters with a letter and a digit"
      />
      <Button type="submit" loading={busy} className="w-full">
        Create company
      </Button>
    </form>
  );
}

function slugify(s: string) {
  return s
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}
