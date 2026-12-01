const ReaderArticleSkeleton = ({ label }: { label: string }) => (
  <>
    <output class="atv-screen-reader-only">{label}</output>
    <div aria-hidden="true" class="atv-reader-article-skeleton">
      <div>
        <span />
        <span />
        <span />
      </div>
      <div>
        <span />
        <span />
      </div>
    </div>
  </>
);

export { ReaderArticleSkeleton };
