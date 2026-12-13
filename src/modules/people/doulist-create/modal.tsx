import type { ComponentChildren } from "preact";
import { useCallback, useEffect, useRef, useState } from "preact/hooks";

import { DrawerSelect } from "@/shared/components/common/drawer-select";
import { IconChevron } from "@/shared/components/common/icons";
import { BusyButtonContent } from "@/shared/components/common/loading-spinner";
import { DraftConfirmation } from "@/shared/components/modal/draft-confirmation";
import { ModalCloseButton } from "@/shared/components/modal/modal-close-button";
import { useModalClose } from "@/shared/components/modal/modal-close-context";
import { ModalShell } from "@/shared/components/modal/modal-shell";

import "@/shared/styles/drawer-select.css";
import "@/shared/styles/interest-form.css";
import "@/shared/styles/loading.css";
import "@/shared/styles/modals.css";
import { Categories } from "./categories";
import { DoulistCover } from "./cover";
import { createDoulist, DoulistLoginError } from "./transport";
import type { DoulistDraft } from "./transport";

import "./modal.css";

type Created = Awaited<ReturnType<typeof createDoulist>>;
type Props = {
  onClose: () => void;
  onCreated: (item: Created) => void;
  onLogin: (resume: () => void) => void;
};
const empty: DoulistDraft = {
  title: "",
  about: "",
  tags: [],
  private: false,
  cover: null,
};

const DoulistCreateModal = ({ onClose, onCreated, onLogin }: Props) => {
  const [draft, setDraft] = useState(empty);
  const [coverPending, setCoverPending] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(false);
  const titleInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const input = titleInput.current;
    if (
      input &&
      input.ownerDocument.activeElement === input.form?.parentElement
    ) {
      input.focus({ preventScroll: true });
    }
  }, []);
  const resume = () => {
    setConfirm(false);
    requestAnimationFrame(() =>
      titleInput.current?.focus({ preventScroll: true })
    );
  };
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const closePicker = useCallback(() => setAnchor(null), []);
  const created = useRef<Created | null>(null);
  const sending = useRef(false);
  const update = (fields: Partial<DoulistDraft>) => {
    setDraft((prev) => ({ ...prev, ...fields }));
    setError("");
  };
  const request = () => {
    if (anchor) {
      closePicker();
      return true;
    }
    if (sending.current) {
      return true;
    }
    if (
      draft.title ||
      draft.about ||
      draft.tags.length ||
      draft.private ||
      draft.cover ||
      coverPending
    ) {
      setConfirm(true);
      return true;
    }
    return false;
  };
  const invalid =
    !draft.title.trim() || draft.title.length > 255 || coverPending;
  const submit = async (close: () => void) => {
    if (invalid || anchor || sending.current || confirm) {
      return;
    }
    // oxlint-disable-next-line react/immutability -- Lock the POST before a second submit event can fire.
    sending.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await createDoulist(draft);
      // oxlint-disable-next-line react/immutability -- Deliver the result after the modal exit animation.
      created.current = result;
    } catch (error_) {
      sending.current = false;
      setBusy(false);
      if (error_ instanceof DoulistLoginError) {
        setError("请登录豆瓣后重试");
        onLogin(() => setError(""));
        return;
      }
      setError(
        error_ instanceof Error && error_.name === "Error"
          ? error_.message
          : "无法确认创建结果，请先检查主页豆列"
      );
      return;
    }
    close();
  };
  return (
    <ModalShell
      id="atv-doulist-create"
      ariaLabel="创建豆列"
      className="atv-modal-overlay"
      surfaceClassName="atv-dl-create"
      onClose={() => (created.current ? onCreated(created.current) : onClose())}
      onRequestClose={request}
      surfaceInert={confirm}
      overlayContent={
        confirm ? (
          <ModalShell
            id="atv-doulist-discard"
            ariaLabel="放弃创建"
            className="atv-modal-overlay"
            surfaceClassName="atv-dl-discard"
            onClose={resume}
          >
            <DraftConfirmation
              title="放弃创建豆列？"
              hint="已填写的内容和封面将被清除。"
              blocked={false}
              onCancel={resume}
              discardLabel="放弃创建"
              onDiscard={onClose}
            />
          </ModalShell>
        ) : null
      }
    >
      <CreateForm
        busy={busy}
        error={error}
        invalid={invalid}
        request={request}
        submit={submit}
      >
        <DoulistCover
          disabled={busy}
          onBusy={setCoverPending}
          onChange={(cover) => update({ cover })}
        />
        <section class="atv-dl-fields">
          <label>
            <span>
              豆列名称<small>{draft.title.length} / 255</small>
            </span>
            <input
              ref={titleInput}
              aria-label="豆列名称"
              placeholder="给豆列起个名字"
              required
              maxLength={255}
              value={draft.title}
              onInput={(e) => update({ title: e.currentTarget.value })}
            />
            {draft.title.length > 255 && (
              <small role="alert">名称不能超过 255 个字符</small>
            )}
          </label>
          <label>
            <span>简介</span>
            <textarea
              placeholder="介绍一下这个豆列…"
              value={draft.about}
              onInput={(e) => update({ about: e.currentTarget.value })}
            />
          </label>
          <div class="atv-dl-row">
            <span>分类</span>
            <button
              class="atv-dl-tags"
              type="button"
              aria-label="选择分类"
              aria-haspopup="dialog"
              aria-expanded={!!anchor}
              onClick={(e) => setAnchor(anchor ? null : e.currentTarget)}
            >
              {draft.tags.length ? (
                draft.tags.map((t) => (
                  <span class="atv-interest-modal-tag" key={t}>
                    {t}
                  </span>
                ))
              ) : (
                <small>最多选择 4 个</small>
              )}
              <IconChevron />
            </button>
          </div>
          {anchor && (
            <Categories
              anchor={anchor}
              tags={draft.tags}
              close={closePicker}
              change={(tags) => update({ tags })}
            />
          )}
          <div class="atv-dl-row">
            <span>浏览权限</span>
            <DrawerSelect
              label="浏览权限"
              value={String(draft.private)}
              active={false}
              onChange={(value) => update({ private: value === "true" })}
            >
              <option value="false">所有人可见</option>
              <option value="true">仅自己可见</option>
            </DrawerSelect>
          </div>
        </section>
      </CreateForm>
    </ModalShell>
  );
};

