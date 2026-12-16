import type { TitleInfo } from "@/modules/subject/domain";

const chineseEpisodeNumber = /^第\s*[\d一二三四五六七八九十百零〇两]+\s*集$/u;
const englishEpisodeNumber = /^Episode\s*#?\s*\d+(?:\s*\.\s*\d+)?$/iu;

const readEpisodeName = (
  value: string | undefined,
  subject: TitleInfo
): string | null => {
  const title = value?.trim();
  if (!title) {
    return null;
  }
  const normalized = title.replaceAll(/\s+/gu, " ").toLowerCase();
  if (
    chineseEpisodeNumber.test(normalized) ||
    englishEpisodeNumber.test(normalized)
  ) {
    return null;
  }
  for (const name of [subject.primary, subject.original, subject.full]) {
    const prefix = name.trim().replaceAll(/\s+/gu, " ").toLowerCase();
    if (
      prefix &&
      (normalized === prefix ||
        (normalized.startsWith(prefix) &&
          chineseEpisodeNumber.test(normalized.slice(prefix.length).trim())))
    ) {
      return null;
    }
  }
  return title;
};

export { readEpisodeName };
