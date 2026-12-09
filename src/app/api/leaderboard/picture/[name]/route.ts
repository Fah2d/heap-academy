import { handleLeaderboardPicture } from "@/features/leaderboard";

// GET only: a listed learner's picture, by its key. Any other method gets the framework's 405.
export async function GET(
  request: Request,
  { params }: { params: Promise<{ name: string }> },
): Promise<Response> {
  return handleLeaderboardPicture((await params).name, new URL(request.url).search);
}
