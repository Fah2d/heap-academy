import { handleLeaderboardPicture } from "@/features/leaderboard";

// GET only: a listed learner's picture, by its key. Any other method gets the framework's 405.
export async function GET(
  request: Request,
  { params }: { params: Promise<{ name: string }> },
): Promise<Response> {
  // The path and query as the client wrote them: everything after the origin.
  const address = request.url.slice(new URL(request.url).origin.length);
  return handleLeaderboardPicture((await params).name, address);
}
