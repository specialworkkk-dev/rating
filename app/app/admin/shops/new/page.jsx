import Link from "next/link";
import ShopForm from "@/components/ShopForm";
import { can } from "@/lib/permissions";
import { requirePagePerm } from "@/lib/session";

export const metadata = { title: "Add shop · Admin" };

export default async function NewShopPage() {
  const me = await requirePagePerm("shops_edit");
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Link href="/app/admin" className="inline-block text-sm text-stone-600 hover:text-ink">
        ← All shops
      </Link>
      <ShopForm canPlan={can(me, "plan")} />
    </div>
  );
}
