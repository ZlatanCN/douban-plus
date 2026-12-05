import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "preact/hooks";

import type { Trailer } from "@/modules/subject/domain";
import { useTrailerAcquisition } from "@/modules/subject/runtime/use-trailer-acquisition";
import { IconChevron } from "@/shared/components/common/icons";
import { SafeImage } from "@/shared/components/common/safe-image";
import { CommentPanelHeading } from "@/shared/components/media-responses/comment-panel-controls";
import type { MediaResponseData } from "@/shared/components/media-responses/types";
import {
  animateModalPosition,
  modalEndTransform,
  modalFrameTransform,
} from "@/shared/components/modal/layout-motion";
import { ModalCommentToolbar } from "@/shared/components/modal/modal-comment-toolbar";
import { noop } from "@/shared/utils/dom";
import { stopMotionAnimation } from "@/shared/utils/springs";

import { trailerId } from "./trailer-data";
import { readTrailerResponses, TrailerResponses } from "./trailer-responses";
import { VideoModal } from "./video-modal";

const pageSize = 3;

type TrailerModalProps = {
  authRevision?: number;
  offerOriginalPage?: boolean;
  onClose: () => void;
  onLoginRequired?: (action: string) => void;
  trailer: Trailer;
  trailers?: Trailer[];
};

const mergeChoices = (preferred: Trailer[], existing: Trailer[]): Trailer[] => {
  const items = new Map<string, Trailer>();
  for (const entry of [...preferred, ...existing]) {
    const id = trailerId(entry.trailerPageUrl);
    if (!items.has(id)) {
      items.set(id, entry);
    }
  }
  return [...items.values()];
};

const withoutFragment = (trailer: Trailer): Trailer => {
  const href = new URL(trailer.trailerPageUrl);
  href.hash = "";
  return { ...trailer, trailerPageUrl: href.href };
};

