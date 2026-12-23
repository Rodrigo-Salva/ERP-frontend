import type { Metadata } from 'next';
import { AppointmentsView } from '@/features/appointments';
import { requireRole, SELLING } from '@/server/guards';

export const metadata: Metadata = { title: 'Citas' };

export default async function AppointmentsPage({
  params,
}: PageProps<'/[organizationId]/appointments'>) {
  await requireRole((await params).organizationId, SELLING, 'appointments');
  return <AppointmentsView />;
}
