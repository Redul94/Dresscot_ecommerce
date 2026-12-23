"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";

const icons = {
    dashboard: "M3 10l9-7 9 7 M5 9v12h14V9 M9 21v-7h6v7",
    product: "M12 3l9 5v8l-9 5-9-5V8l9-5z M3 8l9 5 9-5 M12 13v8",
    categories: "M12 3l9 5-9 5-9-5 9-5z M3 12l9 5 9-5 M3 16l9 5 9-5",
    accounts: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0z M22 21v-2a4 4 0 0 0-3-4 M16 3a4 4 0 0 1 0 8",
    permissions: "M12 22s7-3 7-10V5l-7-3-7 3v7c0 7 7 10 7 10z M9 12l2 2 4-4",
};

export type AdminNavLink = {
    href: string;
    label: string;
    icon: keyof typeof icons;
};

export type AdminNavGroup = {
    label?: string;
    links: AdminNavLink[];
};

type SidebarProps = {
    groups: AdminNavGroup[];
    staffName: string;
    roleLabel: string;
    pathname: string;
    onClose?: () => void;
};

function isCurrentPage(pathname: string, href: string) {
    if (href === "/admin/products" && pathname === "/admin/products/new") {
        return false;
    }

    return pathname === href || (href !== "/admin" && pathname.startsWith(href + "/"));
}

function Sidebar({ groups, staffName, roleLabel, pathname, onClose }: SidebarProps) {
    return (
        <>
            <div className="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-white/10 px-5">
                <Link
                    href="/admin"
                    onClick={onClose}
                    className="text-lg font-semibold tracking-tight focus-visible:outline-2 focus-visible:outline-sky-300"
                >
                    DressCot <span className="ml-1 text-xs font-medium text-sky-300">Admin</span>
                </Link>

                {onClose && (
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close navigation"
                        className="grid size-9 shrink-0 place-items-center rounded-md text-xl hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-sky-300"
                    >
                        <span aria-hidden="true">×</span>
                    </button>
                )}
            </div>

            <nav aria-label="Admin navigation" className="min-h-0 flex-1 space-y-6 overflow-y-auto px-3 py-5">
                {groups.map((group) => (
                    <div key={group.label ?? "dashboard"}>
                        {group.label && (
                            <p className="mb-2 px-3 text-xs font-medium text-slate-400">
                                {group.label}
                            </p>
                        )}

                        <ul className="space-y-1">
                            {group.links.map(({ href, label, icon }) => {
                                const active = isCurrentPage(pathname, href);

                                return (
                                    <li key={href}>
                                        <Link
                                            href={href}
                                            onClick={onClose}
                                            aria-current={active ? "page" : undefined}
                                            className={`flex items-center gap-3 rounded-lg border-l-2 px-3 py-2.5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-sky-300 ${active
                                                ? "border-[color:var(--dresscot-sky-blue)] bg-sky-300/12 text-white"
                                                : "border-transparent text-slate-300 hover:bg-white/5 hover:text-white"
                                                }`}
                                        >
                                            <svg
                                                aria-hidden="true"
                                                className="size-4 shrink-0"
                                                viewBox="0 0 24 24"
                                                fill="none"
                                                stroke="currentColor"
                                                strokeWidth="1.6"
                                                strokeLinecap="round"
                                                strokeLinejoin="round"
                                            >
                                                <path d={icons[icon]} />
                                            </svg>
                                            {label}
                                        </Link>
                                    </li>
                                );
                            })}
                        </ul>
                    </div>
                ))}
            </nav>

            <Link
                href="/admin#profile"
                onClick={onClose}
                aria-label={`View profile for ${staffName}`}
                className="block shrink-0 border-t border-white/10 px-5 py-4 hover:bg-white/5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sky-300"
            >
                <span className="block truncate text-sm font-semibold">{staffName}</span>
                <span className="mt-0.5 block text-xs text-slate-400">{roleLabel}</span>
            </Link>
        </>
    );
}

export default function AdminShell({
    groups,
    staffName,
    roleLabel,
    notifications,
    children,
}: {
    groups: AdminNavGroup[];
    staffName: string;
    roleLabel: string;
    notifications: ReactNode;
    children: ReactNode;
}) {
    const pathname = usePathname() ?? "/admin";
    const dialog = useRef<HTMLDialogElement>(null);
    const currentPage = groups
        .flatMap((group) => group.links)
        .find((link) => isCurrentPage(pathname, link.href));

    useEffect(() => {
        dialog.current?.close();
    }, [pathname]);

    useEffect(() => {
        const desktop = window.matchMedia("(min-width: 64rem)");

        function closeOnDesktop() {
            if (desktop.matches) dialog.current?.close();
        }

        desktop.addEventListener("change", closeOnDesktop);
        return () => desktop.removeEventListener("change", closeOnDesktop);
    }, []);

    return (
        <div className="min-h-dvh bg-[color:var(--dresscot-surface)] text-[color:var(--dresscot-on-dark)]">
            <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col border-r border-white/10 bg-[color:var(--dresscot-black)] lg:flex">
                <Sidebar
                    groups={groups}
                    staffName={staffName}
                    roleLabel={roleLabel}
                    pathname={pathname}
                />
            </aside>

            <dialog
                id="dresscot-admin-menu"
                ref={dialog}
                aria-label="Admin navigation"
                className="fixed inset-y-0 left-0 right-auto m-0 h-dvh max-h-none w-64 max-w-[calc(100vw-3rem)] overflow-hidden border-r border-white/10 bg-[color:var(--dresscot-black)] p-0 text-[color:var(--dresscot-on-dark)] backdrop:bg-black/60 lg:hidden"
            >
                <div className="flex h-full flex-col">
                    <Sidebar
                        groups={groups}
                        staffName={staffName}
                        roleLabel={roleLabel}
                        pathname={pathname}
                        onClose={() => dialog.current?.close()}
                    />
                </div>
            </dialog>

            <div className="min-w-0 lg:pl-60">
                <header className="sticky top-0 z-30 border-b border-white/10 bg-[color:var(--dresscot-surface-deep)]">
                    <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
                        <div className="flex min-w-0 items-center gap-3">
                            <button
                                type="button"
                                aria-label="Open navigation"
                                aria-haspopup="dialog"
                                aria-controls="dresscot-admin-menu"
                                onClick={() => dialog.current?.showModal()}
                                className="grid size-10 shrink-0 place-items-center rounded-lg border border-white/15 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-sky-300 lg:hidden"
                            >
                                <svg
                                    aria-hidden="true"
                                    viewBox="0 0 24 24"
                                    className="size-5"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="1.7"
                                    strokeLinecap="round"
                                >
                                    <path d="M4 6h16M4 12h16M4 18h16" />
                                </svg>
                            </button>

                            {currentPage && (
                                <>
                                    <Link href="/admin" className="hidden text-sm text-slate-300 hover:text-white lg:inline">
                                        Admin
                                    </Link>
                                    <span aria-hidden="true" className="hidden text-slate-400 lg:inline">/</span>
                                </>
                            )}

                            <span className="truncate text-sm font-medium text-slate-200">
                                {currentPage?.label ?? "Admin"}
                            </span>
                        </div>

                        <div className="flex shrink-0 items-center gap-4">
                            <Link
                                href="/"
                                className="text-sm text-[color:var(--dresscot-sky-blue)] hover:text-white focus-visible:outline-2 focus-visible:outline-sky-300"
                            >
                                View store
                            </Link>
                            {notifications}
                        </div>
                    </div>
                </header>

                {children}
            </div>
        </div>
    );
}