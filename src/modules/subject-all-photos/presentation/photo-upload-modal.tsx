import { useEffect, useRef, useState } from "preact/hooks";

import { ModalCloseButton, ModalShell } from "@/shared/components/modal";
import { useModalClose } from "@/shared/components/modal/modal-close-context";

import { createPhotoUploadFrame } from "./photo-upload-frame";

type PhotoUploadModalProps = {
  doc: Document;
  href: string;
  onClose: (metadataSubmitted: boolean) => void;
  title: string;
};

const PHOTO_UPLOAD_FRAME_STYLE_ID = "atv-photo-upload-frame-theme";
const MIN_UPLOAD_FRAME_LOADING_MS = 320;
const PHOTO_UPLOAD_FRAME_DOM_EVIDENCE =
  "body, #db-global-nav, #db-nav-movie, #db-nav-sns, #footer, #wrapper, #content, #content > h1, #content .grid-16-8, #content .article, #content .aside, #content h2, #content a, #content .pl, #content .bold, #content .mod, #content .upload-step, #content .step1-current, #content .step2, #content .step2-current, #content #upload, #content #upload-root, #content #complete, #content #opt-bar, #content .info, #content #info-setting, #content .upload-info, #content .item, #content .info-pic, #content .info-desc, #content .type, #content .country, #content .textarea-mirror, #content .textarea-error-highlight, #content .submit, #content .filepond--root, #content .filepond--panel-root, #content .filepond--drop-label, #content .filepond--label-action, #content .filepond--drip, #content input, #content select, #content textarea, #content button, #content ol, #content li";

