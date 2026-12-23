"use client";

import { useActionState } from "react";
import { signInStaff } from "./action";
import Link from "next/link";


export default function StaffLoginPage() {
    const [state, formAction, pending] = useActionState(signInStaff, {
        error: "",
    });

    return (
        <main className="mx-auto max-w-sm px-6 py-12">
            <h1 className="text-2xl font-semibold">DressCot staff sign-in</h1>

            <form action={formAction} className="mt-6 space-y-4">
                <label className="block">
                    Email
                    <input
                        name="email"
                        type="email"
                        autoComplete="username"
                        required
                        className="mt-1 block w-full rounded border px-3 py-2"
                    />
                </label>

                <label className="block">
                    Password
                    <input
                        name="password"
                        type="password"
                        autoComplete="current-password"
                        required
                        className="mt-1 block w-full rounded border px-3 py-2"
                    />
                </label>

                {state.error && <p role="alert">{state.error}</p>}

                <button
                    type="submit"
                    disabled={pending}
                    className="w-full rounded bg-black px-4 py-2 text-white disabled:opacity-50"
                >
                    {pending ? "Signing in…" : "Sign in"}
                </button>
            </form>
            <Link href="/admin/register" className="dresscot-text-link text-sm">
                Request a staff account
            </Link>
        </main>
    );
}