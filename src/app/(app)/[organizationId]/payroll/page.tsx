import type { Metadata } from 'next';
import { PayrollView } from '@/features/payroll';
import { MANAGEMENT, requireRole } from '@/server/guards';

export const metadata: Metadata = { title: 'Personal y sueldos' };

export default async function PayrollPage({
  params,
}: PageProps<'/[organizationId]/payroll'>) {
  await requireRole((await params).organizationId, MANAGEMENT, 'payroll');
  return <PayrollView />;
}
