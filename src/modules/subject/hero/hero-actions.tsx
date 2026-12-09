import { useEffect, useRef } from "preact/hooks";

import type {
  HeroCallbacks,
  HeroSocialProps,
  InterestState,
} from "@/modules/subject/domain";
import { INTEREST_LABELS } from "@/modules/subject/domain";
import {
  IconCheck,
  IconPlay,
  IconStarEmpty,
  IconStarFull,
  IconThumb,
} from "@/shared/components/common/icons";
import {
  IconDoulistAction,
  IconRecommendHorn,
  IconShareArrow,
} from "@/shared/components/common/social-icons";
import {
  playEntrance,
  springConfigs,
  stopMotionAnimation,
} from "@/shared/utils/springs";

type HeroActionsProps = {
  callbacks: HeroCallbacks;
  social?: HeroSocialProps | undefined;
  state: InterestState;
};

const InterestButton = ({
  className,
  label,
  onClick,
}: {
  className: string;
  label: string;
  onClick: () => void;
}) => (
  <button class={className} onClick={onClick} type="button">
    <span>{label === "想看" ? <IconPlay /> : <IconCheck />}</span>
    <span>{label}</span>
  </button>
);

const doulistLabels = (collected: boolean, count: number) => {
  if (!collected) {
    return { aria: "添加到片单", tip: "添加到片单" };
  }
  if (count > 0) {
    return {
      aria: `已加入 ${count} 个片单，管理片单`,
      tip: `已加入 ${count} 个片单`,
    };
  }
  return { aria: "管理片单", tip: "管理片单" };
};

const HeroSocialCluster = ({ social }: { social: HeroSocialProps }) => {
  const { aria: doulistLabel, tip: doulistTip } = doulistLabels(
    social.doulistCollected,
    social.doulistCount
  );
  const attachShareTrigger = (node: HTMLButtonElement | null) => {
    social.setShareTrigger?.(node);
  };

  return (
    <div class="atv-hero-social-cluster">
      <div class="atv-icon-action-wrap">
        <button
          aria-label={doulistLabel}
          class={`atv-hero-icon-btn${social.doulistCollected ? " is-active" : ""}`}
          onClick={() => social.onOpenDoulist()}
          type="button"
        >
          <IconDoulistAction active={social.doulistCollected} />
          {social.doulistCount > 0 ? (
            <span class="atv-hero-icon-count">{social.doulistCount}</span>
          ) : null}
        </button>
        <span class="atv-tooltip" role="tooltip">
          {doulistTip}
        </span>
      </div>

      <div class="atv-icon-action-wrap">
        <button
          aria-label={
            social.recommended ? "已推荐到豆瓣广播" : "推荐到豆瓣广播"
          }
          class={`atv-hero-icon-btn${social.recommended ? " is-active" : ""}`}
          onClick={() => social.onOpenRecommend()}
          type="button"
        >
          <IconRecommendHorn active={social.recommended} />
        </button>
        <span class="atv-tooltip" role="tooltip">
          {social.recommended ? "已推荐" : "推荐到豆瓣广播"}
        </span>
      </div>

      <div class="atv-icon-action-wrap">
        <button
          aria-expanded={social.shareOpen}
          aria-label="分享"
          class="atv-hero-icon-btn"
          onClick={() => social.onToggleShare()}
          ref={attachShareTrigger}
          type="button"
        >
          <IconShareArrow />
        </button>
        <span class="atv-tooltip" role="tooltip">
          分享
        </span>
        {social.sharePopover}
      </div>
    </div>
  );
};

const HeroActions = ({ callbacks, social, state }: HeroActionsProps) => {
  const interestPanelRef = useRef<HTMLDivElement>(null);
  const previousMarkedRef = useRef(state.marked);

  useEffect(() => {
    const wasMarked = previousMarkedRef.current;
    previousMarkedRef.current = state.marked;

    if (!wasMarked && state.marked && interestPanelRef.current) {
      const animation = playEntrance(
        interestPanelRef.current,
        springConfigs.contentEntrance
      );
      return () => stopMotionAnimation(animation);
    }
  }, [state.marked]);

  if (!state.loggedIn || !state.marked) {
    const loggedOut = !state.loggedIn;
    return (
      <div class="atv-actions">
        <div class="atv-actions-primary">
          <InterestButton
            className="atv-btn atv-btn-primary"
            label="想看"
            onClick={() =>
              callbacks.handleOpenInterest(state, {
                ...(loggedOut ? { action: "标记想看" } : {}),
                status: "wish",
              })
            }
          />
          {state.hasWatching ? (
            <InterestButton
              className="atv-btn atv-btn-secondary"
              label="在看"
              onClick={() =>
                callbacks.handleOpenInterest(state, {
                  ...(loggedOut ? { action: "标记在看" } : {}),
                  status: "do",
                })
              }
            />
          ) : null}
          <InterestButton
            className="atv-btn atv-btn-secondary"
            label="看过"
            onClick={() =>
              callbacks.handleOpenInterest(state, {
                ...(loggedOut ? { action: "标记看过" } : {}),
                status: "collect",
              })
            }
          />
        </div>
        {social ? <HeroSocialCluster social={social} /> : null}
      </div>
    );
  }

  const label = INTEREST_LABELS[state.status];

  return (
    <div class="atv-actions">
      <div class="atv-interest-panel" ref={interestPanelRef}>
        <div class="atv-interest-panel-header">
          <button
            class="atv-btn is-active atv-interest-badge"
            onClick={() => callbacks.handleOpenInterest(state)}
            type="button"
          >
            <span>
              <IconCheck />
            </span>
            <span>{label}</span>
          </button>
          {state.rating > 0 ? (
            <span class="atv-interest-panel-stars">
              {Array.from({ length: 5 }, (_, index) =>
                index < state.rating ? (
                  <IconStarFull key={index} />
                ) : (
                  <IconStarEmpty key={index} />
                )
              )}
            </span>
          ) : null}
          {state.date ? (
            <span class="atv-interest-panel-date">{state.date}</span>
          ) : null}
          {state.tags.length ? (
            <span class="atv-interest-panel-tags">
              {state.tags.join(" · ")}
            </span>
          ) : null}
          {social ? <HeroSocialCluster social={social} /> : null}
        </div>
        {state.comment ? (
          <div class="atv-interest-panel-comment">
            <span>{`"${state.comment}"`}</span>
            {state.usefulCount ? (
              <span class="atv-useful-badge">
                <IconThumb />
                <span>{state.usefulCount.replaceAll(/\D/gu, "")}</span>
              </span>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
};

export { HeroActions };
