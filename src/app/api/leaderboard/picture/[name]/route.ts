import { handleLeaderboardPicture } from "@/features/leaderboard";

// GET only: a listed learner's picture, by its object's name. Any other method gets the framework's 405.
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ name: string }> },
): Promise<Response> {
  return handleLeaderboardPicture((await params).name);
}
