import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json(
    {
      ok: false,
      error: "Self-service email password reset is not enabled. Please contact your company administrator or support.",
    },
    { status: 501 }
  );
}