const PHOTO_UPLOAD_FRAME_CSS = `
html.atv-photo-upload-frame-root {
  width: 100% !important;
  max-width: 100% !important;
  min-height: 100%;
  min-width: 0 !important;
  overflow-x: hidden !important;
  background: var(--atv-bg-primary) !important;
}

body.atv-photo-upload-frame-theme {
  width: 100% !important;
  max-width: 100% !important;
  min-height: 100vh !important;
  min-width: 0 !important;
  margin: 0 !important;
  overflow-x: hidden !important;
  color: var(--atv-text-primary) !important;
  background: var(--atv-bg-primary) !important;
  font-family: var(--atv-font-sans) !important;
}

body.atv-photo-upload-frame-theme #db-global-nav,
body.atv-photo-upload-frame-theme #db-nav-movie,
body.atv-photo-upload-frame-theme #db-nav-sns,
body.atv-photo-upload-frame-theme #footer {
  display: none !important;
}

body.atv-photo-upload-frame-theme #wrapper {
  width: 100% !important;
  max-width: 100% !important;
  min-width: 0 !important;
  min-height: 100% !important;
  margin: 0 !important;
  background: transparent !important;
}

body.atv-photo-upload-frame-theme #content {
  box-sizing: border-box !important;
  width: 100% !important;
  max-width: 100% !important;
  min-width: 0 !important;
  margin: 0 !important;
  padding: 22px clamp(16px, 3vw, 36px) 36px !important;
  background: transparent !important;
}

body.atv-photo-upload-frame-theme #content > h1 {
  display: none !important;
}

body.atv-photo-upload-frame-theme #content .grid-16-8 {
  display: block !important;
  width: 100% !important;
  max-width: 100% !important;
  min-width: 0 !important;
  margin: 0 !important;
}

body.atv-photo-upload-frame-theme #content .aside {
  display: none !important;
}

body.atv-photo-upload-frame-theme #content .article {
  box-sizing: border-box !important;
  float: none !important;
  width: 100% !important;
  max-width: 840px !important;
  min-width: 0 !important;
  margin: 0 auto !important;
  color: var(--atv-text-secondary) !important;
  background: transparent !important;
}

body.atv-photo-upload-frame-theme #content h2 {
  color: var(--atv-text-primary) !important;
}

body.atv-photo-upload-frame-theme #content .pl,
body.atv-photo-upload-frame-theme #content .bold,
body.atv-photo-upload-frame-theme #content .upload-step li {
  color: var(--atv-text-secondary) !important;
}

body.atv-photo-upload-frame-theme #content .upload-step {
  display: flex !important;
  flex-wrap: wrap;
  padding: 0 !important;
  border-bottom: 1px solid var(--atv-border-subtle);
  margin: 0 0 18px !important;
  gap: 20px;
  list-style: none !important;
  background: transparent !important;
  background-image: none !important;
}

body.atv-photo-upload-frame-theme #content .upload-step li {
  display: flex !important;
  align-items: center;
  padding: 0 0 10px !important;
  border-bottom: 2px solid transparent;
  background: transparent !important;
  background-image: none !important;
  font-weight: var(--atv-font-weight-semibold);
  gap: 8px;
}

body.atv-photo-upload-frame-theme #content .upload-step li::before {
  display: grid;
  width: 24px;
  height: 24px;
  flex: 0 0 24px;
  border: 1px solid var(--atv-border-medium);
  border-radius: 50%;
  background: var(--atv-bg-card);
  color: var(--atv-text-tertiary);
  content: "";
  font-size: var(--atv-type-caption-sm);
  place-items: center;
}

body.atv-photo-upload-frame-theme #content .upload-step li:first-child::before {
  content: "1";
}

body.atv-photo-upload-frame-theme #content .upload-step li:last-child::before {
  content: "2";
}

body.atv-photo-upload-frame-theme #content .upload-step .step1-current,
body.atv-photo-upload-frame-theme #content .upload-step .step2-current {
  border-bottom-color: var(--atv-accent-bright);
  color: var(--atv-accent-bright) !important;
}

body.atv-photo-upload-frame-theme #content .upload-step .step1-current::before,
body.atv-photo-upload-frame-theme #content .upload-step .step2-current::before {
  border-color: var(--atv-accent-bright);
  background: var(--atv-accent-bright);
  color: var(--atv-bg-primary);
}

body.atv-photo-upload-frame-theme #content #complete:not(.hidden) {
  display: block !important;
  width: max-content;
  min-width: 136px;
  min-height: 44px;
  padding: 0 18px !important;
  border: 1px solid var(--atv-accent-border-strong) !important;
  border-radius: 999px !important;
  margin: 18px max(0px, calc((100% - 720px) / 2)) 0 auto !important;
  background: var(--atv-accent-hover) !important;
  color: var(--atv-accent-bright) !important;
  cursor: pointer;
  font: inherit;
  font-weight: var(--atv-font-weight-semibold);
  text-align: center;
  transition:
    background var(--atv-duration-feedback) ease,
    border-color var(--atv-duration-feedback) ease,
    color var(--atv-duration-feedback) ease,
    transform var(--atv-duration-press) var(--atv-ease-out);
  white-space: nowrap;
}

body.atv-photo-upload-frame-theme #content #complete:not(.hidden):focus-visible {
  outline: 2px solid var(--atv-accent-bright);
  outline-offset: 3px;
}

body.atv-photo-upload-frame-theme #content #complete:not(.hidden):active {
  transform: scale(0.98);
}

body.atv-photo-upload-frame-theme #content #upload {
  box-sizing: border-box !important;
  width: 100% !important;
  max-width: 720px !important;
  min-width: 0 !important;
  margin: 0 auto !important;
}

body.atv-photo-upload-frame-theme #content #opt-bar {
  display: grid;
  padding: 14px 16px;
  border: 1px solid var(--atv-border-subtle);
  border-radius: var(--atv-radius-md);
  margin-bottom: 16px;
  background: var(--atv-bg-card);
  gap: 12px;
}

body.atv-photo-upload-frame-theme #content #opt-bar .info {
  color: var(--atv-text-secondary);
  font-size: var(--atv-type-body-sm);
  font-weight: var(--atv-font-weight-semibold);
}

body.atv-photo-upload-frame-theme #content #opt-bar ul {
  display: grid;
  padding: 0;
  margin: 0;
  gap: 12px;
  list-style: none;
}

body.atv-photo-upload-frame-theme #content #opt-bar li {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

body.atv-photo-upload-frame-theme #content #opt-bar li > span {
  min-width: 64px;
  flex: 0 0 64px;
  color: var(--atv-text-tertiary);
  font-size: var(--atv-type-caption-sm);
  font-weight: var(--atv-font-weight-semibold);
}

body.atv-photo-upload-frame-theme #content #opt-bar label {
  display: inline-flex;
  align-items: center;
  justify-content: flex-start !important;
  flex: 0 0 auto;
  max-width: 100%;
  min-height: 34px;
  padding: 5px 12px;
  position: relative;
  border: 1px solid var(--atv-border-subtle);
  border-radius: 999px;
  background: var(--atv-bg-elevated);
  color: var(--atv-text-secondary);
  cursor: pointer;
  font-size: var(--atv-type-caption-sm);
  gap: 6px;
  transition:
    background var(--atv-duration-feedback) ease,
    border-color var(--atv-duration-feedback) ease,
    color var(--atv-duration-feedback) ease;
}

body.atv-photo-upload-frame-theme #content #opt-bar input[type="radio"] {
  position: absolute !important;
  width: 1px !important;
  height: 1px !important;
  padding: 0 !important;
  border: 0 !important;
  margin: -1px !important;
  clip: rect(0, 0, 0, 0) !important;
  clip-path: inset(50%) !important;
  overflow: hidden !important;
  white-space: nowrap !important;
  outline: none !important;
}

body.atv-photo-upload-frame-theme #content #opt-bar label:focus-within {
  outline: 2px solid var(--atv-accent-bright);
  outline-offset: 2px;
}

body.atv-photo-upload-frame-theme #content #opt-bar label:has(input:checked) {
  border-color: var(--atv-accent-border-strong);
  background: var(--atv-accent-hover);
  color: var(--atv-text-primary);
}

body.atv-photo-upload-frame-theme #content .upload-info {
  display: grid;
  min-width: 0;
  gap: 14px;
}

body.atv-photo-upload-frame-theme #content .upload-info .item {
  display: grid;
  min-width: 0;
  grid-template-columns: minmax(0, 160px) minmax(0, 1fr);
  align-items: start;
  padding: 16px;
  border: 1px solid var(--atv-border-subtle);
  border-radius: var(--atv-radius-md);
  background: var(--atv-bg-card);
  gap: 16px;
}

body.atv-photo-upload-frame-theme #content .info-pic {
  box-sizing: border-box !important;
  float: none !important;
  width: auto !important;
  max-width: 100% !important;
  min-width: 0;
  margin: 0 !important;
}

body.atv-photo-upload-frame-theme #content .info-pic img {
  display: block;
  width: 100% !important;
  max-width: 100% !important;
  height: auto !important;
  max-height: 220px;
  border-radius: var(--atv-radius-sm);
  background: #060606;
  object-fit: contain;
}

body.atv-photo-upload-frame-theme #content .info-desc {
  display: grid;
  box-sizing: border-box !important;
  float: none !important;
  min-width: 0;
  width: auto !important;
  max-width: 100% !important;
  align-content: start;
  margin: 0 !important;
  gap: 10px;
}

body.atv-photo-upload-frame-theme #content .info-desc input[type="text"],
body.atv-photo-upload-frame-theme #content .info-desc select,
body.atv-photo-upload-frame-theme #content .info-desc textarea {
  box-sizing: border-box !important;
  width: 100% !important;
  max-width: 100% !important;
  min-width: 0 !important;
  min-height: 42px;
  padding: 10px 12px;
  border: 1px solid var(--atv-border-medium) !important;
  border-radius: var(--atv-radius-sm);
  background: var(--atv-bg-primary) !important;
  color: var(--atv-text-primary) !important;
  font: inherit;
  outline: none !important;
  box-shadow: none !important;
}

body.atv-photo-upload-frame-theme #content .info-desc select {
  appearance: none !important;
  padding-right: 44px !important;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 16 16' fill='none'%3E%3Cpath d='m3 6 5 5 5-5' stroke='%23ffffff' stroke-opacity='.68' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E") !important;
  background-position: right 16px center !important;
  background-repeat: no-repeat !important;
  background-size: 16px 16px !important;
}

body.atv-photo-upload-frame-theme #content .info-desc input[type="text"]:focus,
body.atv-photo-upload-frame-theme #content .info-desc select:focus,
body.atv-photo-upload-frame-theme #content .info-desc textarea:focus {
  border-color: var(--atv-accent-outline) !important;
  outline: none !important;
  box-shadow: 0 0 0 3px var(--atv-accent-active) !important;
}

body.atv-photo-upload-frame-theme #content .info-desc-content:focus-within,
body.atv-photo-upload-frame-theme #content .textarea-mirror {
  outline: none !important;
  box-shadow: none !important;
}

body.atv-photo-upload-frame-theme #content .info-desc textarea {
  min-height: 104px;
  resize: vertical;
}

body.atv-photo-upload-frame-theme #content .info-desc-content {
  position: relative;
  box-sizing: border-box !important;
  width: 100% !important;
  max-width: 100% !important;
  min-width: 0;
  padding: 0 !important;
  border: 0 !important;
  outline: none !important;
  background: transparent !important;
  box-shadow: none !important;
}

body.atv-photo-upload-frame-theme #content .textarea-mirror {
  box-sizing: border-box !important;
  left: 0 !important;
  width: 100% !important;
  max-width: 100% !important;
  padding: 10px 12px !important;
  border: 0 !important;
  outline: none !important;
  background: transparent !important;
  color: var(--atv-text-primary) !important;
  box-shadow: none !important;
  pointer-events: none;
}

body.atv-photo-upload-frame-theme #content .info-desc .count {
  justify-self: end;
  color: var(--atv-text-tertiary);
  font-size: var(--atv-type-caption-sm);
}

body.atv-photo-upload-frame-theme #content .upload-info .submit {
  display: flex;
  justify-content: flex-end;
  margin-top: 8px;
}

body.atv-photo-upload-frame-theme #content .upload-info .submit input[type="submit"] {
  display: inline-flex;
  min-width: 128px;
  min-height: 44px;
  padding: 0 18px;
  border: 1px solid var(--atv-accent-bright) !important;
  border-radius: 999px !important;
  background: var(--atv-accent-bright) !important;
  color: #062811 !important;
  cursor: pointer;
  font-weight: var(--atv-font-weight-semibold);
  transition:
    background var(--atv-duration-feedback) ease,
    border-color var(--atv-duration-feedback) ease,
    transform var(--atv-duration-press) var(--atv-ease-out);
  white-space: nowrap;
}

body.atv-photo-upload-frame-theme #content .upload-info .submit input[type="submit"]:focus-visible {
  outline: 2px solid var(--atv-accent-bright);
  outline-offset: 3px;
}

body.atv-photo-upload-frame-theme #content .upload-info .submit input[type="submit"]:active {
  transform: scale(0.98);
}

body.atv-photo-upload-frame-theme #content .error-tip {
  padding: 10px 12px;
  border: 1px solid rgb(255 69 58 / 34%);
  border-radius: var(--atv-radius-sm);
  background: rgb(255 69 58 / 8%);
  color: #ff827b;
  font-size: var(--atv-type-body-sm);
}

body.atv-photo-upload-frame-theme #content a {
  color: var(--atv-accent-bright) !important;
  background: transparent !important;
}

body.atv-photo-upload-frame-theme #content .mod {
  padding-top: 18px;
  border-top: 1px solid var(--atv-border-subtle);
}

body.atv-photo-upload-frame-theme #content li {
  line-height: 1.75;
}

body.atv-photo-upload-frame-theme #content .filepond--root {
  box-sizing: border-box !important;
  width: 100% !important;
  max-width: 100% !important;
  min-width: 0 !important;
  border: 1px dashed var(--atv-border-medium) !important;
  border-radius: 14px !important;
  margin: 0 auto !important;
  background: var(--atv-bg-card) !important;
}

body.atv-photo-upload-frame-theme #content .filepond--panel-root {
  border: 0 !important;
  border-radius: 14px !important;
  background: transparent !important;
}

body.atv-photo-upload-frame-theme #content .filepond--drop-label {
  color: var(--atv-text-secondary) !important;
}

body.atv-photo-upload-frame-theme #content .filepond--label-action {
  color: var(--atv-accent-bright) !important;
  text-decoration: none !important;
}

body.atv-photo-upload-frame-theme #content #upload-root {
  box-sizing: border-box !important;
  width: 100% !important;
  max-width: 100% !important;
  min-width: 0 !important;
  margin: 24px 0 0 !important;
}

@media (max-width: 640px) {
  body.atv-photo-upload-frame-theme #content #opt-bar li > span {
    flex-basis: 100%;
  }

  body.atv-photo-upload-frame-theme #content .upload-info .item {
    grid-template-columns: minmax(0, 1fr);
  }

  body.atv-photo-upload-frame-theme #content .info-pic {
    width: 100% !important;
  }

  body.atv-photo-upload-frame-theme #content .info-pic img {
    max-width: 180px;
    margin: 0 auto;
  }
}

body.atv-photo-upload-frame-theme #content input:not([type="hidden"]),
body.atv-photo-upload-frame-theme #content select,
body.atv-photo-upload-frame-theme #content textarea {
  color: var(--atv-text-primary) !important;
  background: var(--atv-bg-card) !important;
  border-color: var(--atv-border-medium) !important;
}

@media (hover: hover) and (pointer: fine) {
  body.atv-photo-upload-frame-theme #content #complete:not(.hidden):hover {
    border-color: var(--atv-accent-bright) !important;
    background: var(--atv-accent-bright) !important;
    color: var(--atv-text-on-accent) !important;
  }

  body.atv-photo-upload-frame-theme #content #opt-bar label:hover {
    border-color: var(--atv-border-emphasis);
    background: var(--atv-bg-hover);
  }

  body.atv-photo-upload-frame-theme #content .upload-info .submit input[type="submit"]:hover {
    border-color: var(--atv-accent-border-strong) !important;
    background: var(--atv-accent-hover) !important;
  }
}

@media (prefers-reduced-motion: reduce) {
  body.atv-photo-upload-frame-theme #content #complete,
  body.atv-photo-upload-frame-theme #content #opt-bar label,
  body.atv-photo-upload-frame-theme #content .upload-info .submit input[type="submit"] {
    transition: none;
  }
}

`;

