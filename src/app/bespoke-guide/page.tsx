import Link from "next/link";
import { Scissors, Ruler, ArrowRight } from "lucide-react";
import StoreLayout from "@/components/layout/StoreLayout";
import { getStoreSettings, getCategories } from "@/lib/data";

export const revalidate = 300;

const METRE_GUIDE = [
  {
    garment: "Formal / Casual Shirt (Full Sleeve)",
    standardWidth: '58" – 60" (Double Width)',
    regularCut: "1.6m – 1.8m",
    tallOrPatternCut: "2.0m – 2.25m",
  },
  {
    garment: "Tailored Trousers",
    standardWidth: '58" – 60" (Double Width)',
    regularCut: "1.25m – 1.4m",
    tallOrPatternCut: "1.5m – 1.6m",
  },
  {
    garment: "2-Piece Bespoke Suit (Jacket + Trouser)",
    standardWidth: '58" – 60" (Double Width)',
    regularCut: "3.0m – 3.25m",
    tallOrPatternCut: "3.5m – 3.75m",
  },
  {
    garment: "3-Piece Suit (Jacket + Waistcoat + Trouser)",
    standardWidth: '58" – 60" (Double Width)',
    regularCut: "3.75m – 4.0m",
    tallOrPatternCut: "4.25m – 4.5m",
  },
  {
    garment: "Bandhgala / Jodhpuri Jacket",
    standardWidth: '58" – 60" (Double Width)',
    regularCut: "2.0m – 2.25m",
    tallOrPatternCut: "2.5m",
  },
  {
    garment: "Traditional Long Kurta",
    standardWidth: '44" – 58"',
    regularCut: "2.25m – 2.5m",
    tallOrPatternCut: "2.75m – 3.0m",
  },
  {
    garment: "Bespoke Overcoat",
    standardWidth: '58" – 60"',
    regularCut: "2.75m – 3.0m",
    tallOrPatternCut: "3.25m – 3.5m",
  },
];

export default async function BespokeGuidePage() {
  const [settings, categories] = await Promise.all([
    getStoreSettings(),
    getCategories(),
  ]);

  return (
    <StoreLayout settings={settings} categories={categories}>
      <div className="py-16 sm:py-24 bg-ivory">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="text-center max-w-2xl mx-auto space-y-3">
            <p className="text-xs uppercase tracking-luxury text-gold font-semibold">
              MASTER TAILORING REFERENCE
            </p>
            <h1 className="text-3xl sm:text-5xl font-serif text-navy font-light">
              Fabric &amp; Metre Guide
            </h1>
            <div className="w-12 h-[1px] bg-gold mx-auto my-4" />
            <p className="text-sm sm:text-base text-charcoal font-light leading-relaxed">
              Use this clothier reference to select the ideal fabric length in metres for your tailored garment. When ordering checked, striped, or plaid fabrics, allow an extra 0.25m–0.5m for pattern matching.
            </p>
          </div>

          <div className="bg-white border border-beige-border rounded-sm shadow-sm overflow-x-auto">
            <table className="min-w-full divide-y divide-beige-border text-left text-xs sm:text-sm">
              <thead className="bg-navy text-ivory uppercase tracking-luxury text-[11px]">
                <tr>
                  <th className="py-4 px-5">Garment Type</th>
                  <th className="py-4 px-5">Bolt Width</th>
                  <th className="py-4 px-5">Standard Fit (M–XL)</th>
                  <th className="py-4 px-5">Tall / Checks &amp; Plaids</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-beige-border text-charcoal">
                {METRE_GUIDE.map((row) => (
                  <tr key={row.garment} className="hover:bg-ivory-light transition-colors">
                    <td className="py-4 px-5 font-semibold text-navy">{row.garment}</td>
                    <td className="py-4 px-5">{row.standardWidth}</td>
                    <td className="py-4 px-5 font-mono font-semibold text-navy">{row.regularCut}</td>
                    <td className="py-4 px-5 font-mono text-gold font-semibold">{row.tallOrPatternCut}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-6 bg-white border border-beige-border rounded-sm space-y-2">
              <div className="flex items-center gap-2 text-navy font-semibold text-sm">
                <Scissors className="w-4 h-4 text-gold" />
                <span>Precision Pinking-Shear Cuts</span>
              </div>
              <p className="text-xs text-charcoal leading-relaxed font-light">
                Every metre cut is measured on our inspection table in 0.5m increments so you order only the exact yardage your master tailor requires.
              </p>
            </div>
            <div className="p-6 bg-white border border-beige-border rounded-sm space-y-2">
              <div className="flex items-center gap-2 text-navy font-semibold text-sm">
                <Ruler className="w-4 h-4 text-gold" />
                <span>Unsure About Meterage?</span>
              </div>
              <p className="text-xs text-charcoal leading-relaxed font-light">
                Confirm with your tailor before ordering custom lengths, or reach out to our{" "}
                <Link href="/contact" className="text-gold font-semibold hover:underline">
                  Client Concierge
                </Link>{" "}
                for bespoke cutting advice.
              </p>
            </div>
          </div>

          <div className="text-center pt-2">
            <Link
              href="/collections"
              className="inline-flex items-center gap-2 px-8 py-3.5 bg-navy hover:bg-navy-deep text-ivory text-xs uppercase tracking-luxury font-semibold rounded shadow transition-colors"
            >
              <span>Browse Fabrics by the Metre</span>
              <ArrowRight className="w-4 h-4 text-gold" />
            </Link>
          </div>
        </div>
      </div>
    </StoreLayout>
  );
}
