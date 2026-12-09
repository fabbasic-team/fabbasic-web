import { NextRequest, NextResponse } from "next/server";
import { verifyAdminSession } from "@/utils/auth";
import { createAdminClient } from "@/utils/supabase/admin";

function getIstDateKey(dateInput: Date | string): string {
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export async function GET(request: NextRequest) {
  const token = request.cookies.get("fab_admin_session")?.value;
  const session = await verifyAdminSession(token);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = createAdminClient();

  let tablesReady = false;
  let stats = {
    productsCount: 0,
    categoriesCount: 0,
    bannersCount: 0,
    ordersCount: 0, // Strictly verified PAID & non-cancelled orders
    allOrdersCount: 0,
    totalRevenue: 0, // Strictly verified PAID & non-cancelled revenue
    todayRevenue: 0, // IST Asia/Kolkata
    todayOrders: 0,
    yesterdayRevenue: 0, // IST Asia/Kolkata
    yesterdayOrders: 0,
    pendingOrdersCount: 0, // Paid orders awaiting dispatch (confirmed / processing)
  };

  try {
    const { count: prodCount, error: prodErr } = await supabase
      .from("products")
      .select("*", { count: "exact", head: true });

    if (!prodErr) {
      tablesReady = true;
      stats.productsCount = prodCount || 0;

      const [{ count: catCount }, { count: banCount }, { data: orders }] = await Promise.all([
        supabase.from("categories").select("*", { count: "exact", head: true }),
        supabase.from("homepage_banners").select("*", { count: "exact", head: true }),
        supabase
          .from("orders")
          .select("total_amount, order_status, payment_status, created_at"),
      ]);

      stats.categoriesCount = catCount || 0;
      stats.bannersCount = banCount || 0;

      if (orders) {
        stats.allOrdersCount = orders.length;

        // Strictly verified PAID & non-cancelled orders only
        const verifiedPaid = orders.filter(
          (o) => o.payment_status === "paid" && o.order_status !== "cancelled"
        );

        stats.ordersCount = verifiedPaid.length;
        stats.totalRevenue = verifiedPaid.reduce(
          (sum, o) => sum + Number(o.total_amount || 0),
          0
        );

        // Paid orders awaiting shipment
        stats.pendingOrdersCount = verifiedPaid.filter(
          (o) => o.order_status === "confirmed" || o.order_status === "processing"
        ).length;

        // Store local timezone (IST Asia/Kolkata 12:00 AM boundaries)
        const now = new Date();
        const todayIst = getIstDateKey(now);
        const yesterdayIst = getIstDateKey(new Date(now.getTime() - 24 * 60 * 60 * 1000));

        for (const o of verifiedPaid) {
          const orderDayIst = getIstDateKey(o.created_at);
          const amt = Number(o.total_amount || 0);
          if (orderDayIst === todayIst) {
            stats.todayOrders++;
            stats.todayRevenue += amt;
          } else if (orderDayIst === yesterdayIst) {
            stats.yesterdayOrders++;
            stats.yesterdayRevenue += amt;
          }
        }
      }
    }
  } catch (err) {
    console.error("DB Status check:", err);
  }

  return NextResponse.json({
    tablesReady,
    stats,
  });
}
