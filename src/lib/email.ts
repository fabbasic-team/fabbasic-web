import { getOrderStatusLabel } from "@/lib/order-status";

export interface OrderEmailItem {
  product_title: string;
  product_image?: string | null;
  selling_unit: string;
  quantity: number;
  unit_price: number;
  total_price: number;
  fabric_details?: {
    brand?: string;
    composition?: string;
    width?: string;
    color?: string;
  } | null;
}

export interface OrderEmailPayload {
  order_number: string;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  subtotal: number;
  shipping_fee: number;
  discount_amount?: number;
  total_amount: number;
  payment_status?: string;
  order_status?: string;
  razorpay_payment_id?: string | null;
  tracking_carrier?: string | null;
  tracking_number?: string | null;
  shipping_address?: {
    addressLine1?: string;
    addressLine2?: string;
    city?: string;
    state?: string;
    postalCode?: string;
    country?: string;
  } | null;
  items?: OrderEmailItem[];
}

// Permanent retina transparent FAB BASIC logo hosted on Cloudinary CDN
const BRAND_LOGO_URL =
  "https://res.cloudinary.com/bwu4hzuc/image/upload/w_380,q_auto:best,f_png/fab-basic/brand/fab_basic_logo_transparent.png";

function getSiteOrigin(): string {
  const canonical =
    process.env.CANONICAL_DOMAIN?.trim() ||
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    "fabbasic.com";
  return canonical.startsWith("http")
    ? canonical.replace(/\/$/, "")
    : `https://${canonical.replace(/\/$/, "")}`;
}

function getBrevoConfig() {
  const apiKey = process.env.BREVO_API_KEY?.trim();
  const senderEmail = process.env.BREVO_SENDER_EMAIL?.trim() || "fabbasic.com@gmail.com";
  const senderName = process.env.BREVO_SENDER_NAME?.trim() || "FAB BASIC";
  const adminEmail = process.env.ADMIN_NOTIFICATION_EMAIL?.trim() || senderEmail;
  return { apiKey, senderEmail, senderName, adminEmail };
}

function formatUnit(unit: string, qty: number): string {
  if (unit === "per_metre") return `${qty} m`;
  if (unit === "set") return `${qty} ${qty === 1 ? "set" : "sets"}`;
  return `${qty} ${qty === 1 ? "pc" : "pcs"}`;
}

