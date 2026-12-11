import { useCallback, useMemo, useState } from "preact/hooks";

import { postReviewVote } from "@/domains/review-reader";
import type { DoubanData } from "@/modules/subject/domain";
import { readDoubanEpisodeNumbers } from "@/modules/subject/episodes/douban";
import { episodeScope } from "@/modules/subject/episodes/snapshot";
import { useSeasonEpisodes } from "@/modules/subject/episodes/use-season-episodes";
import { computeNavSections } from "@/modules/subject/navigation/sections";
import { buildContext } from "@/modules/subject/resolve/context";
import type { OnRatingUpdate } from "@/modules/subject/resolve/orchestrate";
import type { SubjectPageRuntime as SubjectPageRuntimeState } from "@/modules/subject/runtime/types";
import { doubanInterestActions } from "@/shared/components/interest-form/douban-interest";
import { postCommentVote } from "@/shared/voting/post-comment-vote";

import { readSubjectData } from "./read-subject-data";
import { SubjectPage } from "./subject-page";
import { useExternalRatings } from "./use-external-ratings";
import { useFirstBroadcastPlatform } from "./use-first-broadcast-platform";
import { useNativeSummary } from "./use-native-summary";
import { useResolvedComments } from "./use-resolved-comments";
import { useResolvedPhotoGeometry } from "./use-resolved-photo-geometry";
import { useSeriesRuntime } from "./use-series-runtime";

type SubjectPageRuntimeProps = {
  data: DoubanData;
  doc: Document;
  onRatingUpdate?: OnRatingUpdate;
};

const SubjectPageRuntime = ({
  data: initialData,
  doc,
  onRatingUpdate,
}: SubjectPageRuntimeProps) => {
  const [data, setData] = useState(initialData);
  const refreshAuthenticatedData =
    useCallback(async (): Promise<DoubanData> => {
      const snapshot = await readSubjectData(data.subjectId);
      const currentContent = doc.querySelector<HTMLElement>("#content");
      if (!currentContent) {
        throw new Error("当前作品页缺少原生内容容器");
      }
      currentContent.replaceWith(doc.importNode(snapshot.nativeContent, true));
      setData(snapshot.data);
      return snapshot.data;
    }, [data.subjectId, doc]);
  const series = useSeriesRuntime(data.series, doc);
  const summary = useNativeSummary(data.summary, doc);
  const resolvedComments = useResolvedComments(data.comments, doc);
  const photoResolution = useResolvedPhotoGeometry(data.photos, doc);
  const context = useMemo(() => buildContext(data), [data]);
  const canLoadEpisodes =
    data.isTV &&
    !context.seasonConflict &&
    !context.unsupportedEpisode &&
    (context.kind === "season" || !(Number(data.info.seasons) > 1));
  const scope = useMemo(
    () =>
      canLoadEpisodes
        ? episodeScope(context, readDoubanEpisodeNumbers(doc, data.subjectId))
        : undefined,
    [canLoadEpisodes, context, data.subjectId, doc]
  );
  const { episodes, publishEpisodes } = useSeasonEpisodes(data, scope);
  const externalRatings = useExternalRatings(
    context,
    onRatingUpdate,
    scope,
    publishEpisodes
  );
  const firstBroadcastPlatform = useFirstBroadcastPlatform(
    data.subjectId,
    data.interest.loggedIn
  );
  const navigationSections = useMemo(
    () =>
      computeNavSections({ ...data, hasEpisodes: episodes.length > 0, series }),
    [data, episodes.length, series]
  );

  const runtime: SubjectPageRuntimeState = {
    actions: {
      handleCommentVote: (cid) => postCommentVote(cid, data.subjectId),
      handleReviewVote: (rid, type) =>
        postReviewVote(data.subjectId, rid, type),
      interestMarking: doubanInterestActions,
    },
    episodes,
    externalRatings,
    firstBroadcastPlatform,
    navigationSections,
    photoResolution,
    resolvedComments,
    series,
    summary,
  };

  return (
    <SubjectPage
      data={data}
      doc={doc}
      onAuthenticated={refreshAuthenticatedData}
      runtime={runtime}
    />
  );
};

export { SubjectPageRuntime };
