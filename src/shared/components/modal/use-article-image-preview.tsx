import { useLayoutEffect, useRef, useState } from "preact/hooks";

import { PosterModal } from "./poster-modal";
import type { ImageModalSource } from "./poster-modal";

const articleImageSelector = "img[src]";
const isArticleImage = (image: HTMLImageElement): boolean =>
  Boolean(image.getAttribute("src")?.trim()) &&
  !image.closest("a[href], button, .subject-cover");

const useArticleImagePreview = <T extends HTMLElement>() => {
  const articleRef = useRef<T>(null);
  const triggerRef = useRef<HTMLImageElement>(null);
  const [preview, setPreview] = useState<ImageModalSource | null>(null);

  useLayoutEffect(() => {
    const article = articleRef.current;
    if (!article) {
      return;
    }
    const prepareImages = () => {
      for (const image of article.querySelectorAll<HTMLImageElement>(
        articleImageSelector
      )) {
        if (
          isArticleImage(image) &&
          !image.classList.contains("atv-article-image-preview")
        ) {
          image.classList.add("atv-article-image-preview");
          image.tabIndex = 0;
          image.setAttribute("role", "button");
          image.setAttribute(
            "aria-label",
            image.alt ? `查看大图：${image.alt}` : "查看大图"
          );
          image.setAttribute("aria-haspopup", "dialog");
        }
      }
    };
    const openPreview = (event: Event) => {
      const image = event.target;
      if (!(image instanceof HTMLImageElement) || !isArticleImage(image)) {
        return;
      }
      event.preventDefault();
      triggerRef.current = image;
      setPreview({
        alt: image.alt || "正文图片",
        src: image.currentSrc || image.src,
      });
    };
    const onKeydown = (event: KeyboardEvent) => {
      if ((event.key === "Enter" || event.key === " ") && !event.repeat) {
        openPreview(event);
      }
    };

    prepareImages();
    const observer = new MutationObserver(prepareImages);
    observer.observe(article, { childList: true, subtree: true });
    article.addEventListener("click", openPreview);
    article.addEventListener("keydown", onKeydown);
    return () => {
      observer.disconnect();
      article.removeEventListener("click", openPreview);
      article.removeEventListener("keydown", onKeydown);
    };
  }, []);

  return {
    articleRef,
    imagePreview: preview ? (
      <PosterModal
        {...preview}
        ariaLabel="图片预览"
        onClose={() => {
          setPreview(null);
          triggerRef.current?.focus({ preventScroll: true });
          triggerRef.current = null;
        }}
      />
    ) : null,
  };
};

export { useArticleImagePreview };
