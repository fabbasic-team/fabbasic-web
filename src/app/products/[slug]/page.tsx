import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import StoreLayout from "@/components/layout/StoreLayout";
import ProductDetailView from "@/components/product/ProductDetailView";
import ProductCard from "@/components/product/ProductCard";
import { getStoreSettings, getCategories, getProductBySlug } from "@/lib/data";
import { createAdminClient } from "@/utils/supabase/admin";
import { Product } from "@/types";

export const revalidate = 60;

interface ProductPageProps {
  params: Promise<{ slug: string }>;
}

function optimizeOgImage(url?: string | null): string | null {
  if (!url) return null;
  // Optimize Cloudinary URLs for WhatsApp & Instagram previews (under 300KB, crisp JPG)
  if (url.includes("res.cloudinary.com") && url.includes("/upload/")) {
    return url.replace("/upload/", "/upload/c_limit,w_1000,q_auto:good,f_jpg/");
  }
  return url;
}

export async function generateMetadata({ params }: ProductPageProps): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProductBySlug(slug);

  if (!product) {
    return {
      title: "Fabric Not Found | FAB BASIC",
    };
  }

  const unitLabel =
    product.selling_unit === "per_metre"
      ? "/ metre"
      : product.selling_unit === "set"
      ? "/ set"
      : "/ piece";

  // Always put is_primary image first in OG previews
  const sortedImages = [...(product.images || [])].sort((a, b) => {
    if (a.is_primary && !b.is_primary) return -1;
    if (!a.is_primary && b.is_primary) return 1;
    return (a.display_order || 0) - (b.display_order || 0);
  });

  const ogImages = sortedImages
    .map((img) => optimizeOgImage(img.image_url))
    .filter((u): u is string => Boolean(u))
    .slice(0, 4)
    .map((url) => ({
      url,
      width: 1000,
      height: 1250,
      alt: product.title,
    }));

  const priceText = `₹${Number(product.price).toLocaleString("en-IN")} ${unitLabel}`;
  const description = [
    priceText,
    product.fabric_composition,
    product.fabric_width ? `Width: ${product.fabric_width}` : null,
    product.description,
  ]
    .filter(Boolean)
    .join(" • ")
    .slice(0, 160);

  return {
    title: `${product.title} (${priceText}) | FAB BASIC`,
    description,
    openGraph: {
      title: `${product.title} — ${priceText}`,
      description,
      type: "website",
      siteName: "FAB BASIC",
      images: ogImages,
    },
    twitter: {
      card: "summary_large_image",
      title: `${product.title} — ${priceText}`,
      description,
      images: ogImages.map((i) => i.url),
    },
  };
}

export default async function ProductDetailPage({ params }: ProductPageProps) {
  const { slug } = await params;

  const [settings, categories, product] = await Promise.all([
    getStoreSettings(),
    getCategories(),
    getProductBySlug(slug),
  ]);

  if (!product) {
    notFound();
  }

  // Fetch related products in the same category
  const supabase = createAdminClient();
  const { data: relatedData } = await supabase
    .from("products")
    .select("*, category:categories(*), images:product_images(*)")
    .eq("is_published", true)
    .neq("id", product.id)
    .eq("category_id", product.category_id || "")
    .limit(4);

  const relatedProducts = (relatedData || []) as Product[];

  return (
    <StoreLayout settings={settings} categories={categories}>
      <div className="py-8 sm:py-12 bg-ivory">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          
          {/* Breadcrumbs */}
          <nav className="text-xs uppercase tracking-subtle text-charcoal/70 mb-8 flex items-center gap-2">
            <Link href="/" className="hover:text-gold transition-colors">Home</Link>
            <span>/</span>
            <Link href="/collections" className="hover:text-gold transition-colors">Collections</Link>
            {product.category && (
              <>
                <span>/</span>
                <Link
                  href={`/collections/${product.category.slug}`}
                  className="hover:text-gold transition-colors"
                >
                  {product.category.name}
                </Link>
              </>
            )}
            <span>/</span>
            <span className="text-navy font-semibold truncate max-w-[200px]">
              {product.title}
            </span>
          </nav>

          {/* Interactive Fabric Showcase View */}
          <ProductDetailView
            product={product}
            freeShippingThreshold={Number(settings.free_shipping_threshold ?? 2999)}
          />

          {/* Related Fabrics */}
          {relatedProducts.length > 0 && (
            <div className="mt-20 sm:mt-28 pt-16 border-t border-beige-border">
              <div className="text-center max-w-xl mx-auto mb-12">
                <p className="text-xs uppercase tracking-luxury text-gold font-semibold mb-2">
                  COMPLEMENTARY WEAVES
                </p>
                <h2 className="text-2xl sm:text-3xl font-serif text-navy font-light">
                  Related Fabric Selections
                </h2>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 sm:gap-6">
                {relatedProducts.map((p) => (
                  <ProductCard key={p.id} product={p} />
                ))}
              </div>
            </div>
          )}

        </div>
      </div>
    </StoreLayout>
  );
}
