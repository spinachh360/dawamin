import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AdminConsole } from "@/components/admin/AdminConsole";
import { canAccessAdminConsole } from "@/core/guards";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth/session";

export default async function AdminPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);

  if (!session) {
    redirect("/login");
  }

  if (!canAccessAdminConsole(session.role)) {
    redirect("/app/staff");
  }

  return (
    <AdminConsole
      organizationId={session.organizationId}
      companyName={session.companyName}
      adminName={session.fullName}
      isDemo={session.isDemo}
    />
  );
}
