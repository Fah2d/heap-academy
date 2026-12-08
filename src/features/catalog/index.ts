// The public catalog (docs/spec/03-experience.md sections 5.1 to 5.3 and 6):
// the home page, the course list, the course page, the lesson page, their
// metadata, the sitemap and the indexing rules.
export { CatalogStateGallery } from "./components/catalog-state-gallery";
export { LinksGallery } from "./components/links-gallery";
export { CourseListPage } from "./components/course-list-page";
export { CoursePage } from "./components/course-page";
export { CoursesNavLink } from "./components/courses-nav-link";
export { HomePage } from "./components/home-page";
export {
  lessonBar,
  lessonShown,
  type LessonBarData,
  lessonMetadata,
  LessonPage,
} from "./components/lesson-page";
export { LessonBarProgress } from "./components/course-progress";
export { ShareImageGallery } from "./components/share-image-gallery";
export { WorkspaceGallery, workspaceGalleryBar } from "./components/workspace-gallery";
export { COURSES_PATH, coursePath, HOME_PATH } from "./paths";
export { catalogRobots } from "./robots";
export {
  alternates,
  courseListMetadata,
  courseMetadata,
  homeMetadata,
  publicPageMetadata,
} from "./server/metadata";
export { catalogSitemap } from "./server/sitemap";
export { SITE_ORIGIN } from "./site";
