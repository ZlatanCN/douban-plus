const ReaderArticleSkeleton = ({ label }: { label: string }) => (
  <>
    <output class="atv-sr-only">{label}</output>
    <div aria-hidden="true" class="atv-reader-article-skeleton">
      <div>
        <span class="atv-skeleton-block" />
        <span class="atv-skeleton-block" />
        <span class="atv-skeleton-block" />
      </div>
      <div>
        <span class="atv-skeleton-block" />
        <span class="atv-skeleton-block" />
      </div>
    </div>
  </>
);

export { ReaderArticleSkeleton };
