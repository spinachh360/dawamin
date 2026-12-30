import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { evaluatePunchIn, evaluatePunchOut, validateGeofence } from "@/core/attendanceEngine";
import type { AttendanceRecord, Branch, EmployeeProfile, TenantConfig } from "@/core/types";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth/session";
import { getRepository } from "@/lib/repositories";

export async function POST(req: Request) {
  try {
    const cookieStore = await cookies();
    const session = await verifySessionToken(cookieStore.get(SESSION_COOKIE_NAME)?.value);
    if (!session) {
      return NextResponse.json({ ok: false, errorCode: "UNAUTHORIZED" }, { status: 401 });
    }

    const body = (await req.json()) as {
      organizationId: string;
      action: "in" | "out";
      employee: EmployeeProfile;
      branch: Branch;
      tenant: TenantConfig;
      existingRecords: AttendanceRecord[];
      timestampIso?: string;
      deviceId: string;
      latitude?: number;
      longitude?: number;
      enforceGeofence?: boolean;
      selfieUrl?: string;
    };

    if (
      !body.tenant?.id ||
      body.tenant.id !== session.organizationId ||
      (body.organizationId && body.organizationId !== session.organizationId) ||
      body.employee?.organizationId !== session.organizationId ||
      body.branch?.organizationId !== session.organizationId
    ) {
      return NextResponse.json({ ok: false, errorCode: "FORBIDDEN_TENANT" }, { status: 403 });
    }

    const timestampIso = body.timestampIso || new Date().toISOString();
    const repo = getRepository();

    if (body.action === "in") {
      const geo = validateGeofence(body.latitude, body.longitude, body.branch);
      const res = evaluatePunchIn({
        employee: body.employee,
        branch: body.branch,
        tenant: body.tenant,
        existingRecords: body.existingRecords,
        timestampIso,
        deviceId: body.deviceId,
        latitude: body.latitude,
        longitude: body.longitude,
        enforceGeofence: body.enforceGeofence ?? true,
        selfieUrl: body.selfieUrl,
      });

      if (!res.ok) {
        return NextResponse.json(
          { ok: false, errorCode: res.errorCode, distanceMeters: res.distanceMeters, geofence: geo },
          { status: 422 }
        );
      }

      await repo.appendAttendance(res.record);
      return NextResponse.json({ ...res, geofence: geo });
    }

    const outRes = evaluatePunchOut({
      employee: body.employee,
      tenant: body.tenant,
      existingRecords: body.existingRecords,
      timestampIso,
      deviceId: body.deviceId,
    });

    if (!outRes.ok) {
      return NextResponse.json({ ok: false, errorCode: outRes.errorCode }, { status: 422 });
    }

    await repo.updateAttendance(outRes.record);
    return NextResponse.json(outRes);
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid punch payload" }, { status: 400 });
  }
}