const safePhotoUploadHref = (value: string, baseHref: string): string => {
  try {
    const url = new URL(value, baseHref);
    return url.protocol === "https:" &&
      url.hostname === "movie.douban.com" &&
      /^\/subject\/\d+\/mupload\/?$/u.test(url.pathname)
      ? url.href
      : "";
  } catch {
    return "";
  }
};

type UploadFrameState = "error" | "ready" | "waiting";

const uploadFrameTokenValue = (
  sourceStyles: CSSStyleDeclaration | undefined,
  token: string,
  fallback: string
): string => sourceStyles?.getPropertyValue(token).trim() || fallback;

const copyUploadFrameTokens = (frameBody: HTMLElement, doc: Document): void => {
  const sourceView = doc.defaultView;
  const sourceStyles = sourceView?.getComputedStyle(
    sourceView.document.documentElement
  );
  frameBody.style.setProperty(
    "--atv-bg-primary",
    uploadFrameTokenValue(sourceStyles, "--atv-bg-primary", "#0c0a09")
  );
  frameBody.style.setProperty(
    "--atv-bg-card",
    uploadFrameTokenValue(sourceStyles, "--atv-bg-card", "#121214")
  );
  frameBody.style.setProperty(
    "--atv-bg-elevated",
    uploadFrameTokenValue(
      sourceStyles,
      "--atv-bg-elevated",
      "rgb(255 255 255 / 6%)"
    )
  );
  frameBody.style.setProperty(
    "--atv-bg-hover",
    uploadFrameTokenValue(
      sourceStyles,
      "--atv-bg-hover",
      "rgb(255 255 255 / 3%)"
    )
  );
  frameBody.style.setProperty(
    "--atv-border-subtle",
    uploadFrameTokenValue(
      sourceStyles,
      "--atv-border-subtle",
      "rgb(255 255 255 / 8%)"
    )
  );
  frameBody.style.setProperty(
    "--atv-border-medium",
    uploadFrameTokenValue(
      sourceStyles,
      "--atv-border-medium",
      "rgb(255 255 255 / 16%)"
    )
  );
  frameBody.style.setProperty(
    "--atv-border-emphasis",
    uploadFrameTokenValue(
      sourceStyles,
      "--atv-border-emphasis",
      "rgb(255 255 255 / 34%)"
    )
  );
  frameBody.style.setProperty(
    "--atv-text-primary",
    uploadFrameTokenValue(sourceStyles, "--atv-text-primary", "#fff")
  );
  frameBody.style.setProperty(
    "--atv-text-secondary",
    uploadFrameTokenValue(
      sourceStyles,
      "--atv-text-secondary",
      "rgb(255 255 255 / 72%)"
    )
  );
  frameBody.style.setProperty(
    "--atv-text-tertiary",
    uploadFrameTokenValue(
      sourceStyles,
      "--atv-text-tertiary",
      "rgb(255 255 255 / 50%)"
    )
  );
  frameBody.style.setProperty(
    "--atv-font-sans",
    uploadFrameTokenValue(
      sourceStyles,
      "--atv-font-sans",
      "-apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif"
    )
  );
  frameBody.style.setProperty(
    "--atv-accent-bright",
    uploadFrameTokenValue(sourceStyles, "--atv-accent-bright", "#4cd97a")
  );
  frameBody.style.setProperty(
    "--atv-accent-hover",
    uploadFrameTokenValue(
      sourceStyles,
      "--atv-accent-hover",
      "rgb(65 190 93 / 6%)"
    )
  );
  frameBody.style.setProperty(
    "--atv-accent-active",
    uploadFrameTokenValue(
      sourceStyles,
      "--atv-accent-active",
      "rgb(76 217 122 / 10%)"
    )
  );
  frameBody.style.setProperty(
    "--atv-accent-outline",
    uploadFrameTokenValue(
      sourceStyles,
      "--atv-accent-outline",
      "rgb(76 217 122 / 75%)"
    )
  );
  frameBody.style.setProperty(
    "--atv-accent-border-strong",
    uploadFrameTokenValue(
      sourceStyles,
      "--atv-accent-border-strong",
      "rgb(76 217 122 / 58%)"
    )
  );
  frameBody.style.setProperty(
    "--atv-text-on-accent",
    uploadFrameTokenValue(sourceStyles, "--atv-text-on-accent", "#062811")
  );
  frameBody.style.setProperty(
    "--atv-duration-feedback",
    uploadFrameTokenValue(sourceStyles, "--atv-duration-feedback", "200ms")
  );
  frameBody.style.setProperty(
    "--atv-duration-press",
    uploadFrameTokenValue(sourceStyles, "--atv-duration-press", "160ms")
  );
  frameBody.style.setProperty(
    "--atv-ease-out",
    uploadFrameTokenValue(
      sourceStyles,
      "--atv-ease-out",
      "cubic-bezier(0.23, 1, 0.32, 1)"
    )
  );
  frameBody.style.setProperty(
    "--atv-type-body-sm",
    uploadFrameTokenValue(sourceStyles, "--atv-type-body-sm", "14px")
  );
  frameBody.style.setProperty(
    "--atv-type-caption-sm",
    uploadFrameTokenValue(sourceStyles, "--atv-type-caption-sm", "12px")
  );
  frameBody.style.setProperty(
    "--atv-font-weight-semibold",
    uploadFrameTokenValue(sourceStyles, "--atv-font-weight-semibold", "600")
  );
  frameBody.style.setProperty(
    "--atv-radius-sm",
    uploadFrameTokenValue(sourceStyles, "--atv-radius-sm", "8px")
  );
  frameBody.style.setProperty(
    "--atv-radius-md",
    uploadFrameTokenValue(sourceStyles, "--atv-radius-md", "12px")
  );
};

