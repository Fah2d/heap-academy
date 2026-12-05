/** The route that serves the signed-in learner's own picture (docs/spec/12-profile-picture-plan.md section 4). */
export const AVATAR_ROUTE = "/api/avatar";

/**
 * The address a page shows the learner's picture from: the route, with the
 * object's name as `v`, so a new picture is a new address and no cached copy
 * of the old one is shown. Nothing when the learner has no picture.
 */
export function avatarSource(path: string | null): string | undefined {
  if (path === null) return undefined;
  const name = path.slice(path.lastIndexOf("/") + 1).replace(/\.webp$/, "");
  return `${AVATAR_ROUTE}?v=${encodeURIComponent(name)}`;
}