function escapeHtml(value: string): string {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function optimizeEmailThumb(url?: string | null): string | null {
  if (!url) return null;
  if (url.includes("res.cloudinary.com") && url.includes("/upload/")) {
    return url.replace("/upload/", "/upload/c_fill,w_140,h_176,q_auto:good,f_jpg/");
  }
  return url;
}

function renderLuxuryShell(opts: {
  preheader: string;
  bannerEyebrow: string;
  bannerTitle: string;
  bannerSubline?: string;
  badgeText?: string;
  badgeColor?: "gold" | "green" | "red";
  bodyHtml: string;
  footerNote?: string;
}): string {
  const badgeStyles =
    opts.badgeColor === "green"
      ? "background:#ECFDF5;color:#047857;border:1px solid #A7F3D0;"
      : opts.badgeColor === "red"
      ? "background:#FEF2F2;color:#B91C1C;border:1px solid #FECACA;"
      : "background:rgba(185,154,89,0.16);color:#DFC484;border:1px solid rgba(185,154,89,0.45);";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(opts.bannerTitle)}</title>
</head>
<body style="margin:0;padding:0;background-color:#F3EFE7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#101B35;-webkit-font-smoothing:antialiased;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${escapeHtml(opts.preheader)}</div>

  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#F3EFE7;padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="620" cellpadding="0" cellspacing="0" border="0" style="max-width:620px;width:100%;background-color:#FFFFFF;border:1px solid #E5DEC9;border-radius:4px;overflow:hidden;box-shadow:0 8px 28px rgba(16,27,53,0.08);">
          
          <!-- Champagne Gold Top Accent Bar -->
          <tr>
            <td style="height:4px;background:linear-gradient(90deg,#9E7F3E,#D8BC7E,#B99A59);font-size:0;line-height:0;">&nbsp;</td>
          </tr>

          <!-- Pristine White Letterhead with Exact FAB BASIC Transparent Logo -->
          <tr>
            <td align="center" style="background-color:#FFFFFF;padding:28px 28px 22px 28px;border-bottom:1px solid #EFEAE0;">
              <img src="${BRAND_LOGO_URL}" alt="FAB BASIC — STITCH • STYLE • ELEGANCE" width="190" height="95" style="display:block;width:190px;height:auto;max-width:100%;border:0;margin:0 auto;" />
            </td>
          </tr>

          <!-- Deep Midnight Navy Hero Band -->
          <tr>
            <td align="center" style="background-color:#0D172E;padding:30px 28px;text-align:center;">
              <p style="margin:0 0 8px 0;font-size:11px;font-weight:700;letter-spacing:2.5px;text-transform:uppercase;color:#C8AA6A;">
                ${escapeHtml(opts.bannerEyebrow)}
              </p>
              <h1 style="margin:0;font-family:Georgia,'Times New Roman',serif;font-weight:400;font-size:28px;line-height:1.25;color:#FAF9F6;letter-spacing:0.3px;">
                ${escapeHtml(opts.bannerTitle)}
              </h1>
              ${
                opts.bannerSubline
                  ? `<p style="margin:10px 0 0 0;font-size:13px;line-height:1.6;color:#CBD5E1;">${opts.bannerSubline}</p>`
                  : ""
              }
              ${
                opts.badgeText
                  ? `<div style="margin-top:16px;"><span style="display:inline-block;padding:6px 14px;border-radius:999px;font-size:10px;font-weight:700;letter-spacing:1.8px;text-transform:uppercase;${badgeStyles}">${escapeHtml(opts.badgeText)}</span></div>`
                  : ""
              }
            </td>
          </tr>

          <!-- Main Content Area -->
          <tr>
            <td style="padding:32px 28px;background-color:#FFFFFF;">
              ${opts.bodyHtml}
            </td>
          </tr>

          <!-- Luxury Footer -->
          <tr>
            <td style="background-color:#FAF9F6;padding:24px 28px;border-top:1px solid #E9E5DE;text-align:center;">
              <p style="margin:0 0 6px 0;font-family:Georgia,'Times New Roman',serif;font-size:14px;color:#101B35;letter-spacing:1.5px;">
                FAB BASIC
              </p>
              <p style="margin:0 0 10px 0;font-size:10px;letter-spacing:2.5px;text-transform:uppercase;color:#B99A59;font-weight:700;">
                STITCH &bull; STYLE &bull; ELEGANCE
              </p>
              <p style="margin:0;font-size:11px;line-height:1.6;color:#77736D;">
                ${opts.footerNote || "Curated Luxury Shirting, Bespoke Suiting &amp; Heritage Indian Textiles"}<br/>
                Need assistance? Reply directly to this email or contact <a href="mailto:fabbasic.com@gmail.com" style="color:#101B35;text-decoration:underline;">fabbasic.com@gmail.com</a>
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function renderItemsRowsHtml(items: OrderEmailItem[] = []): string {
  if (!items.length) return "";
  return items
    .map((item) => {
      const details: string[] = [];
      if (item.fabric_details?.color) details.push(`Color: ${escapeHtml(item.fabric_details.color)}`);
      if (item.fabric_details?.width) details.push(`Width: ${escapeHtml(item.fabric_details.width)}`);
      if (item.fabric_details?.composition) details.push(escapeHtml(item.fabric_details.composition));

      const thumbUrl = optimizeEmailThumb(item.product_image);
      const imgCell = thumbUrl
        ? `<img src="${escapeHtml(thumbUrl)}" alt="${escapeHtml(item.product_title)}" width="64" height="80" style="width:64px;height:80px;object-fit:cover;border-radius:3px;border:1px solid #E9E5DE;display:block;" />`
        : `<table role="presentation" width="64" height="80" cellpadding="0" cellspacing="0" border="0" style="width:64px;height:80px;background-color:#0D172E;border-radius:3px;border:1px solid #B99A59;"><tr><td align="center" valign="middle" style="font-family:Georgia,serif;font-size:13px;color:#C8AA6A;letter-spacing:1.5px;">FB</td></tr></table>`;

      return `
        <tr>
          <td style="padding:14px 10px 14px 0;border-bottom:1px solid #EFEAE0;width:72px;vertical-align:top;">
            ${imgCell}
          </td>
          <td style="padding:14px 10px;border-bottom:1px solid #EFEAE0;vertical-align:top;">
            <div style="font-family:Georgia,'Times New Roman',serif;font-size:15px;font-weight:600;color:#101B35;margin-bottom:4px;line-height:1.3;">
              ${escapeHtml(item.product_title)}
            </div>
            ${
              details.length
                ? `<div style="font-size:11.5px;color:#77736D;margin-bottom:6px;line-height:1.45;">${details.join(" &bull; ")}</div>`
                : ""
            }
            <div style="font-size:12px;color:#334155;">
              Length / Qty: <strong style="color:#101B35;">${formatUnit(item.selling_unit, Number(item.quantity))}</strong> &times; ₹${Number(item.unit_price).toLocaleString("en-IN")}
            </div>
          </td>
          <td style="padding:14px 0 14px 10px;border-bottom:1px solid #EFEAE0;text-align:right;vertical-align:top;font-family:Georgia,'Times New Roman',serif;font-size:15px;font-weight:700;color:#101B35;white-space:nowrap;">
            ₹${Number(item.total_price).toLocaleString("en-IN")}
          </td>
        </tr>
      `;
    })
    .join("");
}

function formatAddressHtml(addr?: OrderEmailPayload["shipping_address"]): string {
  if (!addr) return "";
  return [
    addr.addressLine1,
    addr.addressLine2,
    [addr.city, addr.state].filter(Boolean).join(", "),
    addr.postalCode ? `PIN: ${addr.postalCode}` : "",
    addr.country,
  ]
    .filter((v): v is string => Boolean(v))
    .map(escapeHtml)
    .join("<br/>");
}

export async function sendBrevoEmail(payload: {
  to: Array<{ email: string; name?: string }>;
  subject: string;
  htmlContent: string;
  replyTo?: { email: string; name?: string };
}): Promise<{ ok: boolean; messageId?: string; error?: string }> {
  const { apiKey, senderEmail, senderName } = getBrevoConfig();
  if (!apiKey || apiKey.includes("placeholder")) {
    return { ok: false, error: "BREVO_API_KEY not configured" };
  }

  try {
    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "api-key": apiKey,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        sender: { name: senderName, email: senderEmail },
        to: payload.to,
        replyTo: payload.replyTo,
        subject: payload.subject,
        htmlContent: payload.htmlContent,
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      console.error("Brevo SMTP API error:", res.status, data);
      return { ok: false, error: data?.message || `HTTP ${res.status}` };
    }
    return { ok: true, messageId: data?.messageId };
  } catch (error: any) {
    console.error("Brevo send error:", error);
    return { ok: false, error: error?.message || "Network error" };
  }
}

