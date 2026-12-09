import { Suspense } from "react";
import Link from "next/link";
import StoreLayout from "@/components/layout/StoreLayout";
import { getStoreSettings, getCategories, getCategoryBySlug } from "@/lib/data";
import { createAdminClient } from "@/utils/supabase/admin";
import { Product } from "@/types";
import CollectionProductsClient from "./CollectionProductsClient";

export const revalidate = 60;

interface CollectionPageProps {
  params: Promise<{ slug: string }>;
}

export default async function CollectionPage({ params }: CollectionPageProps) {
  const { slug } = await params;

  const [settings, categories, category] = await Promise.all([
    getStoreSettings(),
    getCategories(),
    getCategoryBySlug(slug),
  ]);

  const supabase = createAdminClient();
  let query = supabase
    .from("products")
    .select("*, category:categories(*), images:product_images(*)")
    .eq("is_published", true)
    .order("created_at", { ascending: false });

  if (category?.id) {
    query = query.eq("category_id", category.id);
  }

  const { data: productsData } = await query;
  const products = (productsData || []) as Product[];

  const categoryName =
    category?.name ||
    slug
      .split("-")
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(" ");

  return (
    <StoreLayout settings={settings} categories={categories}>
      <div className="py-8 sm:py-12 bg-ivory">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          
          {/* Breadcrumbs */}
          <nav className="text-xs uppercase tracking-subtle text-charcoal/70 mb-6 flex items-center gap-2">
            <Link href="/" className="hover:text-gold transition-colors">Home</Link>
            <span>/</span>
            <Link href="/collections" className="hover:text-gold transition-colors">Collections</Link>
            <span>/</span>
            <span className="text-navy font-semibold">{categoryName}</span>
          </nav>

          <Suspense fallback={null}>
            <CollectionProductsClient
              slug={slug}
              categoryName={categoryName}
              categoryDescription={category?.description}
              products={products}
            />
          </Suspense>

        </div>
      </div>
    </StoreLayout>
  );
}
