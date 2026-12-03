import { useCallback, useEffect, useRef, useState } from "preact/hooks";

import { useModalRequest } from "@/shared/hooks/use-modal-request";

import {
  fetchPeopleFollowGroups,
  fetchPeopleIdentity,
  PeopleAuthRequiredError,
  resolvePeopleCk,
  savePeopleBio,
  savePeopleSignature,
  setPeopleBlacklist,
  togglePeopleFollow,
  togglePeopleFollowGroup,
} from "../api/hero-actions";
import type {
  PeopleBioPart,
  PeopleFollowGroup,
  PeopleIdentity,
} from "../domain";
import { buildBioLinesFromText } from "../domain";

const TOAST_AUTO_HIDE_MS = 3600;

type EditingField = "signature" | "bio" | null;

type ToastState = {
  id: number;
  message: string;
  tone: "status" | "alert";
};

type BioState = {
  bioParagraphs: PeopleBioPart[][];
  bioText: string;
};

type BlacklistRequest = {
  nextBlocked: boolean;
  returnFocusEl: HTMLElement | null;
};

const toErrorMessage = (error: unknown, fallback: string): string =>
  error instanceof Error && error.message.trim()
    ? error.message.trim()
    : fallback;

const clearGroupChecks = (groups: PeopleFollowGroup[]): PeopleFollowGroup[] =>
  groups.map((group) => (group.checked ? { ...group, checked: false } : group));

