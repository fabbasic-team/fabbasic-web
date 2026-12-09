import { NextResponse } from "next/server";
import { getStoreSettings } from "@/lib/data";

export async function GET() {
  const settings = await getStoreSettings();
  return NextResponse.json(
    {
      free_shipping_threshold: Number(settings.free_shipping_threshold ?? 2999),
      standard_shipping_fee: Number(settings.standard_shipping_fee ?? 199),
      currency: settings.currency || "INR",
      currency_symbol: settings.currency_symbol || "₹",
    },
    {
      headers: {
        "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
      },
    }
  );
}
