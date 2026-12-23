'use client';

import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useOrganization } from '@/components/providers/organization-context';
import { VariantPicker } from '@/components/shared/variant-picker';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/forms/form-field';
import { Input } from '@/components/ui/forms/input';
import { FormDialog } from '@/components/ui/overlays/form-dialog';
import { useApiMutation } from '@/lib/hooks/use-api-mutation';
import { quantity } from '@/lib/schemas/common';
import { productionPrefix, saveRecipe } from '../api';
import type { Recipe } from '../types';

interface Line {
  variantId: string;
  label: string;
  quantity: string;
}

/** Alta y edición de una receta: producto terminado, rendimiento e insumos por tanda. */
export function RecipeDialog({
  editing,
  onClose,
}: {
  editing: Recipe | 'new' | null;
  onClose: () => void;
}) {
  // El formulario se monta al abrir, así cada receta arranca con sus propios valores.
  return editing === null ? null : (
    <RecipeForm
      key={editing === 'new' ? 'new' : editing.id}
      recipe={editing === 'new' ? null : editing}
      onClose={onClose}
    />
  );
}

function RecipeForm({
  recipe,
  onClose,
}: {
  recipe: Recipe | null;
  onClose: () => void;
}) {
  const { organizationId } = useOrganization();
  const [output, setOutput] = useState<{ id: string; label: string } | null>(
    recipe ? { id: recipe.outputVariantId, label: recipe.outputName } : null,
  );
  const [yieldText, setYieldText] = useState(recipe?.yield ?? '1');
  const [note, setNote] = useState(recipe?.note ?? '');
  const [lines, setLines] = useState<Line[]>(
    recipe?.ingredients.map((i) => ({
      variantId: i.variantId,
      label: i.name,
      quantity: i.quantity,
    })) ?? [],
  );

  const valid =
    output !== null &&
    quantity.safeParse(yieldText).success &&
    lines.length > 0 &&
    lines.every((l) => quantity.safeParse(l.quantity).success);

  const mutation = useApiMutation({
    mutationFn: () => {
      const body = {
        yield: yieldText.trim(),
        note: note.trim() || null,
        ingredients: lines.map((l) => ({
          variantId: l.variantId,
          quantity: l.quantity.trim(),
        })),
      };
      return recipe
        ? saveRecipe(organizationId, body, recipe.id)
        : saveRecipe(
            organizationId,
            { ...body, outputVariantId: output!.id },
            undefined,
          );
    },
    invalidate: [productionPrefix(organizationId)],
    successMessage: recipe ? 'Receta actualizada' : 'Receta creada',
    onSuccess: onClose,
  });

  const patch = (variantId: string, changes: Partial<Line>) =>
    setLines(
      lines.map((l) => (l.variantId === variantId ? { ...l, ...changes } : l)),
    );

  return (
    <FormDialog
      open
      onClose={onClose}
      title={recipe ? 'Editar receta' : 'Nueva receta'}
      description="Indica cuántas unidades rinde una tanda y cuánto de cada insumo se gasta en ella."
      pending={mutation.isPending}
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) mutation.mutate();
      }}
    >
      <div className="space-y-2">
        <span className="text-sm font-medium">Producto terminado</span>
        {recipe ? (
          <p className="text-sm">{recipe.outputName}</p>
        ) : output ? (
          <p className="flex items-center gap-2 text-sm">
            {output.label}
            <Button variant="ghost" size="sm" onClick={() => setOutput(null)}>
              Cambiar
            </Button>
          </p>
        ) : (
          <VariantPicker
            placeholder="Busca el producto que vas a producir"
            onPick={(v) => setOutput({ id: v.id, label: v.label })}
          />
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          id="r-yield"
          label="Unidades que rinde una tanda"
          error={
            quantity.safeParse(yieldText).success
              ? undefined
              : 'Ingresa una cantidad mayor que cero'
          }
        >
          <Input
            id="r-yield"
            inputMode="decimal"
            value={yieldText}
            onChange={(e) => setYieldText(e.target.value)}
            className="text-right"
          />
        </FormField>
        <FormField id="r-note" label="Nota (opcional)">
          <Input
            id="r-note"
            maxLength={300}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </FormField>
      </div>

      <div className="space-y-2">
        <span className="text-sm font-medium">Insumos por tanda</span>
        <VariantPicker
          placeholder="Agrega un insumo"
          onPick={(v) =>
            setLines((current) =>
              current.some((l) => l.variantId === v.id) || v.id === output?.id
                ? current
                : [
                    ...current,
                    { variantId: v.id, label: v.label, quantity: '1' },
                  ],
            )
          }
        />
        {lines.map((line) => (
          <div
            key={line.variantId}
            className="grid items-center gap-2 sm:grid-cols-[1fr_7rem_2rem]"
          >
            <span className="text-sm">{line.label}</span>
            <Input
              aria-label={`Cantidad de ${line.label}`}
              inputMode="decimal"
              value={line.quantity}
              aria-invalid={!quantity.safeParse(line.quantity).success}
              onChange={(e) =>
                patch(line.variantId, { quantity: e.target.value })
              }
              className="text-right"
            />
            <Button
              variant="ghost"
              size="sm"
              aria-label={`Quitar ${line.label}`}
              onClick={() =>
                setLines(lines.filter((l) => l.variantId !== line.variantId))
              }
            >
              <Trash2 aria-hidden className="size-4" />
            </Button>
          </div>
        ))}
        {lines.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Agrega al menos un insumo.
          </p>
        ) : null}
      </div>
    </FormDialog>
  );
}
