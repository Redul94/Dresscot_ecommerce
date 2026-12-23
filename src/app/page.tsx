import Link from "next/link";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getSignedInStaff, hasStaffPermission } from "@/lib/staff-session";

type AdminTool = {
  href: string;
  label: string;
  pending?: number;
};

const panelClass =
  "min-w-0 overflow-hidden rounded-xl border border-white/10 bg-[color:var(--dresscot-surface-deep)]";

export default async function AdminPage() {
  const staff = await getSignedInStaff();
  if (!staff) redirect("/admin/login");

  const isSuperAdmin = staff.role === "SUPER_ADMIN";
  const tools: AdminTool[] = [];

  if (hasStaffPermission(staff, "PRODUCT_CREATE")) {
    tools.push({ href: "/admin/products/new", label: "Add product" });
  }

  if (isSuperAdmin) {
    const pending = await prisma.staffAccountRequest.count({
      where: { status: "PENDING" },
    });

    tools.push(
      { href: "/admin/categories", label: "Categories" },
      { href: "/admin/staff-requests", label: "Staff accounts", pending },
      { href: "/admin/staff-access", label: "Staff permissions" },
    );
  }

  const initials = staff.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0))
    .join("")
    .toUpperCase();

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
      <div className="grid items-start gap-5 lg:grid-cols-[18rem_minmax(0,1fr)]">
        <section aria-label="Staff profile" className={`${panelClass} p-5`}>
          <div
            aria-hidden="true"
            className="grid size-12 place-items-center rounded-lg bg-sky-300/12 text-base font-semibold text-[color:var(--dresscot-sky-blue)]"
          >
            {initials}
          </div>

          <h1 className="mt-4 break-words text-xl font-semibold">
            {staff.name}
          </h1>
          <p className="mt-1 break-words text-sm text-slate-300">
            {staff.email}
          </p>

          <span className="mt-4 inline-flex rounded-md border border-white/15 px-2.5 py-1 text-xs font-medium">
            {isSuperAdmin ? "Super Admin" : "Admin"}
          </span>
        </section>

        <section aria-labelledby="admin-tools" className={panelClass}>
          <h2 id="admin-tools" className="border-b border-white/10 px-5 py-4 font-semibold">
            Admin tools
          </h2>

          {tools.length > 0 ? (
            <nav aria-label="Admin tools" className="divide-y divide-white/10">
              {tools.map((tool) => (
                <Link
                  key={tool.href}
                  href={tool.href}
                  className="flex items-center justify-between gap-3 px-5 py-4 text-sm font-medium hover:bg-white/5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sky-300"
                >
                  <span>{tool.label}</span>

                  <span className="flex items-center gap-3">
                    {!!tool.pending && (
                      <span className="rounded-full bg-sky-300/12 px-2.5 py-1 text-xs text-[color:var(--dresscot-sky-blue)]">
                        {tool.pending} pending
                      </span>
                    )}
                    <span aria-hidden="true" className="text-lg leading-none text-slate-400">
                      ›
                    </span>
                  </span>
                </Link>
              ))}
            </nav>
          ) : (
            <p className="px-5 py-4 text-sm text-slate-300">
              No tools have been assigned to your account.
            </p>
          )}
        </section>
      </div>
    </main>
  );
}