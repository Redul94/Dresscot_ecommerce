"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";

type NotificationItem = {
    id: number;
    kind: "STAFF_REQUEST" | "ORDER_REQUEST";
    referenceId: string;
};

type NotificationFeed = {
    unread: number;
    items: NotificationItem[];
};

export default function NotificationBell({
    markReadAction,
}: {
    markReadAction: (id: number) => Promise<boolean>;
}) {
    const router = useRouter();
    const menu = useRef<HTMLDetailsElement>(null);
    const request = useRef<AbortController | null>(null);
    const [feed, setFeed] = useState<NotificationFeed | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [pending, startTransition] = useTransition();

    const refresh = useCallback(async () => {
        request.current?.abort();
        const controller = new AbortController();
        request.current = controller;

        try {
            const response = await fetch("/api/admin/notifications", {
                cache: "no-store",
                signal: controller.signal,
            });

            if (!response.ok && response.status !== 401) {
                throw new Error("Could not load notifications");
            }

            const nextFeed: NotificationFeed =
                response.status === 401
                    ? { unread: 0, items: [] }
                    : await response.json();

            if (controller.signal.aborted) return;
            setFeed(nextFeed);
            setError(null);
        } catch {
            if (!controller.signal.aborted) {
                setError("Unable to load notifications.");
            }
        }
    }, []);

    useEffect(() => {
        void refresh();

        const timer = window.setInterval(() => {
            if (document.visibilityState === "visible") void refresh();
        }, 30_000);

        return () => {
            window.clearInterval(timer);
            request.current?.abort();
        };
    }, [refresh]);

    function openItem(item: NotificationItem) {
        startTransition(async () => {
            try {
                const marked = await markReadAction(item.id);
                await refresh();

                if (marked && item.kind === "STAFF_REQUEST") {
                    if (menu.current) menu.current.open = false;
                    router.push("/admin/staff-requests");
                }
            } catch {
                setError("Unable to mark the notification as read.");
            }
        });
    }

    const unread = feed?.unread ?? 0;

    return (
        <details
            ref={menu}
            className="relative"
            onToggle={(event) => {
                if (event.currentTarget.open) void refresh();
            }}
        >
            <summary
                aria-label={`Notifications, ${unread} unread`}
                className="relative grid size-10 cursor-pointer list-none place-items-center rounded-lg border border-white/15 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-sky-300 [&::-webkit-details-marker]:hidden"
            >
                <svg
                    aria-hidden="true"
                    className="size-5"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={1.6}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                >
                    <path d="M18 8a6 6 0 0 0-12 0c0 5-2 5-2 7h16c0-2-2-2-2-7" />
                    <path d="M10 19a2 2 0 0 0 4 0" />
                </svg>

                {unread > 0 && (
                    <span
                        aria-hidden="true"
                        className="absolute -right-2 -top-2 min-w-5 rounded-full bg-[color:var(--dresscot-sky-blue)] px-1 text-center text-xs font-bold text-[color:var(--dresscot-black)]"
                    >
                        {unread > 99 ? "99+" : unread}
                    </span>
                )}
            </summary>

            <section className="absolute right-0 z-30 mt-3 w-[min(22rem,calc(100vw-2rem))] rounded-xl border border-white/15 bg-[color:var(--dresscot-surface-deep)] shadow-xl">
                <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
                    <h2 className="font-semibold">Notifications</h2>
                    <span aria-live="polite" className="text-xs text-slate-300">
                        {unread} unread
                    </span>
                </div>

                {error && (
                    <p role="alert" className="px-4 py-3 text-sm text-red-200">
                        {error}
                    </p>
                )}

                {!feed && !error && (
                    <p className="p-4 text-sm text-slate-300">Loading…</p>
                )}

                {feed?.items.length === 0 && (
                    <p className="p-4 text-sm text-slate-300">No unread notifications.</p>
                )}

                {feed && feed.items.length > 0 && (
                    <ul className="max-h-80 divide-y divide-white/10 overflow-y-auto">
                        {feed.items.map((item) => {
                            const isStaffRequest = item.kind === "STAFF_REQUEST";

                            return (
                                <li key={item.id}>
                                    <button
                                        type="button"
                                        disabled={pending}
                                        onClick={() => openItem(item)}
                                        className="block w-full px-4 py-3 text-left hover:bg-white/5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sky-300 disabled:opacity-60"
                                    >
                                        <span className="block text-sm font-medium">
                                            {isStaffRequest
                                                ? "New staff account request"
                                                : `New order #${item.referenceId}`}
                                        </span>
                                        <span className="mt-1 block text-xs text-slate-300">
                                            {isStaffRequest ? "Review request" : "Mark as read"}
                                        </span>
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                )}
            </section>
        </details>
    );
}