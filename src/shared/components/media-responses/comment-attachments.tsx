import { useState } from "preact/hooks";

import { SafeImage } from "@/shared/components/common/safe-image";

const CommentAttachments = ({ images }: { images: string[] }) => {
  const [expandedImage, setExpandedImage] = useState<string | null>(null);

  return (
    <div class="atv-comment-attachments">
      {images.map((src, index) => {
        const expanded = expandedImage === src;
        const label = images.length === 1 ? "附图" : `第 ${index + 1} 张附图`;
        return (
          <div
            class="atv-comment-attachment"
            data-expanded={expanded}
            key={src}
          >
            <button
              aria-expanded={expanded}
              aria-label={`${expanded ? "收起" : "展开"}${label}`}
              class="atv-comment-attachment-toggle"
              onClick={() => setExpandedImage(expanded ? null : src)}
              type="button"
            >
              <SafeImage alt="" src={src} />
            </button>
          </div>
        );
      })}
    </div>
  );
};

export { CommentAttachments };
