/**
 * Checks whether a Meta user ID is permitted to log in.
 * If OWNER_META_USER_ID is unset/empty, any Facebook user can log in (multi-user mode).
 */
export function isAllowedMetaUser(metaUserId: string): boolean {
  const ownerId = process.env.OWNER_META_USER_ID?.trim();
  if (!ownerId) return true;
  return metaUserId === ownerId;
}
