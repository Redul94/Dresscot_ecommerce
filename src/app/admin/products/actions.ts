"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import sharp from "sharp";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { hasStaffPermission } from "@/lib/staff-session";
import { parseProductId, requireProductPermission } from "./catalog";
import type { ProductFormState } from "./product-fields";

class InputError extends Error { }

const imageTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

function text(form: FormData, name: string) {
    const value = form.get(name);
    return typeof value === "string" ? value.trim() : "";
}

function money(value: string) {
    if (!/^\d{1,12}(?:\.\d{1,6})?$/.test(value)) return null;
    const amount = new Prisma.Decimal(value);
    return amount.gt(0) ? amount : null;
}

function readArray(form: FormData, name: string, limit: number): unknown[] {
    let value: unknown;

    try {
        value = JSON.parse(text(form, name));
    } catch {
        throw new InputError("Invalid product form. Reload the page and try again.");
    }

    if (!Array.isArray(value) || value.length > limit) {
        throw new InputError("Too many " + name + ".");
    }

    return value;
}

function readVariants(form: FormData) {
    const ids = new Set<number>();
    const skus = new Set<string>();
    const combinations = new Set<string>();

    return readArray(form, "variants", 100).map((value) => {
        if (!value || typeof value !== "object") {
            throw new InputError("Invalid variant.");
        }

        const row = value as Record<string, unknown>;
        const id = row.id === null ? null : parseProductId(String(row.id));
        const size = typeof row.size === "string" ? row.size.trim().toUpperCase() : "";
        const color = typeof row.color === "string" ? row.color.trim() : "";
        const sku = typeof row.sku === "string" ? row.sku.trim().toUpperCase() : "";
        const stock = typeof row.stock === "string" ? row.stock.trim() : "";

        if (
            (row.id !== null && id === null) ||
            !size || size.length > 40 || size.startsWith("@") ||
            !color || color.length > 60 ||
            !/^[A-Z0-9][A-Z0-9._-]{0,79}$/.test(sku) ||
            !/^\d{1,10}$/.test(stock) || Number(stock) > 2_147_483_647
        ) {
            throw new InputError(
                "Enter a size, color, SKU and whole stock quantity for each variant.",
            );
        }

        const combination = JSON.stringify([size, color.toLowerCase()]);

        if (
            (id !== null && ids.has(id)) ||
            skus.has(sku) ||
            combinations.has(combination)
        ) {
            throw new InputError("Each variant needs a unique SKU and size/color combination.");
        }

        if (id !== null) ids.add(id);
        skus.add(sku);
        combinations.add(combination);

        return { id, size, color, sku, stock: Number(stock) };
    });
}

async function readGallery(form: FormData) {
    const plan = readArray(form, "gallery", 5).map((value) => {
        if (value === null) return null;

        const id = parseProductId(String(value));
        if (id === null) throw new InputError("Invalid photo selection.");

        return id;
    });

    const kept = plan.filter((id): id is number => id !== null);
    const files = form.getAll("photos");

    if (new Set(kept).size !== kept.length || files.length !== plan.length - kept.length) {
        throw new InputError("Invalid photo order.");
    }

    const photos: Uint8Array<ArrayBuffer>[] = [];

    for (const file of files) {
        if (
            !(file instanceof File) ||
            !imageTypes.has(file.type) ||
            file.size === 0 ||
            file.size > 3 * 1024 * 1024
        ) {
            throw new InputError("Upload JPG, PNG, or WebP photos up to 3 MB each.");
        }

        try {
            const image = sharp(Buffer.from(await file.arrayBuffer()), {
                limitInputPixels: 40_000_000,
            });
            const { format } = await image.metadata();

            if (format !== "jpeg" && format !== "png" && format !== "webp") {
                throw new Error("Unsupported photo format");
            }

            const data = await image
                .rotate()
                .resize(1600, 1600, { fit: "inside", withoutEnlargement: true })
                .webp({ quality: 82 })
                .toBuffer();

            photos.push(Uint8Array.from(data));
        } catch {
            throw new InputError("A photo could not be read. Choose another JPG, PNG, or WebP file.");
        }
    }

    return { plan, kept, photos };
}