const usePeopleHeroState = (
  identity: PeopleIdentity,
  onRequireLogin?: (action: string) => void,
  authRevision = 0
) => {
  const [ck, setCk] = useState<string | null>(identity.ck);
  const [unbanHref, setUnbanHref] = useState<string | null>(identity.unbanHref);
  const [signature, setSignature] = useState<string | null>(identity.signature);
  const [bioState, setBioState] = useState<BioState>({
    bioParagraphs: identity.bioParagraphs,
    bioText: identity.bioText,
  });
  const [editingField, setEditingField] = useState<EditingField>(null);
  const [signatureDraft, setSignatureDraft] = useState("");
  const [bioDraft, setBioDraft] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  const [isFollowing, setIsFollowing] = useState(identity.isFollowing);
  const [isBlocked, setIsBlocked] = useState(identity.isBlocked);
  const [followGroups, setFollowGroups] = useState<PeopleFollowGroup[]>(
    identity.followGroups
  );
  const [loadingGroups, setLoadingGroups] = useState(false);
  const [pendingFollow, setPendingFollow] = useState(false);
  const [pendingGroupIds, setPendingGroupIds] = useState<Set<string>>(
    () => new Set()
  );
  const [pendingBlacklist, setPendingBlacklist] = useState(false);

  const blacklistModal = useModalRequest<BlacklistRequest>();
  const [toast, setToast] = useState<ToastState | null>(null);
  const mountedRef = useRef(true);
  const toastIdRef = useRef(0);
  const ckRef = useRef(ck);

  useEffect(() => {
    ckRef.current = ck;
  }, [ck]);

  const savingEditRef = useRef(false);
  const signatureSeqRef = useRef(0);
  const bioSeqRef = useRef(0);
  const pendingFollowRef = useRef(false);
  const pendingGroupIdsRef = useRef(new Set<string>());
  const pendingBlacklistRef = useRef(false);
  const groupFetchControllerRef = useRef<AbortController | null>(null);

  const abortGroupFetch = useCallback(() => {
    groupFetchControllerRef.current?.abort();
    groupFetchControllerRef.current = null;
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortGroupFetch();
    };
  }, [abortGroupFetch]);

  useEffect(() => {
    if (authRevision <= 0 || !identity.id) {
      return;
    }
    if (!resolvePeopleCk(ckRef.current)) {
      return;
    }
    const controller = new AbortController();
    void (async () => {
      try {
        const fresh = await fetchPeopleIdentity({
          id: identity.id,
          signal: controller.signal,
        });
        if (!mountedRef.current || controller.signal.aborted || !fresh) {
          return;
        }
        setIsFollowing(fresh.isFollowing);
        setIsBlocked(fresh.isBlocked);
        setFollowGroups(fresh.followGroups);
        setUnbanHref(fresh.unbanHref);
        setSignature(fresh.signature);
        setBioState({
          bioParagraphs: fresh.bioParagraphs,
          bioText: fresh.bioText,
        });
        setCk(fresh.ck);
      } catch {
        // Best-effort refresh after login; keep current UI on transient failure.
      }
    })();
    return () => {
      controller.abort();
    };
  }, [authRevision, identity.id]);

  useEffect(() => {
    if (!toast) {
      return;
    }
    const timer = window.setTimeout(() => {
      if (mountedRef.current) {
        setToast((current) => (current?.id === toast.id ? null : current));
      }
    }, TOAST_AUTO_HIDE_MS);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const showToast = useCallback(
    (message: string, tone: ToastState["tone"] = "status") => {
      toastIdRef.current += 1;
      setToast({ id: toastIdRef.current, message, tone });
    },
    []
  );

  const handleMutationError = useCallback(
    (error: unknown, actionLabel: string, fallbackMessage: string) => {
      if (error instanceof PeopleAuthRequiredError) {
        onRequireLogin?.(actionLabel);
        return;
      }
      showToast(toErrorMessage(error, fallbackMessage), "alert");
    },
    [onRequireLogin, showToast]
  );

  const ensureCk = (actionLabel: string): string | null => {
    const resolved = resolvePeopleCk(ck);
    if (!resolved) {
      onRequireLogin?.(actionLabel);
      return null;
    }
    return resolved;
  };

  const startEditSignature = () => {
    if (savingEditRef.current) {
      return;
    }
    setSignatureDraft(signature ?? "");
    setEditingField("signature");
  };

  const startEditBio = () => {
    if (savingEditRef.current) {
      return;
    }
    setBioDraft(bioState.bioText);
    setEditingField("bio");
  };

  const handleCancelEdit = () => setEditingField(null);

  const commitSignature = async () => {
    if (savingEditRef.current) {
      return;
    }
    const resolvedCk = ensureCk("编辑签名档");
    if (!resolvedCk) {
      return;
    }
    savingEditRef.current = true;
    signatureSeqRef.current += 1;
    const seq = signatureSeqRef.current;
    const previous = signature;
    const nextSignature = signatureDraft.trim() || null;
    setSignature(nextSignature);
    setEditingField(null);
    setSavingEdit(true);

    try {
      await savePeopleSignature({
        actionUrl: identity.signatureEditAction,
        ck: resolvedCk,
        id: identity.id,
        signature: nextSignature ?? "",
      });
      savingEditRef.current = false;
      if (mountedRef.current) {
        setSavingEdit(false);
        if (signatureSeqRef.current === seq) {
          showToast(nextSignature ? "签名档已更新" : "签名档已清空");
        }
      }
    } catch (error) {
      savingEditRef.current = false;
      if (mountedRef.current) {
        setSavingEdit(false);
        if (signatureSeqRef.current === seq) {
          setSignature(previous);
          handleMutationError(error, "编辑签名档", "签名档保存失败，请重试");
        }
      }
    }
  };

  const commitBio = async () => {
    if (savingEditRef.current) {
      return;
    }
    const resolvedCk = ensureCk("编辑个人简介");
    if (!resolvedCk) {
      return;
    }
    savingEditRef.current = true;
    bioSeqRef.current += 1;
    const seq = bioSeqRef.current;
    const previous = bioState;
    const rawNext = bioDraft.trim();
    const nextParagraphs = buildBioLinesFromText(rawNext);
    const nextText = nextParagraphs
      .map((line) => line.map((part) => part.text).join(""))
      .join("\n");

    setBioState({ bioParagraphs: nextParagraphs, bioText: nextText });
    setEditingField(null);
    setSavingEdit(true);

    try {
      await savePeopleBio({
        actionUrl: identity.bioEditAction,
        bio: rawNext,
        ck: resolvedCk,
        id: identity.id,
      });
      savingEditRef.current = false;
      if (mountedRef.current) {
        setSavingEdit(false);
        if (bioSeqRef.current === seq) {
          showToast("个人简介已更新");
        }
      }
    } catch (error) {
      savingEditRef.current = false;
      if (mountedRef.current) {
        setSavingEdit(false);
        if (bioSeqRef.current === seq) {
          setBioState(previous);
          handleMutationError(
            error,
            "编辑个人简介",
            "个人简介保存失败，请重试"
          );
        }
      }
    }
  };

  const loadFollowGroupsAfterFollow = async () => {
    abortGroupFetch();
    const controller = new AbortController();
    groupFetchControllerRef.current = controller;
    setLoadingGroups(true);
    try {
      const groups = await fetchPeopleFollowGroups({
        id: identity.id,
        signal: controller.signal,
      });
      if (groupFetchControllerRef.current === controller) {
        groupFetchControllerRef.current = null;
        if (mountedRef.current) {
          setLoadingGroups(false);
          if (!controller.signal.aborted && groups.length > 0) {
            setFollowGroups(groups);
          }
        }
      }
    } catch (groupError) {
      if (groupFetchControllerRef.current === controller) {
        groupFetchControllerRef.current = null;
        if (mountedRef.current) {
          setLoadingGroups(false);
          if (
            !controller.signal.aborted &&
            groupError instanceof PeopleAuthRequiredError
          ) {
            onRequireLogin?.("管理关注分组");
          }
        }
      }
    }
  };

  const toggleFollow = async () => {
    if (pendingFollowRef.current) {
      return;
    }
    const nextFollowing = !isFollowing;
    const actionLabel = nextFollowing ? "关注用户" : "取消关注";
    const resolvedCk = ensureCk(actionLabel);
    if (!resolvedCk) {
      return;
    }
    if (!nextFollowing) {
      abortGroupFetch();
      setLoadingGroups(false);
    }

    pendingFollowRef.current = true;
    const previousFollowing = isFollowing;
    const previousGroups = followGroups;
    setIsFollowing(nextFollowing);
    if (!nextFollowing) {
      setFollowGroups(clearGroupChecks);
    }
    setPendingFollow(true);

    try {
      await togglePeopleFollow({
        ck: resolvedCk,
        id: identity.id,
        nextFollowing,
      });
      pendingFollowRef.current = false;
      if (!mountedRef.current) {
        return;
      }
      setPendingFollow(false);
      showToast(
        nextFollowing
          ? `已关注 ${identity.name}`
          : `已取消关注 ${identity.name}`
      );
      if (nextFollowing && previousGroups.length === 0) {
        await loadFollowGroupsAfterFollow();
      }
    } catch (error) {
      pendingFollowRef.current = false;
      if (mountedRef.current) {
        setPendingFollow(false);
        setIsFollowing(previousFollowing);
        if (!nextFollowing) {
          setFollowGroups(previousGroups);
        }
        handleMutationError(error, actionLabel, "关注操作失败，请重试");
      }
    }
  };

  const toggleGroup = async (groupId: string) => {
    if (pendingGroupIdsRef.current.has(groupId)) {
      return;
    }
    const target = followGroups.find((group) => group.id === groupId);
    if (!target) {
      return;
    }
    const resolvedCk = ensureCk("管理关注分组");
    if (!resolvedCk) {
      return;
    }

    pendingGroupIdsRef.current.add(groupId);
    setPendingGroupIds(new Set(pendingGroupIdsRef.current));

    const previousChecked = target.checked;
    const nextChecked = !previousChecked;
    setFollowGroups((current) =>
      current.map((group) =>
        group.id === groupId ? { ...group, checked: nextChecked } : group
      )
    );

    try {
      await togglePeopleFollowGroup({
        ck: resolvedCk,
        groupId,
        id: identity.id,
        nextChecked,
      });
      pendingGroupIdsRef.current.delete(groupId);
      if (mountedRef.current) {
        setPendingGroupIds(new Set(pendingGroupIdsRef.current));
        showToast(
          nextChecked
            ? `已加入分组「${target.name}」`
            : `已移出分组「${target.name}」`
        );
      }
    } catch (error) {
      pendingGroupIdsRef.current.delete(groupId);
      if (mountedRef.current) {
        setPendingGroupIds(new Set(pendingGroupIdsRef.current));
        setFollowGroups((current) =>
          current.map((group) =>
            group.id === groupId
              ? { ...group, checked: previousChecked }
              : group
          )
        );
        handleMutationError(error, "管理关注分组", "关注分组更新失败，请重试");
      }
    }
  };

  const openBlacklistModal = (trigger?: HTMLElement | null) => {
    if (pendingBlacklistRef.current) {
      return;
    }
    const nextBlocked = !isBlocked;
    const resolvedCk = ensureCk(nextBlocked ? "加入黑名单" : "移出黑名单");
    if (!resolvedCk) {
      return;
    }
    blacklistModal.handleOpen({
      nextBlocked,
      returnFocusEl: trigger ?? null,
    });
  };

  const handleCloseBlacklistModal = useCallback(() => {
    const returnFocusEl = blacklistModal.active?.value.returnFocusEl ?? null;
    blacklistModal.handleClose();
    if (returnFocusEl?.isConnected) {
      returnFocusEl.focus({ preventScroll: true });
    }
  }, [blacklistModal]);

  const confirmBlacklist = async () => {
    if (pendingBlacklistRef.current) {
      return;
    }
    const nextBlocked = blacklistModal.active?.value.nextBlocked ?? !isBlocked;
    const actionLabel = nextBlocked ? "加入黑名单" : "移出黑名单";
    const resolvedCk = ensureCk(actionLabel);
    if (!resolvedCk) {
      return;
    }

    pendingBlacklistRef.current = true;
    const previousBlocked = isBlocked;
    const previousFollowing = isFollowing;
    const previousGroups = followGroups;
    if (nextBlocked) {
      abortGroupFetch();
      setLoadingGroups(false);
      setIsFollowing(false);
      setFollowGroups(clearGroupChecks);
    }
    setIsBlocked(nextBlocked);
    setPendingBlacklist(true);

    try {
      await setPeopleBlacklist({
        ck: resolvedCk,
        id: identity.id,
        nextBlocked,
        unbanHref,
      });
      pendingBlacklistRef.current = false;
      if (mountedRef.current) {
        setPendingBlacklist(false);
        showToast(
          nextBlocked
            ? `已将 ${identity.name} 加入黑名单`
            : `已将 ${identity.name} 移出黑名单`
        );
      }
    } catch (error) {
      pendingBlacklistRef.current = false;
      if (mountedRef.current) {
        setPendingBlacklist(false);
        setIsBlocked(previousBlocked);
        setIsFollowing(previousFollowing);
        setFollowGroups(previousGroups);
        handleMutationError(error, actionLabel, "黑名单操作失败，请重试");
      }
    }
  };

  return {
    bioDraft,
    bioState,
    blacklistModal,
    editingField,
    followGroups,
    handleBioDraftChange: (value: string) => setBioDraft(value),
    handleCancelEdit,
    handleCloseBlacklistModal,
    handleConfirmBlacklist: confirmBlacklist,
    handleDismissToast: () => setToast(null),
    handleOpenBlacklistModal: openBlacklistModal,
    handleSaveBio: () => {
      void commitBio();
    },
    handleSaveSignature: () => {
      void commitSignature();
    },
    handleSignatureDraftChange: (value: string) => setSignatureDraft(value),
    handleStartEditBio: startEditBio,
    handleStartEditSignature: startEditSignature,
    handleToggleFollow: () => {
      void toggleFollow();
    },
    handleToggleGroup: (groupId: string) => {
      void toggleGroup(groupId);
    },
    isBlocked,
    isFollowing,
    loadingGroups,
    pendingBlacklist,
    pendingFollow,
    pendingGroupIds,
    savingEdit,
    signature,
    signatureDraft,
    toast,
  };
};

export { usePeopleHeroState };
export type { BioState, EditingField, ToastState };
