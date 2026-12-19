import type { MetadataRoute } from 'next';

/** Permite instalar Tendio desde el navegador del celular como una app independiente. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Tendio',
    short_name: 'Tendio',
    description: 'Ventas, caja e inventario de tu tienda.',
    start_url: '/',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#c41f35',
    icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' }],
  };
}
