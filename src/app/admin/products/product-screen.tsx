import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { campaignStatus } from "@/lib/sales";
import { hasStaffPermission } from "@/lib/staff-session";
import { saveProduct } from "./actions";
import { editorSelect, requireProductPermission } from "./catalog";
import ProductEditor from "./product-editor";
import { formTheme, type CategoryChoice, type ProductFields } from "./product-fields";

export default async function ProductScreen({
    id,
    saved,
}: {
    id: number | null;
    saved: string | undefined;
}) {
    const staff = await requireProductPermission(id === null ? "PRODUCT_CREATE" : "PRODUCT_EDIT");
    const canManageSale = hasStaffPermission(staff, "PRODUCT_SALE");
    const canEdit = hasStaffPermission(staff, "PRODUCT_EDIT");

    const product = id === null
        ? null
        : await prisma.product.findUnique({ where: { id }, select: editorSelect });

    if (id !== null && !product) notFound();

    const [rows, guides, saleCampaigns] = await Promise.all([
        prisma.category.findMany({
            orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
            select: { id: true, name: true, parentId: true, isActive: true },
        }),
        prisma.sizeGuide.findMany({
            orderBy: { name: "asc" },
            select: { id: true, name: true },
        }),
        canManageSale
            ? prisma.saleCampaign.findMany({
                where: {
                    OR: [
                        { endsAt: { gt: new Date() } },
                        ...(product?.saleCampaignId ? [{ id: product.saleCampaignId }] : []),
                    ],
                },
                orderBy: { startsAt: "asc" },
                select: { id: true, name: true, startsAt: true, endsAt: true },
            })
            : [],
    ]);

    const childrenByParent = new Map<number | null, typeof rows>();

    for (const row of rows) {
        const children = childrenByParent.get(row.parentId) ?? [];
        children.push(row);
        childrenByParent.set(row.parentId, children);
    }

    function choices(
        parentId: number | null,
        rootId: number | null,
        prefix: string,
        parentActive: boolean,
    ): CategoryChoice[] {
        return (childrenByParent.get(parentId) ?? []).flatMap((row) => {
            const path = prefix ? prefix + " › " + row.name : row.name;
            const active = parentActive && row.isActive;
            const root = rootId ?? row.id;

            return [
                { id: row.id, rootId: root, name: row.name, path, active },
                ...choices(row.id, root, path, active),
            ];
        });
    }

    const initial: ProductFields = {
        id,
        revision: product?.catalogRevision ?? 0,
        name: product?.name ?? "",
        slug: product?.slug ?? "",
        description: product?.description ?? "",
        price: product?.price.toString() ?? "",
        salePrice: product?.salePrice?.toString() ?? "",
        categoryId: product?.categoryId ?? null,
        saleCampaignId: product?.saleCampaignId ?? null,
        sizeGuideId: product?.sizeGuideId ?? null,
        isActive: product?.isActive ?? false,
        variants: product?.variants.map(({ stock, ...variant }) => ({
            ...variant,
            stock: String(stock),
        })) ?? [],
        photoIds: product?.photos.map(({ id }) => id) ?? [],
    };

    return (
        <main className={`mx-auto max-w-7xl space-y-5 px-4 py-8 sm:px-6 lg:px-8 ${formTheme}`}>
            {canEdit && (
                <Link href="/admin/products" className="dresscot-text-link text-sm">
                    Back to products
                </Link>
            )}

            <ProductEditor
                key={`${id ?? "new"}:${initial.revision}:${saved ?? ""}`}
                initial={initial}
                categories={choices(null, null, "", true)}
                guides={guides}
                campaigns={saleCampaigns.map((campaign) => ({
                    id: campaign.id,
                    name: `${campaign.name} · ${campaignStatus(campaign)}`,
                }))}
                canManageSale={canManageSale}
                saved={saved !== undefined}
                saveAction={saveProduct.bind(null, id)}
            />
        </main>
    );
}