type SettingsSkeletonRowsProps = {
  count: number;
  singleLine?: boolean;
  withAvatar?: boolean;
};

const SettingsSkeletonRows = ({
  count,
  singleLine = false,
  withAvatar = false,
}: SettingsSkeletonRowsProps) => (
  <>
    {Array.from({ length: count }, (_, row) => (
      <div aria-hidden="true" class="atv-settings-skeleton-row" key={row}>
        {withAvatar ? (
          <div class="atv-settings-skeleton-media">
            <span class="atv-skeleton-block atv-settings-skeleton-avatar" />
            <div class="atv-settings-skeleton-lines">
              <span class="atv-skeleton-block atv-settings-skeleton-line" />
              {singleLine ? null : (
                <span class="atv-skeleton-block atv-settings-skeleton-line is-short" />
              )}
            </div>
          </div>
        ) : (
          <div class="atv-settings-skeleton-lines">
            <span class="atv-skeleton-block atv-settings-skeleton-line" />
            {singleLine ? null : (
              <span class="atv-skeleton-block atv-settings-skeleton-line is-short" />
            )}
          </div>
        )}
        <span class="atv-skeleton-block atv-settings-skeleton-pill" />
      </div>
    ))}
  </>
);

export { SettingsSkeletonRows };
