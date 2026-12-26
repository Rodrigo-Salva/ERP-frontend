'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { useOrganization } from '@/components/providers/organization-context';
import { Badge } from '@/components/ui/data/badge';
import { Button } from '@/components/ui/button';
import { FormDialog } from '@/components/ui/overlays/form-dialog';
import { FormField } from '@/components/ui/forms/form-field';
import { Select } from '@/components/ui/forms/select';
import { Input } from '@/components/ui/forms/input';
import { PageHeader } from '@/components/ui/page-header';
import { Pagination } from '@/components/ui/data/pagination';
import { EmptyBlock, QueryState } from '@/components/ui/data/query-state';
import { Table, TD, TH, THead, TR } from '@/components/ui/data/table';
import { useApiMutation } from '@/lib/hooks/use-api-mutation';
import type { Customer } from '@/lib/api/types';
import { useDebounced } from '@/lib/hooks/use-debounced';
import { referenceKeys } from '@/lib/queries/reference';
import {
  optionalEmail,
  optionalText,
  requiredText,
} from '@/lib/schemas/common';
import {
  customersKey,
  customersPrefix,
  fetchCustomers,
  saveCustomer,
} from '../api';
import { AccountDialog } from './account-dialog';
import { CustomersImportDialog } from './import-dialog';
import { fetchGroups, groupsKey, GroupsDialog } from './groups-dialog';
import {
  fetchPriceLists,
  priceListsKey,
  PriceListsDialog,
} from './price-lists-dialog';
import { ProfileDialog } from './profile-dialog';
import { ReceivablesDialog } from './receivables-dialog';

const LIMIT = 20;
const schema = z.object({
  name: requiredText('el nombre'),
  email: optionalEmail,
  phone: optionalText(40),
  creditLimit: z
    .string()
    .trim()
    .regex(/^$|^(0|[1-9]\d{0,13})(\.\d{1,4})?$/, 'Importe no válido'),
  discountRate: z
    .string()
    .trim()
    .regex(/^$|^(100|[1-9]?\d)(\.\d{1,2})?$/, 'Entre 0 y 100'),
  wholesale: z.boolean(),
  groupId: z.string(),
  priceListId: z.string(),
  whatsappOptIn: z.boolean(),
  birthday: z.string(),
  consent: z
    .boolean()
    .refine(
      (v) => v,
      'Se requiere el consentimiento para guardar datos personales',
    ),
});
type Values = z.input<typeof schema>;

