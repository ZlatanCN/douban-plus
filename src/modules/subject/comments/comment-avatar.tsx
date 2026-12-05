import type { Comment } from "@/modules/subject/domain";
import { SafeImage } from "@/shared/components/common/safe-image";

type CommentAvatarProps = {
  className: string;
  comment: Pick<Comment, "avatar" | "cid" | "name">;
};

const CommentAvatar = ({ className, comment }: CommentAvatarProps) => (
  <div class={className} data-cid={comment.cid || undefined}>
    <SafeImage
      alt=""
      fallback={(comment.name || "?").slice(0, 1).toUpperCase()}
      src={comment.avatar}
    />
  </div>
);

export { CommentAvatar };
