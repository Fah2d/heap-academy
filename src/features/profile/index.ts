// The learner's profile (FR-PRF-01, FR-PRF-02).
export { ProfilePage } from "./components/profile-page";
// `GET /api/avatar`: the signed-in learner's own picture (docs/spec/12-profile-picture-plan.md section 4).
export { handleAvatarRequest } from "./server/avatar-route";
// Development only: the profile's states with sample data (/dev/profile).
export {
  type GalleryDeletion,
  type GalleryFrames,
  type GalleryPicture,
  ProfileGallery,
} from "./components/profile-gallery";
// Development only: each frame at each size (/dev/frames).
export { FramesGallery } from "./components/frames-gallery";
