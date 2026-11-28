'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { KeyRound } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/forms/form-field';
import { Input } from '@/components/ui/forms/input';
import { FormDialog } from '@/components/ui/overlays/form-dialog';
import { useApiMutation } from '@/lib/hooks/use-api-mutation';
import {
  changePasswordSchema,
  type ChangePasswordInput,
} from '@/lib/schemas/auth';
import { changePassword } from '../api';

export function ChangePasswordButton() {
  const [open, setOpen] = useState(false);
  const form = useForm<ChangePasswordInput>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: '', newPassword: '' },
  });
  const errors = form.formState.errors;

  function close() {
    setOpen(false);
    form.reset(); // las contraseñas no deben quedar en memoria
  }

  const mutation = useApiMutation({
    mutationFn: changePassword,
    successMessage: 'Contraseña actualizada. Cerramos tus otras sesiones.',
    onSuccess: close,
  });

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        aria-label="Cambiar contraseña"
        title="Cambiar contraseña"
        className="size-9 shrink-0 px-0 text-sidebar-muted hover:bg-sidebar-active hover:text-sidebar-foreground"
        onClick={() => setOpen(true)}
      >
        <KeyRound aria-hidden className="size-[18px]" />
      </Button>
      <FormDialog
        open={open}
        onClose={close}
        title="Cambiar contraseña"
        description="Al guardarla se cierran tus sesiones en otros dispositivos."
        pending={mutation.isPending}
        onSubmit={form.handleSubmit((values) => mutation.mutate(values))}
      >
        <FormField
          id="current-password"
          label="Contraseña actual"
          error={errors.currentPassword?.message}
        >
          <Input
            id="current-password"
            type="password"
            autoComplete="current-password"
            {...form.register('currentPassword')}
          />
        </FormField>
        <FormField
          id="new-password"
          label="Contraseña nueva (mínimo 12 caracteres)"
          error={errors.newPassword?.message}
        >
          <Input
            id="new-password"
            type="password"
            autoComplete="new-password"
            {...form.register('newPassword')}
          />
        </FormField>
        {mutation.error ? (
          <p role="alert" className="text-sm text-danger">
            {mutation.error.message}
          </p>
        ) : null}
      </FormDialog>
    </>
  );
}
