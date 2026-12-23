'use client';

import { useState } from 'react';
import { useOrganization } from '@/components/providers/organization-context';
import { FormField } from '@/components/ui/forms/form-field';
import { Textarea } from '@/components/ui/forms/textarea';
import { FormDialog } from '@/components/ui/overlays/form-dialog';
import { useApiMutation } from '@/lib/hooks/use-api-mutation';
import { deliveriesPrefix, failDelivery } from '../api';
import type { Delivery } from '../types';

/** Pide el motivo cuando el repartidor no pudo entregar; el pedido vuelve a "asignado". */
export function FailDialog({
  delivery,
  onClose,
}: {
  delivery: Delivery | null;
  onClose: () => void;
}) {
  const { organizationId } = useOrganization();
  const [reason, setReason] = useState('');
  const trimmed = reason.trim();
  const mutation = useApiMutation({
    mutationFn: (id: string) => failDelivery(organizationId, id, trimmed),
    invalidate: [deliveriesPrefix(organizationId)],
    successMessage: 'Quedó anotado; el pedido vuelve a "asignado"',
    onSuccess: () => {
      setReason('');
      onClose();
    },
  });
  return (
    <FormDialog
      open={delivery !== null}
      onClose={onClose}
      title="No se pudo entregar"
      description={
        delivery
          ? `${delivery.customerName} · ${delivery.address ?? ''}`
          : undefined
      }
      submitLabel="Anotar"
      pending={mutation.isPending}
      onSubmit={(e) => {
        e.preventDefault();
        if (delivery && trimmed.length >= 3) mutation.mutate(delivery.id);
      }}
    >
      <FormField
        id="fail-reason"
        label="¿Qué pasó?"
        error={
          reason !== '' && trimmed.length < 3
            ? 'Escribe al menos 3 letras'
            : undefined
        }
      >
        <Textarea
          id="fail-reason"
          rows={3}
          maxLength={300}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </FormField>
    </FormDialog>
  );
}
