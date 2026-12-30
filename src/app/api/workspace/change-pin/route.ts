import { NextResponse } from "next/server";
import { createSessionToken, SESSION_COOKIE_NAME } from "@/lib/auth/session";
import { getRequestSession } from "@/lib/server/authContext";
import { changeUserPinForOrg, insertAuditLogForOrg } from "@/lib/server/workspaceService";

export async function POST(req: Request) {
  try {
    const session = await getRequestSession();
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (session.isDemo) return NextResponse.json({ error: "Demo mode is read-only" }, { status: 403 });

    const { newPin } = (await req.json()) as { newPin?: string };
    const clean = (newPin ?? "").trim();
    const requiredLen = session.role === "owner" || session.role === "hr_manager" ? 6 : 4;
    if (!new RegExp(`^\\d{${requiredLen}}$`).test(clean)) {
      return NextResponse.json({ error: `PIN must be ${requiredLen} digits` }, { status: 400 });
    }
    if (clean === "100100") {
      return NextResponse.json({ error: "Default PIN 100100 is not allowed" }, { status: 400 });
    }

    await changeUserPinForOrg(session.organizationId, session.userId, clean);
    await insertAuditLogForOrg(session.organizationId, {
      organizationId: session.organizationId,
      actorName: session.fullName,
      action: "CHANGE_PIN",
      entityType: "user",
      entityId: session.userId,
      summary: `Updated executive/staff PIN for ${session.fullName}`,
    });

    const refreshed = await createSessionToken({
      userId: session.userId,
      organizationId: session.organizationId,
      email: session.email,
      fullName: session.fullName,
      companyName: session.companyName,
      role: session.role,
      isDemo: session.isDemo,
      mustChangePin: false,
    });

    const res = NextResponse.json({ ok: true });
    res.cookies.set(SESSION_COOKIE_NAME, refreshed, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 7 * 86400,
    });
    return res;
  } catch {
    return NextResponse.json({ error: "Failed to change PIN" }, { status: 400 });
  }
}
