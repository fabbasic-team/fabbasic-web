import { NextResponse, type NextRequest } from "next/server";
import { verifyAdminSession } from "@/utils/auth";

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname === "/admin/login") {
    return NextResponse.next();
  }

  const adminToken = request.cookies.get("fab_admin_session")?.value;
  const session = await verifyAdminSession(adminToken);

  if (!session) {
    const loginUrl = new URL("/admin/login", request.url);
    loginUrl.searchParams.set("from", pathname);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  // Strictly protect Admin routes only — never invoke auth middleware on public pages or static assets
  matcher: ["/admin/:path*"],
};