export function CustomersView() {
  const { organizationId, dateTime, money } = useOrganization();
  const [account, setAccount] = useState<Customer | null>(null);
  const [profile, setProfile] = useState<Customer | null>(null);
  const [page, setPage] = useState(1);
  const [text, setText] = useState('');
  const [archived, setArchived] = useState(false);
  const q = useDebounced(text.trim());
  const [editing, setEditing] = useState<Customer | 'new' | null>(null);
  const [receivables, setReceivables] = useState(false);
  const [importing, setImporting] = useState(false);
  const [groups, setGroups] = useState(false);
  const [priceListsOpen, setPriceLists] = useState(false);
  const params = {
    page,
    limit: LIMIT,
    q: q || undefined,
    status: archived ? 'archived' : undefined,
  };
  const query = useQuery({
    queryKey: customersKey(organizationId, params),
    queryFn: ({ signal }) => fetchCustomers(organizationId, params, signal),
  });
  const toggle = useApiMutation({
    mutationFn: (c: Customer) =>
      saveCustomer(organizationId, { archived: !c.archivedAt }, c.id),
    invalidate: [
      customersPrefix(organizationId),
      referenceKeys.customers(organizationId),
    ],
    successMessage: 'Cliente actualizado',
  });

  return (
    <>
      <PageHeader
        title="Clientes"
        description="Datos mínimos de clientes, con su consentimiento registrado."
        actions={
          <>
            <Button variant="outline" onClick={() => setGroups(true)}>
              Grupos
            </Button>
            <Button variant="outline" onClick={() => setPriceLists(true)}>
              Listas de precios
            </Button>
            <Button variant="outline" onClick={() => setImporting(true)}>
              Importar
            </Button>
            <Button variant="outline" onClick={() => setReceivables(true)}>
              Por cobrar
            </Button>
            <Button onClick={() => setEditing('new')}>Nuevo cliente</Button>
          </>
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Input
          aria-label="Buscar cliente"
          placeholder="Buscar por nombre"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setPage(1);
          }}
          className="max-w-xs"
        />
        <Button
          variant={archived ? 'primary' : 'outline'}
          size="sm"
          onClick={() => {
            setArchived(!archived);
            setPage(1);
          }}
        >
          {archived ? 'Viendo archivados' : 'Ver archivados'}
        </Button>
      </div>
      <QueryState
        query={query}
        isEmpty={(d) => d.items.length === 0}
        empty={
          <EmptyBlock
            title="Sin clientes"
            description="Las ventas pueden hacerse sin cliente; regístralo solo si lo necesitas."
          />
        }
      >
        {(data) => (
          <>
            <Table>
              <THead>
                <TR>
                  <TH>Cliente</TH>
                  <TH>Contacto</TH>
                  <TH>Consentimiento</TH>
                  <TH numeric>Deuda</TH>
                  <TH>
                    <span className="sr-only">Acciones</span>
                  </TH>
                </TR>
              </THead>
              <tbody>
                {data.items.map((c) => (
                  <TR key={c.id}>
                    <TD>
                      <span className="font-medium">{c.name}</span>{' '}
                      {c.archivedAt ? <Badge>Archivado</Badge> : null}
                    </TD>
                    <TD>
                      {[c.email, c.phone].filter(Boolean).join(' · ') || '—'}
                    </TD>
                    <TD>{dateTime(c.consentAt)}</TD>
                    <TD numeric>{money(c.balance ?? '0')}</TD>
                    <TD>
                      <div className="flex justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setAccount(c)}
                        >
                          Cuenta
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setProfile(c)}
                        >
                          Compras
                        </Button>
                        {!c.archivedAt ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setEditing(c)}
                          >
                            Editar
                          </Button>
                        ) : null}
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={toggle.isPending}
                          onClick={() => toggle.mutate(c)}
                        >
                          {c.archivedAt ? 'Restaurar' : 'Archivar'}
                        </Button>
                      </div>
                    </TD>
                  </TR>
                ))}
              </tbody>
            </Table>
            <Pagination
              page={page}
              count={data.items.length}
              limit={LIMIT}
              onPageChange={setPage}
            />
          </>
        )}
      </QueryState>
      <AccountDialog customer={account} onClose={() => setAccount(null)} />
      <GroupsDialog open={groups} onClose={() => setGroups(false)} />
      <PriceListsDialog
        open={priceListsOpen}
        onClose={() => setPriceLists(false)}
      />
      <CustomersImportDialog
        open={importing}
        onClose={() => setImporting(false)}
      />
      <ReceivablesDialog
        open={receivables}
        onClose={() => setReceivables(false)}
      />
      <ProfileDialog customer={profile} onClose={() => setProfile(null)} />
      <CustomerDialog editing={editing} onClose={() => setEditing(null)} />
    </>
  );
}

