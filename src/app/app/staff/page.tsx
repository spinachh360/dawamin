import dynamic from "next/dynamic";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { WorkspaceSkeleton } from "@/components/ui/WorkspaceSkeleton";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth/session";
import { canAccessAdminConsole } from "@/core/guards";

const StaffPortal = dynamic(
  () => import("@/components/staff/StaffPortal").then((m) => m.StaffPortal),
  { loading: () => <WorkspaceSkeleton /> }
);

export default async function StaffPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);

  if (!session) {
    redirect("/login");
  }

  return (
    <StaffPortal
      organizationId={session.organizationId}
      companyName={session.companyName}
      isDemo={session.isDemo}
      viewerIsAdmin={canAccessAdminConsole(session.role)}
    />
  );
}
