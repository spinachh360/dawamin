import { NextResponse } from "next/server";
import { getRequestSession } from "@/lib/server/authContext";
import { insertFieldVisitForOrg } from "@/lib/server/workspaceService";

export async function POST(req: Request) {
  try {
    const session = await getRequestSession();
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = (await req.json()) as {
      userId: string;
      clientName: string;
      latitude: number;
      longitude: number;
      notes?: string;
    };

    await insertFieldVisitForOrg(session.organizationId, {
      id: `fv_${Date.now()}`,
      organizationId: session.organizationId,
      userId: body.userId || session.userId,
      clientName: body.clientName,
      latitude: body.latitude,
      longitude: body.longitude,
      checkInAt: new Date().toISOString(),
      notes: body.notes,
    });

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Failed to log field visit" }, { status: 400 });
  }
}
