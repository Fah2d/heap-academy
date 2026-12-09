import { leaderboardMetadata, LeaderboardPage } from "@/features/leaderboard";

export function generateMetadata() {
  return leaderboardMetadata();
}

export default function Page() {
  return <LeaderboardPage />;
}
