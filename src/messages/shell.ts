/**
 * A page title from the catalog's template (`shell.titleTemplate`), for the
 * error pages, which set their own `<title>` because the metadata API does
 * not reach them.
 */
export function pageTitle(template: string, title: string): string {
  // A function, so a "$" in the title is kept as written, not read as a
  // replacement pattern.
  return template.replace("%s", () => title);
}
