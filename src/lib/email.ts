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
  razorpay_payment_id?: string | null;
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

function renderItemsRowsHtml(items: OrderEmailItem[] = []): string {
  if (!items.length) return "";
  return items
    .map((item) => {
      const details: string[] = [];
      if (item.fabric_details?.color) details.push(`Color: ${escapeHtml(item.fabric_details.color)}`);
      if (item.fabric_details?.width) details.push(`Width: ${escapeHtml(item.fabric_details.width)}`);
      if (item.fabric_details?.composition) details.push(escapeHtml(item.fabric_details.composition));

      const imgCell = item.product_image
        ? `<img src="${escapeHtml(item.product_image)}" alt="${escapeHtml(item.product_title)}" width="56" height="72" style="width:56px;height:72px;object-fit:cover;border-radius:4px;border:1px solid #E9E5DE;display:block;" />`
        : `<div style="width:56px;height:72px;background:#101B35;color:#B99A59;font-size:11px;font-weight:bold;text-align:center;line-height:72px;border-radius:4px;">FB</div>`;

      return `
        <tr>
          <td style="padding:12px 8px;border-bottom:1px solid #E9E5DE;width:64px;vertical-align:top;">
            ${imgCell}
          </td>
          <td style="padding:12px 8px;border-bottom:1px solid #E9E5DE;vertical-align:top;">
            <div style="font-size:14px;font-weight:600;color:#101B35;margin-bottom:4px;">
              ${escapeHtml(item.product_title)}
            </div>
            ${
              details.length
                ? `<div style="font-size:12px;color:#64748B;margin-bottom:4px;">${details.join(" • ")}</div>`
                : ""
            }
            <div style="font-size:12px;color:#475569;">
              Qty: <strong>${formatUnit(item.selling_unit, Number(item.quantity))}</strong> × ₹${Number(item.unit_price).toLocaleString("en-IN")}
            </div>
          </td>
          <td style="padding:12px 8px;border-bottom:1px solid #E9E5DE;text-align:right;vertical-align:top;font-size:14px;font-weight:700;color:#101B35;white-space:nowrap;">
            ₹${Number(item.total_price).toLocaleString("en-IN")}
          </td>
        </tr>
      `;
    })
    .join("");
}

async function sendBrevoEmail(payload: {
  to: Array<{ email: string; name?: string }>;
  subject: string;
  htmlContent: string;
  replyTo?: { email: string; name?: string };
}): Promise<boolean> {
  const { apiKey, senderEmail, senderName } = getBrevoConfig();
  if (!apiKey || apiKey.includes("placeholder")) {
    return false;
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

    if (!res.ok) {
      const errText = await res.text();
      console.error("Brevo SMTP API error:", res.status, errText);
      return false;
    }
    return true;
  } catch (error) {
    console.error("Brevo send error:", error);
    return false;
  }
}

