import Link from "next/link";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getSignedInStaff, hasStaffPermission } from "@/lib/staff-session";

const panelClass =
    "min-w-0 rounded-xl border border-slate-600 bg-[color:var(--dresscot-surface-deep)] p-5 sm:p-6";

export default async function AdminPage() {
    const staff = await getSignedInStaff();
    if (!staff) redirect("/admin/login");

    const isSuperAdmin = staff.role === "SUPER_ADMIN";
    const canAddProduct = hasStaffPermission(staff, "PRODUCT_CREATE");
    const metrics: { label: string; count: number; href?: string }[] = [];

    if (isSuperAdmin) {
        const [products, categories, pendingRequests] = await Promise.all([
            prisma.product.count(),
            prisma.category.count(),
            prisma.staffAccountRequest.count({ where: { status: "PENDING" } }),
        ]);

        metrics.push(
            { label: "Products", count: products },
            { label: "Categories", count: categories },
            {
                label: "Pending staff requests",
                count: pendingRequests,
                href: "/admin/staff-requests",
            },
        );
    }

    return (
        <main className="mx-auto w-full max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
            <div className="flex flex-wrap items-center gap-4 sm:gap-6">
                <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
                    Dashboard
                </h1>

                {canAddProduct && (
                    <Link
                        href="/admin/products/new"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[color:var(--dresscot-sky-blue)] px-4 py-2.5 text-sm font-semibold text-[color:var(--dresscot-black)] hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300"
                    >
                        <span aria-hidden="true" className="text-lg leading-none">+</span>
                        Add product
                    </Link>
                )}
            </div>

            {metrics.length > 0 && (
                <dl className="grid gap-4 sm:grid-cols-3">
                    {metrics.map(({ label, count, href }) => (
                        <div key={label} className={panelClass}>
                            <dt className="text-sm font-medium text-slate-200">{label}</dt>
                            <dd className="mt-3">
                                <span className="block text-4xl font-semibold tracking-tight tabular-nums">
                                    {count.toLocaleString("en-BD")}
                                </span>
                                {href && (
                                    <Link
                                        href={href}
                                        className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-[color:var(--dresscot-sky-blue)] hover:underline focus-visible:outline-2 focus-visible:outline-sky-300"
                                    >
                                        Review requests <span aria-hidden="true">→</span>
                                    </Link>
                                )}
                            </dd>
                        </div>
                    ))}
                </dl>
            )}

            <section
                id="profile"
                aria-labelledby="admin-profile"
                className={`${panelClass} scroll-mt-24`}
            >
                <h2 id="admin-profile" className="text-lg font-semibold">
                    Your profile
                </h2>

                <dl className="mt-4 grid gap-4 border-t border-white/10 pt-4 sm:grid-cols-3">
                    <div className="min-w-0">
                        <dt className="text-sm text-slate-400">Name</dt>
                        <dd className="mt-1 [overflow-wrap:anywhere] text-sm font-medium">
                            {staff.name}
                        </dd>
                    </div>

                    <div className="min-w-0">
                        <dt className="text-sm text-slate-400">Email</dt>
                        <dd className="mt-1 [overflow-wrap:anywhere] text-sm font-medium">
                            {staff.email}
                        </dd>
                    </div>

                    <div>
                        <dt className="text-sm text-slate-400">Role</dt>
                        <dd className="mt-1 text-sm font-medium">
                            {isSuperAdmin ? "Super Admin" : "Admin"}
                        </dd>
                    </div>
                </dl>
            </section>
        </main>
    );
}