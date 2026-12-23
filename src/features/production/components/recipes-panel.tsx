'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useOrganization } from '@/components/providers/organization-context';
import { Badge } from '@/components/ui/data/badge';
import { Button } from '@/components/ui/button';
import { EmptyBlock, QueryState } from '@/components/ui/data/query-state';
import { Table, TD, TH, THead, TR } from '@/components/ui/data/table';
import { useApiMutation } from '@/lib/hooks/use-api-mutation';
import { fetchRecipes, productionPrefix, recipesKey, saveRecipe } from '../api';
import type { Recipe } from '../types';
import { RecipeDialog } from './recipe-dialog';

const trim = (value: string) =>
  value.includes('.') ? value.replace(/\.?0+$/, '') : value;

export function RecipesPanel() {
  const { organizationId, money } = useOrganization();
  const [archived, setArchived] = useState(false);
  const [editing, setEditing] = useState<Recipe | 'new' | null>(null);
  const params = { limit: 100, status: archived ? 'archived' : undefined };
  const query = useQuery({
    queryKey: recipesKey(organizationId, params),
    queryFn: ({ signal }) => fetchRecipes(organizationId, params, signal),
  });
  const toggle = useApiMutation({
    mutationFn: (r: Recipe) =>
      saveRecipe(organizationId, { archived: !r.archivedAt }, r.id),
    invalidate: [productionPrefix(organizationId)],
    successMessage: 'Receta actualizada',
  });

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant={archived ? 'primary' : 'outline'}
          size="sm"
          onClick={() => setArchived(!archived)}
        >
          {archived ? 'Viendo archivadas' : 'Ver archivadas'}
        </Button>
        <Button className="ml-auto" onClick={() => setEditing('new')}>
          Nueva receta
        </Button>
      </div>
      <QueryState
        query={query}
        isEmpty={(d) => d.items.length === 0}
        empty={
          <EmptyBlock
            title="Sin recetas"
            description="Una receta dice qué insumos y cuánto de cada uno hacen falta para producir un producto."
          />
        }
      >
        {(data) => (
          <Table>
            <THead>
              <TR>
                <TH>Producto</TH>
                <TH>Insumos por tanda</TH>
                <TH numeric>Rinde</TH>
                <TH numeric>Costo estimado c/u</TH>
                <TH numeric>Margen c/u</TH>
                <TH>
                  <span className="sr-only">Acciones</span>
                </TH>
              </TR>
            </THead>
            <tbody>
              {data.items.map((r) => (
                <TR key={r.id}>
                  <TD>
                    <span className="font-medium">{r.outputName}</span>{' '}
                    {r.archivedAt ? <Badge>Archivada</Badge> : null}
                    <span className="block text-xs text-muted-foreground">
                      {r.outputSku}
                    </span>
                  </TD>
                  <TD>
                    <span className="text-xs text-muted-foreground">
                      {r.ingredients
                        .map((i) => `${trim(i.quantity)} × ${i.name}`)
                        .join(', ')}
                    </span>
                  </TD>
                  <TD numeric>{trim(r.yield)}</TD>
                  <TD numeric>{money(r.estimatedUnitCost)}</TD>
                  <TD numeric>
                    {r.estimatedMargin ? money(r.estimatedMargin) : '—'}
                  </TD>
                  <TD>
                    <div className="flex justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setEditing(r)}
                      >
                        Editar
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={toggle.isPending}
                        onClick={() => toggle.mutate(r)}
                      >
                        {r.archivedAt ? 'Restaurar' : 'Archivar'}
                      </Button>
                    </div>
                  </TD>
                </TR>
              ))}
            </tbody>
          </Table>
        )}
      </QueryState>
      <p className="text-xs text-muted-foreground">
        El costo estimado usa el costo de catálogo de cada insumo. Al producir
        se usa el costo promedio real que tienes en el almacén.
      </p>
      <RecipeDialog editing={editing} onClose={() => setEditing(null)} />
    </div>
  );
}
