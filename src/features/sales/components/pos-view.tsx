'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useReducer, useState } from 'react';
import { ShoppingBag } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/data/badge';
import { useOrganization } from '@/components/providers/organization-context';
import { Input } from '@/components/ui/forms/input';
import { Select } from '@/components/ui/forms/select';
import { useToast } from '@/components/ui/overlays/toast';
import { ErrorBlock, LoadingBlock } from '@/components/ui/data/query-state';
import { PageHeader } from '@/components/ui/page-header';
import type { CashSession } from '@/lib/queries/cash';
import {
  useCustomers,
  usePaymentMethods,
  useWarehouses,
} from '@/lib/queries/reference';
import {
  cancelSale,
  createDraft,
  createQuote,
  quotesKey,
  type Layaway,
} from '../api';
import { cartReducer, fixedDiscountOf } from '../cart';
import { isConnectionError } from '../offline';
import { estimateTotal, readCatalog, refreshCatalog } from '../offline-catalog';
import { useOfflineSales } from '../offline-hooks';
import type { Quote, Sale } from '../types';
import { CartPanel } from './cart-panel';
import { useHeldSales, type HeldSale } from '../held';
import { CheckoutDialog } from './checkout-dialog';
import {
  APPROVAL_REQUIRED,
  ApprovalDialog,
} from '@/components/ui/overlays/approval-dialog';
import { ApiError } from '@/lib/api/errors';
import { HeldSales } from './held-sales';
import { CatalogOrdersDialog } from './catalog-orders-dialog';
import { GiftCardsDialog } from './gift-cards-dialog';
import { LayawaysDialog } from './layaways-dialog';
import { OfflineCheckoutDialog } from './offline-checkout-dialog';
import { PendingSalesDialog } from './pending-sales-dialog';
import { isOpenQuote, QuotesDialog } from './quotes-dialog';
import { ProductSearch } from './product-search';
import { ReceiptDialog } from './receipt-view';

