import type { Metadata } from 'next';
import { DeliveriesView } from '@/features/deliveries';
import { requireRole, SELLING } from '@/server/guards';

export const metadata: Metadata = { title: 'Reparto' };

export default async function DeliveriesPage({
  params,
}: PageProps<'/[organizationId]/deliveries'>) {
  await requireRole((await params).organizationId, SELLING, 'deliveries');
  return <DeliveriesView />;
}
