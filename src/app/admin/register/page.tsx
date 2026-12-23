import Link from "next/link";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as argon2 from "argon2";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { recordStaffNotification } from "@/lib/staff-notifications";

const registerPath = "/admin/register";
const inputClass = "dresscot-form-control mt-1 block w-full px-3 py-2";

const messages = new Map([
    ["sent", "Request received. Check with Super Admin for your approval status."],
    ["invalid", "Enter a name, valid email, and password of 8–128 characters."],
]);

function readText(form: FormData, field: string) {
    const value = form.get(field);
    return typeof value === "string" ? value.trim() : "";
}

function requestReceived(): never {
    redirect(registerPath + "?status=sent");
}

async function requestAccount(form: FormData) {
    "use server";

    const name = readText(form, "name");
    const email = readText(form, "email").toLowerCase();
    const password = form.get("password");

    if (
        !name ||
        name.length > 100 ||
        email.length > 254 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        typeof password !== "string" ||
        password.length < 7 ||
        password.length > 128
    ) {
        redirect(registerPath + "?status=invalid");
    }

    const [existingStaff, existingRequest] = await Promise.all([
        prisma.staffUser.findFirst({
            where: { email: { equals: email, mode: "insensitive" } },
            select: { id: true },
        }),
        prisma.staffAccountRequest.findUnique({
            where: { email },
            select: { id: true },
        }),
    ]);

    if (existingStaff || existingRequest) requestReceived();

    const passwordHash = await argon2.hash(password, { type: argon2.argon2id });

    try {
        await prisma.$transaction(async (tx) => {
            const request = await tx.staffAccountRequest.create({
                data: { name, email, passwordHash },
                select: { id: true },
            });

            await recordStaffNotification(tx, "STAFF_REQUEST", request.id);
        });
    } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
            requestReceived();
        }
        throw error;
    }

    revalidatePath("/admin");
    revalidatePath("/admin/staff-requests");
    requestReceived();
}

export default async function AdminRegisterPage({
    searchParams,
}: {
    searchParams: Promise<{ status?: string | string[] }>;
}) {
    const { status } = await searchParams;
    const message = typeof status === "string" ? messages.get(status) : undefined;

    return (
        <main className="min-h-screen w-full bg-[color:var(--dresscot-surface)] px-4 py-10 text-foreground [--background:var(--dresscot-surface-deep)] [--foreground:var(--dresscot-on-dark)] [--dresscot-control-border:#64748b] [color-scheme:dark]">
            <section className="mx-auto max-w-md space-y-5 rounded-2xl border border-white/15 bg-background p-6 sm:p-8">
                <Link href="/admin/login" className="dresscot-text-link text-sm">
                    Back to staff login
                </Link>
                <h1 className="dresscot-page-title">Request staff access</h1>

                {message && <p role="status" className="text-sm text-slate-300">{message}</p>}

                <form action={requestAccount} className="grid gap-4">
                    <label>
                        Full name
                        <input name="name" autoComplete="name" maxLength={100} className={inputClass} required />
                    </label>

                    <label>
                        Email
                        <input name="email" type="email" autoComplete="email" maxLength={254}
                            className={inputClass} required />
                    </label>

                    <label>
                        Password
                        <input name="password" type="password" autoComplete="new-password"
                            minLength={8} maxLength={128} className={inputClass} required />
                        <span className="mt-1 block text-sm text-slate-300">At least 8 characters.</span>
                    </label>

                    <button type="submit" className="dresscot-primary-button px-4 py-2.5">
                        Submit request
                    </button>
                </form>
            </section>
        </main>
    );
}