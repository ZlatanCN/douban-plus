import { useEffect, useId, useRef, useState } from "preact/hooks";

import { IconChevron } from "@/shared/components/common/icons";

import type { AreaCodeEntry } from "./area-codes";
import { AREA_CODES, DEFAULT_AREA_CODE, filterAreaCodes } from "./area-codes";

type AreaCodePickerProps = {
  areaCode: string;
  areaIso?: string | undefined;
  disabled?: boolean;
  onSelect: (code: string, iso: string) => void;
};

const AreaCodePicker = ({
  areaCode,
  areaIso,
  disabled,
  onSelect,
}: AreaCodePickerProps) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const listboxId = useId();

  const matches = filterAreaCodes(query);
  const resolveActive = (): AreaCodeEntry => {
    if (areaIso) {
      const byIso = AREA_CODES.find((entry) => entry.iso === areaIso);
      if (byIso) {
        return byIso;
      }
    }
    return (
      AREA_CODES.find((entry) => entry.code === areaCode) ?? DEFAULT_AREA_CODE
    );
  };
  const activeEntry = resolveActive();

  useEffect(() => {
    if (!open) {
      return;
    }
    searchRef.current?.focus();

    const doc = containerRef.current?.ownerDocument ?? document;
    const handlePointerDown = (event: Event) => {
      const { target } = event;
      if (target instanceof Node && !containerRef.current?.contains(target)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        setOpen(false);
      }
    };
    doc.addEventListener("pointerdown", handlePointerDown, true);
    doc.addEventListener("keydown", handleKeyDown, true);
    return () => {
      doc.removeEventListener("pointerdown", handlePointerDown, true);
      doc.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [open]);

  return (
    <div class="atv-login-area-wrap" ref={containerRef}>
      <button
        aria-controls={listboxId}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={`选择国家或地区区号，当前 ${activeEntry.name} ${areaCode}`}
        class="atv-login-area-trigger"
        disabled={disabled}
        onClick={() => {
          setQuery("");
          setOpen((current) => !current);
        }}
        type="button"
      >
        <span>{areaCode}</span>
        <IconChevron width={10} />
      </button>

      {open ? (
        <div class="atv-login-area-popover">
          <div class="atv-login-area-search-wrap">
            <input
              aria-label="搜索国家或地区区号"
              class="atv-login-area-search"
              onInput={(event) => setQuery(event.currentTarget.value)}
              placeholder="搜索国家/地区或区号"
              ref={searchRef}
              type="search"
              value={query}
            />
          </div>
          <div
            aria-label="国家或地区区号列表"
            class="atv-login-area-list"
            id={listboxId}
            // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- Searchable country picker popover cannot use native select.
            role="listbox"
          >
            {matches.length === 0 ? (
              <div class="atv-login-area-empty">未找到匹配的地区区号</div>
            ) : (
              matches.map((entry) => {
                const selected = entry.iso === activeEntry.iso;
                return (
                  <button
                    aria-selected={selected}
                    class="atv-login-area-option"
                    key={entry.iso}
                    onClick={() => {
                      onSelect(entry.code, entry.iso);
                      setOpen(false);
                    }}
                    // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- Custom option row holds region label and numeric dial code.
                    role="option"
                    type="button"
                  >
                    <span>
                      {entry.name} ({entry.iso})
                    </span>
                    <span class="atv-login-area-code">{entry.code}</span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
};

export { AreaCodePicker };