async function saveVariants(
    tx: Prisma.TransactionClient,
    productId: number,
    rows: ReturnType<typeof readVariants>,
) {
    const old = await tx.productVariant.findMany({ where: { productId } });
    const existing = new Map(old.map((variant) => [variant.id, variant]));
    const kept = rows.flatMap(({ id }) => id === null ? [] : [id]);

    if (kept.some((id) => !existing.has(id))) {
        throw new InputError("A variant has changed. Reload the product and try again.");
    }

    if (old.length > kept.length) {
        await tx.productVariant.deleteMany({
            where: { productId, id: { notIn: kept } },
        });
    }

    // Free old keys first so existing variants can swap SKUs or size/color combinations.
    for (const { id, size, color, sku } of rows) {
        const previous = id === null ? undefined : existing.get(id);

        if (previous && (previous.sku !== sku || previous.size !== size || previous.color !== color)) {
            await tx.productVariant.update({
                where: { id: previous.id },
                data: { sku: "@" + previous.id, size: "@" + previous.id },
            });
        }
    }

    for (const { id, ...data } of rows) {
        if (id === null) {
            await tx.productVariant.create({ data: { productId, ...data } });
            continue;
        }

        const previous = existing.get(id);
        if (
            !previous ||
            previous.sku !== data.sku ||
            previous.size !== data.size ||
            previous.color !== data.color ||
            previous.stock !== data.stock
        ) {
            await tx.productVariant.update({ where: { id }, data });
        }
    }
}

async function saveGallery(
    tx: Prisma.TransactionClient,
    productId: number,
    { plan, kept, photos }: Awaited<ReturnType<typeof readGallery>>,
) {
    const old = await tx.productPhoto.findMany({
        where: { productId },
        orderBy: { position: "asc" },
        select: { id: true, position: true },
    });

    const existing = new Set(old.map(({ id }) => id));

    if (kept.some((id) => !existing.has(id))) {
        throw new InputError("A photo has changed. Reload the product and try again.");
    }

    if (
        old.length === plan.length &&
        old.every((photo, index) => photo.id === plan[index] && photo.position === index)
    ) {
        return;
    }

    if (old.length > kept.length) {
        await tx.productPhoto.deleteMany({
            where: { productId, id: { notIn: kept } },
        });
    }

    // Use temporary positions to reorder saved photos while preserving their IDs.
    for (const id of kept) {
        await tx.productPhoto.update({ where: { id }, data: { position: -id } });
    }

    let nextPhoto = 0;

    for (const [position, id] of plan.entries()) {
        if (id === null) {
            await tx.productPhoto.create({
                data: { productId, position, data: photos[nextPhoto] },
            });
            nextPhoto += 1;
        } else {
            await tx.productPhoto.update({ where: { id }, data: { position } });
        }
    }
}

