import { NextResponse } from "next/server";
import { evaluatePunchIn, evaluatePunchOut, validateGeofence } from "@/core/attendanceEngine";
import { getRequestSession } from "@/lib/server/authContext";
import {
  insertAlertForOrg,
  insertAttendanceForOrg,
  loadWorkspaceForOrg,
  setEmployeeDeviceForOrg,
  updateAttendanceForOrg,
} from "@/lib/server/workspaceService";

export async function POST(req: Request) {
  try {
    const session = await getRequestSession();
    if (!session) {
      return NextResponse.json({ ok: false, errorCode: "UNAUTHORIZED" }, { status: 401 });
    }

    const body = (await req.json()) as {
      action: "in" | "out";
      userId: string;
      branchId?: string;
      timestampIso?: string;
      deviceId: string;
      latitude?: number;
      longitude?: number;
      enforceGeofence?: boolean;
      selfieUrl?: string;
    };

    const snap = await loadWorkspaceForOrg(session.organizationId, session.companyName);
    const employee = snap.employees.find((e) => e.id === body.userId && e.isActive);
    if (!employee) {
      return NextResponse.json({ ok: false, errorCode: "EMPLOYEE_NOT_FOUND" }, { status: 404 });
    }

    const branch =
      snap.branches.find((b) => b.id === (body.branchId || employee.branchId)) ?? snap.branches[0];
    if (!branch) {
      return NextResponse.json({ ok: false, errorCode: "BRANCH_NOT_FOUND" }, { status: 404 });
    }

    const timestampIso = body.timestampIso || new Date().toISOString();

    if (body.action === "in") {
      const geo = validateGeofence(body.latitude, body.longitude, branch);
      const res = evaluatePunchIn({
        employee,
        branch,
        tenant: snap.tenant,
        existingRecords: snap.attendance,
        timestampIso,
        deviceId: body.deviceId,
        latitude: body.latitude,
        longitude: body.longitude,
        enforceGeofence: body.enforceGeofence ?? false,
        selfieUrl: body.selfieUrl,
      });

      if (!res.ok) {
        if (res.errorCode === "DEVICE_MISMATCH") {
          await insertAlertForOrg(session.organizationId, {
            id: `al_${Date.now()}`,
            organizationId: session.organizationId,
            userId: employee.id,
            type: "DEVICE_MISMATCH",
            messageAr: `محاولة تسجيل حضور من جهاز غير مسجل للموظف (${employee.fullNameAr}).`,
            messageEn: `Blocked punch attempt from unbound device for ${employee.fullNameEn}.`,
            workDate: timestampIso.slice(0, 10),
            createdAt: new Date().toISOString(),
          });
        }
        return NextResponse.json(
          { ok: false, errorCode: res.errorCode, distanceMeters: res.distanceMeters, geofence: geo },
          { status: 422 }
        );
      }

      const saved = await insertAttendanceForOrg(session.organizationId, res.record);
      if (res.bindDeviceId) {
        await setEmployeeDeviceForOrg(session.organizationId, employee.id, res.bindDeviceId);
      }
      if (res.lateStreakWarning) {
        const exists = snap.alerts.some(
          (a) => a.type === "LATE_STREAK" && a.userId === employee.id && a.workDate === saved.workDate
        );
        if (!exists) {
          await insertAlertForOrg(session.organizationId, {
            id: `al_late_${Date.now()}`,
            organizationId: session.organizationId,
            userId: employee.id,
            type: "LATE_STREAK",
            messageAr: `تنبيه تأخير متكرر (${res.streakCount} أيام متتالية) للموظف ${employee.fullNameAr}.`,
            messageEn: `Consecutive lateness alert (${res.streakCount} shifts in a row) for ${employee.fullNameEn}.`,
            workDate: saved.workDate,
            createdAt: new Date().toISOString(),
          });
        }
      }

      return NextResponse.json({ ...res, record: saved, geofence: geo });
    }

    const outRes = evaluatePunchOut({
      employee,
      tenant: snap.tenant,
      existingRecords: snap.attendance,
      timestampIso,
      deviceId: body.deviceId,
    });

    if (!outRes.ok) {
      return NextResponse.json({ ok: false, errorCode: outRes.errorCode }, { status: 422 });
    }

    await updateAttendanceForOrg(session.organizationId, outRes.record);
    return NextResponse.json(outRes);
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid punch payload" }, { status: 400 });
  }
}
