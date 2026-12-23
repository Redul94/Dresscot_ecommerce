import type { ReactNode } from "react";
import { prisma } from "@/lib/prisma";
import { staffNotificationKinds } from "@/lib/staff-notifications";
import { getSignedInStaff, hasStaffPermission } from "@/lib/staff-session";
import AdminShell, { type AdminNavGroup, type AdminNavLink } from "./admin-shell";
import NotificationBell from "./notification-bell";

async function markNotificationRead(id: number) {
    "use server";

    const staff = await getSignedInStaff();

    if (!staff || !Number.isInteger(id) || id < 1 || id > 2_147_483_647) {
        return false;
    }

    const notification = await prisma.staffNotification.findFirst({
        where: {
            id,
            kind: { in: staffNotificationKinds(staff) },
        },
        select: { id: true },
    });

    if (!notification) return false;

    await prisma.staffNotificationRead.createMany({
        data: [{ staffUserId: staff.id, notificationId: notification.id }],
        skipDuplicates: true,
    });

    return true;
}

export default async function AdminLayout({ children }: { children: ReactNode }) {
    const staff = await getSignedInStaff();
    if (!staff) return children;

    const isSuperAdmin = staff.role === "SUPER_ADMIN";
    const groups: AdminNavGroup[] = [
        {
            links: [{ href: "/admin", label: "Dashboard", icon: "dashboard" }],
        },
    ];

    const catalogLinks: AdminNavLink[] = [];

    if (hasStaffPermission(staff, "PRODUCT_EDIT")) {
        catalogLinks.push({
            href: "/admin/products",
            label: "Products",
            icon: "product",
        });
    }

    if (hasStaffPermission(staff, "PRODUCT_CREATE")) {
        catalogLinks.push({
            href: "/admin/products/new",
            label: "Add product",
            icon: "product",
        });
    }

    if (isSuperAdmin) {
        catalogLinks.push(
            {
                href: "/admin/categories",
                label: "Categories",
                icon: "categories",
            },
            {
                href: "/admin/sales-campaigns",
                label: "Sales campaigns",
                icon: "product",
            },
        );
    }

    if (catalogLinks.length > 0) {
        groups.push({
            label: "Catalog",
            links: catalogLinks,
        });
    }

    if (isSuperAdmin) {
        groups.push({
            label: "Staff",
            links: [
                {
                    href: "/admin/staff-requests",
                    label: "Staff accounts",
                    icon: "accounts",
                },
                {
                    href: "/admin/staff-access",
                    label: "Staff permissions",
                    icon: "permissions",
                },
            ],
        });
    }

    return (
        <AdminShell
            groups={groups}
            staffName={staff.name}
            roleLabel={isSuperAdmin ? "Super Admin" : "Admin"}
            notifications={
                <NotificationBell
                    key={staff.id}
                    markReadAction={markNotificationRead}
                />
            }
        >
            {children}
        </AdminShell>
    );
}