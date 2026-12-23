import Link from "next/link";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { getSignedInStaff } from "@/lib/staff-session";

const categoriesPath = "/admin/categories";
const createUncategorized = "new-uncategorized";

const panelClass =
    "space-y-4 rounded-2xl border border-white/10 bg-[color:var(--dresscot-surface-deep)] p-5";

const fieldClass =
    "dresscot-form-control mt-2 block w-full px-3 py-2 disabled:cursor-not-allowed disabled:opacity-60";

const submitClass =
    "dresscot-primary-button w-full px-4 py-2.5 disabled:cursor-not-allowed disabled:opacity-50";

const messages = new Map([
    ["created", "Category created."],
    ["subcategory-created", "Subcategory created."],
    ["deleted", "Category deleted."],
    ["invalid-name", "Enter a name with at least one letter or number."],
    ["name-too-long", "Use a shorter name for this category."],
    ["category-required", "Select an existing category."],
    ["duplicate", "A category with that URL slug already exists."],
    ["category-unavailable", "This category is already gone or unavailable."],
    [
        "destination-required",
        "Choose where to move the linked items, then confirm the deletion.",
    ],
    ["delete-conflict", "The category data changed. Open Delete and try again."],
]);

async function requireSuperAdmin() {
    const staff = await getSignedInStaff();

    if (!staff) redirect("/admin/login");
    if (staff.role !== "SUPER_ADMIN") redirect("/admin");
}

function readText(formData: FormData, field: string) {
    const value = formData.get(field);
    return typeof value === "string" ? value.trim() : "";
}

function parseId(value: string) {
    const id = Number(value);
    return /^[1-9]\d{0,9}$/.test(value) && id <= 2_147_483_647 ? id : null;
}

function showStatus(status: string): never {
    redirect(categoriesPath + "?status=" + status);
}

function finish(status: "created" | "subcategory-created" | "deleted"): never {
    revalidatePath(categoriesPath);
    revalidatePath("/admin/products/new");
    showStatus(status);
}

async function saveCategory(name: string, parentId: number | null) {
    const segment = name
        .normalize("NFC")
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\p{M}]+/gu, "-")
        .replace(/^-+|-+$/g, "");

    if (!/[\p{L}\p{N}]/u.test(segment)) {
        showStatus("invalid-name");
    }

    const parent =
        parentId === null
            ? null
            : await prisma.category.findUnique({
                where: { id: parentId },
                select: { slug: true },
            });

    if (parentId !== null && !parent) showStatus("category-required");

    const slug = parent ? parent.slug + "-" + segment : segment;
    if (slug.length > 160) showStatus("name-too-long");

    try {
        await prisma.category.create({ data: { name, slug, parentId } });
    } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError) {
            if (error.code === "P2002") showStatus("duplicate");
            if (error.code === "P2003") showStatus("category-required");
        }

        throw error;
    }

    finish(parentId === null ? "created" : "subcategory-created");
}

async function createCategory(formData: FormData) {
    "use server";

    await requireSuperAdmin();
    await saveCategory(readText(formData, "name"), null);
}

async function createSubcategory(formData: FormData) {
    "use server";

    await requireSuperAdmin();

    const categoryId = parseId(readText(formData, "categoryId"));
    if (categoryId === null) showStatus("category-required");

    await saveCategory(readText(formData, "name"), categoryId);
}

type CategoryLocation = {
    id: number;
    parentId: number | null;
};

function getMoveDestinations<T extends CategoryLocation>(
    categories: T[],
    sourceId: number,
) {
    const childrenByParent = new Map<number, number[]>();

    for (const category of categories) {
        if (category.parentId === null) continue;

        const children = childrenByParent.get(category.parentId) ?? [];
        children.push(category.id);
        childrenByParent.set(category.parentId, children);
    }

    const excluded = new Set([sourceId]);
    const branch = [sourceId];

    for (let index = 0; index < branch.length; index += 1) {
        for (const childId of childrenByParent.get(branch[index]) ?? []) {
            if (excluded.has(childId)) continue;

            excluded.add(childId);
            branch.push(childId);
        }
    }

    return categories.filter((category) => !excluded.has(category.id));
}

