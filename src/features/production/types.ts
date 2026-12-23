import type { Decimal } from '@/lib/api/types';

export interface RecipeIngredient {
  variantId: string;
  sku: string;
  name: string;
  /** Cantidad por tanda. */
  quantity: Decimal;
  unitCost: Decimal;
}

export interface Recipe {
  id: string;
  outputVariantId: string;
  outputSku: string;
  outputName: string;
  price: Decimal | null;
  /** Unidades que rinde una tanda. */
  yield: Decimal;
  note: string | null;
  archivedAt: string | null;
  ingredients: RecipeIngredient[];
  estimatedUnitCost: Decimal;
  estimatedMargin: Decimal | null;
}

export interface ProductionRun {
  id: string;
  outputSku: string;
  outputName: string;
  warehouseName: string;
  actorName: string;
  batches: Decimal;
  quantity: Decimal;
  totalCost: Decimal;
  unitCost: Decimal;
  note: string | null;
  createdAt: string;
  consumed: Array<{
    variantId: string;
    sku: string;
    name: string;
    quantity: Decimal;
    cost: Decimal;
  }>;
}
