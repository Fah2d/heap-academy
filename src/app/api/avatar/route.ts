import { handleAvatarRequest } from "@/features/profile";

// GET only: the signed-in caller's own picture. Any other method gets the framework's 405.
export function GET(): Promise<Response> {
  return handleAvatarRequest();
}