export function buildOrderConfirmationHtml(order: OrderEmailPayload): string {
  const siteOrigin = getSiteOrigin();
  const trackUrl = siteOrigin
    ? `${siteOrigin}/track-order?order=${encodeURIComponent(order.order_number)}`
    : "";
  const addressHtml = formatAddressHtml(order.shipping_address);
  const itemsHtml = renderItemsRowsHtml(order.items);

  const discountRow =
    Number(order.discount_amount || 0) > 0
      ? `<tr>
          <td style="padding:5px 0;color:#047857;font-size:13px;">Privilege Discount</td>
          <td style="padding:5px 0;text-align:right;color:#047857;font-size:13px;font-weight:600;">&minus; ₹${Number(order.discount_amount).toLocaleString("en-IN")}</td>
        </tr>`
      : "";

  const bodyHtml = `
    <p style="margin:0 0 18px 0;font-size:14px;line-height:1.7;color:#334155;">
      Dear <strong style="color:#101B35;">${escapeHtml(order.customer_name)}</strong>,<br/>
      Thank you for choosing FAB BASIC. Your payment has been verified and our master clothiers have reserved your bolts for precision pinking-shear cutting and inspection.
    </p>

    <!-- Order Reference Bar -->
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#FAF9F6;border:1px solid #E9E5DE;border-radius:4px;margin-bottom:24px;">
      <tr>
        <td style="padding:14px 16px;">
          <div style="font-size:10px;text-transform:uppercase;letter-spacing:1.8px;color:#B99A59;font-weight:700;margin-bottom:3px;">Order Number</div>
          <div style="font-family:'Courier New',monospace;font-size:16px;font-weight:700;color:#101B35;">${escapeHtml(order.order_number)}</div>
        </td>
        <td align="right" style="padding:14px 16px;">
          <div style="font-size:10px;text-transform:uppercase;letter-spacing:1.8px;color:#77736D;font-weight:700;margin-bottom:3px;">Dispatch Window</div>
          <div style="font-size:13px;font-weight:600;color:#101B35;">24 &ndash; 48 Business Hours</div>
        </td>
      </tr>
    </table>

    <!-- Ordered Items -->
    <div style="font-size:11px;text-transform:uppercase;letter-spacing:2px;color:#B99A59;font-weight:700;margin-bottom:8px;">
      Selected Fabrics &amp; Cuts
    </div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid #101B35;margin-bottom:20px;">
      ${itemsHtml}
    </table>

    <!-- Price Summary -->
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:24px;">
      <tr>
        <td style="padding:5px 0;color:#64748B;font-size:13px;">Items Subtotal</td>
        <td style="padding:5px 0;text-align:right;color:#101B35;font-size:13px;font-weight:600;">₹${Number(order.subtotal).toLocaleString("en-IN")}</td>
      </tr>
      ${discountRow}
      <tr>
        <td style="padding:5px 0;color:#64748B;font-size:13px;">Insured Bespoke Delivery</td>
        <td style="padding:5px 0;text-align:right;color:${Number(order.shipping_fee) === 0 ? "#B99A59" : "#101B35"};font-size:13px;font-weight:700;">
          ${Number(order.shipping_fee) === 0 ? "Complimentary" : `₹${Number(order.shipping_fee).toLocaleString("en-IN")}`}
        </td>
      </tr>
      <tr>
        <td style="padding:12px 0 0 0;border-top:2px solid #101B35;font-family:Georgia,serif;font-size:17px;font-weight:700;color:#101B35;">Total Paid</td>
        <td style="padding:12px 0 0 0;border-top:2px solid #101B35;text-align:right;font-family:Georgia,serif;font-size:18px;font-weight:700;color:#101B35;">₹${Number(order.total_amount).toLocaleString("en-IN")}</td>
      </tr>
    </table>

    ${
      addressHtml
        ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#FAF9F6;border:1px solid #E9E5DE;border-left:3px solid #B99A59;border-radius:3px;margin-bottom:22px;">
            <tr>
              <td style="padding:16px 18px;font-size:13px;line-height:1.65;color:#334155;">
                <div style="font-size:10px;text-transform:uppercase;letter-spacing:2px;color:#B99A59;font-weight:700;margin-bottom:6px;">Delivery Destination</div>
                <strong style="color:#101B35;">${escapeHtml(order.customer_name)}</strong><br/>
                ${addressHtml}<br/>
                <span style="color:#64748B;">Phone: ${escapeHtml(order.customer_phone)}</span>
              </td>
            </tr>
          </table>`
        : ""
    }

    ${
      trackUrl
        ? `<div style="text-align:center;margin:26px 0 18px 0;">
            <a href="${escapeHtml(trackUrl)}" style="display:inline-block;background-color:#101B35;color:#DFC484;text-decoration:none;padding:13px 28px;border-radius:3px;font-size:11px;font-weight:700;letter-spacing:2px;text-transform:uppercase;border:1px solid #B99A59;">
              Track Live Order Status &rarr;
            </a>
          </div>`
        : ""
    }

    ${
      order.razorpay_payment_id
        ? `<p style="margin:14px 0 0 0;font-size:11px;color:#94A3B8;text-align:center;">Razorpay Payment ID: <span style="font-family:'Courier New',monospace;color:#64748B;">${escapeHtml(order.razorpay_payment_id)}</span></p>`
        : ""
    }
  `;

  return renderLuxuryShell({
    preheader: `Order #${order.order_number} confirmed — ₹${Number(order.total_amount).toLocaleString("en-IN")} paid`,
    bannerEyebrow: "Order Confirmed",
    bannerTitle: "Thank You for Your Bespoke Order",
    bannerSubline: `Order <strong style="color:#DFC484;">#${escapeHtml(order.order_number)}</strong> is confirmed and entering cloth inspection.`,
    badgeText: "Payment Verified",
    badgeColor: "gold",
    bodyHtml,
  });
}

