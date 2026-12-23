"use client";

import Image from "next/image";
import {
    useEffect,
    useRef,
    useState,
    useTransition,
    type ChangeEvent,
    type FormEvent,
} from "react";
import {
    maxPhotoBytes,
    maxPhotos,
    slugify,
    type CategoryOption,
    type SaveProductResult,
} from "./catalog";

type Photo = { file: File; url: string };

const fieldClass = "dresscot-form-control mt-1 block w-full px-3 py-2";
const panelClass = "rounded-2xl border border-white/15 bg-background shadow-sm";
const levelLabels = ["Main category", "Subcategory", "Product type"];

export default function ProductEditor({
    categories,
    saveProductAction,
}: {
    categories: CategoryOption[];
    saveProductAction: (form: FormData) => Promise<SaveProductResult>;
}) {
    const [name, setName] = useState("");
    const [customSlug, setCustomSlug] = useState<string | null>(null);
    const [path, setPath] = useState<number[]>([]);
    const [photos, setPhotos] = useState<Photo[]>([]);
    const [result, setResult] = useState<SaveProductResult | null>(null);
    const [photoError, setPhotoError] = useState("");
    const [pending, startTransition] = useTransition();
    const urls = useRef(new Set<string>());

    const slug = customSlug ?? slugify(name);
    const categoryId = categories.find((item) => item.id === path.at(-1) && item.leaf)?.id;

    useEffect(() => {
        const photoUrls = urls.current;
        return () => photoUrls.forEach((url) => URL.revokeObjectURL(url));
    }, []);

    function addPhotos(event: ChangeEvent<HTMLInputElement>) {
        const files = Array.from(event.target.files ?? []);
        event.target.value = "";

        if (
            photos.length + files.length > maxPhotos ||
            files.some((file) => file.size > maxPhotoBytes)
        ) {
            setPhotoError("Choose up to 5 photos, each 3 MB or smaller.");
            return;
        }

        const additions = files.map((file) => {
            const url = URL.createObjectURL(file);
            urls.current.add(url);
            return { file, url };
        });

        setPhotos([...photos, ...additions]);
        setPhotoError("");
    }

    function removePhoto(url: string) {
        URL.revokeObjectURL(url);
        urls.current.delete(url);
        setPhotos(photos.filter((photo) => photo.url !== url));
        setPhotoError("");
    }

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();

        const form = event.currentTarget;
        const data = new FormData(form);
        photos.forEach(({ file }) => data.append("photos", file));

        setResult(null);

        startTransition(async () => {
            const saved = await saveProductAction(data);
            setResult(saved);

            if ("photoIds" in saved) {
                form.reset();
                setName("");
                setCustomSlug(null);
                setPath([]);
                urls.current.forEach((url) => URL.revokeObjectURL(url));
                urls.current.clear();
                setPhotos([]);
                setPhotoError("");
            }
        });
    }

    return (
        <form method="post" onSubmit={submit} className="space-y-5">
            {result && (
                "error" in result ? (
                    <p
                        className="rounded-xl border border-red-300/30 bg-red-900/30 px-4 py-3 text-red-100"
                        role="alert"
                    >
                        {result.error}
                    </p>
                ) : (
                    <div className={`${panelClass} flex items-center gap-3 p-4`} role="status">
                        {result.photoIds[0] && (
                            <Image
                                unoptimized
                                src={"/api/product-photos/" + result.photoIds[0]}
                                alt="Saved cover photo"
                                width={48}
                                height={60}
                                className="h-14 w-12 rounded-md object-cover"
                            />
                        )}
                        <p>Draft saved. {result.photoIds.length} photos attached.</p>
                    </div>
                )
            )}

            <fieldset disabled={pending} className="min-w-0">
                <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
                    <section className={`${panelClass} min-w-0 space-y-4 p-5 sm:p-6`}>
                        <h2 className="text-lg font-semibold">Product details</h2>

                        <label className="block">
                            Product name
                            <input
                                name="name"
                                value={name}
                                onChange={(event) => setName(event.target.value)}
                                className={fieldClass}
                                required
                            />
                        </label>

                        <label className="block">
                            URL slug
                            <input
                                name="slug"
                                value={slug}
                                onChange={(event) => setCustomSlug(event.target.value)}
                                className={fieldClass}
                                placeholder="generated-from-product-name"
                            />
                        </label>

                        <label className="block">
                            Description
                            <textarea name="description" rows={5} className={fieldClass} required />
                        </label>

                        <div className="grid gap-4 sm:grid-cols-2">
                            <label>
                                Price (Tk)
                                <input name="price" inputMode="decimal" className={fieldClass} required />
                            </label>

                            <label>
                                Sale price (optional)
                                <input name="salePrice" inputMode="decimal" className={fieldClass} />
                            </label>
                        </div>

                        <div className="space-y-3 border-t border-white/10 pt-4">
                            <h2 className="font-semibold">Category</h2>

                            {categories.length === 0 && (
                                <p className="text-sm text-slate-300">
                                    Add an active category before saving a draft.
                                </p>
                            )}

                            {[null, ...path].map((parentId, index) => {
                                const choices = categories.filter((item) => item.parentId === parentId);
                                if (choices.length === 0) return null;

                                return (
                                    <label key={parentId ?? "root"} className="block">
                                        {levelLabels[index] ?? "Subcategory"}
                                        <select
                                            className={fieldClass}
                                            value={path[index] ?? ""}
                                            required
                                            onChange={(event) => {
                                                const id = Number(event.target.value);
                                                setPath(id ? [...path.slice(0, index), id] : path.slice(0, index));
                                            }}
                                        >
                                            <option value="">
                                                Select {index === 0 ? "a category" : "a subcategory"}
                                            </option>
                                            {choices.map((item) => (
                                                <option key={item.id} value={item.id}>{item.name}</option>
                                            ))}
                                        </select>
                                    </label>
                                );
                            })}

                            <input type="hidden" name="categoryId" value={categoryId ?? ""} />
                        </div>
                    </section>

                    <section className={`${panelClass} space-y-4 p-5 sm:p-6`}>
                        <h2 className="text-lg font-semibold">Product photos</h2>

                        <label className="block cursor-pointer rounded-xl border border-dashed border-sky-300/50 bg-white/5 p-5 text-center font-medium text-[color:var(--dresscot-sky-blue)] hover:bg-white/10 focus-within:ring-2 focus-within:ring-sky-300">
                            Choose photos
                            <input
                                type="file"
                                multiple
                                accept="image/jpeg,image/png,image/webp"
                                onChange={addPhotos}
                                className="sr-only"
                            />
                        </label>

                        <p className="text-sm text-slate-300">
                            JPG, PNG, or WebP. Up to 5 photos, 3 MB each.
                        </p>

                        {photoError && <p role="alert" className="text-sm text-red-200">{photoError}</p>}

                        <div className="grid grid-cols-2 gap-3">
                            {photos.map((photo, index) => (
                                <div key={photo.url} className={index === 0 ? "col-span-2 space-y-2" : "min-w-0 space-y-2"}>
                                    <Image
                                        unoptimized
                                        src={photo.url}
                                        alt={"Selected photo " + (index + 1)}
                                        width={400}
                                        height={500}
                                        className="aspect-[4/5] w-full rounded-lg bg-white/5 object-cover"
                                    />

                                    <div className="flex flex-wrap items-center gap-3 text-sm">
                                        {index === 0 ? (
                                            <span className="font-medium">Cover photo</span>
                                        ) : (
                                            <button
                                                type="button"
                                                className="dresscot-text-link"
                                                onClick={() => setPhotos([photo, ...photos.filter((item) => item.url !== photo.url)])}
                                            >
                                                Make cover
                                            </button>
                                        )}

                                        <button
                                            type="button"
                                            className="dresscot-text-link"
                                            onClick={() => removePhoto(photo.url)}
                                        >
                                            Remove
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </section>
                </div>
            </fieldset>

            <div className="flex justify-end">
                <button
                    type="submit"
                    className="dresscot-primary-button px-6 py-2.5 disabled:cursor-not-allowed disabled:opacity-60"
                    disabled={pending || !categoryId}
                >
                    {pending ? "Saving…" : "Save draft"}
                </button>
            </div>
        </form>
    );
}