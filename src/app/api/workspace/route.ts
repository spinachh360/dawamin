import { NextResponse } from "next/server";
import { flagMissedPunchOuts } from "@/core/attendanceEngine";
import { canAccessAdminConsole } from "@/core/guards";
import { getRequestSession } from "@/lib/server/authContext";
import { loadWorkspaceForOrg, scopeWorkspaceForStaff } from "@/lib/server/workspaceService";

export async function GET() {
  try {
    const session = await getRequestSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (session.isDemo && process.env.NODE_ENV === "production" && process.env.DAWAMIN_DEMO_LOGIN !== "enabled") {
      return NextResponse.json({ error: "Demo mode is disabled" }, { status: 403 });
    }

    const full = await loadWorkspaceForOrg(session.organizationId, session.companyName);
    // Staff sessions get own-data-only payload; admin/demo-owner full.
    const snap = canAccessAdminConsole(session.role) ? full : scopeWorkspaceForStaff(full, session.userId);
    const todayKey = new Date().toISOString().slice(0, 10);
    snap.attendance = flagMissedPunchOuts(snap.attendance, todayKey);

    return NextResponse.json(
      { ok: true, workspace: snap },
      { headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to load workspace";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
