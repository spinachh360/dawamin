import { NextResponse } from "next/server";
import { logRouteError } from "@/lib/server/log";
import type { Branch } from "@/core/types";
import { getRequestSession, isAdminSession, requirePinChanged } from "@/lib/server/authContext";
import { deleteBranchForOrg, upsertBranchForOrg } from "@/lib/server/workspaceService";

export async function POST(req: Request) {
  let organizationId: string | undefined;
  try {
    const session = await getRequestSession();
    organizationId = session?.organizationId;
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const pinGate = requirePinChanged(session);
    if (pinGate) return pinGate;
    if (!isAdminSession(session)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    if (session.isDemo) return NextResponse.json({ error: "Demo mode is read-only" }, { status: 403 });

    const raw = (await req.json()) as Partial<Branch> & { branch?: Partial<Branch> };
    // Accept flat body (current client) and legacy { branch: {...} } wrapper.
    const body = (raw.branch ?? raw) as Partial<Branch> & { nameAr: string; nameEn: string };
    const nameAr = body.nameAr?.trim();
    const nameEn = body.nameEn?.trim();
    if (!nameAr || !nameEn) {
      return NextResponse.json({ error: "Branch name (Arabic and English) is required" }, { status: 400 });
    }
    const radius = Number(body.geofenceRadiusMeters ?? 200);
    if (!Number.isFinite(radius) || radius < 25 || radius > 2000) {
      return NextResponse.json({ error: "Geofence radius must be between 25 and 2000 metres" }, { status: 400 });
    }
    const locationSet = body.locationSet === true;
    const latitude = locationSet ? Number(body.latitude) : 0;
    const longitude = locationSet ? Number(body.longitude) : 0;
    if (locationSet) {
      if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || latitude === 0) {
        return NextResponse.json({ error: "Latitude must be between -90 and 90" }, { status: 400 });
      }
      if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180 || longitude === 0) {
        return NextResponse.json({ error: "Longitude must be between -180 and 180" }, { status: 400 });
      }
    }
    const branch = await upsertBranchForOrg(session.organizationId, {
      ...body, nameAr, nameEn, latitude, longitude,
      geofenceRadiusMeters: Math.round(radius), locationSet,
    });
    return NextResponse.json({ ok: true, branch });
  } catch (err) {
    logRouteError("/api/workspace/branches", err, organizationId);
    return NextResponse.json({ error: "Failed to save branch", errorCode: "INTERNAL_ERROR" }, { status: 400 });
  }
}

export async function DELETE(req: Request) {
  let organizationId: string | undefined;
  try {
    const session = await getRequestSession();
    organizationId = session?.organizationId;
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!isAdminSession(session)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    if (session.isDemo) return NextResponse.json({ error: "Demo mode is read-only" }, { status: 403 });

    const { branchId } = (await req.json()) as { branchId: string };
    await deleteBranchForOrg(session.organizationId, branchId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    logRouteError("/api/workspace/branches", err, organizationId);
    return NextResponse.json({ error: "Failed to delete branch", errorCode: "INTERNAL_ERROR" }, { status: 400 });
  }
}
