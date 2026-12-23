export type ProductFormState = { error: string | null };

export type VariantField = {
    id: number | null;
    size: string;
    color: string;
    sku: string;
    stock: string;
};

export type ProductFields = {
    id: number | null;
    revision: number;
    name: string;
    slug: string;
    description: string;
    price: string;
    salePrice: string;
    categoryId: number | null;
    saleCampaignId: number | null;
    sizeGuideId: number | null;
    isActive: boolean;
    variants: VariantField[];
    photoIds: number[];
};

export type CategoryChoice = {
    id: number;
    rootId: number;
    name: string;
    path: string;
    active: boolean;
};

export type Choice = { id: number; name: string };

export const controlClass =
    "dresscot-form-control mt-1.5 block min-w-0 w-full px-3 py-2";

export const panelClass =
    "min-w-0 space-y-4 rounded-2xl border border-white/10 bg-[color:var(--dresscot-surface-deep)] p-5";

export const formTheme =
    "[--background:var(--dresscot-surface-deep)] [--foreground:var(--dresscot-on-dark)] [color-scheme:dark]";

export function productSlug(name: string) {
    return name
        .normalize("NFKC")
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\p{M}]+/gu, "-")
        .replace(/^-+|-+$/g, "");
}