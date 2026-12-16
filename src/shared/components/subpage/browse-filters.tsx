type BrowseFilterOption = {
  href: string;
  label: string;
  value?: string;
};

type BrowseFilterGroupProps<T extends BrowseFilterOption> = {
  isSelected: (option: T) => boolean;
  listClassName?: string;
  locked: boolean;
  onNavigate: (event: MouseEvent, option: T) => void;
  optionClassName: string;
  options: readonly T[];
  title: string;
};

const BrowseFilterGroup = <T extends BrowseFilterOption>({
  isSelected,
  listClassName,
  locked,
  onNavigate,
  optionClassName,
  options,
  title,
}: BrowseFilterGroupProps<T>) => {
  if (options.length === 0) {
    return null;
  }
  return (
    <section>
      <h2>{title}</h2>
      <div class={listClassName}>
        {options.map((option) => {
          const selected = isSelected(option);
          return (
            <a
              aria-current={selected ? "page" : undefined}
              aria-disabled={locked ? "true" : undefined}
              class={`${optionClassName}${selected ? " is-active" : ""}`}
              href={option.href}
              key={option.value ?? option.href}
              onClick={(event) => onNavigate(event, option)}
            >
              {option.label}
            </a>
          );
        })}
      </div>
    </section>
  );
};

type BrowseFiltersProps<T extends BrowseFilterOption> = {
  ariaLabel: string;
  className: string;
  isSelected: (option: T) => boolean;
  listClassName?: string;
  locked: boolean;
  onNavigate: (event: MouseEvent, option: T) => void;
  scoreOptionClassName: string;
  scores: readonly T[];
  sortOptionClassName: string;
  sorts: readonly T[];
};

const BrowseFilters = <T extends BrowseFilterOption>({
  ariaLabel,
  className,
  isSelected,
  listClassName,
  locked,
  onNavigate,
  scoreOptionClassName,
  scores,
  sortOptionClassName,
  sorts,
}: BrowseFiltersProps<T>) => (
  <aside aria-label={ariaLabel} class={className}>
    <BrowseFilterGroup
      isSelected={isSelected}
      {...(listClassName ? { listClassName } : {})}
      locked={locked}
      onNavigate={onNavigate}
      optionClassName={sortOptionClassName}
      options={sorts}
      title="排序"
    />
    <BrowseFilterGroup
      isSelected={isSelected}
      {...(listClassName ? { listClassName } : {})}
      locked={locked}
      onNavigate={onNavigate}
      optionClassName={scoreOptionClassName}
      options={scores}
      title="评分"
    />
  </aside>
);

export { BrowseFilters };