function CustomerDialog({
  editing,
  onClose,
}: {
  editing: Customer | 'new' | null;
  onClose: () => void;
}) {
  const { organizationId, isManager } = useOrganization();
  const customer = editing && editing !== 'new' ? editing : null;
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: '',
      email: '',
      phone: '',
      creditLimit: '',
      discountRate: '',
      wholesale: false,
      groupId: '',
      priceListId: '',
      whatsappOptIn: false,
      birthday: '',
      consent: false,
    },
  });
  const errors = form.formState.errors;
  const groupList = useQuery({
    queryKey: groupsKey(organizationId),
    queryFn: ({ signal }) => fetchGroups(organizationId, signal),
    enabled: isManager,
  });
  const priceLists = useQuery({
    queryKey: priceListsKey(organizationId),
    queryFn: ({ signal }) => fetchPriceLists(organizationId, signal),
    enabled: isManager,
  });

  useEffect(() => {
    if (editing === null) return;
    form.reset({
      name: customer?.name ?? '',
      email: customer?.email ?? '',
      phone: customer?.phone ?? '',
      creditLimit: customer?.creditLimit ?? '',
      discountRate:
        customer && Number(customer.discountRate)
          ? String(Number(customer.discountRate))
          : '',
      wholesale: customer?.wholesale ?? false,
      groupId: customer?.groupId ?? '',
      priceListId: customer?.priceListId ?? '',
      whatsappOptIn: customer?.whatsappOptIn ?? false,
      birthday: customer?.birthday?.slice(0, 10) ?? '',
      // Un cliente existente ya dio su consentimiento al registrarse.
      consent: customer !== null,
    });
  }, [editing, customer, form]);

  const mutation = useApiMutation({
    mutationFn: (raw: Values) => {
      const v = schema.parse(raw);
      const body = {
        name: v.name,
        email: v.email ?? null,
        phone: v.phone ?? null,
        whatsappOptIn: v.whatsappOptIn,
        birthday: v.birthday || null,
        // Solo gestión puede fijarlo; el servidor también lo exige.
        ...(isManager
          ? {
              creditLimit: v.creditLimit || null,
              discountRate: v.discountRate || '0',
              wholesale: v.wholesale,
              groupId: v.groupId || null,
              priceListId: v.priceListId || null,
            }
          : {}),
      };
      return saveCustomer(
        organizationId,
        customer ? body : { ...body, consent: true },
        customer?.id,
      );
    },
    invalidate: [
      customersPrefix(organizationId),
      referenceKeys.customers(organizationId),
    ],
    successMessage: customer ? 'Cliente actualizado' : 'Cliente registrado',
    onSuccess: onClose,
  });

  return (
    <FormDialog
      open={editing !== null}
      onClose={onClose}
      title={customer ? 'Editar cliente' : 'Nuevo cliente'}
      pending={mutation.isPending}
      onSubmit={form.handleSubmit((values) => mutation.mutate(values))}
    >
      <FormField id="c-name" label="Nombre" error={errors.name?.message}>
        <Input id="c-name" {...form.register('name')} />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="c-email" label="Correo" error={errors.email?.message}>
          <Input id="c-email" type="email" {...form.register('email')} />
        </FormField>
        <FormField id="c-phone" label="Teléfono" error={errors.phone?.message}>
          <Input id="c-phone" {...form.register('phone')} />
        </FormField>
      </div>
      {isManager ? (
        <FormField
          id="c-limit"
          label="Límite de fiado (vacío = sin límite)"
          error={errors.creditLimit?.message}
        >
          <Input
            id="c-limit"
            inputMode="decimal"
            {...form.register('creditLimit')}
          />
        </FormField>
      ) : null}
      {isManager ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            id="c-discount"
            label="Descuento fijo (%)"
            error={errors.discountRate?.message}
          >
            <Input
              id="c-discount"
              inputMode="decimal"
              {...form.register('discountRate')}
            />
          </FormField>
          <FormField id="c-group" label="Grupo">
            <Select id="c-group" {...form.register('groupId')}>
              <option value="">Sin grupo</option>
              {groupList.data?.items.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField id="c-price-list" label="Lista de precios">
            <Select id="c-price-list" {...form.register('priceListId')}>
              <option value="">Precios normales</option>
              {priceLists.data?.items.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </Select>
          </FormField>
          <label className="flex items-center gap-2 self-end pb-2 text-sm">
            <input type="checkbox" {...form.register('wholesale')} />
            Siempre precio por mayor
          </label>
        </div>
      ) : null}
      <FormField
        id="c-birthday"
        label="Cumpleaños (opcional)"
        error={errors.birthday?.message}
      >
        <Input
          id="c-birthday"
          type="date"
          className="max-w-48"
          {...form.register('birthday')}
        />
      </FormField>
      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          className="mt-1"
          {...form.register('whatsappOptIn')}
        />
        El cliente acepta recibir avisos por WhatsApp (pedidos y recordatorios).
      </label>
      {!customer ? (
        <div className="space-y-1">
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              className="mt-1"
              {...form.register('consent')}
            />
            El cliente autoriza que se guarden sus datos personales para
            gestionar sus compras.
          </label>
          {errors.consent ? (
            <p role="alert" className="text-sm text-danger">
              {errors.consent.message}
            </p>
          ) : null}
        </div>
      ) : null}
    </FormDialog>
  );
}