export async function sendOrderConfirmationEmails(order: OrderEmailPayload): Promise<void> {
  const { adminEmail } = getBrevoConfig();
  const customerHtml = buildOrderConfirmationHtml(order);
  const addressHtml = formatAddressHtml(order.shipping_address);
  const itemsHtml = renderItemsRowsHtml(order.items);

  const jobs: Promise<any>[] = [];

  if (order.customer_email) {
    jobs.push(
      sendBrevoEmail({
        to: [{ email: order.customer_email, name: order.customer_name }],
        subject: `Order Confirmed #${order.order_number} — FAB BASIC`,
        htmlContent: customerHtml,
      })
    );
  }

  if (adminEmail) {
    const adminBody = `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#F8FAFC;border:1px solid #E2E8F0;border-radius:4px;margin-bottom:20px;">
        <tr>
          <td style="padding:16px 18px;font-size:13px;line-height:1.7;color:#1E293B;">
            <div style="font-size:10px;text-transform:uppercase;letter-spacing:2px;color:#B99A59;font-weight:700;margin-bottom:6px;">Customer &amp; Payment Verification</div>
            <strong>Customer:</strong> ${escapeHtml(order.customer_name)}<br/>
            <strong>Email:</strong> ${escapeHtml(order.customer_email)}<br/>
            <strong>Phone:</strong> ${escapeHtml(order.customer_phone)}<br/>
            <strong>Razorpay Payment ID:</strong> <span style="font-family:'Courier New',monospace;color:#047857;font-weight:700;">${escapeHtml(order.razorpay_payment_id || "N/A")}</span>
          </td>
        </tr>
      </table>

      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#FAF9F6;border:1px solid #E9E5DE;border-left:3px solid #101B35;border-radius:3px;margin-bottom:20px;">
        <tr>
          <td style="padding:14px 18px;font-size:13px;line-height:1.65;color:#1E293B;">
            <div style="font-size:10px;text-transform:uppercase;letter-spacing:2px;color:#B99A59;font-weight:700;margin-bottom:4px;">Ship To</div>
            ${addressHtml}
          </td>
        </tr>
      </table>

      <div style="font-size:11px;text-transform:uppercase;letter-spacing:2px;color:#B99A59;font-weight:700;margin-bottom:8px;">
        Cutting &amp; Packing Sheet
      </div>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid #101B35;margin-bottom:18px;">
        ${itemsHtml}
      </table>

      <p style="margin:0;text-align:right;font-family:Georgia,serif;font-size:18px;font-weight:700;color:#101B35;">
        Verified Paid Total: ₹${Number(order.total_amount).toLocaleString("en-IN")}
      </p>
    `;

    const adminHtml = renderLuxuryShell({
      preheader: `New paid order #${order.order_number} from ${order.customer_name}`,
      bannerEyebrow: "Atelier Dispatch Alert",
      bannerTitle: `New Paid Order #${order.order_number}`,
      bannerSubline: `Verified payment of <strong style="color:#DFC484;">₹${Number(order.total_amount).toLocaleString("en-IN")}</strong> received from ${escapeHtml(order.customer_name)}.`,
      badgeText: "Ready for Cutting",
      badgeColor: "green",
      bodyHtml: adminBody,
      footerNote: "Internal FAB BASIC Administrative Dispatch Notification",
    });

    jobs.push(
      sendBrevoEmail({
        to: [{ email: adminEmail, name: "FAB BASIC Admin" }],
        subject: `[PAID ORDER] #${order.order_number} — ₹${Number(order.total_amount).toLocaleString("en-IN")} (${order.customer_name})`,
        htmlContent: adminHtml,
      })
    );
  }

  await Promise.allSettled(jobs);
}