type FormProps = {
  children: ComponentChildren;
  busy: boolean;
  error: string;
  invalid: boolean;
  request: () => boolean;
  submit: (close: () => void) => Promise<void>;
};
const CreateForm = ({
  children,
  busy,
  error,
  invalid,
  request,
  submit,
}: FormProps) => {
  const close = useModalClose();
  const leave = () => {
    if (!request()) {
      close();
    }
  };
  return (
    <>
      <header>
        <h2>创建豆列</h2>
        <ModalCloseButton ariaLabel="关闭" disabled={busy} onClick={leave} />
      </header>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit(close);
        }}
      >
        <fieldset disabled={busy}>
          <div class="atv-dl-body">{children}</div>
        </fieldset>
        <footer>
          <output>
            {error && <span role="alert">{error}</span>}
            {busy && <span class="atv-sr-only">正在创建豆列</span>}
          </output>
          <button
            type="button"
            class="atv-interest-modal-footer-text-button"
            disabled={busy}
            onClick={leave}
          >
            取消
          </button>
          <button
            type="submit"
            class="atv-interest-modal-footer-primary atv-busy-btn"
            aria-busy={busy}
            aria-label={busy ? "正在创建豆列" : undefined}
            disabled={busy || invalid}
          >
            <BusyButtonContent busy={busy} busyLabel="正在创建豆列">
              {error ? "重试" : "创建"}
            </BusyButtonContent>
          </button>
        </footer>
      </form>
    </>
  );
};
export { DoulistCreateModal };
