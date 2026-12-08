import { ButtonLink } from "@/components/app/button-link";
import { Logo } from "@/components/app/common";
import { AccountMenu, MainNav, type NavItem } from "@/components/app/site-nav";
import { ROLE_LABEL } from "@/lib/team";
import { canManage, getSession, getTenant } from "@/lib/tenant";

/**
 * Satu navbar untuk semua halaman. Isinya ditentukan akun, bukan halaman:
 * peserta → Tiket saya; Pemilik → Event, Tim, Tiket saya; Staf → Event, Tiket saya.
 * `landing` hanya menambah tautan bagian halaman untuk pengunjung yang belum masuk.
 */
export async function SiteHeader({ landing = false }: { landing?: boolean }) {
  const session = await getSession();
  const tenant = session ? await getTenant() : null;

  const items: NavItem[] = [];
  if (tenant) {
    items.push({ value: "events", label: "Event", href: "/dashboard" });
    if (canManage(tenant.role)) items.push({ value: "team", label: "Tim", href: "/dashboard/team" });
  }
  items.push({ value: "tickets", label: "Tiket saya", href: "/tiket" });

  return (
    <header className="border-b-2 bg-card">
      <div className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-2.5">
        <Logo className={session ? "mr-auto text-[1.75rem] [&>span]:hidden sm:[&>span]:inline" : "mr-auto text-[1.75rem]"} />
        {session ? (
          <>
            <MainNav items={items} />
            <AccountMenu
              name={session.user.name}
              email={session.user.email}
              org={
                tenant && {
                  name: tenant.org.name,
                  slug: tenant.org.slug,
                  roleLabel: ROLE_LABEL[tenant.role],
                  isOwner: tenant.role === "owner",
                }
              }
            />
          </>
        ) : (
          <>
            {landing && (
              <>
                <a href="#cara" className="hidden px-2 py-2 font-bold hover:text-primary md:inline">Alur antrean</a>
                <a href="#fitur" className="hidden px-2 py-2 font-bold hover:text-primary md:inline">Fitur</a>
              </>
            )}
            <ButtonLink variant="outline" href="/sign-in">Masuk</ButtonLink>
            {landing && <ButtonLink href="/sign-up">Buat akun</ButtonLink>}
          </>
        )}
      </div>
    </header>
  );
}
