import StoreLayout from "@/components/layout/StoreLayout";
import { getStoreSettings, getCategories } from "@/lib/data";
import TrackOrderClient from "./TrackOrderClient";

interface TrackOrderPageProps {
  searchParams: Promise<{ order?: string }>;
}

export default async function TrackOrderPage({ searchParams }: TrackOrderPageProps) {
  const { order } = await searchParams;
  const [settings, categories] = await Promise.all([
    getStoreSettings(),
    getCategories(),
  ]);

  return (
    <StoreLayout settings={settings} categories={categories}>
      <div className="py-14 sm:py-20 bg-ivory min-h-[75vh]">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <TrackOrderClient initialOrder={order || ""} />
        </div>
      </div>
    </StoreLayout>
  );
}
