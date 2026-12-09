import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "preact/hooks";

import { displayTitle } from "@/modules/subject/display-title";
import type { DoubanData, HeroSocialProps } from "@/modules/subject/domain";
import { extractSubjectShareForData } from "@/modules/subject/extract/share";
import { formatHeroRuntime } from "@/modules/subject/hero";
import type { RatingResultMap } from "@/modules/subject/resolve/types";
import { IconAlertCircle, IconCheck } from "@/shared/components/common/icons";
import { ModalSession } from "@/shared/components/modal";
import { useModalRequest } from "@/shared/hooks/use-modal-request";

import { buildShareCardWork } from "./share-card-data";
import { SubjectDoulistModal } from "./subject-doulist-modal";
import type { DoulistSavedSummary } from "./subject-doulist-modal";
import { SubjectRecommendModal } from "./subject-recommend-modal";
import { SubjectShareCardModal } from "./subject-share-card-modal";
import { SubjectSharePopover } from "./subject-share-popover";

type ToastState = {
  id: number;
  isError: boolean;
  message: string;
};

type UseSubjectSocialOptions = {
  data: DoubanData;
  doc: Document;
  externalRatings?: RatingResultMap | null;
  interest?: DoubanData["interest"];
  loggedIn: boolean;
  requestLogin: (
    action: string,
    resumeAfterAuthentication?: (interest: DoubanData["interest"]) => void
  ) => void;
  summaryOverride?: string | null;
};

const TOAST_DURATION_MS = 2600;

