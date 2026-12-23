"use client";

import Image from "next/image";
import {
    startTransition,
    useActionState,
    useEffect,
    useRef,
    useState,
    type ChangeEvent,
    type FormEvent,
} from "react";
import {
    controlClass,
    panelClass,
    productSlug,
    type CategoryChoice,
    type Choice,
    type ProductFields,
    type ProductFormState,
    type VariantField,
} from "./product-fields";

type Photo = { id: number | null; url: string; file?: File };

const newVariant: VariantField = {
    id: null,
    size: "",
    color: "",
    sku: "",
    stock: "0",
};

export default function ProductEditor({
    initial,
    categories,
    guides,
    campaigns,
    canManageSale,
    saved,
    saveAction,
}: {
    initial: ProductFields;
    categories: CategoryChoice[];
    guides: Choice[];
    campaigns: Choice[];
    canManageSale: boolean;
    saved: boolean;
    saveAction: (previous: ProductFormState, form: FormData) => Promise<ProductFormState>;
}) {
    const [state, dispatch, pending] = useActionState(saveAction, { error: null });
    const [name, setName] = useState(initial.name);
    const [slug, setSlug] = useState(initial.slug);
    const [autoSlug, setAutoSlug] = useState(initial.id === null);
    const [categoryId, setCategoryId] = useState(initial.categoryId ?? 0);
    const selectedCategory = categories.find(({ id }) => id === categoryId);
    const rootId = selectedCategory?.rootId ?? 0;
    const [saleOn, setSaleOn] = useState(initial.saleCampaignId !== null);
    const [campaignId, setCampaignId] = useState(String(initial.saleCampaignId ?? ""));
    const [salePrice, setSalePrice] = useState(initial.salePrice);
    const [guideId, setGuideId] = useState(String(initial.sizeGuideId ?? ""));
    const [variants, setVariants] = useState(initial.variants);
    const newestSizeInput = useRef<HTMLInputElement>(null);
    const focusNextVariant = useRef(false);

    useEffect(() => {
        const input = newestSizeInput.current;
        if (!focusNextVariant.current || !input) return;

        focusNextVariant.current = false;
        input.focus({ preventScroll: true });
        input.scrollIntoView({ block: "center", inline: "nearest" });
    }, [variants.length]);
    const [photos, setPhotos] = useState<Photo[]>(() =>
        initial.photoIds.map((id) => ({ id, url: "/api/product-photos/" + id })),
    );
    const [photoError, setPhotoError] = useState<string | null>(null);
    const previews = useRef(new Set<string>());

    useEffect(() => {
        const urls = previews.current;
        return () => urls.forEach((url) => URL.revokeObjectURL(url));
    }, []);

    function choosePhotos(event: ChangeEvent<HTMLInputElement>) {
        const files = Array.from(event.currentTarget.files ?? []);
        event.currentTarget.value = "";

        if (photos.length + files.length > 5) {
            setPhotoError("Choose a total of up to five photos.");
            return;
        }

        if (files.some((file) =>
            !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
            file.size === 0 ||
            file.size > 3 * 1024 * 1024
        )) {
            setPhotoError("Choose JPG, PNG, or WebP photos up to 3 MB each.");
            return;
        }

        const added = files.map((file) => {
            const url = URL.createObjectURL(file);
            previews.current.add(url);
            return { id: null, url, file };
        });

        setPhotos((current) => [...current, ...added]);
        setPhotoError(null);
    }

    function removePhoto(index: number) {
        const photo = photos[index];

        if (photo.file) {
            URL.revokeObjectURL(photo.url);
            previews.current.delete(photo.url);
        }

        setPhotos((current) => current.filter((_, position) => position !== index));
        setPhotoError(null);
    }

    function movePhoto(from: number, to: number) {
        setPhotos((current) => {
            const next = [...current];
            const [photo] = next.splice(from, 1);
            next.splice(to, 0, photo);
            return next;
        });
    }

    function changeVariant(index: number, field: Exclude<keyof VariantField, "id">, value: string) {
        setVariants((current) => current.map((row, position) =>
            position === index ? { ...row, [field]: value } : row,
        ));
    }

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (pending) return;

        const form = new FormData(event.currentTarget);
        form.set("gallery", JSON.stringify(photos.map(({ id }) => id)));
        form.set("variants", JSON.stringify(variants));

        for (const photo of photos) {
            if (photo.file) form.append("photos", photo.file);
        }

        startTransition(() => dispatch(form));
    }

    const roots = categories.filter(({ id, rootId, active }) =>
        id === rootId && (active || id === selectedCategory?.rootId),
    );
    const subcategories = categories.filter((category) =>
        category.rootId === rootId &&
        category.id !== rootId &&
        (category.active || category.id === initial.categoryId),
    );

    return (
        <form onSubmit={submit} method="post" className="space-y-5">
            <input type="hidden" name="revision" value={initial.revision} />
            <input type="hidden" name="categoryId" value={categoryId || ""} />

            <div className="flex flex-wrap items-center justify-between gap-4">
                <h1 className="text-3xl font-semibold tracking-tight">
                    {initial.id === null ? "Add Product" : "Edit Product"}
                </h1>
                <button
                    type="submit"
                    disabled={pending}
                    className="dresscot-primary-button px-5 py-2.5 disabled:opacity-60"
                >
                    {pending ? "Saving…" : initial.id === null ? "Save draft" : "Save changes"}
                </button>
            </div>

            {state.error ? (
                <p role="alert" className="rounded-lg bg-red-500/15 px-4 py-3 text-sm text-red-200">
                    {state.error}
                </p>
            ) : saved ? (
                <p role="status" className="rounded-lg bg-sky-300/10 px-4 py-3 text-sm text-sky-200">
                    Product saved.
                </p>
            ) : null}

            <fieldset
                disabled={pending}
                className="grid min-w-0 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_21rem]"
            >
                <div className="grid min-w-0 gap-5">
                    <section className={panelClass}>
                        <h2 className="text-lg font-semibold">Product details</h2>

                        <div className="grid gap-4 sm:grid-cols-2">
                            <label className="text-sm">
                                Product name
                                <input
                                    name="name"
                                    value={name}
                                    className={controlClass}
                                    maxLength={160}
                                    required
                                    onChange={(event) => {
                                        setName(event.target.value);
                                        if (autoSlug) setSlug(productSlug(event.target.value));
                                    }}
                                />
                            </label>

                            <label className="text-sm">
                                URL slug
                                <input
                                    name="slug"
                                    value={slug}
                                    className={controlClass}
                                    maxLength={160}
                                    required
                                    onChange={(event) => {
                                        setAutoSlug(false);
                                        setSlug(event.target.value);
                                    }}
                                />
                            </label>
                        </div>

                        <label className="block text-sm">
                            Description
                            <textarea
                                name="description"
                                rows={3}
                                className={controlClass}
                                defaultValue={initial.description}
                                required
                            />
                        </label>

                        <label className="block text-sm">
                            Price (Tk)
                            <input
                                name="price"
                                inputMode="decimal"
                                defaultValue={initial.price}
                                required
                                className={controlClass}
                            />
                        </label>

                        {canManageSale && (
                            <div className="space-y-3 rounded-xl border border-white/10 p-4">
                                <label className="flex cursor-pointer items-center justify-between gap-3 text-sm font-medium">
                                    Include in a sale
                                    <input
                                        type="checkbox"
                                        name="saleEnabled"
                                        role="switch"
                                        className="peer sr-only"
                                        checked={saleOn}
                                        onChange={(event) => setSaleOn(event.target.checked)}
                                    />
                                    <span
                                        aria-hidden="true"
                                        className="relative h-6 w-11 shrink-0 rounded-full bg-slate-600 after:absolute after:left-1 after:top-1 after:size-4 after:rounded-full after:bg-white after:content-[''] peer-checked:bg-[color:var(--dresscot-sky-blue)] peer-checked:after:translate-x-5 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-sky-300"
                                    />
                                </label>

                                {saleOn && (
                                    <>
                                        <div className="grid gap-4 sm:grid-cols-2">
                                            <label className="text-sm">
                                                Sale campaign
                                                <select
                                                    name="saleCampaignId"
                                                    value={campaignId}
                                                    required
                                                    className={controlClass}
                                                    onChange={(event) => setCampaignId(event.target.value)}
                                                >
                                                    <option value="" disabled>Select a campaign</option>
                                                    {campaigns.map(({ id, name }) => (
                                                        <option key={id} value={id}>{name}</option>
                                                    ))}
                                                </select>
                                            </label>

                                            <label className="text-sm">
                                                Sale price (Tk)
                                                <input
                                                    name="salePrice"
                                                    inputMode="decimal"
                                                    required
                                                    className={controlClass}
                                                    value={salePrice}
                                                    onChange={(event) => setSalePrice(event.target.value)}
                                                />
                                            </label>
                                        </div>

                                        <p className="text-xs text-slate-300">
                                            {campaigns.length
                                                ? "The sale price applies during the campaign."
                                                : "A Super Admin can create a campaign from Sales campaigns."}
                                        </p>
                                    </>
                                )}
                            </div>
                        )}

                        {initial.id !== null && (
                            <label className="flex items-center gap-2 text-sm">
                                <input
                                    name="isActive"
                                    type="checkbox"
                                    defaultChecked={initial.isActive}
                                    className="accent-sky-300"
                                />
                                Published
                            </label>
                        )}
                    </section>

                    <section className={panelClass}>
                        <header className="flex flex-wrap items-center justify-between gap-3">
                            <h2 className="text-lg font-semibold">Variants &amp; stock</h2>
                            <button
                                type="button"
                                className="rounded-lg border border-sky-300/40 px-3 py-2 text-sm text-sky-200"
                                disabled={variants.length >= 100}
                                onClick={() => {
                                    focusNextVariant.current = true;
                                    setVariants((current) => [...current, { ...newVariant }]);
                                }}
                            >
                                + Add variant
                            </button>
                        </header>

                        <label className="block text-sm">
                            Size guide
                            <select
                                name="sizeGuideId"
                                className={controlClass}
                                value={guideId}
                                onChange={(event) => setGuideId(event.target.value)}
                            >
                                <option value="">None selected</option>
                                {guides.map(({ id, name }) => (
                                    <option key={id} value={id}>{name}</option>
                                ))}
                                <option value="new">Create a size guide</option>
                            </select>
                        </label>

                        {guideId === "new" && (
                            <div className="grid gap-4">
                                <label className="text-sm">
                                    Size guide name
                                    <input name="guideName" maxLength={100} className={controlClass} required />
                                </label>
                                <label className="text-sm">
                                    Measurements
                                    <textarea
                                        name="guideContent"
                                        maxLength={6000}
                                        rows={3}
                                        className={controlClass}
                                        required
                                    />
                                </label>
                            </div>
                        )}

                        <datalist id="product-sizes">
                            {["XS", "S", "M", "L", "XL", "2XL", "3XL", "4XL", "One size"].map((size) => (
                                <option key={size} value={size} />
                            ))}
                        </datalist>
                        <datalist id="product-colors">
                            {["Black", "White", "Navy", "Grey", "Blue"].map((color) => (
                                <option key={color} value={color} />
                            ))}
                        </datalist>

                        {variants.length > 0 && (
                            <div className="overflow-x-auto">
                                <table className="w-full min-w-[32rem] text-left text-sm">
                                    <thead className="text-slate-300">
                                        <tr>
                                            {["Size", "Color", "SKU", "Stock", "Action"].map((label) => (
                                                <th key={label} scope="col" className="px-1 py-2 font-medium">
                                                    {label}
                                                </th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-white/10">
                                        {variants.map((variant, index) => (
                                            <tr key={variant.id ?? "new-" + index}>
                                                {(["size", "color", "sku", "stock"] as const).map((field) => (
                                                    <td key={field} className="px-1 pb-2">
                                                        <input
                                                            aria-label={`${field}, variant ${index + 1}`}
                                                            ref={
                                                                field === "size" && index === variants.length - 1
                                                                    ? newestSizeInput
                                                                    : undefined
                                                            }
                                                            className={controlClass}
                                                            type={field === "stock" ? "number" : "text"}
                                                            list={field === "size"
                                                                ? "product-sizes"
                                                                : field === "color"
                                                                    ? "product-colors"
                                                                    : undefined}
                                                            min={field === "stock" ? 0 : undefined}
                                                            step={field === "stock" ? 1 : undefined}
                                                            value={variant[field]}
                                                            onChange={(event) => changeVariant(index, field, event.target.value)}
                                                            required
                                                        />
                                                    </td>
                                                ))}
                                                <td className="px-1">
                                                    <button
                                                        type="button"
                                                        className="text-red-300 underline"
                                                        onClick={() => setVariants((current) =>
                                                            current.filter((_, row) => row !== index),
                                                        )}
                                                    >
                                                        Remove
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </section>
                </div>

                <div className="grid gap-5">
                    <section className={panelClass}>
                        <h2 className="text-lg font-semibold">Product photos</h2>

                        {photos.length > 0 && (
                            <ul className="grid grid-cols-2 gap-3">
                                {photos.map((photo, index) => (
                                    <li key={photo.url} className="relative space-y-1">
                                        <Image
                                            src={photo.url}
                                            alt={"Product photo " + (index + 1)}
                                            width={240}
                                            height={240}
                                            unoptimized
                                            className="aspect-square w-full rounded-lg object-cover"
                                        />
                                        {index === 0 && (
                                            <span className="absolute left-2 top-2 rounded-md bg-sky-300 px-2 py-1 text-xs font-semibold text-slate-950">
                                                Cover
                                            </span>
                                        )}
                                        <div className="flex flex-wrap gap-x-3 text-xs">
                                            {index > 0 && (
                                                <>
                                                    <button type="button" className="text-sky-300 underline" onClick={() => movePhoto(index, 0)}>
                                                        Set cover
                                                    </button>
                                                    <button type="button" className="text-sky-300 underline" onClick={() => movePhoto(index, index - 1)}>
                                                        Move earlier
                                                    </button>
                                                </>
                                            )}
                                            <button type="button" className="text-red-300 underline" onClick={() => removePhoto(index)}>
                                                Remove
                                            </button>
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        )}

                        <label className="block cursor-pointer rounded-xl border border-dashed border-slate-500 p-5 text-center text-sm text-sky-300 focus-within:outline-2 focus-within:outline-sky-300">
                            <input
                                type="file"
                                multiple
                                accept="image/jpeg,image/png,image/webp"
                                onChange={choosePhotos}
                                className="sr-only"
                            />
                            Choose photos
                        </label>
                        <p className="text-xs text-slate-300">JPG, PNG, or WebP. Up to five photos, 3 MB each.</p>
                        {photoError && <p role="alert" className="text-sm text-red-200">{photoError}</p>}
                    </section>

                    <section className={panelClass}>
                        <h2 className="text-lg font-semibold">Category</h2>

                        <label className="block text-sm">
                            Main category
                            <select
                                value={rootId || ""}
                                className={controlClass}
                                required
                                onChange={(event) => setCategoryId(Number(event.target.value))}
                            >
                                <option value="" disabled>Select a category</option>
                                {roots.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
                            </select>
                        </label>

                        <label className="block text-sm">
                            Subcategory
                            <select
                                value={categoryId === rootId ? "" : categoryId}
                                className={controlClass}
                                disabled={subcategories.length === 0}
                                onChange={(event) => setCategoryId(event.target.value ? Number(event.target.value) : rootId)}
                            >
                                <option value="">Use main category</option>
                                {subcategories.map(({ id, path }) => <option key={id} value={id}>{path}</option>)}
                            </select>
                        </label>
                    </section>
                </div>
            </fieldset>
        </form>
    );
}