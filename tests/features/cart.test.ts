import { describe, expect, it } from 'vitest';
import {
  cartReducer,
  effectivePrice,
  estimateSubtotal,
  fixedDiscountOf,
  exceedsStock,
  isCartValid,
  isFixedDiscountValid,
  isLineValid,
  type CartLine,
} from '@/features/sales/cart';

const agua = { variantId: 'a', sku: 'AGUA', name: 'Agua', price: '2.50' };
const arroz = { variantId: 'b', sku: 'ARROZ', name: 'Arroz', price: '4.80' };

const add = (state: CartLine[], line = agua) =>
  cartReducer(state, { type: 'add', line });

describe('carrito', () => {
  it('agrega un artículo con cantidad 1 y sin descuento', () => {
    expect(add([])).toEqual([{ ...agua, quantity: '1', discountRate: '0' }]);
  });

  it('agregar de nuevo el mismo artículo suma una unidad', () => {
    const cart = add(add(add([])));
    expect(cart).toHaveLength(1);
    expect(cart[0]!.quantity).toBe('3');
  });

  it('suma sobre cantidades fraccionarias sin perder exactitud', () => {
    const base = cartReducer(add([]), {
      type: 'quantity',
      key: 'a',
      quantity: '0.7',
    });
    expect(add(base)[0]!.quantity).toBe('1.7');
  });

  it('edita cantidad y descuento, quita y vacía', () => {
    let cart = add(add([], arroz));
    cart = cartReducer(cart, {
      type: 'quantity',
      key: 'a',
      quantity: '4',
    });
    cart = cartReducer(cart, {
      type: 'discount',
      key: 'a',
      discountRate: '10',
    });
    expect(cart.find((l) => l.variantId === 'a')).toMatchObject({
      quantity: '4',
      discountRate: '10',
    });
    cart = cartReducer(cart, { type: 'remove', key: 'b' });
    expect(cart.map((l) => l.variantId)).toEqual(['a']);
    expect(cartReducer(cart, { type: 'clear' })).toEqual([]);
  });

  it('aplica el mismo descuento a todas las líneas', () => {
    let cart = add(add([], arroz));
    cart = cartReducer(cart, {
      type: 'discount',
      key: 'a',
      discountRate: '5',
    });
    cart = cartReducer(cart, { type: 'discountAll', discountRate: '12.5' });
    expect(cart.map((l) => l.discountRate)).toEqual(['12.5', '12.5']);
    expect(isCartValid(cart)).toBe(true);
    cart = cartReducer(cart, { type: 'discountAll', discountRate: '101' });
    expect(isCartValid(cart)).toBe(false);
  });

  it('valida cantidades y descuentos con el formato que acepta el servidor', () => {
    const line = (quantity: string, discountRate = '0'): CartLine => ({
      ...agua,
      quantity,
      discountRate,
    });
    expect(isLineValid(line('1'))).toBe(true);
    expect(isLineValid(line('0.333'))).toBe(true);
    expect(isLineValid(line('0'))).toBe(false);
    expect(isLineValid(line(''))).toBe(false);
    expect(isLineValid(line('1.2345'))).toBe(false); // máx. 3 decimales
    expect(isLineValid(line('-1'))).toBe(false);
    expect(isLineValid(line('1', '100'))).toBe(true);
    expect(isLineValid(line('1', '100.5'))).toBe(false);
    expect(isCartValid([])).toBe(false);
    expect(isCartValid([line('2')])).toBe(true);
  });

  it('actualiza los precios sin tocar cantidades ni líneas no incluidas', () => {
    const cart = add(add(add([]), arroz));
    const next = cartReducer(cart, {
      type: 'reprice',
      lines: [{ variantId: 'a', price: '3.00' }],
    });
    expect(next[0]).toEqual({ ...cart[0], price: '3.00' });
    expect(next[1]).toEqual(cart[1]);
  });

  it('trata la caja como una línea aparte y compara su contenido con el stock', () => {
    const unit = { variantId: 'a', sku: 'A', name: 'A', price: '1' };
    const box = { ...unit, presentationId: 'p', factor: '12', price: '10' };
    let cart = cartReducer([], { type: 'add', line: { ...unit, stock: '20' } });
    cart = cartReducer(cart, { type: 'add', line: { ...box, stock: '20' } });
    cart = cartReducer(cart, { type: 'add', line: { ...box, stock: '20' } });
    expect(cart.map((l) => l.quantity)).toEqual(['1', '2']);
    expect(exceedsStock(cart[1]!)).toBe(true); // 24 > 20
    cart = cartReducer(cart, {
      type: 'reprice',
      lines: [{ variantId: 'a', factor: '12', price: '11' }],
    });
    expect(cart.map((l) => l.price)).toEqual(['1', '11']);
  });

  it('aplica el precio por mayor solo desde la cantidad mínima', () => {
    const line = (quantity: string) => ({
      variantId: 'a',
      sku: 'A',
      name: 'A',
      price: '10',
      wholesalePrice: '8',
      wholesaleMinQty: '5',
      discountRate: '0',
      quantity,
    });
    expect(estimateSubtotal([line('4')])).toBe('40');
    expect(estimateSubtotal([line('5')])).toBe('40');
    expect(effectivePrice(line('6'))).toBe('8');
  });

  it('avisa solo cuando la cantidad supera las existencias conocidas', () => {
    const line = (quantity: string, stock?: string) => ({
      variantId: 'a',
      sku: 'A',
      name: 'A',
      price: '1',
      discountRate: '0',
      quantity,
      stock,
    });
    expect(exceedsStock(line('3', '2'))).toBe(true);
    expect(exceedsStock(line('2', '2'))).toBe(false);
    expect(exceedsStock(line('5'))).toBe(false);
    expect(exceedsStock(line('1', '-1'))).toBe(true);
  });

  it('estima el subtotal con aritmética exacta e ignora líneas inválidas', () => {
    let cart = add([]);
    cart = cartReducer(cart, {
      type: 'quantity',
      key: 'a',
      quantity: '3',
    });
    cart = add(cart, arroz);
    expect(estimateSubtotal(cart)).toBe('12.30'); // 3×2.50 + 1×4.80
    cart = cartReducer(cart, {
      type: 'quantity',
      key: 'a',
      quantity: 'x',
    });
    expect(estimateSubtotal(cart)).toBe('4.80');
  });
});

describe('promoción por cantidad', () => {
  const subtotal = (quantity: string) =>
    Number(
      estimateSubtotal([
        {
          ...agua,
          promoQty: '3',
          promoPrice: '6.00',
          quantity,
          discountRate: '0',
        },
      ]),
    );

  it('cobra la promoción por cada grupo completo y el resto normal', () => {
    expect(subtotal('2')).toBe(5);
    expect(subtotal('3')).toBe(6);
    expect(subtotal('7')).toBe(14.5);
  });
});

describe('descuento fijo sobre la venta', () => {
  it('acepta vacío o un importe válido y envía solo importes mayores que cero', () => {
    expect(isFixedDiscountValid('')).toBe(true);
    expect(isFixedDiscountValid(' 12.50 ')).toBe(true);
    expect(isFixedDiscountValid('1,5')).toBe(false);
    expect(isFixedDiscountValid('-3')).toBe(false);
    expect(fixedDiscountOf('')).toBeUndefined();
    expect(fixedDiscountOf('0')).toBeUndefined();
    expect(fixedDiscountOf('0.00')).toBeUndefined();
    expect(fixedDiscountOf(' 12.50 ')).toBe('12.50');
    expect(fixedDiscountOf('abc')).toBeUndefined();
  });
});