const useSubjectSocial = ({
  data,
  doc,
  externalRatings = null,
  interest,
  loggedIn,
  requestLogin,
  summaryOverride,
}: UseSubjectSocialOptions) => {
  const doulistModalRequest = useModalRequest<true>();
  const recommendModalRequest = useModalRequest<true>();
  const shareCardModalRequest = useModalRequest<true>();
  const resolvedInterest = interest ?? data.interest;
  const [shareOpen, setShareOpen] = useState(false);
  const [doulistSummary, setDoulistSummary] = useState<DoulistSavedSummary>({
    collected: false,
    count: 0,
  });
  const [recommended, setRecommended] = useState(false);
  const [recommendDraft, setRecommendDraft] = useState("");
  const [toast, setToast] = useState<ToastState | null>(null);
  const [shareTriggerElement, setShareTriggerElement] =
    useState<HTMLButtonElement | null>(null);
  const toastIdRef = useRef(0);

  useEffect(() => {
    if (!toast) {
      return;
    }
    const timer = window.setTimeout(() => {
      setToast((current) => (current?.id === toast.id ? null : current));
    }, TOAST_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const notify = useCallback((message: string, isError = false): void => {
    toastIdRef.current += 1;
    setToast({ id: toastIdRef.current, isError, message });
  }, []);

  const title = displayTitle(data.title);
  const meta = [
    data.year,
    formatHeroRuntime(data.info, data.isTV).label,
    data.info.country,
  ]
    .filter(Boolean)
    .join(" · ");

  const shareData = data.share ?? extractSubjectShareForData(doc, data);

  const handleOpenDoulist = useCallback((): void => {
    setShareOpen(false);
    if (!loggedIn) {
      requestLogin("添加到片单", () => doulistModalRequest.handleOpen(true));
      return;
    }
    doulistModalRequest.handleOpen(true);
  }, [doulistModalRequest, loggedIn, requestLogin]);

  const handleOpenRecommend = useCallback((): void => {
    setShareOpen(false);
    const label = `推荐这部${data.isTV ? "剧集" : "电影"}`;
    if (!loggedIn) {
      requestLogin(label, () => recommendModalRequest.handleOpen(true));
      return;
    }
    recommendModalRequest.handleOpen(true);
  }, [data.isTV, loggedIn, recommendModalRequest, requestLogin]);

  const handleToggleShare = useCallback((): void => {
    setShareOpen((open) => !open);
  }, []);

  const handleCloseShare = useCallback((): void => {
    setShareOpen(false);
  }, []);

  const handleOpenShareCard = useCallback((): void => {
    setShareOpen(false);
    shareCardModalRequest.handleOpen(true);
  }, [shareCardModalRequest]);

  const shareCardWork = useMemo(
    () =>
      buildShareCardWork({
        data,
        externalRatings,
        interest: resolvedInterest,
        shareUrl: shareData.target.url,
        ...(summaryOverride === undefined ? {} : { summaryOverride }),
      }),
    [
      data,
      externalRatings,
      resolvedInterest,
      shareData.target.url,
      summaryOverride,
    ]
  );

  const heroSocial: HeroSocialProps = {
    doulistCollected: doulistSummary.collected,
    doulistCount: doulistSummary.count,
    onOpenDoulist: handleOpenDoulist,
    onOpenRecommend: handleOpenRecommend,
    onToggleShare: handleToggleShare,
    recommended,
    shareOpen,
    sharePopover: shareOpen ? (
      <SubjectSharePopover
        kindLabel={data.isTV ? "剧集" : "电影"}
        onClose={handleCloseShare}
        onNotify={notify}
        onOpenShareCard={handleOpenShareCard}
        target={shareData.target}
        triggerElement={shareTriggerElement}
      />
    ) : null,
    setShareTrigger: setShareTriggerElement,
  };

  const doulistModal = doulistModalRequest.active ? (
    <ModalSession request={doulistModalRequest.active}>
      <SubjectDoulistModal
        meta={meta}
        onClose={doulistModalRequest.handleClose}
        onLoadedSummary={setDoulistSummary}
        onLoginRequired={(action) => {
          doulistModalRequest.handleClose();
          requestLogin(action, () => doulistModalRequest.handleOpen(true));
        }}
        onNotify={notify}
        onSaved={setDoulistSummary}
        poster={data.poster}
        subjectId={data.subjectId}
        title={title}
      />
    </ModalSession>
  ) : null;

  const recommendModal = recommendModalRequest.active ? (
    <ModalSession request={recommendModalRequest.active}>
      <SubjectRecommendModal
        doc={doc}
        form={shareData.form}
        initialDraft={recommendDraft}
        isTV={data.isTV}
        meta={meta}
        onClose={() => {
          setRecommendDraft("");
          recommendModalRequest.handleClose();
        }}
        onDraftChange={setRecommendDraft}
        onLoginRequired={(action) => {
          recommendModalRequest.handleClose();
          requestLogin(action, () => recommendModalRequest.handleOpen(true));
        }}
        onRecommended={(broadcast) => {
          setRecommended(true);
          setRecommendDraft("");
          notify(broadcast ? "已推荐并同步到豆瓣广播" : "已推荐这部作品");
        }}
        poster={data.poster}
        title={title}
      />
    </ModalSession>
  ) : null;

  const shareCardModal = shareCardModalRequest.active ? (
    <ModalSession request={shareCardModalRequest.active}>
      <SubjectShareCardModal
        doc={doc}
        loggedIn={loggedIn}
        meta={meta}
        onClose={shareCardModalRequest.handleClose}
        onNotify={notify}
        posterUrl={data.poster}
        work={shareCardWork}
      />
    </ModalSession>
  ) : null;

  const toastBanner = toast ? (
    <output
      aria-atomic="true"
      class={`atv-subject-toast${toast.isError ? " is-error" : ""}`}
      role={toast.isError ? "alert" : "status"}
    >
      {toast.isError ? (
        <IconAlertCircle width={16} height={16} />
      ) : (
        <IconCheck width={14} height={14} />
      )}
      <span>{toast.message}</span>
    </output>
  ) : null;

  return {
    heroSocial,
    modals: (
      <>
        {doulistModal}
        {recommendModal}
        {shareCardModal}
        {toastBanner}
      </>
    ),
  };
};

export { useSubjectSocial };
