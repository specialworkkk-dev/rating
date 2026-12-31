import { Suspense } from "react";
import AdminFresh from "@/components/AdminFresh";
import AppHeader from "@/components/AppHeader";
import ErrorWatch from "@/components/ErrorWatch";
import PwaRegister from "@/components/PwaRegister";
import { appMetadata, appViewport } from "@/lib/appMeta";
import { ADMIN_SECTIONS, can, canAny } from "@/lib/permissions";
import { requireTeamMember } from "@/lib/session";

export const metadata = appMetadata;
export const viewport = appViewport;

export default async function AdminLayout({ children }) {
  const user = await requireTeamMember();
  // Only the sections this person may open (the super admin sees all of them, plus Team).
  const links = ADMIN_SECTIONS.filter((s) => canAny(user, s.any) && (s.any[0] !== "team" || user.role === "admin")).map((s) => ({
    href: s.href === "/app/admin/token" && !can(user, "token") ? "/app/admin/coin" : s.href === "/app/admin/deals" && !can(user, "deals") ? "/app/admin/deals/billing" : s.href,
    label: s.label,
    ...(s.exact ? { exact: true } : {}),
    ...(s.activeFor ? { activeFor: s.activeFor } : {}),
  }));
  return (
    <>
      <ErrorWatch />
      <PwaRegister />
      <Suspense>
        <AdminFresh />
      </Suspense>
      <AppHeader title={user.role === "admin" ? "Admin" : "Team"} user={user} links={links} />
      <main className="admin-ui mx-auto max-w-5xl px-4 py-6">{children}</main>
    </>
  );
}
