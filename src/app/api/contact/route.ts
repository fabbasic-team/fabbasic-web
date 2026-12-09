import { NextRequest, NextResponse } from "next/server";
import { sendContactInquiryEmail } from "@/lib/email";

export async function POST(request: NextRequest) {
  try {
    const { name, email, message } = await request.json();

    if (!name?.trim() || !email?.includes("@") || !message?.trim()) {
      return NextResponse.json(
        { error: "Please fill in your name, a valid email, and your message." },
        { status: 400 }
      );
    }

    const sent = await sendContactInquiryEmail({
      name: name.trim(),
      email: email.trim(),
      message: message.trim(),
    });

    if (!sent) {
      return NextResponse.json(
        { error: "Unable to send inquiry right now. Please email us directly." },
        { status: 502 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Thank you. Our tailoring concierge has received your message and will respond shortly.",
    });
  } catch (error: any) {
    console.error("Contact API error:", error);
    return NextResponse.json({ error: error.message || "Failed to send inquiry" }, { status: 500 });
  }
}
