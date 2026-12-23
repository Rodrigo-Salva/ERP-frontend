'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useOrganization } from '@/components/providers/organization-context';
import { Button } from '@/components/ui/button';
import { EmptyBlock, QueryState } from '@/components/ui/data/query-state';
import { Pagination } from '@/components/ui/data/pagination';
import { Table, TD, TH, THead, TR } from '@/components/ui/data/table';
import { FormField } from '@/components/ui/forms/form-field';
import { Input } from '@/components/ui/forms/input';
import { Select } from '@/components/ui/forms/select';
import { multiplyDecimal } from '@/lib/decimal';
import { useApiMutation } from '@/lib/hooks/use-api-mutation';
import { useIdempotency } from '@/lib/hooks/use-idempotency';
import { useWarehouses } from '@/lib/queries/reference';
import { quantity as quantitySchema } from '@/lib/schemas/common';
import {
  fetchRecipes,
  fetchRuns,
  produce,
  productionPrefix,
  recipesKey,
  runsKey,
} from '../api';

const LIMIT = 10;
const trim = (value: string) =>
  value.includes('.') ? value.replace(/\.?0+$/, '') : value;

export function RunPanel() {
  const { organizationId, money, dateTime } = useOrganization();
  const warehouses = useWarehouses(organizationId);
  const idem = useIdempotency();
  const [recipeId, setRecipeId] = useState('');
  const [warehouseChoice, setWarehouseChoice] = useState('');
  const [batches, setBatches] = useState('1');
  const [note, setNote] = useState('');
  const [page, setPage] = useState(1);

  const recipeParams = { limit: 100 };
  const recipes = useQuery({
    queryKey: recipesKey(organizationId, recipeParams),
    queryFn: ({ signal }) => fetchRecipes(organizationId, recipeParams, signal),
  });
  const runParams = { page, limit: LIMIT };
  const runs = useQuery({
    queryKey: runsKey(organizationId, runParams),
    queryFn: ({ signal }) => fetchRuns(organizationId, runParams, signal),
  });

  const recipe = recipes.data?.items.find((r) => r.id === recipeId);
  const warehouseId = warehouseChoice || warehouses.data?.[0]?.id || '';
  const validBatches = quantitySchema.safeParse(batches).success;
  const made =
    recipe && validBatches ? multiplyDecimal(recipe.yield, batches) : null;

  const mutation = useApiMutation({
    mutationFn: () => {
      const body = {
        recipeId,
        warehouseId,
        batches: batches.trim(),
        ...(note.trim() ? { note: note.trim() } : {}),
      };
      return produce(organizationId, body, idem.keyFor(body));
    },
    invalidate: [
      productionPrefix(organizationId),
      ['organizations', organizationId, 'inventory'],
    ],
    successMessage: (run) =>
      `Producción registrada: ${trim(run.quantity)} × ${run.outputName}, costo ${money(run.totalCost)}`,
    onSuccess: () => {
      idem.renew();
      setNote('');
      setPage(1);
    },
  });

  return (
    <div className="space-y-6">
      <section className="space-y-3 rounded-md border border-border p-4">
        <h2 className="text-base font-semibold">Nueva producción</h2>
        <QueryState
          query={recipes}
          isEmpty={(d) => d.items.length === 0}
          empty={
            <EmptyBlock
              title="Aún no hay recetas"
              description="Crea una en la pestaña Recetas para poder producir."
            />
          }
        >
          {(data) => (
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-3">
                <FormField id="run-recipe" label="Receta">
                  <Select
                    id="run-recipe"
                    value={recipeId}
                    onChange={(e) => setRecipeId(e.target.value)}
                  >
                    <option value="">Elige qué producir…</option>
                    {data.items.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.outputName}
                      </option>
                    ))}
                  </Select>
                </FormField>
                <FormField id="run-warehouse" label="Almacén">
                  <Select
                    id="run-warehouse"
                    value={warehouseId}
                    onChange={(e) => setWarehouseChoice(e.target.value)}
                  >
                    {warehouses.data?.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </Select>
                </FormField>
                <FormField
                  id="run-batches"
                  label="Tandas"
                  error={
                    validBatches
                      ? undefined
                      : 'Ingresa una cantidad mayor que cero'
                  }
                >
                  <Input
                    id="run-batches"
                    inputMode="decimal"
                    value={batches}
                    onChange={(e) => setBatches(e.target.value)}
                    className="text-right"
                  />
                </FormField>
              </div>
              {recipe && made ? (
                <div className="rounded-md bg-muted/40 p-3 text-sm">
                  <p>
                    Producirás <strong>{trim(made)}</strong> {recipe.outputName}{' '}
                    (costo estimado{' '}
                    {money(multiplyDecimal(recipe.estimatedUnitCost, made))}).
                  </p>
                  <ul className="mt-1 list-disc pl-5 text-muted-foreground">
                    {recipe.ingredients.map((i) => (
                      <li key={i.variantId}>
                        {trim(multiplyDecimal(i.quantity, batches))} × {i.name}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Costo estimado por unidad: {money(recipe.estimatedUnitCost)}
                    , con el costo de catálogo. El costo real se calcula al
                    producir con el costo promedio de tus insumos.
                  </p>
                </div>
              ) : null}
              <Input
                aria-label="Nota de la producción"
                placeholder="Nota (opcional)"
                maxLength={300}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
              <Button
                onClick={() => mutation.mutate()}
                disabled={
                  mutation.isPending ||
                  !recipeId ||
                  !warehouseId ||
                  !validBatches
                }
              >
                {mutation.isPending ? 'Produciendo…' : 'Producir'}
              </Button>
            </div>
          )}
        </QueryState>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold">Producciones recientes</h2>
        <QueryState
          query={runs}
          isEmpty={(d) => d.items.length === 0}
          empty={<EmptyBlock title="Todavía no se produjo nada" />}
        >
          {(data) => (
            <>
              <Table>
                <THead>
                  <TR>
                    <TH>Fecha</TH>
                    <TH>Producto</TH>
                    <TH numeric>Cantidad</TH>
                    <TH numeric>Costo total</TH>
                    <TH numeric>Costo c/u</TH>
                    <TH>Hecho por</TH>
                  </TR>
                </THead>
                <tbody>
                  {data.items.map((r) => (
                    <TR key={r.id}>
                      <TD>{dateTime(r.createdAt)}</TD>
                      <TD>
                        <span className="font-medium">{r.outputName}</span>
                        <span className="block text-xs text-muted-foreground">
                          {r.warehouseName}
                          {r.note ? ` · ${r.note}` : ''}
                        </span>
                      </TD>
                      <TD numeric>{trim(r.quantity)}</TD>
                      <TD numeric>{money(r.totalCost)}</TD>
                      <TD numeric>{money(r.unitCost)}</TD>
                      <TD>{r.actorName}</TD>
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
      </section>
    </div>
  );
}
