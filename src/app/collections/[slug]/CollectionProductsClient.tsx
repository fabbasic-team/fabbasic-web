"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { Product } from "@/types";
import ProductCard from "@/components/product/ProductCard";

interface CollectionProductsClientProps {
  slug: string;
  categoryName: string;
  categoryDescription?: string | null;
  products: Product[];
}

export default function CollectionProductsClient({
  slug,
  categoryName,
  categoryDescription,
  products,
}: CollectionProductsClientProps) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const sort = searchParams.get("sort") || "";

  const sortedProducts = useMemo(() => {
    const copy = [...products];
    if (sort === "price-low") {
      copy.sort((a, b) => Number(a.price) - Number(b.price));
    } else if (sort === "price-high") {
      copy.sort((a, b) => Number(b.price) - Number(a.price));
    }
    return copy;
  }, [products, sort]);

  return (
    <>
      {/* Collection Header */}
      <div className="border-b border-beige-border pb-8 mb-10 flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div>
          <p className="text-xs uppercase tracking-luxury text-gold font-semibold mb-2">
            FAB BASIC ARCHIVE
          </p>
          <h1 className="text-3xl sm:text-5xl font-serif text-navy font-light tracking-tight">
            {categoryName}
          </h1>
          {categoryDescription && (
            <p className="text-sm sm:text-base text-charcoal font-light max-w-xl mt-2 leading-relaxed">
              {categoryDescription}
            </p>
          )}
        </div>

        {/* Product Count & Client Sort (Preserves Server ISR!) */}
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <span className="text-charcoal font-medium">
            {sortedProducts.length} {sortedProducts.length === 1 ? "fabric" : "fabrics"} available
          </span>

          <div className="flex items-center gap-2">
            <span className="text-charcoal/60 uppercase tracking-subtle">Sort:</span>
            <div className="flex gap-1 border border-beige-border bg-white rounded p-0.5">
              <button
                onClick={() => router.replace(`/collections/${slug}`, { scroll: false })}
                className={`px-2.5 py-1 rounded transition-colors ${
                  !sort ? "bg-navy text-ivory font-medium" : "text-charcoal hover:text-navy"
                }`}
              >
                Latest
              </button>
              <button
                onClick={() =>
                  router.replace(`/collections/${slug}?sort=price-low`, { scroll: false })
                }
                className={`px-2.5 py-1 rounded transition-colors ${
                  sort === "price-low"
                    ? "bg-navy text-ivory font-medium"
                    : "text-charcoal hover:text-navy"
                }`}
              >
                Price: Low
              </button>
              <button
                onClick={() =>
                  router.replace(`/collections/${slug}?sort=price-high`, { scroll: false })
                }
                className={`px-2.5 py-1 rounded transition-colors ${
                  sort === "price-high"
                    ? "bg-navy text-ivory font-medium"
                    : "text-charcoal hover:text-navy"
                }`}
              >
                Price: High
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Product Grid */}
      {sortedProducts.length > 0 ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
          {sortedProducts.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      ) : (
        <div className="py-20 text-center space-y-4 max-w-md mx-auto">
          <div className="w-16 h-16 rounded-full bg-beige-subtle mx-auto flex items-center justify-center">
            <span className="text-gold text-2xl font-serif">✦</span>
          </div>
          <h2 className="text-2xl font-serif text-navy">Collection Curating</h2>
          <p className="text-sm text-charcoal leading-relaxed font-light">
            Our mill shipments for {categoryName} are currently being catalogued. Please check back shortly or explore our other collections.
          </p>
          <div className="pt-2">
            <Link
              href="/"
              className="inline-block px-6 py-2.5 bg-navy text-ivory text-xs uppercase tracking-luxury font-semibold hover:bg-gold hover:text-navy transition-colors"
            >
              Return to Home
            </Link>
          </div>
        </div>
      )}
    </>
  );
}
