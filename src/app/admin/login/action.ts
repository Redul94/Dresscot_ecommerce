"use server";

import { redirect } from "next/navigation";
import { verifyStaffCredentials } from "@/lib/staff-auth";
import { createStaffSession } from "@/lib/staff-session";

type SignInState = { error: string };

export async function signInStaff(
    _previousState: SignInState,
    formData: FormData,
): Promise<SignInState> {
    const email = formData.get("email");
    const password = formData.get("password");

    if (typeof email !== "string" || typeof password !== "string") {
        return { error: "Enter your email and password." };
    }

    const staff = await verifyStaffCredentials(email, password);

    if (!staff) {
        return { error: "Invalid email or password." };
    }

    await createStaffSession(staff.id);
    redirect("/admin");
}