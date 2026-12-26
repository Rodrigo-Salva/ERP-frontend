import {
  addDecimal,
  compareDecimal,
  isDecimal,
  multiplyDecimal,
  subtractDecimal,
} from '@/lib/decimal';
import type { Decimal } from '@/lib/api/types';

export interface CartLine {
  variantId: string;
  presentationId?: string;
  factor?: Decimal;
  sku: string;
  name: string;
  price: Decimal;
  wholesalePrice?: Decimal;
  wholesaleMinQty?: Decimal;
  /** "promoQty unidades por promoPrice". */
  promoQty?: Decimal;
  promoPrice?: Decimal;
  quantity: string;
  discountRate: string;
  /** Existencias vistas al añadirlo; solo para avisar, el servidor decide. */
  stock?: Decimal;
}

export type CartAction =
  | { type: 'add'; line: Omit<CartLine, 'quantity' | 'discountRate'> }
  | { type: 'quantity'; key: string; quantity: string }
  | { type: 'discount'; key: string; discountRate: string }
  /** Mismo descuento % en todas las líneas (descuento sobre el total). */
  | { type: 'discountAll'; discountRate: string }
  | { type: 'remove'; key: string }
  | {
      type: 'reprice';
      lines: Array<{ variantId: string; factor?: Decimal; price: Decimal }>;
    }
  | { type: 'load'; lines: CartLine[] }
  | { type: 'clear' };

/** Precio que corresponde a la cantidad actual; el servidor lo confirma al cobrar. */
export const effectivePrice = (line: CartLine): Decimal =>
  line.wholesalePrice &&
  line.wholesaleMinQty &&
  isDecimal(line.quantity) &&
  compareDecimal(line.quantity, line.wholesaleMinQty) >= 0
    ? line.wholesalePrice
    : line.price;

/** Lo que se ahorra por cada grupo completo de la promoción. */
export function promoSavings(line: CartLine): Decimal {
  if (!line.promoQty || !line.promoPrice || !isDecimal(line.quantity))
    return '0';
  const perGroup = subtractDecimal(
    multiplyDecimal(effectivePrice(line), line.promoQty),
    line.promoPrice,
  );
  if (compareDecimal(perGroup, '0') <= 0) return '0';
  // Cantidades y grupos tienen como máximo 3 decimales: la división es exacta.
  const groups = Math.floor(
    Math.round(Number(line.quantity) * 1000) /
      Math.round(Number(line.promoQty) * 1000),
  );
  return multiplyDecimal(perGroup, String(groups));
}

/** La unidad y cada presentación de un artículo son líneas distintas. */
export const lineKey = (line: {
  variantId: string;
  presentationId?: string;
}): string =>
  line.presentationId
    ? `${line.variantId}:${line.presentationId}`
    : line.variantId;

/** Reductor puro del carrito; agregar un artículo ya presente suma una unidad. */
export function cartReducer(state: CartLine[], action: CartAction): CartLine[] {
  switch (action.type) {
    case 'add': {
      const key = lineKey(action.line);
      const existing = state.find((l) => lineKey(l) === key);
      if (existing)
        return state.map((l) =>
          lineKey(l) === key
            ? {
                ...l,
                stock: action.line.stock,
                quantity: addDecimal(
                  isDecimal(l.quantity) ? l.quantity : '0',
                  '1',
                ),
              }
            : l,
        );
      return [...state, { ...action.line, quantity: '1', discountRate: '0' }];
    }
    case 'quantity':
      return state.map((l) =>
        lineKey(l) === action.key ? { ...l, quantity: action.quantity } : l,
      );
    case 'discount':
      return state.map((l) =>
        lineKey(l) === action.key
          ? { ...l, discountRate: action.discountRate }
          : l,
      );
    case 'discountAll':
      return state.map((l) => ({ ...l, discountRate: action.discountRate }));
    case 'remove':
      return state.filter((l) => lineKey(l) !== action.key);
    case 'reprice':
      return state.map((l) => {
        const price = action.lines.find(
          (n) =>
            n.variantId === l.variantId &&
            compareDecimal(n.factor ?? '1', l.factor ?? '1') === 0,
        )?.price;
        if (!price) return l;
        // El servidor devuelve el precio aplicado: por mayor o normal según la cantidad.
        return effectivePrice(l) === l.price
          ? { ...l, price }
          : { ...l, wholesalePrice: price };
      });
    case 'load':
      return action.lines;
    case 'clear':
      return [];
  }
}

const POSITIVE = /^(0|[1-9]\d{0,11})(\.\d{1,3})?$/;
const RATE = /^(0|[1-9]\d?)(\.\d{1,4})?$|^100(\.0{1,4})?$/;

/** Porcentaje válido (0 a 100, hasta 4 decimales). */
export const isRate = (value: string): boolean => RATE.test(value);

/** Una línea es enviable si cantidad (>0) y descuento tienen formato válido. */
export const isLineValid = (line: CartLine): boolean =>
  POSITIVE.test(line.quantity) &&
  /[1-9]/.test(line.quantity) &&
  RATE.test(line.discountRate);

export const exceedsStock = (line: CartLine): boolean =>
  line.stock !== undefined &&
  isLineValid(line) &&
  compareDecimal(
    multiplyDecimal(line.quantity, line.factor ?? '1'),
    line.stock,
  ) > 0;

const MONEY = /^(0|[1-9]\d{0,13})(\.\d{1,4})?$/;

/** Vacío o 0 = sin descuento fijo; si no, debe ser un importe válido. */
export const isFixedDiscountValid = (value: string): boolean =>
  value.trim() === '' || MONEY.test(value.trim());

/** El importe a enviar, o undefined si no hay descuento fijo. */
export const fixedDiscountOf = (value: string): string | undefined =>
  MONEY.test(value.trim()) && /[1-9]/.test(value) ? value.trim() : undefined;

export const isCartValid = (cart: CartLine[]): boolean =>
  cart.length > 0 && cart.every(isLineValid);

/**
 * Subtotal ESTIMADO (con promociones, sin descuentos manuales ni impuestos) para orientar al
 * cajero mientras arma la venta. El total oficial lo calcula el servidor al cobrar.
 */
export function estimateSubtotal(cart: CartLine[]): Decimal {
  return cart.reduce(
    (sum, line) =>
      isLineValid(line)
        ? addDecimal(
            sum,
            subtractDecimal(
              multiplyDecimal(effectivePrice(line), line.quantity),
              promoSavings(line),
            ),
          )
        : sum,
    '0',
  );
}
