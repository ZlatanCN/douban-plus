import { useEffect, useMemo, useState } from "preact/hooks";

import { hasAuthenticatedSession } from "@/shared/components/login-modal/login-session";
import {
  readAccountProfile,
  resolveAccountProfile,
  invalidateAccountAvatar,
} from "@/shared/runtime/account-profile";
import type { AccountProfile } from "@/shared/runtime/account-profile";

type AccountState = {
  profile: AccountProfile | null;
  loading: boolean;
  onImageError: () => void;
};

const useAccount = (doc: Document, authenticated: boolean): AccountState => {
  const identity = useMemo(
    () =>
      readAccountProfile(doc) ??
      (authenticated || hasAuthenticatedSession(doc)
        ? { href: "https://www.douban.com/mine/", name: "", avatarUrl: null }
        : null),
    [authenticated, doc]
  );
  const [resolved, setResolved] = useState<AccountProfile | null>(null);
  useEffect(() => {
    if (!identity) {
      setResolved(null);
      return;
    }
    let current = true;
    const resolve = async () => {
      const result = await resolveAccountProfile(doc, identity).catch(
        () => identity
      );
      if (current) {
        setResolved(result);
      }
    };
    void resolve();
    return () => {
      current = false;
    };
  }, [doc, identity]);
  const profile = identity && (resolved ?? identity);
  return {
    profile,
    loading: Boolean(identity && !resolved && !identity.avatarUrl),
    onImageError: () => {
      if (profile?.avatarUrl) {
        invalidateAccountAvatar(profile);
        setResolved({ ...profile, avatarUrl: null });
      }
    },
  };
};
export { useAccount };
export type { AccountState };
