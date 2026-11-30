import "server-only";
import { db } from "@/server/db";

// Admin & Identity owns the Better Auth Session table. Reads never select the
// session token. getSession re-reads these rows without the cookie cache, so a
// deleted row ends that session on its next request.

export function listActiveSessions(userId: string) {
  return db.session.findMany({
    where: { userId, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: "desc" },
    select: { id: true, createdAt: true, expiresAt: true, userAgent: true },
  });
}

// Deletes one session of this user. Returns false when the ID is not one of
// the user's sessions, so nobody can end another account's session.
export async function deleteOwnSession(userId: string, sessionId: string) {
  const { count } = await db.session.deleteMany({
    where: { id: sessionId, userId },
  });
  return count > 0;
}

export async function deleteOtherSessions(
  userId: string,
  keepSessionId: string,
) {
  const { count } = await db.session.deleteMany({
    where: { userId, id: { not: keepSessionId } },
  });
  return count;
}
