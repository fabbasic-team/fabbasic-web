import { NextRequest, NextResponse } from "next/server";
import { verifyAdminSession } from "@/utils/auth";
import { buildOrderConfirmationHtml, sendBrevoEmail } from "@/lib/email";
import { createAdminClient } from "@/utils/supabase/admin";

export async function POST(request: NextRequest) {
  const token = request.cookies.get("fab_admin_session")?.value;
  if (!(await verifyAdminSession(token))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json().catch(() => ({}));
    const targetEmail =
      body.toEmail?.trim() ||
      process.env.ADMIN_NOTIFICATION_EMAIL ||
      process.env.BREVO_SENDER_EMAIL ||
      "fabbasic.com@gmail.com";

    // Pull up to 2 real products from DB for an authentic preview
    const supabase = createAdminClient();
    const { data: sampleProducts } = await supabase
      .from("products")
      .select("title, price, selling_unit, color_name, fabric_width, fabric_composition, images:product_images(image_url, is_primary)")
      .eq("is_published", true)
      .limit(2);

    const items =
      sampleProducts && sampleProducts.length > 0
        ? sampleProducts.map((p: any, idx: number) => {
            const qty = p.selling_unit === "per_metre" ? (idx === 0 ? 2.5 : 1.5) : 1;
            const img =
              p.images?.find((i: any) => i.is_primary)?.image_url ||
              p.images?.[0]?.image_url ||
              null;
            return {
              product_title: p.title,
              product_image: img,
              selling_unit: p.selling_unit,
              quantity: qty,
              unit_price: Number(p.price),
              total_price: Number((Number(p.price) * qty).toFixed(2)),
              fabric_details: {
                color: p.color_name,
                width: p.fabric_width,
                composition: p.fabric_composition,
              },
            };
          })
        : [
            {
              product_title: "Royal Oxford Egyptian Giza Cotton",
              product_image: null,
              selling_unit: "per_metre",
              quantity: 2.5,
              unit_price: 1850,
              total_price: 4625,
              fabric_details: {
                color: "Crisp Ivory White",
                width: "58 inches / 147 cm",
                composition: "100% Egyptian Giza Cotton (80/2 x 80/2)",
              },
            },
          ];

    const subtotal = items.reduce((s, i) => s + i.total_price, 0);

    const html = buildOrderConfirmationHtml({
      order_number: `FB-${new Date().getFullYear()}-TEST01`,
      customer_name: "FAB BASIC Quality Preview",
      customer_email: targetEmail,
      customer_phone: "+91 98765 43210",
      subtotal,
      shipping_fee: 0,
      discount_amount: 0,
      total_amount: subtotal,
      razorpay_payment_id: "pay_TESTPREVIEW2026",
      shipping_address: {
        addressLine1: "Suite 14, Heritage Textile House",
        addressLine2: "Kala Ghoda, Fort",
        city: "Mumbai",
        state: "Maharashtra",
        postalCode: "400001",
        country: "India",
      },
      items,
    });

    const result = await sendBrevoEmail({
      to: [{ email: targetEmail, name: "FAB BASIC Admin" }],
      subject: "FAB BASIC — Luxury Order Confirmation Template Preview",
      htmlContent: html,
    });

    if (!result.ok) {
      return NextResponse.json(
        { error: result.error || "Brevo failed to send test email" },
        { status: 502 }
      );
    }

    return NextResponse.json({
      success: true,
      to: targetEmail,
      messageId: result.messageId,
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
