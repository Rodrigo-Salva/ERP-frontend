import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { backendFetch } from '@/server/backend';
import { CatalogCart } from './catalog-cart';

interface CatalogItem {
  id: string;
  name: string;
  description: string | null;
  category: string | null;
  price: string;
  inStock: boolean;
  imageVersion: number | null;
}
interface Catalog {
  name: string;
  currency: string;
  locale: string;
  items: CatalogItem[];
}

type Props = { params: Promise<{ slug: string }> };

const SLUG = /^[a-z0-9][a-z0-9-]{2,39}$/;

async function loadCatalog(slug: string): Promise<Catalog | null> {
  if (!SLUG.test(slug)) return null;
  const response = await backendFetch(`/public/catalog/${slug}`).catch(
    () => null,
  );
  if (!response?.ok) return null;
  return (await response.json()) as Catalog;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const catalog = await loadCatalog((await params).slug);
  return {
    title: catalog ? `Catálogo de ${catalog.name}` : 'Catálogo',
    robots: { index: false },
  };
}

export default async function CatalogPage({ params }: Props) {
  const { slug } = await params;
  const catalog = await loadCatalog(slug);
  if (!catalog) notFound();

  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <header className="mb-8">
        <h1 className="text-2xl font-bold">{catalog.name}</h1>
        <p className="text-sm text-muted-foreground">
          Elige tus productos y envía tu pedido; la tienda te contactará.
        </p>
      </header>
      {catalog.items.length === 0 ? (
        <p className="text-muted-foreground">
          Aún no hay productos para mostrar.
        </p>
      ) : (
        <CatalogCart
          slug={slug}
          currency={catalog.currency}
          locale={catalog.locale}
          items={catalog.items}
        />
      )}
    </main>
  );
}
