import type { Metadata } from 'next';
import { HomeLayout } from 'fumadocs-ui/layouts/home';
import { baseOptions } from '@/lib/layout.shared';
import { CatalogSection } from '@/components/catalog/catalog-section';
import { canonicalUrl } from '@/lib/shared';

export const metadata: Metadata = {
  title: 'Widgets',
  description:
    'The catalog of Grist custom widgets built, tested in a real Grist and released in grist-widget-sdk.',
  alternates: { canonical: canonicalUrl('/widgets') },
};

export default function WidgetsPage() {
  return (
    <HomeLayout {...baseOptions()}>
      <div className="mx-auto flex w-full max-w-3xl flex-col px-4 py-12">
        <CatalogSection />
      </div>
    </HomeLayout>
  );
}
