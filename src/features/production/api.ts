import { api } from '@/lib/api/client';
import type { ListParams, Page } from '@/lib/api/types';
import type { ProductionRun, Recipe } from './types';

const base = (o: string) => `/organizations/${o}`;

export const productionPrefix = (o: string) =>
  ['organizations', o, 'production'] as const;
export const recipesKey = (o: string, params?: unknown) =>
  [...productionPrefix(o), 'recipes', params ?? {}] as const;
export const runsKey = (o: string, params?: unknown) =>
  [...productionPrefix(o), 'runs', params ?? {}] as const;

export const fetchRecipes = (
  o: string,
  params: ListParams,
  signal?: AbortSignal,
) =>
  api.get<Page<Recipe>>(`${base(o)}/recipes`, {
    query: { ...params },
    signal,
  });

export interface RecipeBody {
  outputVariantId?: string;
  yield?: string;
  note?: string | null;
  ingredients?: Array<{ variantId: string; quantity: string }>;
  archived?: boolean;
}

export const saveRecipe = (o: string, body: RecipeBody, id?: string) =>
  id
    ? api.patch<Recipe>(`${base(o)}/recipes/${id}`, { body })
    : api.post<Recipe>(`${base(o)}/recipes`, { body });

export const fetchRuns = (
  o: string,
  params: ListParams,
  signal?: AbortSignal,
) =>
  api.get<Page<ProductionRun>>(`${base(o)}/production-runs`, {
    query: { ...params },
    signal,
  });

export interface ProduceBody {
  recipeId: string;
  warehouseId: string;
  batches: string;
  note?: string;
}

export const produce = (o: string, body: ProduceBody, idempotencyKey: string) =>
  api.post<ProductionRun>(`${base(o)}/production-runs`, {
    body,
    idempotencyKey,
  });
