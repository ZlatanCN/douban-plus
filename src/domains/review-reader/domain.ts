import type { VoteOutcome } from "@/shared/voting/vote-state";

type ReviewReplyLink = {
  href: string;
  label: string;
};

type Review = {
  avatar: string;
  content: string;
  id: string;
  link: string;
  name: string;
  ratingWord: string;
  reply?: ReviewReplyLink | null;
  reviewUrl?: string;
  spoiler: boolean;
  stars: number;
  time: string;
  title: string;
  usefulCount: number;
  uselessCount: number;
  voted?: "useful" | "useless";
};

type ReviewVoteCallback = (
  rid: string,
  type: "useful" | "useless"
) => Promise<VoteOutcome & { usefulCount?: number; uselessCount?: number }>;

type AccountActionGuard = () => boolean;

export type { AccountActionGuard, Review, ReviewVoteCallback };