const TrailerModal = ({
  authRevision = 0,
  offerOriginalPage = true,
  onClose,
  onLoginRequired = noop,
  trailer,
  trailers,
}: TrailerModalProps) => {
  const [selected, setSelected] = useState(() => withoutFragment(trailer));
  const [choices, setChoices] = useState(() =>
    mergeChoices(trailers ?? [], [trailer])
  );
  const [browsePage, setBrowsePage] = useState<number | null>(null);
  const [layout, setLayout] = useState<{
    open: boolean;
    origin: DOMRect | null;
    toolbar: DOMRect | null;
  }>({ open: false, origin: null, toolbar: null });
  const { open } = layout;
  const [responses, setResponses] = useState<Record<string, MediaResponseData>>(
    {}
  );
  const updateResponse = useCallback(
    (
      href: string,
      update: (current: MediaResponseData | null) => MediaResponseData
    ) =>
      setResponses((current) => ({
        ...current,
        [href]: update(current[href] ?? null),
      })),
    []
  );
  const [visited, setVisited] = useState(() => [selected.trailerPageUrl]);
  const stageRef = useRef<HTMLDivElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const acquisition = useTrailerAcquisition(selected, false);
  const selectedId = trailerId(selected.trailerPageUrl);

  useEffect(() => {
    if (acquisition.status === "loaded" && acquisition.choices?.length) {
      setChoices((existing) =>
        mergeChoices(acquisition.choices ?? [], existing)
      );
    }
  }, [acquisition]);

  useEffect(() => {
    if (acquisition.status === "loaded" && acquisition.responses) {
      const { responses: data } = acquisition;
      setResponses((existing) =>
        existing[selected.trailerPageUrl]
          ? existing
          : { ...existing, [selected.trailerPageUrl]: data }
      );
    }
  }, [acquisition, selected.trailerPageUrl]);

  const { trailerPageUrl } = selected;
  const pagination = responses[trailerPageUrl]?.pagination;
  const count = pagination?.totalComments ?? null;
  const countPageHref = count === null ? pagination?.lastPageHref : undefined;

  useEffect(() => {
    if (!countPageHref) {
      return;
    }
    const controller = new AbortController();
    void (async () => {
      try {
        const { pagination: lastPage } = await readTrailerResponses(
          countPageHref,
          controller.signal
        );
        const { totalComments } = lastPage;
        if (controller.signal.aborted || totalComments === null) {
          return;
        }
        setResponses((current) => {
          const detail = current[trailerPageUrl];
          if (
            !detail ||
            detail.pagination.totalComments !== null ||
            detail.pagination.lastPageHref !== countPageHref
          ) {
            return current;
          }
          return {
            ...current,
            [trailerPageUrl]: {
              ...detail,
              pagination: { ...detail.pagination, totalComments },
            },
          };
        });
      } catch {
        // The first page remains usable when the total cannot be loaded.
      }
    })();
    return () => controller.abort();
  }, [authRevision, countPageHref, trailerPageUrl]);

  const selectedIndex = choices.findIndex(
    (entry) => trailerId(entry.trailerPageUrl) === selectedId
  );
  const pages = Math.ceil(choices.length / pageSize);
  const page = Math.min(
    pages - 1,
    browsePage ?? Math.floor(Math.max(0, selectedIndex) / pageSize)
  );
  useLayoutEffect(() => {
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    const animation = animateModalPosition(
      stageRef.current,
      layout.origin,
      modalFrameTransform,
      reducedMotion
    );
    const toolbarAnimation = animateModalPosition(
      toolbarRef.current,
      layout.toolbar,
      modalEndTransform,
      reducedMotion
    );
    return () => {
      if (toolbarAnimation) {
        stopMotionAnimation(toolbarAnimation);
      }
      if (animation) {
        stopMotionAnimation(animation);
      }
    };
  }, [layout]);

  const toggle = (): void => {
    if (open) {
      toggleRef.current?.focus({ preventScroll: true });
    }
    const origin = stageRef.current?.getBoundingClientRect() ?? null;
    const toolbar = toolbarRef.current?.getBoundingClientRect() ?? null;
    setLayout((current) => ({ open: !current.open, origin, toolbar }));
  };

  const choose = (entry: Trailer): void => {
    if (trailerId(entry.trailerPageUrl) === selectedId) {
      return;
    }
    const choice = withoutFragment(entry);
    setSelected(choice);
    setVisited((existing) =>
      existing.includes(choice.trailerPageUrl)
        ? existing
        : [...existing, choice.trailerPageUrl]
    );
  };

  const selectedDetails = choices[selectedIndex] ?? selected;
  return (
    <VideoModal
      acquisition={acquisition}
      commentsOpen={open}
      toolbar={
        <ModalCommentToolbar
          buttonRef={toggleRef}
          className="atv-trailer-tools"
          closeClassName="atv-trailer-tools-close"
          closeLabel="关闭视频"
          toggleClassName="atv-trailer-response-toggle"
          toolbarRef={toolbarRef}
          commentLabel="回应"
          controls="atv-trailer-responses"
          count={count}
          expanded={open}
          onToggle={toggle}
        />
      }
      offerOriginalPage={offerOriginalPage}
      onClose={onClose}
      onCollapseComments={toggle}
      stageRef={stageRef}
      trailer={{ ...selectedDetails, trailerPageUrl: selected.trailerPageUrl }}
      playlist={
        choices.length > 1 ? (
          <nav aria-label="同片预告片" class="atv-trailer-playlist">
            <button
              aria-label="上一页预告片"
              class="atv-modal-icon-button atv-trailer-prev"
              disabled={page <= 0}
              onClick={() => setBrowsePage(page - 1)}
              type="button"
            >
              <IconChevron />
            </button>
            <div class="atv-trailer-choices">
              {choices
                .slice(page * pageSize, (page + 1) * pageSize)
                .map((entry) => (
                  <button
                    aria-current={
                      trailerId(entry.trailerPageUrl) === selectedId
                        ? "true"
                        : undefined
                    }
                    aria-label={
                      entry.duration
                        ? `${entry.title}，${entry.duration}`
                        : entry.title
                    }
                    class="atv-trailer-choice"
                    key={entry.trailerPageUrl}
                    onClick={() => choose(entry)}
                    title={entry.title}
                    type="button"
                  >
                    <SafeImage alt="" src={entry.thumbUrl} />
                    {entry.duration ? <span>{entry.duration}</span> : null}
                  </button>
                ))}
            </div>
            <button
              aria-label="下一页预告片"
              class="atv-modal-icon-button atv-trailer-next"
              disabled={page + 1 >= pages}
              onClick={() => setBrowsePage(page + 1)}
              type="button"
            >
              <IconChevron />
            </button>
          </nav>
        ) : null
      }
      responses={
        <>
          <CommentPanelHeading title={selectedDetails.title || "预告片"} />
          {visited.map((href) => {
            const active = href === selected.trailerPageUrl;
            return (
              <div
                class="atv-trailer-response-page"
                hidden={!active}
                key={href}
              >
                <TrailerResponses
                  active={active && open}
                  authRevision={authRevision}
                  offerOriginalPage={offerOriginalPage}
                  data={responses[href] ?? null}
                  error={
                    active &&
                    (acquisition.status === "failed" ||
                      (acquisition.status === "loaded" &&
                        !acquisition.responses))
                      ? "暂时无法读取预告片回应"
                      : ""
                  }
                  href={href}
                  onLoginRequired={onLoginRequired}
                  selected={active}
                  updateData={updateResponse}
                />
              </div>
            );
          })}
        </>
      }
    />
  );
};

export { TrailerModal };