export async function sendOrderStatusUpdateEmail(order: OrderEmailPayload): Promise<boolean> {
  if (!order.customer_email || !order.order_status) return false;

  const status = order.order_status;
  const siteOrigin = getSiteOrigin();
  const trackUrl = siteOrigin
    ? `${siteOrigin}/track-order?order=${encodeURIComponent(order.order_number)}`
    : "";

  const statusCopy: Record<
    string,
    {
      subject: string;
      eyebrow: string;
      title: string;
      badge: string;
      badgeColor: "gold" | "green" | "red";
      intro: string;
    }
  > = {
    processing: {
      subject: `Order #${order.order_number}: ${getOrderStatusLabel("processing")} — FAB BASIC`,
      eyebrow: "Atelier Update",
      title: "Your Fabrics Are Being Prepared",
      badge: getOrderStatusLabel("processing"),
      badgeColor: "gold",
      intro:
        "Our clothiers are currently measuring, pinking-shear cutting, and quality-inspecting your fabric selections prior to dispatch.",
    },
    shipped: {
      subject: `Order #${order.order_number}: ${getOrderStatusLabel("shipped")} — FAB BASIC`,
      eyebrow: "Shipment Dispatched",
      title: "Your Bespoke Order Has Shipped",
      badge: getOrderStatusLabel("shipped"),
      badgeColor: "green",
      intro:
        "Your fabric cuts have been moisture-sealed, carefully packed, and handed over to our insured delivery partner.",
    },
    delivered: {
      subject: `Order #${order.order_number}: ${getOrderStatusLabel("delivered")} — FAB BASIC`,
      eyebrow: "Delivery Completed",
      title: "Your Fabrics Have Arrived",
      badge: getOrderStatusLabel("delivered"),
      badgeColor: "green",
      intro:
        "Your FAB BASIC parcel has been marked delivered. We hope these textiles craft an extraordinary garment for your wardrobe.",
    },
    cancelled: {
      subject: `Order #${order.order_number}: ${getOrderStatusLabel("cancelled")} — FAB BASIC`,
      eyebrow: "Order Update",
      title: "Your Order Has Been Cancelled",
      badge: getOrderStatusLabel("cancelled"),
      badgeColor: "red",
      intro:
        order.payment_status === "refunded"
          ? "Your order has been cancelled and your refund has been initiated. Please allow 5–7 business days for your bank to reflect the credit."
          : "Your order has been cancelled as requested. If you have any questions, please reply directly to this email.",
    },
  };

  const cfg = statusCopy[status];
  if (!cfg) return false;

  const trackingBlock =
    order.tracking_number
      ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#FAF9F6;border:1px solid #E9E5DE;border-left:3px solid #B99A59;border-radius:3px;margin:20px 0;">
          <tr>
            <td style="padding:16px 18px;">
              <div style="font-size:10px;text-transform:uppercase;letter-spacing:2px;color:#B99A59;font-weight:700;margin-bottom:6px;">Courier &amp; Tracking Details</div>
              <div style="font-size:13px;color:#101B35;margin-bottom:4px;"><strong>Carrier:</strong> ${escapeHtml(order.tracking_carrier || "Insured Courier")}</div>
              <div style="font-size:14px;color:#101B35;"><strong>Tracking / AWB:</strong> <span style="font-family:'Courier New',monospace;font-weight:700;">${escapeHtml(order.tracking_number)}</span></div>
            </td>
          </tr>
        </table>`
      : "";

  const bodyHtml = `
    <p style="margin:0 0 18px 0;font-size:14px;line-height:1.7;color:#334155;">
      Dear <strong style="color:#101B35;">${escapeHtml(order.customer_name)}</strong>,<br/>
      ${cfg.intro}
    </p>
    ${trackingBlock}
    ${
      order.items?.length
        ? `<div style="font-size:11px;text-transform:uppercase;letter-spacing:2px;color:#B99A59;font-weight:700;margin-bottom:8px;">Order Summary (#${escapeHtml(order.order_number)})</div>
           <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid #101B35;margin-bottom:20px;">
             ${renderItemsRowsHtml(order.items)}
           </table>`
        : ""
    }
    ${
      trackUrl
        ? `<div style="text-align:center;margin-top:22px;">
            <a href="${escapeHtml(trackUrl)}" style="display:inline-block;background-color:#101B35;color:#DFC484;text-decoration:none;padding:13px 28px;border-radius:3px;font-size:11px;font-weight:700;letter-spacing:2px;text-transform:uppercase;border:1px solid #B99A59;">
              View Live Order Status &rarr;
            </a>
          </div>`
        : ""
    }
  `;

  const htmlContent = renderLuxuryShell({
    preheader: `${cfg.title} — Order #${order.order_number}`,
    bannerEyebrow: cfg.eyebrow,
    bannerTitle: cfg.title,
    bannerSubline: `Order <strong style="color:#DFC484;">#${escapeHtml(order.order_number)}</strong>`,
    badgeText: cfg.badge,
    badgeColor: cfg.badgeColor,
    bodyHtml,
  });

  const res = await sendBrevoEmail({
    to: [{ email: order.customer_email, name: order.customer_name }],
    subject: cfg.subject,
    htmlContent,
  });
  return res.ok;
}

