import { api } from '@/lib/api/client';
import { fetchAllPages } from '@/lib/api/paging';
import type {
  ExpenseCategory,
  ListParams,
  Page,
  PaymentMethod,
  Role,
  Warehouse,
} from '@/lib/api/types';
import type { Invitation, Member, OrganizationSettings } from './types';

const base = (o: string) => `/organizations/${o}`;

export const settingsPrefix = (o: string) =>
  ['organizations', o, 'settings'] as const;
export const settingsKey = (o: string, part: string, params?: unknown) =>
  [...settingsPrefix(o), part, params ?? {}] as const;

export const fetchSettings = (o: string, signal?: AbortSignal) =>
  api.get<OrganizationSettings>(`${base(o)}/settings`, { signal });

export const updateSettings = (o: string, body: Record<string, unknown>) =>
  api.patch<OrganizationSettings>(`${base(o)}/settings`, { body });

export const saveBranch = (
  o: string,
  body: Record<string, unknown>,
  id?: string,
) =>
  id
    ? api.patch<unknown>(`${base(o)}/branches/${id}`, { body })
    : api.post<unknown>(`${base(o)}/branches`, { body });

export const createWarehouse = (
  o: string,
  body: { branchId: string; name: string; code: string },
) => api.post<Warehouse>(`${base(o)}/warehouses`, { body });

export const fetchWarehouses = (
  o: string,
  params: ListParams,
  signal?: AbortSignal,
) =>
  api.get<Page<Warehouse>>(`${base(o)}/warehouses`, {
    query: { ...params },
    signal,
  });

export const fetchPaymentMethods = (o: string, signal?: AbortSignal) =>
  fetchAllPages<PaymentMethod>(`${base(o)}/payment-methods`, {}, signal);

export const savePaymentMethod = (
  o: string,
  body: Record<string, unknown>,
  id?: string,
) =>
  id
    ? api.patch<PaymentMethod>(`${base(o)}/payment-methods/${id}`, { body })
    : api.post<PaymentMethod>(`${base(o)}/payment-methods`, { body });

export const fetchExpenseCategories = (o: string, signal?: AbortSignal) =>
  fetchAllPages<ExpenseCategory>(`${base(o)}/expense-categories`, {}, signal);

export const saveExpenseCategory = (
  o: string,
  body: Record<string, unknown>,
  id?: string,
) =>
  id
    ? api.patch<ExpenseCategory>(`${base(o)}/expense-categories/${id}`, {
        body,
      })
    : api.post<ExpenseCategory>(`${base(o)}/expense-categories`, { body });

export const fetchMembers = (o: string, signal?: AbortSignal) =>
  fetchAllPages<Member>(`${base(o)}/members`, {}, signal);

export const fetchInvitations = (o: string, signal?: AbortSignal) =>
  fetchAllPages<Invitation>(`${base(o)}/invitations`, {}, signal);

export interface MembershipBody {
  role: Exclude<Role, 'OWNER'>;
  allBranches: boolean;
  branchIds: string[];
  permissions: string[];
}

export const inviteMember = (
  o: string,
  body: MembershipBody & { email: string },
) =>
  api.post<{ id: string; expiresAt: string }>(`${base(o)}/invitations`, {
    body,
  });

export const revokeInvitation = (o: string, id: string) =>
  api.post<{ revoked: boolean }>(`${base(o)}/invitations/${id}/revoke`, {
    body: {},
  });

export const updateMember = (
  o: string,
  id: string,
  body: MembershipBody & { revoked?: boolean },
) => api.patch<unknown>(`${base(o)}/members/${id}`, { body });

export interface BackupFile {
  name: string;
  size: number;
  createdAt: string;
}
export interface BackupStatus {
  enabled: boolean;
  items: BackupFile[];
}
export const fetchBackups = (o: string, signal?: AbortSignal) =>
  api.get<BackupStatus>(`${base(o)}/backups`, { signal });
