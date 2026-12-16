import type { DiscussionSource } from "./navigation";

type DiscussionListTopic = {
  id: string;
  href: string;
  title: string;
  author?: { name: string; href?: string };
  replyCount: number;
  lastReplyTime: string;
  pinned: boolean;
  elite: boolean;
  event: boolean;
  episode?: string;
};

type DiscussionGroupInfo = {
  name: string;
  iconHref?: string;
  official: boolean;
  memberCount?: number;
  category?: string;
  intro?: string;
  rules?: string;
};

type DiscussionFilterOption = { label: string; value: string };

type DiscussionGroupFilters = {
  categories: DiscussionFilterOption[];
  episodes: { label: string; options: DiscussionFilterOption[] }[];
};

type DiscussionsPage = {
  source: DiscussionSource;
  topics: DiscussionListTopic[];
  next: string | null;
  total?: number;
  participantCount?: number;
  group?: DiscussionGroupInfo;
  groupFilters?: DiscussionGroupFilters;
  startDiscussionHref?: string;
  postingStatus?: "login" | "join" | "allowed";
};

export type {
  DiscussionFilterOption,
  DiscussionGroupFilters,
  DiscussionGroupInfo,
  DiscussionListTopic,
  DiscussionsPage,
};