async function deleteCategory(formData: FormData) {
    "use server";

    await requireSuperAdmin();

    const id = parseId(readText(formData, "id"));
    if (id === null) showStatus("category-unavailable");

    const destination = readText(formData, "destination");
    type DeleteStatus = "deleted" | "category-unavailable" | "destination-required";
    let status: DeleteStatus;

    try {
        status = await prisma.$transaction<DeleteStatus>(
            async (tx) => {
                const category = await tx.category.findUnique({
                    where: { id },
                    select: {
                        _count: { select: { children: true, products: true } },
                    },
                });

                if (!category) return "category-unavailable";

                const { children, products } = category._count;

                if (children > 0 || products > 0) {
                    const categories = await tx.category.findMany({
                        select: { id: true, parentId: true, slug: true },
                    });
                    const destinations = getMoveDestinations(categories, id);
                    let destinationId: number;

                    if (destination === createUncategorized && destinations.length === 0) {
                        const takenSlugs = new Set(categories.map(({ slug }) => slug));
                        let slug = "uncategorized";

                        for (let number = 2; takenSlugs.has(slug); number += 1) {
                            slug = "uncategorized-" + number;
                        }

                        const newCategory = await tx.category.create({
                            data: {
                                name: "Uncategorized",
                                slug,
                                parentId: null,
                            },
                            select: { id: true },
                        });

                        destinationId = newCategory.id;
                    } else {
                        const selectedId = parseId(destination);
                        const selectedCategory = destinations.find(
                            (category) => category.id === selectedId,
                        );

                        if (!selectedCategory) return "destination-required";
                        destinationId = selectedCategory.id;
                    }

                    if (products > 0) {
                        await tx.product.updateMany({
                            where: { categoryId: id },
                            data: { categoryId: destinationId },
                        });
                    }

                    if (children > 0) {
                        await tx.category.updateMany({
                            where: { parentId: id },
                            data: { parentId: destinationId },
                        });
                    }
                }

                await tx.category.delete({
                    where: {
                        id,
                        children: { none: {} },
                        products: { none: {} },
                    },
                });

                return "deleted";
            },
            { isolationLevel: "Serializable" },
        );
    } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError) {
            if (["P2002", "P2003", "P2025", "P2034"].includes(error.code)) {
                showStatus("delete-conflict");
            }
        }

        throw error;
    }

    if (status !== "deleted") showStatus(status);
    finish("deleted");
}

async function getCategories() {
    const rows = await prisma.category.findMany({
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        select: {
            id: true,
            name: true,
            parentId: true,
            _count: { select: { children: true, products: true } },
        },
    });

    type CategoryRow = (typeof rows)[number];
    const childrenByParent = new Map<number | null, CategoryRow[]>();

    for (const row of rows) {
        const siblings = childrenByParent.get(row.parentId) ?? [];
        siblings.push(row);
        childrenByParent.set(row.parentId, siblings);
    }

    function walk(
        parentId: number | null,
        parentPath: string,
    ): (CategoryRow & { path: string })[] {
        return (childrenByParent.get(parentId) ?? []).flatMap((row) => {
            const path = parentPath ? parentPath + " › " + row.name : row.name;
            return [{ ...row, path }, ...walk(row.id, path)];
        });
    }

    return walk(null, "");
}

type ListedCategory = Awaited<ReturnType<typeof getCategories>>[number];

function CategoryDeleteControl({
    category,
    categories,
}: {
    category: ListedCategory;
    categories: ListedCategory[];
}) {
    const { children, products } = category._count;
    const hasLinkedItems = children > 0 || products > 0;
    const destinations = hasLinkedItems
        ? getMoveDestinations(categories, category.id)
        : [];

    return (
        <details className="max-w-xs">
            <summary
                aria-label={`Delete ${category.path}`}
                className="cursor-pointer text-sm font-medium text-red-300 underline underline-offset-4"
            >
                Delete
            </summary>

            <form action={deleteCategory} className="mt-2 grid gap-3">
                <input type="hidden" name="id" value={category.id} />

                {hasLinkedItems && (
                    <label className="text-sm font-medium">
                        Move linked items to
                        <select
                            name="destination"
                            className={fieldClass}
                            defaultValue={
                                destinations.length === 0
                                    ? createUncategorized
                                    : category.parentId ?? ""
                            }
                            required
                        >
                            {destinations.length === 0 ? (
                                <option value={createUncategorized}>Create Uncategorized</option>
                            ) : (
                                <>
                                    <option value="" disabled>
                                        Choose a category
                                    </option>
                                    {destinations.map((destination) => (
                                        <option key={destination.id} value={destination.id}>
                                            {destination.path}
                                        </option>
                                    ))}
                                </>
                            )}
                        </select>
                    </label>
                )}

                <button
                    type="submit"
                    className="justify-self-start rounded-md bg-red-400/15 px-3 py-2 text-sm font-medium text-red-200 hover:bg-red-400/25 focus-visible:outline-2 focus-visible:outline-red-300"
                >
                    {hasLinkedItems ? "Move and delete" : "Confirm delete"}
                </button>
            </form>
        </details>
    );
}