export async function sendNewsletterWelcomeEmail(subscriberEmail: string): Promise<boolean> {
  const siteOrigin = getSiteOrigin();
  const bodyHtml = `
    <p style="margin:0 0 16px 0;font-size:14px;line-height:1.75;color:#334155;">
      Welcome to the <strong style="color:#101B35;">FAB BASIC Textile Gazette</strong>.
    </p>
    <p style="margin:0 0 20px 0;font-size:14px;line-height:1.75;color:#334155;">
      You are now on our private list for seasonal mill arrivals — from 80/2 Egyptian Giza cotton shirting and pure Irish linens to Super 180s cashmere-wool ceremonial suiting.
    </p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#FAF9F6;border:1px solid #E9E5DE;border-radius:4px;margin-bottom:22px;">
      <tr>
        <td style="padding:16px 20px;font-size:12.5px;line-height:1.7;color:#475569;">
          <strong style="color:#101B35;">What you will receive:</strong><br/>
          &bull; Early access to limited European &amp; Indian mill bolts<br/>
          &bull; Bespoke tailoring metre guides &amp; drape notes<br/>
          &bull; Private privilege previews before public release
        </td>
      </tr>
    </table>
    ${
      siteOrigin
        ? `<div style="text-align:center;">
            <a href="${escapeHtml(siteOrigin)}/collections" style="display:inline-block;background-color:#101B35;color:#DFC484;text-decoration:none;padding:13px 28px;border-radius:3px;font-size:11px;font-weight:700;letter-spacing:2px;text-transform:uppercase;border:1px solid #B99A59;">
              Explore Current Mill Archive &rarr;
            </a>
          </div>`
        : ""
    }
  `;

  const htmlContent = renderLuxuryShell({
    preheader: "Welcome to the FAB BASIC Textile Gazette — STITCH • STYLE • ELEGANCE",
    bannerEyebrow: "The Fabric Gazette",
    bannerTitle: "Welcome to the House of FAB BASIC",
    bannerSubline: "Private access to refined shirting, suiting &amp; heirloom Indian weaves.",
    badgeText: "Member Confirmed",
    badgeColor: "gold",
    bodyHtml,
  });

  const res = await sendBrevoEmail({
    to: [{ email: subscriberEmail }],
    subject: "Welcome to the FAB BASIC Textile Gazette",
    htmlContent,
  });
  return res.ok;
}

