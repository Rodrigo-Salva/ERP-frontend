import type { Metadata } from 'next';
import { ProductionView } from '@/features/production';
import { MANAGEMENT, requireRole } from '@/server/guards';

export const metadata: Metadata = { title: 'Producción' };

export default async function ProductionPage({
  params,
}: PageProps<'/[organizationId]/production'>) {
  await requireRole((await params).organizationId, MANAGEMENT, 'production');
  return <ProductionView />;
}