export default async function CategoriesPage({
    searchParams,
}: {
    searchParams: Promise<{ status?: string | string[] }>;
}) {
    await requireSuperAdmin();

    const categories = await getCategories();
    const { status } = await searchParams;
    const message = typeof status === "string" ? messages.get(status) : undefined;
    const hasCategories = categories.length > 0;

    return (
        <main className="mx-auto w-full max-w-6xl space-y-5 px-4 py-8 text-[color:var(--dresscot-on-dark)] [--background:var(--dresscot-surface-deep)] [--foreground:var(--dresscot-on-dark)] [--dresscot-control-border:#64748b] [color-scheme:dark] sm:px-6">
            <header className="space-y-2">
                <Link href="/admin" className="dresscot-text-link text-sm">
                    Back to admin
                </Link>
                <h1 className="dresscot-page-title">Categories</h1>
            </header>

            {message && (
                <p
                    role="status"
                    className="rounded-xl border border-white/10 bg-[color:var(--dresscot-surface-deep)] px-4 py-3 text-sm"
                >
                    {message}
                </p>
            )}

            <div className="grid items-start gap-5 lg:grid-cols-[22rem_minmax(0,1fr)]">
                <div className="space-y-5">
                    <section aria-labelledby="create-category" className={panelClass}>
                        <h2 id="create-category" className="font-semibold">
                            Create category
                        </h2>

                        <form action={createCategory} className="grid gap-4">
                            <label className="text-sm font-medium">
                                Category name
                                <input name="name" className={fieldClass} required />
                            </label>

                            <button type="submit" className={submitClass}>
                                Add category
                            </button>
                        </form>
                    </section>

                    <section aria-labelledby="create-subcategory" className={panelClass}>
                        <h2 id="create-subcategory" className="font-semibold">
                            Create subcategory
                        </h2>

                        <form action={createSubcategory} className="grid gap-4">
                            <label className="text-sm font-medium">
                                Category
                                <select
                                    name="categoryId"
                                    className={fieldClass}
                                    defaultValue=""
                                    disabled={!hasCategories}
                                    required
                                >
                                    <option value="" disabled>
                                        Select a category
                                    </option>
                                    {categories.map((category) => (
                                        <option key={category.id} value={category.id}>
                                            {category.path}
                                        </option>
                                    ))}
                                </select>
                            </label>

                            <label className="text-sm font-medium">
                                Subcategory name
                                <input
                                    name="name"
                                    className={fieldClass}
                                    disabled={!hasCategories}
                                    required
                                />
                            </label>

                            {!hasCategories && (
                                <p className="text-sm text-slate-300">
                                    Create a category first to add a subcategory.
                                </p>
                            )}

                            <button type="submit" className={submitClass} disabled={!hasCategories}>
                                Add subcategory
                            </button>
                        </form>
                    </section>
                </div>

                <section aria-labelledby="category-list" className={panelClass}>
                    <h2 id="category-list" className="font-semibold">
                        Category list
                    </h2>

                    {hasCategories ? (
                        <ul className="divide-y divide-white/10">
                            {categories.map((category) => {
                                const { children, products } = category._count;

                                return (
                                    <li
                                        key={category.id}
                                        className="flex flex-wrap items-center justify-between gap-3 py-3"
                                    >
                                        <div className="min-w-0">
                                            <p className="font-semibold [overflow-wrap:anywhere]">
                                                {category.path}
                                            </p>
                                            <p className="mt-1 text-sm text-slate-300">
                                                {children} {children === 1 ? "subcategory" : "subcategories"}
                                                {" · "}
                                                {products} {products === 1 ? "product" : "products"}
                                            </p>
                                        </div>

                                        <CategoryDeleteControl
                                            category={category}
                                            categories={categories}
                                        />
                                    </li>
                                );
                            })}
                        </ul>
                    ) : (
                        <p className="text-sm text-slate-300">
                            Create your first category to start the catalog.
                        </p>
                    )}
                </section>
            </div>
        </main>
    );
}