const enhanceUploadMetadataForm = (frameDocument: Document): void => {
  const items = [
    ...frameDocument.querySelectorAll<HTMLElement>("#info-setting .item"),
  ];
  for (const [index, item] of items.entries()) {
    item.setAttribute("role", "group");
    item.setAttribute("aria-label", `第 ${index + 1} 张图片信息`);

    const image = item.querySelector<HTMLImageElement>(".info-pic img");
    if (image && !image.alt) {
      image.alt = `已上传的第 ${index + 1} 张图片`;
    }

    const type = item.querySelector<HTMLSelectElement>("select.type");
    if (type) {
      type.setAttribute("aria-label", `第 ${index + 1} 张图片的类型`);
    }

    const country = item.querySelector<HTMLSelectElement>("select.country");
    if (country) {
      country.setAttribute(
        "aria-label",
        `第 ${index + 1} 张图片的所属国家或地区`
      );
    }

    const description = item.querySelector<HTMLTextAreaElement>("textarea");
    if (description) {
      description.setAttribute("aria-label", `第 ${index + 1} 张图片的说明`);
      description.placeholder = "补充图片说明（选填）";
    }
  }

  const batchOptions = frameDocument.querySelector<HTMLElement>("#opt-bar");
  if (batchOptions) {
    batchOptions.setAttribute("role", "group");
    batchOptions.setAttribute("aria-label", "批量标记图片类型");
  }

  const nextStepButton =
    frameDocument.querySelector<HTMLInputElement>("#complete");
  if (nextStepButton) {
    nextStepButton.value = "下一步 →";
    nextStepButton.setAttribute("aria-label", "下一步，填写图片信息");
    nextStepButton.title = "填写图片信息";
  }

  const validationError =
    frameDocument.querySelector<HTMLElement>(".error-tip");
  validationError?.setAttribute("role", "alert");
};

