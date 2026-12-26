'use client';

import { useState } from 'react';
import { FormDialog } from '@/components/ui/overlays/form-dialog';
import { FormField } from '@/components/ui/forms/form-field';
import { Input } from '@/components/ui/forms/input';

/** Código con el que el servidor pide que un encargado autorice una acción. */
export const APPROVAL_REQUIRED = 'APPROVAL_REQUIRED';

/** Pide el PIN de un encargado; quien lo usa reintenta la acción con el PIN escrito. */
export function ApprovalDialog({
  open,
  onClose,
  onApprove,
  pending = false,
  description = 'Esta acción necesita la autorización de un encargado. Pídele que escriba su PIN.',
}: {
  open: boolean;
  onClose: () => void;
  onApprove: (pin: string) => void;
  pending?: boolean;
  description?: string;
}) {
  const [pin, setPin] = useState('');
  const valid = /^\d{4,8}$/.test(pin);
  return (
    <FormDialog
      open={open}
      onClose={() => {
        setPin('');
        onClose();
      }}
      title="Autorización del encargado"
      description={description}
      submitLabel="Autorizar"
      pending={pending}
      onSubmit={(event) => {
        event.preventDefault();
        if (valid) {
          onApprove(pin);
          setPin('');
        }
      }}
    >
      <FormField id="approval-pin" label="PIN del encargado">
        <Input
          id="approval-pin"
          type="password"
          inputMode="numeric"
          autoComplete="off"
          value={pin}
          onChange={(e) =>
            setPin(e.target.value.replace(/\D/g, '').slice(0, 8))
          }
        />
      </FormField>
    </FormDialog>
  );
}