export async function sendOrderConfirmationEmails(order: OrderEmailPayload): Promise<void> {
  const { adminEmail } = getBrevoConfig();
  const addr = order.shipping_address;
  const addressLine = addr
    ? [
        addr.addressLine1,
        addr.addressLine2,
        [addr.city, addr.state].filter(Boolean).join(", "),
        addr.postalCode ? `PIN: ${addr.postalCode}` : "",
        addr.country,
      ]
        .filter((v): v is string => Boolean(v))
        .map(escapeHtml)
        .join("<br/>")
    : "";

  const itemsHtml = renderItemsRowsHtml(order.items);
  const discountRow =
    Number(order.discount_amount || 0) > 0
      ? `<tr><td style="padding:4px 0;color:#15803D;">Discount</td><td style="padding:4px 0;text-align:right;color:#15803D;">- ₹${Number(order.discount_amount).toLocaleString("en-IN")}</td></tr>`
      : "";

  const customerHtml = `
    <div style="font-family: 'Segoe UI', Georgia, serif; max-width: 620px; margin: 0 auto; background: #FAF9F6; border: 1px solid #E9E5DE; color: #101B35;">
      <div style="background: #101B35; padding: 28px 24px; text-align: center;">
        <h1 style="margin: 0; color: #FAF9F6; font-family: Georgia, serif; font-weight: 400; letter-spacing: 3px; font-size: 26px;">FAB BASIC</h1>
        <p style="margin: 6px 0 0; color: #B99A59; font-size: 11px; letter-spacing: 3px; text-transform: uppercase;">STITCH • STYLE • ELEGANCE</p>
      </div>
      <div style="padding: 28px 24px; background: #FFFFFF;">
        <p style="margin: 0 0 8px; color: #B99A59; font-size: 11px; letter-spacing: 2px; text-transform: uppercase; font-weight: 700;">Payment Verified • Order Confirmed</p>
        <h2 style="margin: 0 0 16px; font-family: Georgia, serif; font-weight: 400; font-size: 24px; color: #101B35;">Thank You, ${escapeHtml(order.customer_name)}</h2>
        <p style="margin: 0 0 20px; font-size: 14px; line-height: 1.6; color: #475569;">
          Your payment has been confirmed for order <strong>#${escapeHtml(order.order_number)}</strong>. Our clothiers are now preparing and measuring your fabrics for dispatch.
        </p>

        <table style="width:100%;border-collapse:collapse;margin-bottom:20px;">
          ${itemsHtml}
        </table>

        <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:20px;">
          <tr>
            <td style="padding:4px 0;color:#64748B;">Items Subtotal</td>
            <td style="padding:4px 0;text-align:right;color:#101B35;font-weight:600;">₹${Number(order.subtotal).toLocaleString("en-IN")}</td>
          </tr>
          ${discountRow}
          <tr>
            <td style="padding:4px 0;color:#64748B;">Shipping</td>
            <td style="padding:4px 0;text-align:right;color:#101B35;font-weight:600;">${Number(order.shipping_fee) === 0 ? "Complimentary" : `₹${Number(order.shipping_fee).toLocaleString("en-IN")}`}</td>
          </tr>
          <tr>
            <td style="padding:10px 0 0;border-top:1px solid #E9E5DE;font-size:15px;font-weight:700;color:#101B35;">Total Paid</td>
            <td style="padding:10px 0 0;border-top:1px solid #E9E5DE;text-align:right;font-size:15px;font-weight:700;color:#101B35;">₹${Number(order.total_amount).toLocaleString("en-IN")}</td>
          </tr>
        </table>

        ${
          addressLine
            ? `<div style="background:#FAF9F6;border:1px solid #E9E5DE;padding:14px 16px;border-radius:4px;font-size:13px;line-height:1.6;margin-bottom:16px;">
                <div style="font-size:11px;text-transform:uppercase;letter-spacing:1.5px;color:#B99A59;font-weight:700;margin-bottom:6px;">Delivery Address</div>
                <div>${addressLine}</div>
                <div style="margin-top:6px;color:#475569;">Phone: ${escapeHtml(order.customer_phone)}</div>
              </div>`
            : ""
        }

        ${
          order.razorpay_payment_id
            ? `<p style="font-size:11px;color:#64748B;margin:0;">Payment Reference: <code style="font-family:monospace;">${escapeHtml(order.razorpay_payment_id)}</code></p>`
            : ""
        }
      </div>
      <div style="padding: 16px 24px; text-align: center; font-size: 11px; color: #64748B; border-top: 1px solid #E9E5DE;">
        Warm regards, The FAB BASIC Tailoring House
      </div>
    </div>
  `;

  // Send customer email & admin notification in parallel
  const jobs: Promise<boolean>[] = [];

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
    const adminHtml = `
      <div style="font-family: 'Segoe UI', sans-serif; max-width: 620px; margin: 0 auto; border: 1px solid #CBD5E1; background: #FFFFFF; color: #0F172A;">
        <div style="background: #0F172A; color: #FFFFFF; padding: 18px 24px;">
          <div style="font-size: 11px; color: #B99A59; letter-spacing: 2px; text-transform: uppercase;">New Paid Order Alert</div>
          <h2 style="margin: 4px 0 0; font-size: 20px;">Order #${escapeHtml(order.order_number)} — ₹${Number(order.total_amount).toLocaleString("en-IN")}</h2>
        </div>
        <div style="padding: 20px 24px;">
          <p style="margin: 0 0 12px; font-size: 13px;">
            <strong>Customer:</strong> ${escapeHtml(order.customer_name)}<br/>
            <strong>Email:</strong> ${escapeHtml(order.customer_email)}<br/>
            <strong>Phone:</strong> ${escapeHtml(order.customer_phone)}<br/>
            <strong>Payment ID:</strong> ${escapeHtml(order.razorpay_payment_id || "N/A")}
          </p>
          <div style="background:#F8FAFC;border:1px solid #E2E8F0;padding:12px;border-radius:4px;font-size:13px;margin-bottom:16px;">
            <strong>Ship To:</strong><br/>${addressLine}
          </div>
          <table style="width:100%;border-collapse:collapse;">
            ${itemsHtml}
          </table>
        </div>
      </div>
    `;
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

export async function sendContactInquiryEmail(input: {
  name: string;
  email: string;
  message: string;
}): Promise<boolean> {
  const { adminEmail } = getBrevoConfig();
  const htmlContent = `
    <div style="font-family: 'Segoe UI', sans-serif; max-width: 580px; margin: 0 auto; border: 1px solid #E9E5DE; padding: 24px; color: #101B35;">
      <p style="font-size: 11px; letter-spacing: 2px; text-transform: uppercase; color: #B99A59; font-weight: 700; margin: 0 0 8px;">FAB BASIC Concierge Inquiry</p>
      <h2 style="margin: 0 0 16px; font-family: Georgia, serif;">New Website Message from ${escapeHtml(input.name)}</h2>
      <p style="font-size: 13px; margin: 0 0 8px;"><strong>From:</strong> ${escapeHtml(input.name)} (${escapeHtml(input.email)})</p>
      <div style="background: #FAF9F6; border: 1px solid #E9E5DE; padding: 16px; border-radius: 4px; font-size: 14px; line-height: 1.6; white-space: pre-line;">
        ${escapeHtml(input.message)}
      </div>
    </div>
  `;

  return sendBrevoEmail({
    to: [{ email: adminEmail, name: "FAB BASIC Concierge" }],
    replyTo: { email: input.email, name: input.name },
    subject: `Tailoring Inquiry from ${input.name} — FAB BASIC`,
    htmlContent,
  });
}
