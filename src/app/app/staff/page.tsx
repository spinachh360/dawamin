import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { StaffPortal } from "@/components/staff/StaffPortal";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth/session";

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
    />
  );
}
