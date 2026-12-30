import { NextResponse } from "next/server";
import type { EmployeeProfile } from "@/core/types";
import { normalizeSchedule, validateWeeklySchedule } from "@/core/schedule";
import { getRequestSession, isAdminSession, requirePinChanged } from "@/lib/server/authContext";
import {
  deleteEmployeeForOrg,
  insertAuditLogForOrg,
  setEmployeeDeviceForOrg,
  upsertEmployeeForOrg,
} from "@/lib/server/workspaceService";

export async function POST(req: Request) {
  try {
    const session = await getRequestSession();
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const pinGate = requirePinChanged(session);
    if (pinGate) return pinGate;
    if (!isAdminSession(session)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    if (session.isDemo) return NextResponse.json({ error: "Demo mode is read-only" }, { status: 403 });

    const body = (await req.json()) as {
      employee: Partial<EmployeeProfile> & { fullNameAr: string; fullNameEn: string; branchId: string };
      newPlainPin?: string;
    };
    if (body.employee.weeklySchedule !== undefined) {
      const scheduleErrors = validateWeeklySchedule(body.employee.weeklySchedule);
      if (scheduleErrors.length) {
        return NextResponse.json({ error: scheduleErrors[0].message }, { status: 400 });
      }
      body.employee.weeklySchedule = normalizeSchedule(body.employee.weeklySchedule);
    }
    const employee = await upsertEmployeeForOrg(session.organizationId, body.employee, body.newPlainPin);
    return NextResponse.json({ ok: true, employee });
  } catch (err) {
    console.error(JSON.stringify({ level: "error", event: "employee_save_failed", error: err instanceof Error ? err.message : String(err) }));
    const msg = err instanceof Error ? err.message : "";
    const safe = /^(Invalid|Missing|PIN|Email|Employee|Branch|Schedule|Seat|Demo)/.test(msg) ? msg : "Failed to save employee";
    return NextResponse.json({ error: safe, errorCode: "EMPLOYEE_SAVE_FAILED" }, { status: 400 });
  }
}

export async function PATCH(req: Request) {
  try {
    const session = await getRequestSession();
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!isAdminSession(session)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    if (session.isDemo) return NextResponse.json({ error: "Demo mode is read-only" }, { status: 403 });

    const { userId } = (await req.json()) as { userId: string };
    await setEmployeeDeviceForOrg(session.organizationId, userId, null);
    await insertAuditLogForOrg(session.organizationId, {
      organizationId: session.organizationId,
      actorName: session.fullName,
      action: "RESET_DEVICE",
      entityType: "user",
      entityId: userId,
      summary: `Device binding reset by ${session.fullName}`,
    });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Failed to reset device" }, { status: 400 });
  }
}

export async function DELETE(req: Request) {
  try {
    const session = await getRequestSession();
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!isAdminSession(session)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    if (session.isDemo) return NextResponse.json({ error: "Demo mode is read-only" }, { status: 403 });

    // Admin UI sends { id }; accept both. This archives (soft-delete):
    // attendance/payroll history is preserved, sign-in is disabled.
    const body = (await req.json()) as { userId?: string; id?: string };
    const userId = body.userId || body.id;
    if (!userId) return NextResponse.json({ error: "Missing employee id" }, { status: 400 });
    await deleteEmployeeForOrg(session.organizationId, userId);
    return NextResponse.json({ ok: true, archived: true });
  } catch (err) {
    console.error(
      JSON.stringify({
        level: "error",
        event: "employee_archive_failed",
        error: err instanceof Error ? err.message : String(err),
      })
    );
    return NextResponse.json({ error: "Failed to archive employee" }, { status: 400 });
  }
}