const watchUploadFormProgress = (
  frameDocument: Document,
  onSubmit: (message: string) => void,
  onMetadataSubmit: () => void,
  onValidationError: () => void
): void => {
  frameDocument
    .querySelector<HTMLFormElement>("#upload")
    ?.addEventListener("submit", () => onSubmit("正在载入图片信息…"), {
      once: true,
    });

  const metadataForm =
    frameDocument.querySelector<HTMLFormElement>("#info-setting");
  metadataForm?.addEventListener("submit", onMetadataSubmit, { once: true });

  const content = frameDocument.querySelector("#content");
  const MutationObserverConstructor =
    frameDocument.defaultView?.MutationObserver;
  if (!metadataForm || !content || !MutationObserverConstructor) {
    return;
  }

  const observer = new MutationObserverConstructor(() => {
    const errorTip = content.querySelector<HTMLElement>(".error-tip");
    if (errorTip) {
      errorTip.setAttribute("role", "alert");
      observer.disconnect();
      onValidationError();
    }
  });
  observer.observe(content, { childList: true, subtree: true });
};

const prepareUploadFrame = (
  frame: HTMLIFrameElement,
  doc: Document,
  href: string,
  onStepSubmit: (message: string) => void,
  onMetadataSubmit: () => void,
  onValidationError: () => void
): UploadFrameState => {
  try {
    const frameWindow = frame.contentWindow;
    const frameDocument = frame.contentDocument;
    if (!frameWindow || !frameDocument) {
      return "error";
    }

    const loadedUrl = new URL(frameWindow.location.href);
    const expectedUrl = new URL(href);
    if (loadedUrl.pathname === "about:blank") {
      return "waiting";
    }
    if (loadedUrl.origin !== expectedUrl.origin) {
      return "error";
    }

    const frameBody = frameDocument.body;
    const frameHead = frameDocument.head;
    if (
      !frameBody ||
      !frameHead ||
      !frameDocument.querySelector("#content") ||
      !frameDocument.querySelector(PHOTO_UPLOAD_FRAME_DOM_EVIDENCE)
    ) {
      return "error";
    }

    let style = frameDocument.querySelector(
      `#${PHOTO_UPLOAD_FRAME_STYLE_ID}`
    ) as HTMLStyleElement | null;
    if (!style) {
      style = frameDocument.createElement("style");
      style.id = PHOTO_UPLOAD_FRAME_STYLE_ID;
      frameHead.append(style);
    }
    style.textContent = PHOTO_UPLOAD_FRAME_CSS;
    frameDocument.documentElement.classList.add("atv-photo-upload-frame-root");
    frameBody.classList.add("atv-photo-upload-frame-theme");
    copyUploadFrameTokens(frameBody, doc);
    enhanceUploadMetadataForm(frameDocument);
    watchUploadFormProgress(
      frameDocument,
      onStepSubmit,
      onMetadataSubmit,
      onValidationError
    );
    return "ready";
  } catch {
    return "error";
  }
};

