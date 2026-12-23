/** Etiquetas de los tipos de movimiento de inventario (las usan varias pantallas). */
export const MOVEMENT_KINDS: Record<string, string> = {
  PURCHASE: 'Compra',
  PURCHASE_RETURN: 'Devolución a proveedor',
  SALE: 'Venta',
  RETURN: 'Devolución',
  ADJUSTMENT: 'Ajuste',
  TRANSFER_OUT: 'Transferencia (salida)',
  TRANSFER_IN: 'Transferencia (entrada)',
  TRANSFER_CANCEL: 'Transferencia cancelada',
  PRODUCTION_OUT: 'Producción (insumo usado)',
  PRODUCTION_IN: 'Producción (producto hecho)',
};
