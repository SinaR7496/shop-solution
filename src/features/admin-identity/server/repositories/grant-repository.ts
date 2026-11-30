import "server-only";
import { db } from "@/server/db";

// True when any role of the user grants the permission. Reads the current
// rows on every call, so a revoked role takes effect on the next request.
export async function userHasPermission(
  userId: string,
  permission: string,
): Promise<boolean> {
  const grant = await db.rolePermission.findFirst({
    where: { permissionId: permission, role: { users: { some: { userId } } } },
    select: { roleId: true },
  });
  return grant !== null;
}
