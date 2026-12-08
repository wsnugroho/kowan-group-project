import { SiteHeader } from "@/components/app/site-header";
import { requireTenant } from "@/lib/tenant";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  await requireTenant();
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:py-10">{children}</main>
    </div>
  );
}
