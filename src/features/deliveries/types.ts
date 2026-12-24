import type { Decimal } from '@/lib/api/types';

export type DeliveryStage = 'PENDING' | 'ASSIGNED' | 'ON_THE_WAY';
export type DeliveryEventKind =
  'ASSIGNED' | 'ON_THE_WAY' | 'FAILED' | 'DELIVERED' | 'CANCELLED';

export interface Courier {
  id: string;
  name: string;
  phone: string | null;
  archivedAt: string | null;
  /** Pedidos a domicilio abiertos que lleva ahora. */
  openOrders: number;
}

export interface Delivery {
  id: string;
  stage: DeliveryStage;
  customerName: string;
  customerPhone: string | null;
  address: string | null;
  note: string | null;
  dueDate: string | null;
  lines: Array<{ name: string; quantity: string }>;
  total: Decimal;
  deposited: Decimal;
  /** Lo que el repartidor cobra al entregar. */
  toCollect: Decimal;
  courierId: string | null;
  courierName: string | null;
  courierPhone: string | null;
  assignedAt: string | null;
  onTheWayAt: string | null;
  attempts: number;
  createdAt: string;
}

export interface DeliveryEvent {
  id: string;
  kind: DeliveryEventKind;
  note: string | null;
  courierName: string | null;
  actorName: string;
  createdAt: string;
}