export const createBackup = (o: string) =>
  api.post<{ items: BackupFile[] }>(`${base(o)}/backups`, { body: {} });
export const backupUrl = (o: string, name: string) =>
  `/api/bff${base(o)}/backups/file/${encodeURIComponent(name)}`;

export interface WhatsappStatus {
  configured: boolean;
  connected: boolean;
  state: 'stopped' | 'connecting' | 'qr' | 'connected' | 'unreachable';
  phone: string | null;
  qr: string | null;
  usage: { sentToday: number; dailyLimit: number } | null;
  orderUpdates: boolean;
  debtReminders: boolean;
  receipts: boolean;
  ownerAlerts: boolean;
}
export interface WhatsappNotification {
  id: string;
  kind:
    | 'ORDER_DISPATCH'
    | 'DEBT_REMINDER'
    | 'SALE_RECEIPT'
    | 'OWNER_ALERT'
    | 'ORDER_STATUS'
    | 'INSTALLMENT'
    | 'BIRTHDAY'
    | 'SUPPLIER_ORDER'
    | 'AUTO_REPLY';
  status: 'SENT' | 'FAILED';
  error: string | null;
  customerName: string;
  createdAt: string;
}

export const fetchWhatsappStatus = (o: string, signal?: AbortSignal) =>
  api.get<WhatsappStatus>(`${base(o)}/whatsapp/status`, { signal });
export const linkWhatsapp = (o: string) =>
  api.post<WhatsappStatus>(`${base(o)}/whatsapp/link`, { body: {} });
export const unlinkWhatsapp = (o: string) =>
  api.post<WhatsappStatus>(`${base(o)}/whatsapp/unlink`, { body: {} });
export const fetchWhatsappNotifications = (o: string, signal?: AbortSignal) =>
  api.get<{ items: WhatsappNotification[] }>(
    `${base(o)}/whatsapp/notifications`,
    { signal },
  );
export const sendDebtReminders = (o: string) =>
  api.post<{ sent: number; failed: number; pending: boolean }>(
    `${base(o)}/whatsapp/debt-reminders`,
    { body: {} },
  );

export interface TwoFactorStatus {
  available: boolean;
  enabled: boolean;
  recoveryCodesLeft: number;
}
export const fetchTwoFactor = (signal?: AbortSignal) =>
  api.get<TwoFactorStatus>('/me/two-factor', { signal });
export const setupTwoFactor = () =>
  api.post<{ secret: string; otpauthUrl: string }>('/me/two-factor/setup', {
    body: {},
  });
export const enableTwoFactor = (code: string) =>
  api.post<{ recoveryCodes: string[] }>('/me/two-factor/enable', {
    body: { code },
  });
export const disableTwoFactor = (password: string, code: string) =>
  api.post<void>('/me/two-factor/disable', { body: { password, code } });

export interface Coupon {
  id: string;
  code: string;
  percent: string;
  validFrom: string | null;
  validUntil: string | null;
  maxUses: number | null;
  uses: number;
  archivedAt: string | null;
}
export const fetchCoupons = (o: string, signal?: AbortSignal) =>
  api.get<{ items: Coupon[] }>(`${base(o)}/coupons`, { signal });
export const createCoupon = (o: string, body: Record<string, unknown>) =>
  api.post<Coupon>(`${base(o)}/coupons`, { body });
export const archiveCoupon = (o: string, id: string, archived: boolean) =>
  api.patch<Coupon>(`${base(o)}/coupons/${id}`, { body: { archived } });
export const sendBirthdays = (o: string) =>
  api.post<{ sent: number; failed: number }>(`${base(o)}/whatsapp/birthdays`, {
    body: {},
  });
export const sendInstallmentReminders = (o: string) =>
  api.post<{ sent: number; failed: number }>(
    `${base(o)}/whatsapp/installment-reminders`,
    { body: {} },
  );
