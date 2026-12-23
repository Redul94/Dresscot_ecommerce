import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { redirect } from "next/navigation";
import type { StaffPermission } from "@/generated/prisma/client";

const STAFF_SESSION_COOKIE = "dresscot_staff_session";
const SESSION_DURATION_MS = 8 * 60 * 60 * 1000;

export async function createStaffSession(staffUserId: number) {
    const token = randomBytes(32).toString("hex");
    const tokenHash = createHash("sha256").update(token).digest("hex");
    const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);
    const cookieStore = await cookies();

    await prisma.staffSession.create({
        data: { staffUserId, tokenHash, expiresAt },
    });

    cookieStore.set(STAFF_SESSION_COOKIE, token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        expires: expiresAt,
    });
}

export async function getSignedInStaff() {
    const cookieStore = await cookies();
    const token = cookieStore.get(STAFF_SESSION_COOKIE)?.value;

    if (!token || !/^[a-f0-9]{64}$/.test(token)) {
        return null;
    }

    const tokenHash = createHash("sha256").update(token).digest("hex");

    const session = await prisma.staffSession.findFirst({
        where: {
            tokenHash,
            expiresAt: { gt: new Date() },
            staffUser: { isActive: true },
        },
        select: {
            staffUser: {
                select: { id: true, name: true, email: true, role: true, permissions: true, },
            },
        },
    });

    return session?.staffUser ?? null;
}

export function hasStaffPermission(
    staff: NonNullable<Awaited<ReturnType<typeof getSignedInStaff>>>,
    permission: StaffPermission,
) {
    return (
        staff.role === "SUPER_ADMIN" ||
        (staff.role === "ADMIN" && staff.permissions.includes(permission))
    );
}

export async function requireStaffPermission(permission: StaffPermission) {
    const staff = await getSignedInStaff();

    if (!staff) redirect("/admin/login");
    if (!hasStaffPermission(staff, permission)) redirect("/admin");
}