/** Punto de venta: arma el carrito, crea el borrador en el servidor y cobra. */
export function PosView({ session }: { session: CashSession }) {
  const { organizationId } = useOrganization();
  const toast = useToast();
  const warehouses = useWarehouses(organizationId);
  const customers = useCustomers(organizationId);
  const [cart, dispatch] = useReducer(cartReducer, []);
  const [customerId, setCustomerId] = useState('');
  const [coupon, setCoupon] = useState('');
  /** Descuento de monto fijo sobre toda la venta. */
  const [fixedDiscount, setFixedDiscount] = useState('');
  /** Cotización abierta de la que sale esta venta; se acepta al cobrar. */
  const [quoteId, setQuoteId] = useState('');
  const [draft, setDraft] = useState<Sale | null>(null);
  const [receiptId, setReceiptId] = useState<string | null>(null);
  const [layaways, setLayaways] = useState(false);
  const [giftCards, setGiftCards] = useState(false);
  const [webOrders, setWebOrders] = useState(false);
  /** Separado que se está entregando con esta venta. */
  const [delivering, setDelivering] = useState<Layaway | null>(null);

  const held = useHeldSales(`${organizationId}:${session.branchId}`);

  function hold() {
    if (cart.length === 0) return;
    const customer = customers.data?.find((c) => c.id === customerId);
    held.add({ lines: cart, customerId, customerName: customer?.name });
    dispatch({ type: 'clear' });
    setCustomerId('');
    setCoupon('');
    setFixedDiscount('');
    setQuoteId('');
  }

  // Si hay una venta a medias, se guarda antes para no perderla.
  function resume(sale: HeldSale) {
    held.remove(sale.id);
    hold();
    dispatch({ type: 'load', lines: sale.lines });
    setCustomerId(sale.customerId);
  }

  const queryClient = useQueryClient();
  const [quotes, setQuotes] = useState<{ initial: Quote | null } | null>(null);

  const quote = useMutation({
    mutationFn: () =>
      createQuote(organizationId, {
        warehouseId: warehouse!.id,
        customerId: customerId || undefined,
        lines: cartLines(),
      }),
    onSuccess: (created) => {
      void queryClient.invalidateQueries({
        queryKey: quotesKey(organizationId),
      });
      setQuotes({
        initial: {
          ...created,
          customer: customers.data?.find((c) => c.id === created.customerId),
        },
      });
    },
    onError: (error) => toast.error(error.message),
  });

  function loadQuote(selected: Quote) {
    setQuotes(null);
    hold(); // no se pierde la venta que estaba a medias
    dispatch({
      type: 'load',
      lines: selected.lines.map((l) => ({
        variantId: l.variantId,
        presentationId: l.presentationId,
        factor: l.presentationId ? l.factor : undefined,
        sku: l.sku,
        name: l.name,
        price: l.price,
        quantity: l.quantity,
        discountRate: l.discountRate,
      })),
    });
    setCustomerId(selected.customerId ?? '');
    setQuoteId(isOpenQuote(selected) ? selected.id : '');
  }

  function deliver(selected: Layaway) {
    hold(); // no se pierde la venta que estaba a medias
    dispatch({
      type: 'load',
      lines: selected.lines.map((l) => ({
        variantId: l.variantId,
        presentationId: l.presentationId ?? undefined,
        sku: l.sku,
        name: l.name,
        price: l.price,
        quantity: l.quantity,
        discountRate: l.discountRate,
      })),
    });
    setCustomerId(selected.customerId);
    setDelivering(selected);
  }

  function cartLines() {
    return cart.map((l) => ({
      variantId: l.variantId,
      presentationId: l.presentationId,
      quantity: l.quantity,
      discountRate: l.discountRate,
    }));
  }

  const warehouse = warehouses.data?.find(
    (w) => w.branchId === session.branchId,
  );

  const [askPin, setAskPin] = useState(false);
  const prepare = useMutation({
    mutationFn: (pin?: string) =>
      createDraft(organizationId, {
        ...(pin ? { approvalPin: pin } : {}),
        warehouseId: warehouse!.id,
        cashSessionId: session.id,
        customerId: customerId || undefined,
        couponCode: coupon.trim() || undefined,
        totalDiscount: fixedDiscountOf(fixedDiscount),
        quoteId: quoteId || undefined,
        lines: cartLines(),
      }),
    onSuccess: (sale) => {
      setAskPin(false);
      setDraft(sale);
    },
    onError: (error) => {
      if (error instanceof ApiError && error.code === APPROVAL_REQUIRED) {
        // Un descuento mayor al permitido: un encargado lo aprueba con su PIN.
        setAskPin(true);
        toast.error(error.message);
      } else if (isConnectionError(error)) {
        toast.error(
          'Sin conexión con el servidor: puedes cobrar y se enviará después.',
        );
        setOfflineCheckout(true);
      } else toast.error(error.message);
    },
  });

  // Ventas sin conexión: el catálogo y los métodos de pago quedan guardados mientras hay Internet.
  usePaymentMethods(organizationId);
  const offline = useOfflineSales(organizationId);
  const [offlineCheckout, setOfflineCheckout] = useState(false);
  const [pendingOpen, setPendingOpen] = useState(false);
  const warehouseId = warehouse?.id;
  useEffect(() => {
    if (!offline.online || !warehouseId) return;
    void refreshCatalog(organizationId, warehouseId).catch(() => undefined);
  }, [offline.online, organizationId, warehouseId]);

  function checkout() {
    if (!offline.online) setOfflineCheckout(true);
    else prepare.mutate();
  }

  function saveOffline(payment: { methodId: string; reference?: string }) {
    const tax = warehouse ? readCatalog(organizationId, warehouse.id) : null;
    offline.enqueue({
      draft: {
        warehouseId: warehouse!.id,
        cashSessionId: session.id,
        customerId: customerId || undefined,
        couponCode: coupon.trim() || undefined,
        totalDiscount: fixedDiscountOf(fixedDiscount),
        quoteId: quoteId || undefined,
        lines: cartLines(),
      },
      payment,
      estimatedTotal: tax ? estimateTotal(cart, tax) : '0',
    });
    setOfflineCheckout(false);
    dispatch({ type: 'clear' });
    setCustomerId('');
    setCoupon('');
    setFixedDiscount('');
    setQuoteId('');
    toast.success('Venta guardada: se enviará sola cuando haya conexión');
  }

  async function discard(saleId: string) {
    try {
      await cancelSale(organizationId, saleId, { reason: 'Cobro cancelado' });
    } catch {
      // Un borrador sin confirmar no afecta stock ni caja; si falla, queda inofensivo.
    }
  }

  // Cambió un precio o el impuesto: se rehace el borrador con los importes vigentes, se
  // actualiza el carrito y el cobro se muestra de nuevo para que el cajero lo revise.
  async function repriceDraft() {
    const stale = draft;
    try {
      const fresh = await prepare.mutateAsync();
      dispatch({ type: 'reprice', lines: fresh.lines });
    } catch {
      setDraft(null); // el aviso ya lo muestra la mutación
    }
    if (stale) await discard(stale.id);
  }

  // Descartar el cobro sin pagar: el borrador se anula para no dejar documentos huérfanos.
  async function discardDraft() {
    const current = draft;
    setDraft(null);
    if (current) await discard(current.id);
  }

  // Atajos para no soltar el teclado: F2 busca, F4 cobra y F8 deja la venta en espera.
  const shortcut = (event: KeyboardEvent) => {
    if (draft || layaways || webOrders || quotes || receiptId) return;
    if (event.key === 'F2')
      document.querySelector<HTMLElement>('[data-pos-search]')?.focus();
    else if (event.key === 'F4' && cart.length > 0 && !prepare.isPending)
      checkout();
    else if (event.key === 'F8') hold();
    else return;
    event.preventDefault();
  };
  useEffect(() => {
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  });

  if (warehouses.isPending || customers.isPending) return <LoadingBlock />;
  if (warehouses.error)
    return (
      <ErrorBlock
        error={warehouses.error}
        onRetry={() => warehouses.refetch()}
      />
    );
  if (customers.error)
    return (
      <ErrorBlock error={customers.error} onRetry={() => customers.refetch()} />
    );
  if (!warehouse)
    return (
      <p role="alert" className="rounded-lg border border-border p-6 text-sm">
        La sucursal de esta caja no tiene un almacén activo. Pide a un
        administrador que lo configure.
      </p>
    );

  return (
    <>
      <PageHeader
        title="Punto de venta"
        description={`Almacén: ${warehouse.name} · F2 buscar · F4 cobrar · F8 en espera`}
        actions={
          <>
            <Button
              variant="outline"
              onClick={() => setQuotes({ initial: null })}
            >
              Cotizaciones
            </Button>
            <Button variant="outline" onClick={() => setLayaways(true)}>
              Separados y pedidos
            </Button>
            <Button variant="outline" onClick={() => setGiftCards(true)}>
              Tarjetas de regalo
            </Button>
            <Button variant="outline" onClick={() => setWebOrders(true)}>
              Pedidos del catálogo
            </Button>
            {offline.sales.length > 0 ? (
              <Button variant="outline" onClick={() => setPendingOpen(true)}>
                Ventas sin enviar ({offline.sales.length})
              </Button>
            ) : null}
            {offline.online ? (
              <Badge tone="success">Caja abierta</Badge>
            ) : (
              <Badge tone="warning">Sin conexión</Badge>
            )}
          </>
        }
      />
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <section
          aria-label="Selección de artículos"
          className="min-w-0 space-y-5 rounded-2xl border border-border bg-card p-5"
        >
          <h2 className="font-semibold">Añadir productos</h2>
          <ProductSearch
            warehouseId={warehouse.id}
            onPick={(option) =>
              dispatch({
                type: 'add',
                line: {
                  variantId: option.variantId,
                  presentationId: option.presentationId,
                  factor: option.factor,
                  sku: option.sku,
                  name: option.label,
                  price: option.price,
                  stock: option.stock,
                  wholesalePrice: option.wholesalePrice,
                  wholesaleMinQty: option.wholesaleMinQty,
                  promoQty: option.promoQty,
                  promoPrice: option.promoPrice,
                },
              })
            }
          />
          <div className="space-y-1.5">
            <label htmlFor="pos-customer" className="text-sm font-medium">
              Cliente (opcional)
            </label>
            <Select
              id="pos-customer"
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
            >
              <option value="">Venta sin cliente</option>
              {customers.data
                ?.filter((c) => !c.archivedAt)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </Select>
          </div>
        </section>
        <section
          aria-label="Carrito"
          className="min-w-0 rounded-2xl border border-border bg-card p-5"
        >
          <div className="mb-5 flex items-center justify-between border-b border-border pb-4">
            <h2 className="flex items-center gap-2 font-semibold">
              <ShoppingBag aria-hidden className="size-5 text-primary" />
              Venta actual
            </h2>
            <Badge>
              {cart.length} {cart.length === 1 ? 'artículo' : 'artículos'}
            </Badge>
          </div>
          <div className="mb-3 flex items-center gap-2">
            <Input
              aria-label="Cupón de descuento"
              placeholder="Cupón de descuento"
              className="max-w-48 uppercase"
              value={coupon}
              onChange={(e) => setCoupon(e.target.value)}
            />
            {coupon.trim() ? (
              <span className="text-xs text-muted-foreground">
                Se aplica al cobrar
              </span>
            ) : null}
          </div>
          <CartPanel
            cart={cart}
            dispatch={dispatch}
            busy={prepare.isPending}
            onCheckout={checkout}
            onHold={hold}
            onQuote={() => quote.mutate()}
            fixedDiscount={fixedDiscount}
            onFixedDiscount={setFixedDiscount}
          />
          <HeldSales
            sales={held.sales}
            busy={prepare.isPending}
            onResume={resume}
            onDiscard={held.remove}
          />
        </section>
      </div>

      <CatalogOrdersDialog
        open={webOrders}
        onClose={() => setWebOrders(false)}
      />
      <GiftCardsDialog
        open={giftCards}
        onClose={() => setGiftCards(false)}
        cashSessionId={session.id}
      />
      <LayawaysDialog
        open={layaways}
        onClose={() => setLayaways(false)}
        cart={cart}
        customerId={customerId}
        warehouseId={warehouse.id}
        cashSessionId={session.id}
        onDeliver={deliver}
        onCreated={() => {
          dispatch({ type: 'clear' });
          setCustomerId('');
          setCoupon('');
          setFixedDiscount('');
          setQuoteId('');
        }}
      />
      <ApprovalDialog
        open={askPin}
        onClose={() => setAskPin(false)}
        pending={prepare.isPending}
        description="El descuento supera lo que puedes dar. Pídele a un encargado que escriba su PIN."
        onApprove={(pin) => prepare.mutate(pin)}
      />
      <CheckoutDialog
        layaway={delivering}
        draft={draft}
        onClose={() => void discardDraft()}
        onTotalChanged={() => void repriceDraft()}
        onPaid={(sale) => {
          setDraft(null);
          setReceiptId(sale.id);
          dispatch({ type: 'clear' });
          setCustomerId('');
          setCoupon('');
          setFixedDiscount('');
          setQuoteId('');
          setDelivering(null);
        }}
      />
      <OfflineCheckoutDialog
        open={offlineCheckout}
        total={
          warehouse && readCatalog(organizationId, warehouse.id)
            ? estimateTotal(cart, readCatalog(organizationId, warehouse.id)!)
            : null
        }
        onClose={() => setOfflineCheckout(false)}
        onSave={saveOffline}
      />
      <PendingSalesDialog
        open={pendingOpen}
        sales={offline.sales}
        online={offline.online}
        syncing={offline.syncing}
        onSync={() => void offline.sync()}
        onDiscard={offline.discard}
        onClose={() => setPendingOpen(false)}
      />
      <QuotesDialog
        open={quotes !== null}
        initial={quotes?.initial ?? null}
        onClose={() => setQuotes(null)}
        onUse={loadQuote}
      />
      <ReceiptDialog saleId={receiptId} onClose={() => setReceiptId(null)} />
    </>
  );
}
