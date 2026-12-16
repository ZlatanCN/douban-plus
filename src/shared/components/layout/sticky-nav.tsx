import { useLayoutEffect, useRef, useState } from "preact/hooks";

import { LoginModal } from "@/shared/components/login-modal";
import { ModalSession } from "@/shared/components/modal";
import { useAccount } from "@/shared/hooks/use-account";
import type { AccountState } from "@/shared/hooks/use-account";
import { useModalRequest } from "@/shared/hooks/use-modal-request";
import { useStickyNavigation } from "@/shared/hooks/use-sticky-navigation";
import type { StickyNavigationSection } from "@/shared/hooks/use-sticky-navigation";

import { AccountTrigger } from "./account-trigger";
import { handleLayoutNavigationClick } from "./navigation-click";
import { GlobalSearch } from "./search/global-search";

type IndicatorMetrics = {
  left: number;
  width: number;
};

/**
 * Computes the offset (from the container's scroll origin) and width of the
 * currently-active jump link so a single sliding marker can be positioned
 * over it. Pure and layout-only — easy to unit test without a real browser.
 */
const computeIndicatorMetrics = (
  activeEl: HTMLElement,
  containerEl: HTMLElement
): IndicatorMetrics => {
  const containerRect = containerEl.getBoundingClientRect();
  const activeRect = activeEl.getBoundingClientRect();
  return {
    left: activeRect.left - containerRect.left + containerEl.scrollLeft,
    width: activeRect.width,
  };
};

type AccountControls = {
  account: AccountState;
  onLogin: () => void;
  loginOpen: boolean;
  self?: boolean;
};
type StickyNavProps = {
  controls?: AccountControls;
  className?: string;
  doc: Document;
  sections: readonly StickyNavigationSection[];
  title: string;
};

const Navigation = ({
  controls,
  className = "",
  doc,
  sections,
  title,
}: StickyNavProps & { controls: AccountControls }) => {
  const [fromNav, setFromNav] = useState(false);
  useLayoutEffect(() => {
    if (!controls.loginOpen) {
      setFromNav(false);
    }
  }, [controls.loginOpen]);
  const {
    activeSectionId,
    changeSearchOpen,
    navRef,
    scrolling,
    searchOpen,
    visible,
  } = useStickyNavigation(doc, sections, fromNav && controls.loginOpen);
  const markerRef = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    if (!activeSectionId) {
      return;
    }
    const nav = navRef.current;
    const marker = markerRef.current;
    if (!nav || !marker) {
      return;
    }
    const container = nav.querySelector<HTMLElement>(".atv-stickynav-jumps");
    const activeLink = nav.querySelector<HTMLElement>(
      `[data-section-id="${activeSectionId}"]`
    );
    if (!container || !activeLink) {
      return;
    }

    // Measure on the next frame so layout (fonts, widths) has settled and we
    // avoid reading layout inside the layout-effect pass (layout thrash).
    const frame = requestAnimationFrame(() => {
      const { left, width } = computeIndicatorMetrics(activeLink, container);
      marker.style.transform = `translateX(${left}px)`;
      marker.style.width = `${width}px`;
    });

    return () => {
      cancelAnimationFrame(frame);
    };
  }, [activeSectionId, navRef, sections]);

  return (
    <nav
      class={`atv-stickynav${visible ? " is-visible" : ""}${scrolling ? " is-scrolling" : ""}${className ? ` ${className}` : ""}`}
      inert={!visible}
      ref={navRef}
    >
      <div class="atv-stickynav-title">{title}</div>
      <div class="atv-stickynav-jumps">
        {sections.map((section) => (
          <a
            class={activeSectionId === section.id ? "is-active" : undefined}
            data-section-id={section.id}
            href={`#${section.id}`}
            key={section.id}
            onClick={(event) =>
              handleLayoutNavigationClick(event, doc, section.id)
            }
          >
            {section.label}
          </a>
        ))}
        <div aria-hidden="true" class="atv-stickynav-marker" ref={markerRef} />
      </div>
      <div class="atv-stickynav-tools">
        <GlobalSearch
          isOpen={searchOpen}
          onOpenChange={changeSearchOpen}
          visible={visible}
        />
        <AccountTrigger
          account={controls.account}
          self={Boolean(controls.self)}
          onLogin={() => {
            setFromNav(true);
            controls.onLogin();
          }}
        />
      </div>
    </nav>
  );
};

const StandaloneNavigation = (props: StickyNavProps) => {
  const login = useModalRequest<null>();
  const [authenticated, setAuthenticated] = useState(false);
  const account = useAccount(props.doc, authenticated);
  return (
    <>
      <Navigation
        {...props}
        controls={{
          account,
          loginOpen: Boolean(login.active),
          onLogin: () => login.handleOpen(null),
        }}
      />
      {login.active && (
        <ModalSession request={login.active}>
          <LoginModal
            onAuthenticated={() => {
              setAuthenticated(true);
              login.handleClose();
            }}
            onClose={login.handleClose}
          />
        </ModalSession>
      )}
    </>
  );
};
const StickyNav = (props: StickyNavProps) =>
  props.controls ? (
    <Navigation {...props} controls={props.controls} />
  ) : (
    <StandaloneNavigation {...props} />
  );

export { StickyNav, computeIndicatorMetrics };
export type { StickyNavProps };
