import { NextResponse } from "next/server";
import { logRouteError } from "@/lib/server/log";
import { evaluatePunchIn, evaluatePunchOut, validateGeofence } from "@/core/attendanceEngine";
import { getRequestSession, isAdminSession, requirePinChanged } from "@/lib/server/authContext";
import { checkRateLimit, clearRateLimit, consumeQuota, getClientIp, recordRateLimitFailure } from "@/lib/server/rateLimit";
import { hasVerifiedStaffPunchCookie } from "@/lib/server/staffPunchToken";
import {
  insertAlertForOrg,
  insertAttendanceForOrg,
  insertAuditLogForOrg,
  loadWorkspaceForOrg,
  setEmployeeDeviceForOrg,
  updateAttendanceForOrg,
  verifyStaffPinForOrg,
} from "@/lib/server/workspaceService";

export async function POST(req: Request) {
  let organizationId: string | undefined;
  try {
    const session = await getRequestSession();
    organizationId = session?.organizationId;
    if (!session) {
      return NextResponse.json({ ok: false, errorCode: "UNAUTHORIZED" }, { status: 401 });
    }
    const pinGate = requirePinChanged(session);
    if (pinGate) return pinGate;

    if (session.isDemo) {
      const quota = consumeQuota(`demo:act:${getClientIp(req)}`, 60, 5 * 60_000);
      if (!quota.allowed) {
        return NextResponse.json(
          { ok: false, errorCode: "RATE_LIMITED", retryAfterSeconds: quota.retryAfterSeconds },
          { status: 429, headers: { "Retry-After": String(quota.retryAfterSeconds) } }
        );
      }
    }

    const body = (await req.json()) as {
      action: "in" | "out";
      userId: string;
      pin?: string;
      adminOverride?: boolean;
      kioskMode?: boolean;
      deviceId: string;
      latitude?: number;
      longitude?: number;
      selfieUrl?: string;
    };

    if (!body.userId || !body.deviceId || (body.action !== "in" && body.action !== "out")) {
      return NextResponse.json({ ok: false, errorCode: "INVALID_PUNCH_REQUEST" }, { status: 400 });
    }

    // Session employees can punch ONLY themselves.
    if (session.role === "employee" && body.userId !== session.userId) {
      return NextResponse.json({ ok: false, errorCode: "FORBIDDEN_OTHER_EMPLOYEE" }, { status: 403 });
    }

    const snap = await loadWorkspaceForOrg(session.organizationId, session.companyName);
    const employee = snap.employees.find((e) => e.id === body.userId && e.isActive);
    if (!employee) {
      return NextResponse.json({ ok: false, errorCode: "EMPLOYEE_NOT_FOUND" }, { status: 404 });
    }

    // Verify punch identity: PIN in request, signed staff punch cookie, or explicit Admin Override.
    let usedAdminOverride = false;
    const isAuthorizedKiosk = isAdminSession(session) && body.kioskMode === true && Boolean(body.pin);
    if (body.pin) {
      const ip = getClientIp(req);
      const rateKeys = [`pin:ip:${ip}`, `pin:user:${session.organizationId}:${employee.id}`];
      const limit = checkRateLimit(rateKeys);
      if (!limit.allowed) {
        return NextResponse.json(
          { ok: false, errorCode: "RATE_LIMITED", retryAfterSeconds: limit.retryAfterSeconds },
          { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } }
        );
      }
      const pinOk = await verifyStaffPinForOrg(session.organizationId, employee.id, body.pin);
      if (!pinOk) {
        const fail = recordRateLimitFailure(rateKeys);
        if (fail.locked) {
          return NextResponse.json(
            { ok: false, errorCode: "RATE_LIMITED", retryAfterSeconds: fail.retryAfterSeconds },
            { status: 429, headers: { "Retry-After": String(fail.retryAfterSeconds) } }
          );
        }
        return NextResponse.json({ ok: false, errorCode: "INVALID_PIN" }, { status: 401 });
      }
      clearRateLimit(rateKeys);
    } else if (await hasVerifiedStaffPunchCookie(session.organizationId, employee.id)) {
      // Verified via /api/staff/verify-pin HTTP-only signed cookie
    } else if (isAdminSession(session) && body.adminOverride === true) {
      usedAdminOverride = true;
    } else {
      return NextResponse.json({ ok: false, errorCode: "PIN_VERIFICATION_REQUIRED" }, { status: 401 });
    }

    // Branch is always server-derived from the employee's assigned branch.
    const branch = snap.branches.find((b) => b.id === employee.branchId) ?? snap.branches[0];
    if (!branch) {
      return NextResponse.json({ ok: false, errorCode: "BRANCH_NOT_FOUND" }, { status: 404 });
    }

    // Server timestamp is authoritative for live punches.
    const timestampIso = new Date().toISOString();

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
        enforceGeofence: !isAuthorizedKiosk,
        allowAfterShiftEnd: usedAdminOverride,
        kioskMode: isAuthorizedKiosk,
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
            createdAt: timestampIso,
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
      if (usedAdminOverride) {
        await insertAuditLogForOrg(session.organizationId, {
          organizationId: session.organizationId,
          actorName: session.fullName,
          action: "ADMIN_PUNCH_OVERRIDE",
          entityType: "attendance",
          entityId: saved.id,
          summary: `Admin ${session.fullName} punched in on behalf of ${employee.fullNameEn}`,
        });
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
            createdAt: timestampIso,
          });
        }
      }

      return NextResponse.json({ ...res, record: saved, geofence: geo });
    }

    const outGeo = validateGeofence(body.latitude, body.longitude, branch);
    const outRes = evaluatePunchOut({
      employee,
      branch,
      tenant: snap.tenant,
      existingRecords: snap.attendance,
      timestampIso,
      deviceId: body.deviceId,
      latitude: body.latitude,
      longitude: body.longitude,
      enforceGeofence: !isAuthorizedKiosk,
      kioskMode: isAuthorizedKiosk,
    });

    if (!outRes.ok) {
      return NextResponse.json(
        { ok: false, errorCode: outRes.errorCode, distanceMeters: outRes.distanceMeters, geofence: outGeo },
        { status: 422 }
      );
    }

    await updateAttendanceForOrg(session.organizationId, outRes.record);
    if (usedAdminOverride) {
      await insertAuditLogForOrg(session.organizationId, {
        organizationId: session.organizationId,
        actorName: session.fullName,
        action: "ADMIN_PUNCH_OVERRIDE",
        entityType: "attendance",
        entityId: outRes.record.id,
        summary: `Admin ${session.fullName} punched out on behalf of ${employee.fullNameEn}`,
      });
    }
    return NextResponse.json(outRes);
  } catch (err) {
    logRouteError("/api/attendance/punch", err, organizationId);
    return NextResponse.json({ ok: false, error: "Invalid punch payload", errorCode: "INTERNAL_ERROR" }, { status: 400 });
  }
}
