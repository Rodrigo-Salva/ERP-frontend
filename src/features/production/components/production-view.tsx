'use client';

import { Tabs } from '@/components/ui/data/tabs';
import { PageHeader } from '@/components/ui/page-header';
import { RecipesPanel } from './recipes-panel';
import { RunPanel } from './run-panel';

export function ProductionView() {
  return (
    <>
      <PageHeader
        title="Producción"
        description="Convierte insumos en producto terminado con una receta: descuenta el stock de los insumos y calcula el costo real."
      />
      <Tabs
        tabs={[
          { key: 'run', label: 'Producir', content: <RunPanel /> },
          { key: 'recipes', label: 'Recetas', content: <RecipesPanel /> },
        ]}
      />
    </>
  );
}