export async function sendContactInquiryEmail(input: {
  name: string;
  email: string;
  message: string;
}): Promise<boolean> {
  const { adminEmail } = getBrevoConfig();
  const bodyHtml = `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#FAF9F6;border:1px solid #E9E5DE;border-radius:4px;margin-bottom:18px;">
      <tr>
        <td style="padding:14px 18px;font-size:13px;line-height:1.65;color:#334155;">
          <strong style="color:#101B35;">Client Name:</strong> ${escapeHtml(input.name)}<br/>
          <strong style="color:#101B35;">Client Email:</strong> <a href="mailto:${escapeHtml(input.email)}" style="color:#101B35;">${escapeHtml(input.email)}</a>
        </td>
      </tr>
    </table>
    <div style="font-size:10px;text-transform:uppercase;letter-spacing:2px;color:#B99A59;font-weight:700;margin-bottom:8px;">Message</div>
    <div style="background:#FFFFFF;border:1px solid #E9E5DE;border-left:3px solid #B99A59;padding:16px 18px;border-radius:3px;font-size:14px;line-height:1.7;color:#1E293B;white-space:pre-line;">
      ${escapeHtml(input.message)}
    </div>
  `;

  const htmlContent = renderLuxuryShell({
    preheader: `New concierge inquiry from ${input.name}`,
    bannerEyebrow: "Client Concierge",
    bannerTitle: `Tailoring Inquiry from ${input.name}`,
    bannerSubline: "Hit Reply to respond directly to this client.",
    bodyHtml,
    footerNote: "Submitted via FAB BASIC Website Contact Form",
  });

  const res = await sendBrevoEmail({
    to: [{ email: adminEmail, name: "FAB BASIC Concierge" }],
    replyTo: { email: input.email, name: input.name },
    subject: `Tailoring Inquiry from ${input.name} — FAB BASIC`,
    htmlContent,
  });
  return res.ok;
}

