import { prisma } from "@/lib/prisma";
import { getSignedInStaff, hasStaffPermission } from "@/lib/staff-session";

export async function GET(
    _request: Request,
    { params }: { params: Promise<{ id: string }> },
) {
    const { id: value } = await params;
    const id = Number(value);

    if (!/^[1-9]\d{0,9}$/.test(value) || id > 2_147_483_647) {
        return new Response(null, { status: 404 });
    }

    const staff = await getSignedInStaff();
    const canViewDraft = Boolean(staff && hasStaffPermission(staff, "PRODUCT_CREATE"));

    const photo = await prisma.productPhoto.findFirst({
        where: { id, ...(canViewDraft ? {} : { product: { isActive: true } }) },
        select: { data: true },
    });

    if (!photo) return new Response(null, { status: 404 });

    return new Response(new Uint8Array(photo.data), {
        headers: {
            "Content-Type": "image/webp",
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
        },
    });
}