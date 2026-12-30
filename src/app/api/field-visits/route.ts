import { NextResponse } from "next/server";
import { logRouteError } from "@/lib/server/log";
import { getRequestSession } from "@/lib/server/authContext";
import { isBoundedString, isFiniteNumberInRange, isId, isOptionalBoundedString, readJsonBody } from "@/lib/server/validate";
import { insertFieldVisitForOrg } from "@/lib/server/workspaceService";

export async function POST(req: Request) {
  let organizationId: string | undefined;
  try {
    const session = await getRequestSession();
    organizationId = session?.organizationId;
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = await readJsonBody<{
      userId: string;
      clientName: string;
      latitude: number;
      longitude: number;
      notes?: string;
    }>(req, 16_384);
    const userId = body.userId || session.userId;
    if (!isId(userId) || (session.role === "employee" && userId !== session.userId) ||
        !isBoundedString(body.clientName, 1, 120) ||
        !isFiniteNumberInRange(body.latitude, -90, 90) ||
        !isFiniteNumberInRange(body.longitude, -180, 180) ||
        !isOptionalBoundedString(body.notes, 500)) {
      return NextResponse.json({ error: "Invalid field visit", errorCode: "INVALID_FIELD_VISIT" }, { status: 400 });
    }

    await insertFieldVisitForOrg(session.organizationId, {
      id: `fv_${Date.now()}`,
      organizationId: session.organizationId,
      userId,
      clientName: body.clientName.trim(),
      latitude: body.latitude,
      longitude: body.longitude,
      checkInAt: new Date().toISOString(),
      notes: body.notes,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    logRouteError("/api/field-visits", err, organizationId);
    return NextResponse.json({ error: "Failed to log field visit", errorCode: "FIELD_VISIT_FAILED" }, { status: 400 });
  }
}
