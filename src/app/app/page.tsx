import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth/session";
import { canAccessAdminConsole } from "@/core/guards";

export default async function WorkspaceRouterPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);

  if (!session) {
    redirect("/login");
  }

  if (canAccessAdminConsole(session.role)) {
    redirect("/app/admin");
  }
  redirect("/app/staff");
}
