"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

export default function StaffRequestNotice({ pending }: { pending: number }) {
    const router = useRouter();

    useEffect(() => {
        const id = window.setInterval(() => {
            if (document.visibilityState === "visible") router.refresh();
        }, 30_000);

        return () => window.clearInterval(id);
    }, [router]);

    return (
        <Link href="/admin/staff-requests"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/15 bg-background p-5 hover:border-sky-300/50">
            <span className="font-semibold">Staff accounts and requests</span>
            <span aria-live="polite"
                className="rounded-full bg-sky-300/15 px-3 py-1 text-sm font-medium text-[color:var(--dresscot-sky-blue)]">
                {pending} pending
            </span>
        </Link>
    );
}