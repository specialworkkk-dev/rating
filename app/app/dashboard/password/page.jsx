import PasswordForm from "@/components/PasswordForm";
import PageHead from "@/components/PageHead";
import { ownerMain } from "@/components/ui";
import { getOwnerContext } from "@/lib/ownerContext";
import { getOwnerLang } from "@/lib/ownerLangServer";
import { tr } from "@/lib/ownerLang";

export const metadata = { title: "Change password" };

export default async function OwnerPasswordPage() {
  const { user } = await getOwnerContext();
  const t = tr(await getOwnerLang());
  return (
    <main className={ownerMain}>
      <PageHead icon="🔑" title={t.pwTitle} sub={user.email} back={{ href: "/app/dashboard", label: t.home }} />
      <PasswordForm />
    </main>
  );
}