const PhotoUploadModalCloseButton = () => {
  const close = useModalClose();
  return (
    <ModalCloseButton
      ariaLabel="关闭图片上传"
      className="atv-photo-upload-close"
      onClick={close}
      size={18}
    />
  );
};

const PhotoUploadModal = ({
  doc,
  href,
  onClose,
  title,
}: PhotoUploadModalProps) => {
  const frameHostRef = useRef<HTMLDivElement>(null);
  const frameReadyTimerRef = useRef<number | null>(null);
  const hasScheduledInitialReadyRef = useRef(false);
  const metadataSubmittedRef = useRef(false);
  const [frameReady, setFrameReady] = useState(false);
  const [frameError, setFrameError] = useState(false);
  const [frameProgress, setFrameProgress] = useState("");
  const safeHref = safePhotoUploadHref(href, doc.location.href);

  useEffect(() => {
    const host = frameHostRef.current;
    if (!host) {
      return;
    }

    setFrameReady(false);
    setFrameProgress("");
    hasScheduledInitialReadyRef.current = false;
    if (frameReadyTimerRef.current !== null) {
      doc.defaultView?.clearTimeout(frameReadyTimerRef.current);
      frameReadyTimerRef.current = null;
    }
    if (!safeHref) {
      setFrameError(true);
      setFrameReady(true);
      return;
    }

    setFrameError(false);
    const loadingStartedAt = doc.defaultView?.performance.now() ?? Date.now();
    const frame = createPhotoUploadFrame(doc, `${title} 图片上传`);
    const onLoad = (): void => {
      const frameState = prepareUploadFrame(
        frame,
        doc,
        safeHref,
        setFrameProgress,
        () => {
          metadataSubmittedRef.current = true;
          setFrameProgress("正在保存图片信息…");
        },
        () => setFrameProgress("")
      );
      if (frameState === "waiting") {
        return;
      }
      setFrameProgress("");
      setFrameError(frameState === "error");
      if (frameState === "error" || hasScheduledInitialReadyRef.current) {
        setFrameReady(true);
        return;
      }

      hasScheduledInitialReadyRef.current = true;
      const now = doc.defaultView?.performance.now() ?? Date.now();
      const remainingLoadingTime = Math.max(
        0,
        MIN_UPLOAD_FRAME_LOADING_MS - (now - loadingStartedAt)
      );
      frameReadyTimerRef.current =
        doc.defaultView?.setTimeout(() => {
          frameReadyTimerRef.current = null;
          setFrameReady(true);
        }, remainingLoadingTime) ?? null;
    };
    const onError = (): void => {
      setFrameError(true);
      setFrameReady(true);
      setFrameProgress("");
    };
    frame.addEventListener("load", onLoad);
    frame.addEventListener("error", onError);
    frame.src = safeHref;
    host.replaceChildren(frame);

    return () => {
      frame.removeEventListener("load", onLoad);
      frame.removeEventListener("error", onError);
      if (frameReadyTimerRef.current !== null) {
        doc.defaultView?.clearTimeout(frameReadyTimerRef.current);
        frameReadyTimerRef.current = null;
      }
      if (frame.parentElement === host) {
        frame.remove();
      }
    };
  }, [doc, safeHref, title]);

  return (
    <ModalShell
      ariaLabelledBy="atv-photo-upload-title"
      className="atv-modal-overlay atv-photo-upload-overlay"
      id="atv-photo-upload-modal"
      onClose={() => onClose(metadataSubmittedRef.current)}
      surfaceClassName="atv-photo-upload-surface"
    >
      <section class="atv-photo-upload-layout">
        <header class="atv-photo-upload-header">
          <div>
            <h2 id="atv-photo-upload-title">上传图片</h2>
            <span>{title} · 海报 / 剧照 / 壁纸</span>
          </div>
        </header>
        <PhotoUploadModalCloseButton />
        <section
          aria-busy={!frameReady}
          aria-label={`${title} 图片上传表单`}
          class={`atv-photo-upload-frame${frameReady && !frameError ? " is-ready" : ""}`}
          ref={frameHostRef}
        >
          {frameError || frameProgress ? (
            <output
              aria-live={frameError ? "assertive" : "polite"}
              class="atv-photo-upload-frame-state"
            >
              {frameError ? (
                <>
                  <span>上传表单暂时无法载入</span>
                  {safeHref ? (
                    <a
                      href={safeHref}
                      rel="noopener noreferrer"
                      target="_blank"
                    >
                      在豆瓣打开上传页 <span aria-hidden="true">↗</span>
                    </a>
                  ) : null}
                </>
              ) : (
                <>
                  <span aria-hidden="true" class="atv-photo-upload-loader" />
                  <span class="atv-photo-upload-loading-label">
                    {frameProgress}
                  </span>
                </>
              )}
            </output>
          ) : null}
        </section>
        <output
          aria-hidden={frameReady}
          aria-live="polite"
          class={`atv-photo-upload-initial-loading${frameReady ? " is-dismissed" : ""}`}
        >
          <span aria-hidden="true" class="atv-photo-upload-loader" />
          <span class="atv-photo-upload-loading-label">正在载入上传表单…</span>
        </output>
      </section>
    </ModalShell>
  );
};

export { PhotoUploadModal };
