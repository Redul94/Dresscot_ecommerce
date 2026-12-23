import Link from "next/link";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { getSignedInStaff } from "@/lib/staff-session";

const requestsPath = "/admin/staff-requests";
const panelClass = "rounded-2xl border border-white/15 bg-background p-5";

const messages = new Map([
    ["approved", "Staff account approved."],
    ["declined", "Request declined."],
    ["promoted", "Promoted to Super Admin. The staff member must sign in again."],
    ["handled", "This request has already been reviewed or is unavailable."],
    ["duplicate", "A staff account already uses this email."],
    ["unavailable", "This account is no longer an active Admin."],
    ["invalid", "Choose a valid request and role."],
]);

async function requireSuperAdmin() {
    const staff = await getSignedInStaff();
    if (!staff) redirect("/admin/login");
    if (staff.role !== "SUPER_ADMIN") redirect("/admin");
    return staff;
}

function readId(form: FormData, name: string) {
    const value = form.get(name);
    if (typeof value !== "string" || !/^[1-9]\d{0,9}$/.test(value)) return null;

    const id = Number(value);
    return id <= 2_147_483_647 ? id : null;
}

function finish(status: string): never {
    revalidatePath("/admin");
    revalidatePath(requestsPath);
    revalidatePath("/admin/staff-access");
    redirect(requestsPath + "?status=" + status);
}

async function approveRequest(form: FormData) {
    "use server";

    const reviewer = await requireSuperAdmin();
    const id = readId(form, "requestId");
    const role = form.get("role");

    if (id === null || (role !== "ADMIN" && role !== "SUPER_ADMIN")) {
        finish("invalid");
    }

    let outcome: "approved" | "handled" | "duplicate";

    try {
        outcome = await prisma.$transaction(async (tx) => {
            const request = await tx.staffAccountRequest.findUnique({ where: { id } });

            if (!request?.passwordHash || request.status !== "PENDING") {
                return "handled" as const;
            }

            const existing = await tx.staffUser.findFirst({
                where: { email: { equals: request.email, mode: "insensitive" } },
                select: { id: true },
            });

            if (existing) return "duplicate" as const;

            const claimed = await tx.staffAccountRequest.updateMany({
                where: { id, status: "PENDING" },
                data: {
                    status: "APPROVED",
                    approvedRole: role,
                    reviewedById: reviewer.id,
                    reviewedAt: new Date(),
                    passwordHash: null,
                },
            });

            if (claimed.count !== 1) return "handled" as const;

            await tx.staffUser.create({
                data: {
                    name: request.name,
                    email: request.email,
                    passwordHash: request.passwordHash,
                    role,
                    isActive: true,
                    permissions: [],
                },
            });

            return "approved" as const;
        });
    } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
            finish("duplicate");
        }
        throw error;
    }

    finish(outcome);
}

async function declineRequest(form: FormData) {
    "use server";

    const reviewer = await requireSuperAdmin();
    const id = readId(form, "requestId");
    if (id === null) finish("invalid");

    const { count } = await prisma.staffAccountRequest.updateMany({
        where: { id, status: "PENDING" },
        data: {
            status: "DECLINED",
            reviewedById: reviewer.id,
            reviewedAt: new Date(),
            passwordHash: null,
        },
    });

    finish(count === 1 ? "declined" : "handled");
}

async function promoteAdmin(form: FormData) {
    "use server";

    await requireSuperAdmin();
    const id = readId(form, "staffUserId");
    if (id === null) finish("invalid");

    const promoted = await prisma.$transaction(async (tx) => {
        const { count } = await tx.staffUser.updateMany({
            where: { id, role: "ADMIN", isActive: true },
            data: { role: "SUPER_ADMIN" },
        });

        if (count !== 1) return false;

        await tx.staffSession.deleteMany({ where: { staffUserId: id } });
        return true;
    });

    finish(promoted ? "promoted" : "unavailable");
}

export default async function StaffRequestsPage({
    searchParams,
}: {
    searchParams: Promise<{ status?: string | string[] }>;
}) {
    await requireSuperAdmin();

    const [requests, admins, query] = await Promise.all([
        prisma.staffAccountRequest.findMany({
            where: { status: "PENDING" },
            orderBy: { requestedAt: "asc" },
            select: { id: true, name: true, email: true },
        }),
        prisma.staffUser.findMany({
            where: { role: "ADMIN", isActive: true },
            orderBy: { name: "asc" },
            select: { id: true, name: true, email: true },
        }),
        searchParams,
    ]);

    const message = typeof query.status === "string" ? messages.get(query.status) : undefined;

    return (
        <main className="min-h-screen w-full bg-[color:var(--dresscot-surface)] px-4 py-8 text-foreground [--background:var(--dresscot-surface-deep)] [--foreground:var(--dresscot-on-dark)] [--dresscot-control-border:#64748b] [color-scheme:dark] sm:px-6">
            <div className="mx-auto max-w-6xl space-y-5">
                <header className="space-y-2">
                    <Link href="/admin" className="dresscot-text-link text-sm">Back to admin</Link>
                    <h1 className="dresscot-page-title">Staff accounts</h1>
                </header>

                {message && <p role="status" className={panelClass}>{message}</p>}

                <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
                    <section className={panelClass}>
                        <h2 className="text-lg font-semibold">Pending requests</h2>
                        {requests.length === 0 && (
                            <p className="mt-3 text-sm text-slate-300">No pending requests.</p>
                        )}

                        <ul className="divide-y divide-white/10">
                            {requests.map((request) => (
                                <li key={request.id} className="space-y-3 py-4">
                                    <div>
                                        <p className="font-semibold">{request.name}</p>
                                        <p className="break-all text-sm text-slate-300">{request.email}</p>
                                    </div>

                                    <form action={approveRequest} className="flex flex-wrap items-end gap-2">
                                        <input type="hidden" name="requestId" value={request.id} />

                                        <label className="text-sm">
                                            Role on approval
                                            <select name="role" defaultValue="ADMIN"
                                                className="dresscot-form-control mt-1 block px-3 py-2">
                                                <option value="ADMIN">Admin</option>
                                                <option value="SUPER_ADMIN">Super Admin</option>
                                            </select>
                                        </label>

                                        <button type="submit" className="dresscot-primary-button px-4 py-2">
                                            Approve
                                        </button>
                                        <button type="submit" formAction={declineRequest}
                                            className="rounded-md border border-red-300/40 px-4 py-2 text-red-100 hover:bg-red-900/40">
                                            Decline
                                        </button>
                                    </form>
                                </li>
                            ))}
                        </ul>
                    </section>

                    <section className={panelClass}>
                        <h2 className="text-lg font-semibold">Active Admins</h2>
                        {admins.length === 0 && (
                            <p className="mt-3 text-sm text-slate-300">No active Admin accounts.</p>
                        )}

                        <ul className="divide-y divide-white/10">
                            {admins.map((admin) => (
                                <li key={admin.id} className="space-y-2 py-4">
                                    <p className="font-semibold">{admin.name}</p>
                                    <p className="break-all text-sm text-slate-300">{admin.email}</p>

                                    <details>
                                        <summary className="dresscot-text-link cursor-pointer">
                                            Promote to Super Admin
                                        </summary>
                                        <form action={promoteAdmin} className="mt-2">
                                            <input type="hidden" name="staffUserId" value={admin.id} />
                                            <button type="submit" className="dresscot-primary-button px-3 py-2 text-sm">
                                                Confirm promotion
                                            </button>
                                        </form>
                                    </details>
                                </li>
                            ))}
                        </ul>
                    </section>
                </div>
            </div>
        </main>
    );
}