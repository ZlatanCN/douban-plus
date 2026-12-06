import { useEffect, useId, useRef, useState } from "preact/hooks";

import { IconClose, IconSend } from "@/shared/components/common/icons";
import { LoadingSpinner } from "@/shared/components/common/loading-spinner";
import {
  MAX_SHARE_LENGTH,
  ShareComposer,
  useShareComposer,
} from "@/shared/components/common/share-composer";
import { gmGetResponse, gmPostResponse } from "@/shared/utils/request";

const recommendUrl = "https://www.douban.com/share/recommend";
const parseHtml = (html: string) =>
  new DOMParser().parseFromString(html, "text/html");

const readRecommendationHref = async (
  groupHref: string,
  signal: AbortSignal
) => {
  const response = await gmGetResponse(groupHref, groupHref, { signal });
  const doc = parseHtml(response.responseText);
  for (const link of doc.querySelectorAll("a.lnk-douban-sharing[href]")) {
    const url = URL.parse(link.getAttribute("href") ?? "", groupHref);
    if (
      url &&
      `${url.origin}${url.pathname}` === recommendUrl &&
      url.searchParams.get("href") === groupHref
    ) {
      return url.href;
    }
  }
  throw new Error("无法获取推荐表单");
};

const readRecommendation = async (groupHref: string, signal: AbortSignal) => {
  const href = await readRecommendationHref(groupHref, signal);
  const response = await gmGetResponse(href, groupHref, { signal });
  const form = parseHtml(response.responseText).querySelector<HTMLFormElement>(
    "form:has(textarea[name='text'])"
  );
  if (form?.getAttribute("action") !== recommendUrl || form.method !== "post") {
    throw new Error("无法获取推荐表单");
  }
  const params = new URLSearchParams();
  for (const input of form.querySelectorAll<HTMLInputElement>(
    "input[type='hidden'][name]"
  )) {
    params.set(input.name, input.value);
  }
  if (
    params.get("href") !== groupHref ||
    params.get("redir") !== groupHref ||
    !params.get("ck")
  ) {
    throw new Error("无法确认推荐表单");
  }
  return { href, params };
};

type Recommendation = Awaited<ReturnType<typeof readRecommendation>>;

const submitRecommendation = async (
  groupHref: string,
  form: Recommendation,
  text: string
) => {
  const params = new URLSearchParams(form.params);
  params.set("text", text.trim().slice(0, MAX_SHARE_LENGTH));
  const result = await gmPostResponse(
    recommendUrl,
    params.toString(),
    form.href
  );
  const final = URL.parse(result.finalUrl);
  const group = new URL(groupHref);
  if (final?.origin !== group.origin || final.pathname !== group.pathname) {
    throw new Error("豆瓣尚未确认推荐结果");
  }
};

const RecommendationContent = ({
  composer,
  form,
  groupHref,
  onClose,
  onRecommended,
  onRetry,
  titleId,
}: {
  composer: ReturnType<typeof useShareComposer>;
  form: Recommendation | null | undefined;
  groupHref: string;
  onClose: () => void;
  onRecommended: () => void;
  onRetry: () => void;
  titleId: string;
}) => (
  <>
    <header class="atv-group-recommendation-header">
      <h2 id={titleId}>推荐小组</h2>
      <button
        aria-label="关闭推荐"
        class="atv-discussion-collection-close"
        disabled={composer.saving}
        onClick={onClose}
        type="button"
      >
        <IconClose size={15} />
      </button>
    </header>
    {form ? (
      <ShareComposer
        action="推荐"
        composer={composer}
        objectLabel="小组"
        onCancel={onClose}
        onShare={(text) => submitRecommendation(groupHref, form, text)}
        onSuccess={onRecommended}
      />
    ) : (
      <div class="atv-group-recommendation-status">
        {form === null ? (
          <>
            <span role="alert">无法获取推荐表单</span>
            <button
              class="atv-comments-drawer-retry"
              onClick={onRetry}
              type="button"
            >
              重试
            </button>
          </>
        ) : (
          <output>
            <LoadingSpinner />
            <span class="atv-sr-only">正在获取推荐表单</span>
          </output>
        )}
      </div>
    )}
  </>
);

const GroupRecommendation = ({
  groupHref,
  loggedIn,
  onLoginRequired,
  onRecommended,
}: {
  groupHref: string;
  loggedIn: boolean;
  onLoginRequired: (action: string) => void;
  onRecommended: () => void;
}) => {
  const panelId = useId();
  const titleId = useId();
  const disclosure = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<Recommendation | null>();
  const [attempt, setAttempt] = useState(0);
  const composer = useShareComposer();
  const { reset, saving } = composer;
  const close = (restoreFocus: boolean) => {
    setOpen(false);
    reset();
    if (restoreFocus) {
      trigger.current?.focus({ preventScroll: true });
    }
  };
  useEffect(() => {
    if (!open) {
      return;
    }
    panel.current?.focus({ preventScroll: true });
  }, [open]);
  useEffect(() => {
    if (!open) {
      return;
    }
    const anchor = disclosure.current;
    const doc = anchor?.ownerDocument;
    const dismissOutside = (event: Event) => {
      if (!saving && anchor && !event.composedPath().includes(anchor)) {
        setOpen(false);
      }
    };
    const dismissOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        if (!saving) {
          setOpen(false);
          trigger.current?.focus({ preventScroll: true });
        }
      }
    };
    doc?.addEventListener("pointerdown", dismissOutside);
    anchor?.addEventListener("keydown", dismissOnEscape);
    return () => {
      doc?.removeEventListener("pointerdown", dismissOutside);
      anchor?.removeEventListener("keydown", dismissOnEscape);
    };
  }, [open, saving]);
  useEffect(() => {
    if (!open) {
      return;
    }
    const controller = new AbortController();
    setForm(undefined);
    const load = async () => {
      const next = await readRecommendation(groupHref, controller.signal).catch(
        () => null
      );
      if (!controller.signal.aborted) {
        setForm(next);
      }
    };
    void load();
    return () => controller.abort();
  }, [attempt, groupHref, open]);
  return (
    <div ref={disclosure}>
      <button
        aria-controls={open ? panelId : undefined}
        aria-expanded={open}
        aria-label="推荐小组"
        class="atv-modal-icon-button atv-discussions-group-icon-action"
        onClick={() => {
          if (!loggedIn) {
            onLoginRequired("推荐小组");
          } else if (open) {
            if (!saving) {
              close(true);
            }
          } else {
            reset();
            setForm(undefined);
            setOpen(true);
          }
        }}
        ref={trigger}
        title="推荐小组"
        type="button"
      >
        <IconSend aria-hidden="true" height="15" width="15" />
      </button>
      {open ? (
        <section
          aria-labelledby={titleId}
          class="atv-group-recommendation"
          id={panelId}
          ref={panel}
          tabIndex={-1}
        >
          <RecommendationContent
            composer={composer}
            form={form}
            groupHref={groupHref}
            onClose={() => close(true)}
            onRecommended={() => {
              onRecommended();
              close(true);
            }}
            onRetry={() => setAttempt((current) => current + 1)}
            titleId={titleId}
          />
        </section>
      ) : null}
    </div>
  );
};

export { GroupRecommendation };
