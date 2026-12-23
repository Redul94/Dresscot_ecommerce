import type { Prisma, StaffNotificationKind } from "@/generated/prisma/client";
import {
  hasStaffPermission,
  type getSignedInStaff,
} from "@/lib/staff-session";

type Staff = NonNullable<Awaited<ReturnType<typeof getSignedInStaff>>>;

export function staffNotificationKinds(staff: Staff): StaffNotificationKind[] {
  if (staff.role === "SUPER_ADMIN") {
    return ["STAFF_REQUEST", "ORDER_REQUEST"];
  }

  return hasStaffPermission(staff, "ORDER_REVIEW") ? ["ORDER_REQUEST"] : [];
}

export async function recordStaffNotification(
  tx: Prisma.TransactionClient,
  kind: StaffNotificationKind,
  referenceId: string | number,
) {
  await tx.staffNotification.createMany({
    data: [{ kind, referenceId: String(referenceId) }],
    skipDuplicates: true,
  });
}