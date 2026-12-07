import { MentionView } from '@shared/models/mention.model';
import { toMentionViews } from '@shared/utils/mention.utils';
import { CommentResponseDto } from '../models/comment.dto';
import { CommentView } from '../models/comment-view.model';

/**
 * Maps a server comment to the shared view model. A tombstone (`removedAt`
 * set) carries no body and no author, so the view model renders the honest
 * placeholder instead of inventing either.
 */
export function toCommentView(dto: CommentResponseDto): CommentView {
  const isRemoved = dto.removedAt !== null;

  return {
    id: dto.id,
    parentId: dto.parentId,
    text: dto.content ?? '',
    mentions: isRemoved ? [] : toMentionViews(dto.content, dto.mentions),
    isRemoved,
    authorId: dto.author?.id ?? '',
    authorName: dto.author?.displayName || dto.author?.username || '',
    authorUsername: dto.author?.username ?? '',
    authorAvatar: dto.author?.avatarUrl || '',
    createdAt: dto.createdAt,
    replyCount: dto.replyCount,
  };
}
