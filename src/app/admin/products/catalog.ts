import { redirect } from "next/navigation";
import type { Prisma } from "@/generated/prisma/client";
import { getSignedInStaff, hasStaffPermission } from "@/lib/staff-session";

export async function requireProductPermission(
    permission: "PRODUCT_CREATE" | "PRODUCT_EDIT",
) {
    const staff = await getSignedInStaff();

    if (!staff) redirect("/admin/login");
    if (!hasStaffPermission(staff, permission)) redirect("/admin");

    return staff;
}

export function parseProductId(value: string) {
    const id = Number(value);
    return /^[1-9]\d{0,9}$/.test(value) && id <= 2_147_483_647 ? id : null;
}

export const editorSelect = {
    id: true,
    name: true,
    slug: true,
    description: true,
    price: true,
    salePrice: true,
    categoryId: true,
    saleCampaignId: true,
    sizeGuideId: true,
    catalogRevision: true,
    isActive: true,
    variants: {
        orderBy: { id: "asc" },
        select: { id: true, size: true, color: true, sku: true, stock: true },
    },
    photos: {
        orderBy: { position: "asc" },
        select: { id: true },
    },
} satisfies Prisma.ProductSelect;