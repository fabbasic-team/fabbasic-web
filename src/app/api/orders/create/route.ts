import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { getRazorpayCredentials } from "@/lib/order-fulfillment";

// Hold stock for 10 minutes during active pending checkouts so 2 customers cannot both buy the last 1 unit
const CHECKOUT_RESERVATION_WINDOW_MS = 10 * 60 * 1000;

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { customer, items } = body;

    if (!customer || !items || !Array.isArray(items) || !items.length) {
      return NextResponse.json(
        { error: "Incomplete order data" },
        { status: 400 }
      );
    }

    const supabase = createAdminClient();

    // 1. Fetch authoritative shipping thresholds from store_settings
    const { data: storeSettings } = await supabase
      .from("store_settings")
      .select("free_shipping_threshold, standard_shipping_fee")
      .eq("id", "default")
      .maybeSingle();

    const freeShippingThreshold = Number(storeSettings?.free_shipping_threshold ?? 2999);
    const standardShippingFee = Number(storeSettings?.standard_shipping_fee ?? 199);

    // 2. Fetch active pending reservations created in the last 10 minutes (1-stock / 2-customer protection!)
    const reservationCutoff = new Date(
      Date.now() - CHECKOUT_RESERVATION_WINDOW_MS
    ).toISOString();

    const { data: activePendingOrders } = await supabase
      .from("orders")
      .select("id, items:order_items(product_id, quantity)")
      .eq("payment_status", "pending")
      .neq("order_status", "cancelled")
      .gte("created_at", reservationCutoff);

    const reservedByProduct = new Map<string, number>();
    for (const pendingOrder of activePendingOrders || []) {
      const orderItems = (pendingOrder.items as Array<{ product_id: string | null; quantity: number }>) || [];
      for (const oi of orderItems) {
        if (!oi.product_id) continue;
        const prev = reservedByProduct.get(oi.product_id) || 0;
        reservedByProduct.set(oi.product_id, Number((prev + Number(oi.quantity)).toFixed(2)));
      }
    }

    // 3. Calculate and verify item prices & effective available stock server-side
    let calculatedSubtotal = 0;
    const verifiedItems: any[] = [];
    const requestedTotalsByProduct = new Map<string, number>();

    for (const item of items) {
      const { data: product } = await supabase
        .from("products")
        .select(
          "id, title, slug, price, selling_unit, stock_qty, is_in_stock, is_published, color_name, fabric_composition, fabric_width, brand, images:product_images(image_url, is_primary)"
        )
        .eq("id", item.productId)
        .maybeSingle();

      if (!product || !product.is_published) {
        return NextResponse.json(
          { error: `Product "${item.title || "Selected fabric"}" is no longer available.` },
          { status: 400 }
        );
      }

      const qty = Number(item.quantity);
      if (!Number.isFinite(qty) || qty <= 0) {
        return NextResponse.json(
          { error: `Invalid quantity for "${product.title}".` },
          { status: 400 }
        );
      }

      const rawStock = Number(product.stock_qty);
      if (!product.is_in_stock || rawStock <= 0) {
        return NextResponse.json(
          { error: `"${product.title}" is currently out of stock.` },
          { status: 409 }
        );
      }

      const alreadyInCart = requestedTotalsByProduct.get(product.id) || 0;
      const cumulativeRequested = Number((alreadyInCart + qty).toFixed(2));
      const reservedQty = reservedByProduct.get(product.id) || 0;
      const effectiveAvailable = Math.max(0, Number((rawStock - reservedQty).toFixed(2)));

      if (cumulativeRequested > effectiveAvailable) {
        const unitLabel = product.selling_unit === "per_metre" ? "metres" : "units";
        const msg =
          effectiveAvailable === 0 && reservedQty > 0
            ? `The last available stock of "${product.title}" is currently held in another active checkout. Please try again in a few minutes.`
            : `Only ${effectiveAvailable} ${unitLabel} of "${product.title}" available right now.`;
        return NextResponse.json({ error: msg }, { status: 409 });
      }

      requestedTotalsByProduct.set(product.id, cumulativeRequested);

      const unitPrice = Number(product.price);
      const lineTotal = Number((unitPrice * qty).toFixed(2));
      calculatedSubtotal = Number((calculatedSubtotal + lineTotal).toFixed(2));

      const dbPrimaryImage =
        (product.images as any[])?.find((img) => img.is_primary)?.image_url ||
        (product.images as any[])?.[0]?.image_url ||
        "";

      verifiedItems.push({
        productId: product.id,
        title: product.title,
        slug: product.slug,
        image: item.image || dbPrimaryImage,
        sellingUnit: product.selling_unit,
        quantity: qty,
        unitPrice,
        totalPrice: lineTotal,
        fabricDetails: {
          brand: product.brand || item.brand || null,
          composition: product.fabric_composition || item.composition || null,
          width: product.fabric_width || item.width || null,
          color: product.color_name || item.colorName || null,
        },
      });
    }

    // Subtotal = items only; Shipping = server-computed fee; Total = Subtotal - Discount + Shipping
    const discountAmount = 0;
    const finalShippingFee =
      calculatedSubtotal >= freeShippingThreshold ? 0 : standardShippingFee;
    const finalTotal = Number((calculatedSubtotal - discountAmount + finalShippingFee).toFixed(2));

    // 4. Generate unique order number
    const timestamp = Date.now().toString().slice(-4);
    const random = Math.floor(1000 + Math.random() * 9000);
    const orderNumber = `FB-${new Date().getFullYear()}-${timestamp}${random}`;

    // 5. Initiate Razorpay Order when credentials are configured
    const { keyId: razorpayKeyId, keySecret: razorpayKeySecret, configured: rzpConfigured } =
      getRazorpayCredentials();

    let razorpayOrderId: string | null = null;

    if (rzpConfigured) {
      const auth = Buffer.from(`${razorpayKeyId}:${razorpayKeySecret}`).toString("base64");
      const rzRes = await fetch("https://api.razorpay.com/v1/orders", {
        method: "POST",
        headers: {
          Authorization: `Basic ${auth}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          amount: Math.round(finalTotal * 100), // in paise
          currency: "INR",
          receipt: orderNumber,
          notes: {
            order_number: orderNumber,
            customer_name: customer.fullName,
            customer_email: customer.email,
            customer_phone: customer.phone,
          },
        }),
      });

      if (!rzRes.ok) {
        const errBody = await rzRes.text();
        console.error("Razorpay order creation failed:", rzRes.status, errBody);
        return NextResponse.json(
          { error: "Unable to initialize Razorpay payment gateway. Please try again." },
          { status: 502 }
        );
      }

      const rzData = await rzRes.json();
      razorpayOrderId = rzData.id;
    }

    // 6. Save order to Supabase — NEVER mark unpaid order as 'confirmed'!
    const { data: orderRecord, error: orderError } = await supabase
      .from("orders")
      .insert([
        {
          order_number: orderNumber,
          customer_name: customer.fullName,
          customer_email: customer.email,
          customer_phone: customer.phone,
          shipping_address: customer,
          subtotal: calculatedSubtotal,
          shipping_fee: finalShippingFee,
          discount_amount: discountAmount,
          total_amount: finalTotal,
          payment_status: "pending",
          order_status: "placed",
          razorpay_order_id: razorpayOrderId,
        },
      ])
      .select()
      .single();

    if (orderError || !orderRecord) {
      console.error("Supabase order insert error:", orderError);
      return NextResponse.json(
        { error: "Failed to save order. Please try again." },
        { status: 500 }
      );
    }

    // 7. Save order items
    const itemsToInsert = verifiedItems.map((item) => ({
      order_id: orderRecord.id,
      product_id: item.productId,
      product_title: item.title,
      product_slug: item.slug,
      product_image: item.image,
      selling_unit: item.sellingUnit,
      quantity: item.quantity,
      unit_price: item.unitPrice,
      total_price: item.totalPrice,
      fabric_details: item.fabricDetails,
    }));

    const { error: itemsError } = await supabase.from("order_items").insert(itemsToInsert);
    if (itemsError) {
      console.error("Supabase order items insert error:", itemsError);
    }

    return NextResponse.json({
      success: true,
      orderNumber,
      orderId: orderRecord.id,
      subtotal: calculatedSubtotal,
      shippingFee: finalShippingFee,
      amount: finalTotal,
      amountPaise: Math.round(finalTotal * 100),
      currency: "INR",
      razorpayOrderId,
      razorpayKeyId: rzpConfigured ? razorpayKeyId : null,
    });
  } catch (error: any) {
    console.error("Order creation failed:", error);
    return NextResponse.json({ error: error.message || "Order creation failed" }, { status: 500 });
  }
}