export async function saveProduct(
    id: number | null,
    _previous: ProductFormState,
    form: FormData,
): Promise<ProductFormState> {
    const staff = await requireProductPermission(
        id === null ? "PRODUCT_CREATE" : "PRODUCT_EDIT",
    );
    const canManageSale = hasStaffPermission(staff, "PRODUCT_SALE");
    const canEdit = hasStaffPermission(staff, "PRODUCT_EDIT");

    let savedId: number;

    try {
        const name = text(form, "name");
        const slug = text(form, "slug").normalize("NFKC").toLowerCase();
        const description = text(form, "description");
        const price = money(text(form, "price"));
        const categoryId = parseProductId(text(form, "categoryId"));
        const revision = Number(text(form, "revision"));

        if (
            !name || name.length > 160 || !description || !price || !categoryId ||
            slug.length > 160 ||
            !/^[\p{L}\p{N}\p{M}]+(?:-[\p{L}\p{N}\p{M}]+)*$/u.test(slug) ||
            !Number.isSafeInteger(revision) || revision < 0
        ) {
            throw new InputError("Enter the product name, URL slug, description, price and category.");
        }

        const variants = readVariants(form);
        const gallery = await readGallery(form);
        const guideChoice = text(form, "sizeGuideId");
        const saleEnabled = canManageSale && text(form, "saleEnabled") === "on";

        savedId = await prisma.$transaction(async (tx) => {
            const current = id === null ? null : await tx.product.findUnique({
                where: { id },
                select: {
                    id: true,
                    categoryId: true,
                    catalogRevision: true,
                    salePrice: true,
                    saleCampaignId: true,
                },
            });

            if (id !== null && (!current || current.catalogRevision !== revision)) {
                throw new InputError("This product changed. Reload it before saving again.");
            }

            if (categoryId !== current?.categoryId) {
                const category = await tx.category.findFirst({
                    where: { id: categoryId, isActive: true },
                    select: { id: true },
                });
                if (!category) throw new InputError("Choose an active category.");
            }

            let sizeGuideId: number | null = null;

            if (guideChoice === "new") {
                const guideName = text(form, "guideName");
                const content = text(form, "guideContent");

                if (!guideName || guideName.length > 100 || !content || content.length > 6000) {
                    throw new InputError("Enter a name and measurements for the size guide.");
                }

                const guide = await tx.sizeGuide.create({
                    data: { name: guideName, content },
                    select: { id: true },
                });
                sizeGuideId = guide.id;
            } else if (guideChoice) {
                sizeGuideId = parseProductId(guideChoice);

                if (
                    !sizeGuideId ||
                    !(await tx.sizeGuide.findUnique({
                        where: { id: sizeGuideId },
                        select: { id: true },
                    }))
                ) {
                    throw new InputError("Choose an existing size guide.");
                }
            }

            let saleCampaignId = current?.saleCampaignId ?? null;
            let salePrice = current?.salePrice ?? null;

            if (canManageSale) {
                if (saleEnabled) {
                    saleCampaignId = parseProductId(text(form, "saleCampaignId"));
                    salePrice = money(text(form, "salePrice"));

                    const campaign = saleCampaignId ? await tx.saleCampaign.findUnique({
                        where: { id: saleCampaignId },
                        select: { endsAt: true },
                    }) : null;

                    if (
                        !campaign ||
                        (campaign.endsAt <= new Date() && saleCampaignId !== current?.saleCampaignId)
                    ) {
                        throw new InputError("Choose an active or scheduled sale campaign.");
                    }
                } else {
                    saleCampaignId = null;
                    if (current?.saleCampaignId) salePrice = null;
                }
            }

            if (saleCampaignId && (!salePrice || !salePrice.gt(0) || !salePrice.lt(price))) {
                throw new InputError("The sale price must be greater than zero and lower than the regular price.");
            }

            const data = {
                name,
                slug,
                description,
                price,
                categoryId,
                sizeGuideId,
                saleCampaignId,
                salePrice,
                isActive: id !== null && text(form, "isActive") === "on",
            };

            const product = current
                ? await tx.product.update({
                    where: { id: current.id, catalogRevision: revision },
                    data: { ...data, catalogRevision: { increment: 1 } },
                    select: { id: true },
                })
                : await tx.product.create({
                    data,
                    select: { id: true },
                });

            await saveVariants(tx, product.id, variants);
            await saveGallery(tx, product.id, gallery);

            return product.id;
        }, { isolationLevel: "Serializable" });
    } catch (error) {
        if (error instanceof InputError) return { error: error.message };

        if (error instanceof Prisma.PrismaClientKnownRequestError) {
            if (error.code === "P2002") {
                return {
                    error: "A URL slug, SKU, size/color combination, or size-guide name already exists.",
                };
            }
            if (["P2003", "P2025", "P2034"].includes(error.code)) {
                return { error: "Product data changed. Reload the page and try again." };
            }
        }

        throw error;
    }

    revalidatePath("/admin/products");
    revalidatePath("/admin/products/" + savedId + "/edit");
    revalidatePath("/products/[slug]", "page");
    revalidatePath("/");

    redirect(
        canEdit
            ? "/admin/products/" + savedId + "/edit?saved=" + savedId
            : "/admin/products/new?saved=" + savedId,
    );
}