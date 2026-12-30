import { NextResponse } from "next/server";
import { logRouteError } from "@/lib/server/log";
import type { TenantConfig } from "@/core/types";
import { getRequestSession, isAdminSession, requirePinChanged } from "@/lib/server/authContext";
import { updateTenantForOrg } from "@/lib/server/workspaceService";

export async function PATCH(req: Request) {
  let organizationId: string | undefined;
  try {
    const session = await getRequestSession();
    organizationId = session?.organizationId;
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const pinGate = requirePinChanged(session);
    if (pinGate) return pinGate;
    if (!isAdminSession(session)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    if (session.isDemo) return NextResponse.json({ error: "Demo mode is read-only" }, { status: 403 });

    const patch = (await req.json()) as Partial<TenantConfig>;
    await updateTenantForOrg(session.organizationId, patch);
    return NextResponse.json({ ok: true });
  } catch (err) {
    logRouteError("/api/workspace/tenant", err, organizationId);
    return NextResponse.json({ error: "Failed to update tenant", errorCode: "INTERNAL_ERROR" }, { status: 400 });
  }
}
