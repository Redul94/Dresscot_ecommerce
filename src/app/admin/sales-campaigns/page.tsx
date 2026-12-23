import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { campaignStatus } from "@/lib/sales";
import { getSignedInStaff } from "@/lib/staff-session";
import { controlClass, formTheme, panelClass } from "../products/product-fields";

const path = "/admin/sales-campaigns";

const messages = new Map([
    ["created", "Campaign created."],
    ["invalid", "Enter a name and an end time later than the start time."],
    ["duplicate", "A campaign with that name already exists."],
]);

const dhakaDate = new Intl.DateTimeFormat("en-BD", {
    timeZone: "Asia/Dhaka",
    dateStyle: "medium",
    timeStyle: "short",
});

async function requireSuperAdmin() {
    const staff = await getSignedInStaff();
    if (!staff) redirect("/admin/login");
    if (staff.role !== "SUPER_ADMIN") redirect("/admin");
}

function parseDhakaTime(value: FormDataEntryValue | null) {
    if (
        typeof value !== "string" ||
        !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)
    ) {
        return null;
    }

    const date = new Date(value + ":00+06:00");
    if (!Number.isFinite(date.getTime())) return null;

    const local = new Date(date.getTime() + 6 * 60 * 60 * 1000);
    return local.toISOString().slice(0, 16) === value ? date : null;
}

async function createCampaign(formData: FormData) {
    "use server";

    await requireSuperAdmin();

    const submittedName = formData.get("name");
    const name = typeof submittedName === "string" ? submittedName.trim() : "";
    const startsAt = parseDhakaTime(formData.get("startsAt"));
    const endsAt = parseDhakaTime(formData.get("endsAt"));

    if (!name || name.length > 100 || !startsAt || !endsAt || endsAt <= startsAt) {
        redirect(path + "?status=invalid");
    }

    try {
        await prisma.saleCampaign.create({ data: { name, startsAt, endsAt } });
    } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
            redirect(path + "?status=duplicate");
        }
        throw error;
    }

    revalidatePath(path);
    revalidatePath("/admin/products/new");
    redirect(path + "?status=created");
}

export default async function SalesCampaignsPage({
    searchParams,
}: {
    searchParams: Promise<{ status?: string }>;
}) {
    await requireSuperAdmin();

    const { status } = await searchParams;
    const message = status ? messages.get(status) : undefined;
    const campaigns = await prisma.saleCampaign.findMany({
        orderBy: [{ startsAt: "desc" }, { id: "desc" }],
    });
    const now = new Date();

    return (
        <main className={`mx-auto max-w-7xl space-y-5 px-4 py-8 sm:px-6 lg:px-8 ${formTheme}`}>
            <h1 className="text-3xl font-semibold">Sales campaigns</h1>
            {message && <p role="status" className={panelClass}>{message}</p>}

            <div className="grid items-start gap-5 lg:grid-cols-[21rem_minmax(0,1fr)]">
                <section className={panelClass}>
                    <h2 className="text-lg font-semibold">Create sale campaign</h2>

                    <form action={createCampaign} className="grid gap-4 text-sm">
                        <label>
                            Campaign name
                            <input name="name" className={controlClass} maxLength={100} required />
                        </label>
                        <label>
                            Start date and time
                            <input name="startsAt" type="datetime-local" className={controlClass} required />
                        </label>
                        <label>
                            End date and time
                            <input name="endsAt" type="datetime-local" className={controlClass} required />
                        </label>
                        <p className="text-slate-300">Bangladesh time (Asia/Dhaka)</p>
                        <button type="submit" className="dresscot-primary-button px-4 py-2.5">
                            Create campaign
                        </button>
                    </form>
                </section>

                <section className={panelClass}>
                    <h2 className="text-lg font-semibold">Campaigns</h2>

                    {campaigns.length === 0 ? (
                        <p className="text-sm text-slate-300">Create your first sale campaign.</p>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[30rem] text-left text-sm">
                                <thead className="border-b border-white/10 text-slate-300">
                                    <tr>
                                        {["Campaign", "Starts", "Ends", "Status"].map((label) => (
                                            <th scope="col" key={label} className="px-2 py-3 font-medium">
                                                {label}
                                            </th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-white/10">
                                    {campaigns.map((campaign) => (
                                        <tr key={campaign.id}>
                                            <th scope="row" className="px-2 py-4 font-medium">{campaign.name}</th>
                                            <td className="px-2 py-4">{dhakaDate.format(campaign.startsAt)}</td>
                                            <td className="px-2 py-4">{dhakaDate.format(campaign.endsAt)}</td>
                                            <td className="px-2 py-4 text-sky-300">{campaignStatus(campaign, now)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </section>
            </div>
        </main>
    );
}