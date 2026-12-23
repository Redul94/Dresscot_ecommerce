export const maxPhotos = 5;
export const maxPhotoBytes = 3 * 1024 * 1024;

type CategoryRow = {
    id: number;
    name: string;
    parentId: number | null;
};

export type CategoryOption = CategoryRow & { leaf: boolean };
export type SaveProductResult = { error: string } | { photoIds: number[] };

const slugSeparators = new RegExp("[^\\p{L}\\p{N}\\p{M}]+", "gu");

export function slugify(value: string) {
    return value
        .trim()
        .normalize("NFC")
        .toLowerCase()
        .replace(slugSeparators, "-")
        .replace(/^-+|-+$/g, "");
}

export function categoryOptions(rows: CategoryRow[]) {
    const children = new Map<number | null, CategoryRow[]>();

    for (const row of rows) {
        const siblings = children.get(row.parentId) ?? [];
        siblings.push(row);
        children.set(row.parentId, siblings);
    }

    function walk(parentId: number | null): CategoryOption[] {
        return (children.get(parentId) ?? []).flatMap((row) => {
            const descendants = walk(row.id);
            return [{ ...row, leaf: descendants.length === 0 }, ...descendants];
        });
    }

    return walk(null);
}