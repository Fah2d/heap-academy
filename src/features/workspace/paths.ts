// The workspace's addresses (docs/spec/03-experience.md section 3).

/** A course's page, where the workspace goes once the course is complete; the catalog's `coursePath` is its twin (a test keeps them equal). */
export function coursePath(course: string): string {
  return `/courses/${course}`;
}

export function learnPath(course: string, lesson: string): string {
  return `/learn/${course}/${lesson}`;
}
