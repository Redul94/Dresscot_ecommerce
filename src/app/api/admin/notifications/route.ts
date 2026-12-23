import { prisma } from "@/lib/prisma";
import { staffNotificationKinds } from "@/lib/staff-notifications";
import { getSignedInStaff } from "@/lib/staff-session";

export async function GET() {
    const staff = await getSignedInStaff();
    const headers = { "Cache-Control": "private, no-store" };

    if (!staff) return new Response(null, { status: 401, headers });

    const kinds = staffNotificationKinds(staff);

    if (kinds.length === 0) {
        return Response.json({ unread: 0, items: [] }, { headers });
    }

    const where = {
        kind: { in: kinds },
        reads: { none: { staffUserId: staff.id } },
    };

    const [unread, items] = await prisma.$transaction(
        [
            prisma.staffNotification.count({ where }),
            prisma.staffNotification.findMany({
                where,
                orderBy: [{ createdAt: "desc" }, { id: "desc" }],
                take: 20,
                select: { id: true, kind: true, referenceId: true },
            }),
        ],
        { isolationLevel: "RepeatableRead" },
    );

    return Response.json({ unread, items }, { headers });
}