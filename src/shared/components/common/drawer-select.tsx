import type { ComponentChildren } from "preact";

import { IconChevron } from "./icons";

const DrawerSelect = ({
  active,
  children,
  disabled,
  label,
  onChange,
  value,
}: {
  active: boolean;
  children: ComponentChildren;
  disabled?: boolean;
  label: string;
  onChange: (value: string) => void;
  value: string;
}) => (
  <span class="atv-drawer-select">
    <select
      aria-label={label}
      data-active={active ? "" : undefined}
      disabled={disabled}
      onChange={(event) => onChange(event.currentTarget.value)}
      value={value}
    >
      {children}
    </select>
    <IconChevron />
  </span>
);

export { DrawerSelect };