export async function sendOversellAlertEmail(params: {
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  razorpayPaymentId?: string | null;
  shortages: Array<{ title: string; requested: number; availableBefore: number; unit: string }>;
}): Promise<boolean> {
  const { adminEmail } = getBrevoConfig();
  const rows = params.shortages
    .map(
      (s) =>
        `<tr>
          <td style="padding:8px;border-bottom:1px solid #FECACA;font-weight:600;color:#7F1D1D;">${escapeHtml(s.title)}</td>
          <td style="padding:8px;border-bottom:1px solid #FECACA;text-align:center;">${s.requested} (${escapeHtml(s.unit)})</td>
          <td style="padding:8px;border-bottom:1px solid #FECACA;text-align:center;font-weight:700;color:#B91C1C;">${s.availableBefore}</td>
        </tr>`
    )
    .join("");

  const bodyHtml = `
    <p style="margin:0 0 16px 0;font-size:14px;line-height:1.65;color:#7F1D1D;">
      <strong>Action Required:</strong> A concurrent payment completed for order <strong>#${escapeHtml(params.orderNumber)}</strong> after available stock had already been depleted. Stock has been clamped to <code>0</code> (Out of Stock) — please check mill inventory or initiate a refund in Razorpay Dashboard.
    </p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#FEF2F2;border:1px solid #FECACA;border-radius:4px;margin-bottom:18px;font-size:12.5px;">
      <thead>
        <tr style="background:#FEE2E2;color:#991B1B;text-transform:uppercase;font-size:10px;">
          <th style="padding:8px;text-align:left;">Fabric</th>
          <th style="padding:8px;text-align:center;">Paid Qty</th>
          <th style="padding:8px;text-align:center;">Stock Available</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
    <p style="margin:0;font-size:13px;line-height:1.7;color:#1E293B;">
      <strong>Customer:</strong> ${escapeHtml(params.customerName)}<br/>
      <strong>Phone:</strong> ${escapeHtml(params.customerPhone)}<br/>
      <strong>Email:</strong> ${escapeHtml(params.customerEmail)}<br/>
      <strong>Razorpay Payment ID:</strong> <code style="font-family:monospace;">${escapeHtml(params.razorpayPaymentId || "N/A")}</code>
    </p>
  `;

  const htmlContent = renderLuxuryShell({
    preheader: `URGENT STOCK SHORTAGE on paid order #${params.orderNumber}`,
    bannerEyebrow: "Urgent Inventory Alert",
    bannerTitle: `Stock Shortage on Order #${params.orderNumber}`,
    bannerSubline: "Concurrent checkout completed with insufficient remaining stock.",
    badgeText: "Manual Review Required",
    badgeColor: "red",
    bodyHtml,
    footerNote: "Automated FAB BASIC Concurrency & Oversell Guard",
  });

  const res = await sendBrevoEmail({
    to: [{ email: adminEmail, name: "FAB BASIC Admin" }],
    subject: `[URGENT STOCK SHORTAGE] Paid Order #${params.orderNumber} — Action Needed`,
    htmlContent,
  });
  return res.ok;
}
