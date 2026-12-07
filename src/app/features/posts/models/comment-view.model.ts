import { MentionView } from '@shared/models/mention.model';

/**
 * UI projection of a server Comment, rendered by the inline comments section
 * of the post detail. Nesting follows the lazy tree: roots come from the
 * post's comments endpoint, direct replies from the replies endpoint of each
 * comment, one level per request.
 */
export interface CommentView {
  id: string;
  /** `null` for roots; the parent Comment's id for replies. */
  parentId: string | null;
  /** The comment body. Empty for tombstones. */
  text: string;
  /** Resolved mentions with UTF-16 offsets into `text`; empty on tombstones. */
  mentions?: MentionView[];
  /**
   * Whether this comment was removed and survives as a tombstone: rendered
   * without author or body, never replyable.
   */
  isRemoved: boolean;
  /** Empty when the comment is a tombstone. */
  authorId: string;
  authorName: string;
  /** Raw handle for the author's PublicProfile route; empty on tombstones. */
  authorUsername: string;
  authorAvatar: string;
  /** ISO publish date, rendered as relative time. */
  createdAt: string;
  /**
   * Direct replies of this comment, tombstones included: how many items the
   * replies endpoint will return for it.
   */
  replyCount: number;
}
