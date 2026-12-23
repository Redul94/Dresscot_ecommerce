import "server-only";
import { verify } from "argon2";
import { prisma } from "@/lib/prisma";

const DUMMY_PASSWORD_HASH =
    "$argon2id$v=19$m=65536,t=3,p=4$DL2IJTsc7RG7jdEBpuuDgg$VOKGDXQ5itm1gmSQ+vRx+nk+Zclc5sTU5PqgINehxWg";

export async function verifyStaffCredentials(email: string, password: string) {
    const normalizedEmail = email.trim().toLowerCase();

    if (
        !normalizedEmail ||
        normalizedEmail.length > 254 ||
        !password ||
        password.length > 1024
    ) {
        return null;
    }

    const staff = await prisma.staffUser.findUnique({
        where: { email: normalizedEmail },
        select: {
            id: true,
            name: true,
            role: true,
            isActive: true,
            passwordHash: true,
        },
    });

    const passwordMatches = await verify(
        staff?.passwordHash ?? DUMMY_PASSWORD_HASH,
        password,
    );

    if (!staff || !staff.isActive || !passwordMatches) {
        return null;
    }

    return { id: staff.id, name: staff.name, role: staff.role };
}