import Link from "next/link";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getSignedInStaff } from "@/lib/staff-session";

const staffAccessPath = "/admin/staff-access";
const permissionOptions = [
    { value: "PRODUCT_CREATE", label: "Add Product" },
    { value: "ORDER_REVIEW", label: "Review orders" },
    { value: "PRODUCT_EDIT", label: "Edit products" },
    { value: "PRODUCT_SALE", label: "Assign sale campaigns" },
] as const;

async function requireSuperAdmin() {
    const staff = await getSignedInStaff();

    if (!staff) redirect("/admin/login");
    if (staff.role !== "SUPER_ADMIN") redirect("/admin");
}

async function saveStaffAccess(formData: FormData) {
    "use server";

    await requireSuperAdmin();

    const staffId = Number(formData.get("staffId"));
    if (!Number.isInteger(staffId) || staffId < 1 || staffId > 2_147_483_647) {
        redirect(staffAccessPath + "?status=missing");
    }

    const selected = new Set(formData.getAll("permissions"));
    const permissions = permissionOptions
        .filter(({ value }) => selected.has(value))
        .map(({ value }) => value);

    const { count } = await prisma.staffUser.updateMany({
        where: { id: staffId, role: "ADMIN" },
        data: { permissions },
    });

    if (count === 0) redirect(staffAccessPath + "?status=missing");

    revalidatePath(staffAccessPath);
    redirect(staffAccessPath + "?status=saved");
}

export default async function StaffAccessPage({
    searchParams,
}: {
    searchParams: Promise<{ status?: string | string[] }>;
}) {
    await requireSuperAdmin();

    const admins = await prisma.staffUser.findMany({
        where: { role: "ADMIN" },
        orderBy: [{ name: "asc" }, { id: "asc" }],
        select: { id: true, name: true, email: true, permissions: true },
    });

    const { status } = await searchParams;

    return (
        <main className="mx-auto max-w-2xl space-y-5 p-6">
            <Link href="/admin" className="dresscot-text-link">
                Back to admin
            </Link>
            <h1 className="dresscot-page-title">Staff Access</h1>

            {status === "saved" && <p role="status">Access saved.</p>}
            {status === "missing" && <p role="alert">Admin account unavailable.</p>}
            {admins.length === 0 && <p>No Admin accounts found.</p>}

            <ul className="grid gap-6">
                {admins.map((admin) => (
                    <li key={admin.id}>
                        <form action={saveStaffAccess} className="grid gap-3">
                            <input type="hidden" name="staffId" value={admin.id} />

                            <fieldset className="grid gap-2">
                                <legend>{admin.name} ({admin.email})</legend>
                                {permissionOptions.map(({ value, label }) => (
                                    <label key={value} className="flex items-center gap-2">
                                        <input
                                            type="checkbox"
                                            name="permissions"
                                            value={value}
                                            defaultChecked={admin.permissions.includes(value)}
                                        />
                                        {label}
                                    </label>
                                ))}
                            </fieldset>

                            <button
                                type="submit"
                                className="dresscot-primary-button justify-self-start px-4 py-2"
                            >
                                Save access
                            </button>
                        </form>
                    </li>
                ))}
            </ul>
        </main>
    );
}