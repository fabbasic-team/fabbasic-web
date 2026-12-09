import StoreLayout from "@/components/layout/StoreLayout";
import { getStoreSettings, getCategories } from "@/lib/data";
import OrderStatusClient from "./OrderStatusClient";

interface OrderSuccessPageProps {
  searchParams: Promise<{ order?: string; recheck?: string; status?: string }>;
}

export default async function OrderSuccessPage({ searchParams }: OrderSuccessPageProps) {
  const { order, recheck, status } = await searchParams;
  const [settings, categories] = await Promise.all([
    getStoreSettings(),
    getCategories(),
  ]);

  const shouldRecheck = recheck === "1" || status === "pending_verification";

  return (
    <StoreLayout settings={settings} categories={categories}>
      <div className="py-12 sm:py-20 bg-ivory min-h-[75vh]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <OrderStatusClient
            orderNumber={order || ""}
            initialRecheck={shouldRecheck}
          />
        </div>
      </div>
    </StoreLayout>
  );
}
