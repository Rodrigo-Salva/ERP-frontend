import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CameraScanner } from '@/components/shared/camera-scanner';
import { toOptions, type VariantRow } from '@/components/shared/variant-picker';

const row = (extra: Partial<VariantRow> = {}): VariantRow => ({
  id: 'v1',
  sku: 'AGUA-500',
  barcode: '7750001112223',
  name: 'Botella 500 ml',
  isDefault: true,
  price: '2.00',
  cost: '1.00',
  product: { name: 'Agua' },
  presentations: [
    { id: 'p1', name: 'Paquete x6', factor: '6', barcode: '7750009998887' },
  ],
  ...extra,
});

describe('lector de códigos por cámara', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('no muestra el botón si el navegador no trae lector', () => {
    render(<CameraScanner onCode={() => {}} />);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('muestra el botón con el texto pedido cuando el navegador sí lo trae', () => {
    vi.stubGlobal(
      'BarcodeDetector',
      class {
        detect() {
          return Promise.resolve([]);
        }
      },
    );
    vi.stubGlobal('navigator', {
      ...navigator,
      mediaDevices: { getUserMedia: () => Promise.resolve({}) },
    });
    render(<CameraScanner onCode={() => {}} label="Escanear" />);
    expect(screen.getByRole('button', { name: /Escanear/ })).toBeTruthy();
  });
});

describe('opciones del selector de artículos', () => {
  it('la unidad se reconoce por su código de barras', () => {
    const [unit] = toOptions([row()], false);
    expect(unit).toMatchObject({ id: 'v1', code: '7750001112223' });
  });

  it('sin código de barras, la unidad se reconoce por su SKU', () => {
    const [unit] = toOptions([row({ barcode: null })], false);
    expect(unit!.code).toBe('AGUA-500');
  });

  it('cada paquete tiene su propio código y el costo de sus unidades', () => {
    const options = toOptions([row()], true);
    expect(options).toHaveLength(2);
    expect(options[1]).toMatchObject({
      presentationId: 'p1',
      code: '7750009998887',
      cost: '6',
      label: 'Agua (Paquete x6)',
    });
  });

  it('sin pedir presentaciones solo ofrece la unidad', () => {
    expect(toOptions([row()], false)).toHaveLength(1);
  });
});
