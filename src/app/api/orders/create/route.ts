import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { getRazorpayCredentials } from "@/lib/order-fulfillment";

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

    // 2. Calculate and verify item prices & stock server-side
    let calculatedSubtotal = 0;
    const verifiedItems: any[] = [];

    for (const item of items) {
      const { data: product } = await supabase
        .from("products")
        .select("id, title, slug, price, selling_unit, stock_qty, is_in_stock, is_published, color_name, fabric_composition, fabric_width, brand, images:product_images(image_url, is_primary)")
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

      if (!product.is_in_stock || Number(product.stock_qty) <= 0) {
        return NextResponse.json(
          { error: `"${product.title}" is currently out of stock.` },
          { status: 409 }
        );
      }

      if (qty > Number(product.stock_qty)) {
        return NextResponse.json(
          {
            error: `Only ${product.stock_qty} ${product.selling_unit === "per_metre" ? "metres" : "units"} of "${product.title}" available in stock.`,
          },
          { status: 409 }
        );
      }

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

    // 3. Generate unique order number
    const timestamp = Date.now().toString().slice(-4);
    const random = Math.floor(1000 + Math.random() * 9000);
    const orderNumber = `FB-${new Date().getFullYear()}-${timestamp}${random}`;

    // 4. Initiate Razorpay Order when credentials are configured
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

    // 5. Save order to Supabase — NEVER mark unpaid order as 'confirmed'!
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

    // 6. Save order items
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
