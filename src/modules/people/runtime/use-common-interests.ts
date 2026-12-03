import { useEffect, useRef, useState } from "preact/hooks";

import {
  COMMON_PAGE_SIZE,
  fetchCommonInterestsPage,
} from "../api/common-interests";
import type { FetchCommonInterestsResult } from "../api/common-interests";
import type { PeopleCommonSection, PeopleMediaItem } from "../domain";

const FADE_DURATION_MS = 160;

const isAbortError = (error: unknown): boolean =>
  error instanceof DOMException
    ? error.name === "AbortError"
    : error instanceof Error && error.name === "AbortError";

type UseCommonInterestsResult = {
  error: string | null;
  goNext: () => void;
  goPrev: () => void;
  isFading: boolean;
  items: PeopleMediaItem[];
  page: number;
  retry: () => void;
  totalCount: number;
  totalPages: number;
};

const useCommonInterests = (
  common: PeopleCommonSection,
  baseHref?: string
): UseCommonInterestsResult => {
  const [page, setPage] = useState(0);
  const [items, setItems] = useState<PeopleMediaItem[]>(common.items);
  const [totalCount, setTotalCount] = useState(common.totalCount);
  const [isFading, setIsFading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cacheRef = useRef<Map<number, PeopleMediaItem[]>>(
    new Map([[0, common.items]])
  );
  const abortControllerRef = useRef<AbortController | null>(null);
  const fadeTimerRef = useRef<number | null>(null);
  const generationRef = useRef(0);
  const pageRef = useRef(0);
  const intendedPageRef = useRef(0);
  const failedPageRef = useRef<number | null>(null);
  const totalCountRef = useRef(common.totalCount);

  const prevCommonRef = useRef(common);
  const clearFadeTimer = () => {
    if (fadeTimerRef.current !== null) {
      window.clearTimeout(fadeTimerRef.current);
      fadeTimerRef.current = null;
    }
  };

  useEffect(() => {
    if (prevCommonRef.current === common) {
      return;
    }
    prevCommonRef.current = common;
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    clearFadeTimer();
    generationRef.current += 1;
    cacheRef.current = new Map([[0, common.items]]);
    pageRef.current = 0;
    intendedPageRef.current = 0;
    failedPageRef.current = null;
    totalCountRef.current = common.totalCount;
    setPage(0);
    setItems(common.items);
    setTotalCount(common.totalCount);
    setIsFading(false);
    setError(null);
  }, [common]);

  useEffect(
    () => () => {
      abortControllerRef.current?.abort();
      clearFadeTimer();
    },
    []
  );

  const totalPages = Math.max(1, Math.ceil(totalCount / COMMON_PAGE_SIZE));

  const goToPage = async (targetPage: number): Promise<void> => {
    const currentTotalPages = Math.max(
      1,
      Math.ceil(totalCountRef.current / COMMON_PAGE_SIZE)
    );
    if (targetPage < 0 || targetPage >= currentTotalPages) {
      return;
    }

    clearFadeTimer();
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;

    generationRef.current += 1;
    const generation = generationRef.current;
    intendedPageRef.current = targetPage;

    const cached = cacheRef.current.get(targetPage);
    if (cached) {
      failedPageRef.current = null;
      pageRef.current = targetPage;
      setError(null);
      setPage(targetPage);
      setItems(cached);
      setIsFading(true);
      fadeTimerRef.current = window.setTimeout(() => {
        fadeTimerRef.current = null;
        if (generationRef.current === generation) {
          setIsFading(false);
        }
      }, FADE_DURATION_MS);
      return;
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsFading(true);
    setError(null);

    const applyLoadFailure = (message: string, failedPage: number) => {
      intendedPageRef.current = pageRef.current;
      failedPageRef.current = failedPage;
      setIsFading(false);
      setError(message);
    };

    const start = targetPage * COMMON_PAGE_SIZE;
    let result: FetchCommonInterestsResult;

    try {
      result = await fetchCommonInterestsPage({
        ...(baseHref ? { baseHref } : {}),
        catId: common.catId,
        signal: controller.signal,
        start,
        uid: common.uid,
      });
    } catch (caughtError) {
      if (
        controller.signal.aborted ||
        generationRef.current !== generation ||
        isAbortError(caughtError)
      ) {
        return;
      }
      applyLoadFailure(
        caughtError instanceof Error ? caughtError.message : "共同喜好加载失败",
        targetPage
      );
      return;
    }

    if (controller.signal.aborted || generationRef.current !== generation) {
      return;
    }

    const nextTotal = result.total ?? totalCountRef.current;
    const nextTotalPages = Math.max(1, Math.ceil(nextTotal / COMMON_PAGE_SIZE));

    if (result.items.length === 0 && nextTotal > start) {
      applyLoadFailure("共同喜好内容为空，请重试", targetPage);
      return;
    }

    if (result.total !== null) {
      totalCountRef.current = result.total;
      setTotalCount(result.total);
    }

    if (result.items.length === 0) {
      const clampedPage = Math.min(pageRef.current, nextTotalPages - 1);
      failedPageRef.current = null;
      pageRef.current = clampedPage;
      intendedPageRef.current = clampedPage;
      setPage(clampedPage);
      const cachedPageItems = cacheRef.current.get(clampedPage);
      if (cachedPageItems) {
        setItems(cachedPageItems);
      }
      setIsFading(false);
      return;
    }

    const nextPage = Math.min(targetPage, nextTotalPages - 1);
    if (nextPage === targetPage) {
      cacheRef.current.set(nextPage, result.items);
    }
    failedPageRef.current = null;
    pageRef.current = nextPage;
    intendedPageRef.current = nextPage;
    setPage(nextPage);
    setItems(result.items);
    setIsFading(false);
  };

  const goPrev = () => {
    void goToPage(intendedPageRef.current - 1);
  };

  const goNext = () => {
    void goToPage(intendedPageRef.current + 1);
  };

  const retry = () => {
    if (failedPageRef.current !== null) {
      void goToPage(failedPageRef.current);
    }
  };

  return {
    error,
    goNext,
    goPrev,
    isFading,
    items,
    page: Math.min(page, totalPages - 1),
    retry,
    totalCount,
    totalPages,
  };
};

export { useCommonInterests };
