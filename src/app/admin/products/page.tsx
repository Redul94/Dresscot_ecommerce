import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { campaignStatus, productPricing } from "@/lib/sales";
import { hasStaffPermission } from "@/lib/staff-session";
import { requireProductPermission } from "./catalog";
import { panelClass } from "./product-fields";

export default async function ProductsPage() {
    const staff = await requireProductPermission("PRODUCT_EDIT");

    const products = await prisma.product.findMany({
        orderBy: { id: "desc" },
        select: {
            id: true,
            name: true,
            price: true,
            salePrice: true,
            isActive: true,
            category: { select: { name: true } },
            saleCampaign: { select: { name: true, startsAt: true, endsAt: true } },
        },
    });

    const now = new Date();

    return (
        <main className="mx-auto max-w-7xl space-y-5 px-4 py-8 sm:px-6 lg:px-8">
            <header className="flex flex-wrap items-center justify-between gap-4">
                <h1 className="text-3xl font-semibold">Products</h1>
                {hasStaffPermission(staff, "PRODUCT_CREATE") && (
                    <Link href="/admin/products/new" className="dresscot-primary-button px-4 py-2">
                        Add product
                    </Link>
                )}
            </header>

            <section className={panelClass}>
                {products.length === 0 ? (
                    <p className="text-sm text-slate-300">No products have been added yet.</p>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[44rem] text-left text-sm">
                            <thead className="border-b border-white/10 text-slate-300">
                                <tr>
                                    {["Product", "Category", "Price", "Campaign", "Status", "Action"].map((label) => (
                                        <th key={label} scope="col" className="px-3 py-3 font-medium">
                                            {label}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-white/10">
                                {products.map((product) => {
                                    const pricing = productPricing(product, now);

                                    return (
                                        <tr key={product.id}>
                                            <th scope="row" className="px-3 py-4 font-medium">{product.name}</th>
                                            <td className="px-3 py-4">{product.category.name}</td>
                                            <td className="whitespace-nowrap px-3 py-4">
                                                ৳{pricing.price.toString()}
                                                {pricing.onSale && (
                                                    <span className="ml-2 text-slate-400 line-through">
                                                        ৳{pricing.regularPrice.toString()}
                                                    </span>
                                                )}
                                            </td>
                                            <td className="px-3 py-4">
                                                {product.saleCampaign
                                                    ? `${product.saleCampaign.name} · ${campaignStatus(product.saleCampaign, now)}`
                                                    : "—"}
                                            </td>
                                            <td className="px-3 py-4">{product.isActive ? "Published" : "Draft"}</td>
                                            <td className="px-3 py-4">
                                                <Link
                                                    href={`/admin/products/${product.id}/edit`}
                                                    className="dresscot-text-link text-sky-300"
                                                >
                                                    Edit
                                                </Link>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>
        </main>
    );
}