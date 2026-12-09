"use client";

import React, { useMemo } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { Product } from "@/types";
import ProductCard from "@/components/product/ProductCard";

export default function CollectionsProductGrid({ products }: { products: Product[] }) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const featuredOnly = searchParams.get("featured") === "true";

  const displayedProducts = useMemo(() => {
    if (featuredOnly) {
      return products.filter((p) => p.is_featured);
    }
    return products;
  }, [products, featuredOnly]);

  return (
    <div className="mt-16 pt-16 border-t border-beige-border">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <h2 className="text-2xl sm:text-3xl font-serif text-navy font-light">
          {featuredOnly ? "The Signature Selection" : "All Fabric Selections"}
        </h2>

        <div className="flex items-center gap-2 text-xs">
          <button
            onClick={() => router.push("/collections")}
            className={`px-3.5 py-1.5 rounded border transition-colors ${
              !featuredOnly
                ? "bg-navy text-gold border-navy font-semibold"
                : "bg-white text-charcoal border-beige-border hover:border-gold"
            }`}
          >
            All ({products.length})
          </button>
          <button
            onClick={() => router.push("/collections?featured=true")}
            className={`px-3.5 py-1.5 rounded border transition-colors ${
              featuredOnly
                ? "bg-navy text-gold border-navy font-semibold"
                : "bg-white text-charcoal border-beige-border hover:border-gold"
            }`}
          >
            Signature Selection ({products.filter((p) => p.is_featured).length})
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
        {displayedProducts.map((p) => (
          <ProductCard key={p.id} product={p} />
        ))}
      </div>
    </div>
  );
}
