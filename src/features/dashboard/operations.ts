import type { Operations } from './types';

export type OperationKey =
  'appointments' | 'deliveries' | 'attendance' | 'production' | 'payables';

/** Módulos del menú de los que sale cada tarjeta. */
export type OperationModule =
  'appointments' | 'deliveries' | 'payroll' | 'production' | 'purchases';

export interface OperationCard {
  key: OperationKey;
  label: string;
  value: string;
  hint: string;
  /** Pantalla a la que lleva la tarjeta, sin el prefijo de la tienda. */
  path: string;
}

interface Context {
  canSell: boolean;
  isManager: boolean;
  enabled: (module: OperationModule) => boolean;
  /** Hora local de la tienda para un instante ISO. */
  time: (iso: string) => string;
  money: (value: string) => string;
}

const plural = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

/** Tarjetas de lo operativo del día; cada una solo si el módulo está encendido y el rol puede verla. */
export function operationCards(
  ops: Operations | undefined,
  ctx: Context,
): OperationCard[] {
  if (!ops) return [];
  const cards: OperationCard[] = [];

  if (ctx.canSell && ctx.enabled('appointments')) {
    const a = ops.appointments;
    const parts = [
      a.today === 0
        ? 'Sin citas hoy'
        : `${plural(a.today, 'cita', 'citas')} hoy`,
    ];
    if (a.unpaid > 0)
      parts.push(`${plural(a.unpaid, 'atendida', 'atendidas')} sin cobrar`);
    if (a.next)
      parts.push(
        `Próxima ${ctx.time(a.next.startsAt)}: ${a.next.customerName} (${a.next.serviceName})`,
      );
    cards.push({
      key: 'appointments',
      label: 'Citas por atender',
      value: String(a.pending),
      hint: parts.join(' · '),
      path: 'appointments',
    });
  }

  if (ctx.canSell && ctx.enabled('deliveries')) {
    const d = ops.deliveries;
    cards.push({
      key: 'deliveries',
      label: 'Pedidos por asignar',
      value: String(d.pending),
      hint: `${plural(d.assigned, 'asignado', 'asignados')} · ${d.onTheWay} en camino`,
      path: 'deliveries',
    });
  }

  if (ctx.isManager && ctx.enabled('payroll') && ops.attendance) {
    const t = ops.attendance;
    const parts = [
      plural(t.absent, 'falta', 'faltas'),
      `${t.notMarked} sin anotar`,
    ];
    if (t.late > 0) parts.push(plural(t.late, 'tardanza', 'tardanzas'));
    cards.push({
      key: 'attendance',
      label: 'Asistencia de hoy',
      value: `${t.present} de ${t.employees}`,
      hint: `Presentes · ${parts.join(' · ')}`,
      path: 'payroll',
    });
  }

  if (ctx.isManager && ctx.enabled('production') && ops.production) {
    const p = ops.production;
    const units = Number(p.unitsToday);
    cards.push({
      key: 'production',
      label: 'Producción de hoy',
      value: String(p.runsToday),
      hint:
        p.runsToday === 0
          ? 'Aún no se produjo nada hoy'
          : `${plural(units, 'unidad producida', 'unidades producidas')}`,
      path: 'production',
    });
  }

  if (ctx.isManager && ctx.enabled('purchases') && ops.payables) {
    const p = ops.payables;
    const late = /[1-9]/.test(p.overdue);
    cards.push({
      key: 'payables',
      label: 'Por pagar a proveedores',
      value: ctx.money(p.total),
      hint: late
        ? `Vencido ${ctx.money(p.overdue)} · ${plural(p.overdueSuppliers, 'proveedor', 'proveedores')} con pago vencido`
        : `${plural(p.suppliers, 'proveedor', 'proveedores')} · nada vencido`,
      path: 'purchases',
    });
  }
  return cards;
}
