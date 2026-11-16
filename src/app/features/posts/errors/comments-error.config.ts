import { ErrorMapConfig } from '../../../core/errors/error-map.interface';

export type CommentsErrorContext =
  | 'comments-load'
  | 'comment-create'
  | 'comment-delete';

const SESSION_EXPIRED_MESSAGE = 'Session expired. Please login again.';

/** Domain codes the comments endpoints answer with. */
const COMMENT_ERROR_CODES = {
  emptyContent: 'EMPTY_COMMENT_CONTENT',
  contentTooLong: 'COMMENT_CONTENT_TOO_LONG',
  notFound: 'COMMENT_NOT_FOUND',
  notOwned: 'COMMENT_NOT_OWNED',
  removed: 'COMMENT_REMOVED',
} as const;

export const COMMENTS_ERROR_MAP: Record<CommentsErrorContext, ErrorMapConfig> = {
  'comments-load': {
    byCode: {
      [COMMENT_ERROR_CODES.notFound]: 'This post no longer exists.',
    },
    byStatus: {
      400: 'Invalid comments request.',
      401: SESSION_EXPIRED_MESSAGE,
      404: 'This post no longer exists.',
      422: 'Could not load comments. Please try again.',
    },
    fallback: 'Failed to load comments. Please try again.',
  },
  'comment-create': {
    byCode: {
      [COMMENT_ERROR_CODES.emptyContent]: 'Write something before posting.',
      [COMMENT_ERROR_CODES.contentTooLong]:
        'Comments are limited to 2200 characters.',
      [COMMENT_ERROR_CODES.notFound]: 'That comment no longer exists.',
      [COMMENT_ERROR_CODES.removed]:
        'That comment was removed and cannot receive replies.',
    },
    byStatus: {
      401: SESSION_EXPIRED_MESSAGE,
      404: 'That comment no longer exists.',
      422: 'Check your comment and try again.',
    },
    fallback: 'Failed to post the comment. Please try again.',
  },
  'comment-delete': {
    byCode: {
      [COMMENT_ERROR_CODES.notFound]: 'This comment was already removed.',
      [COMMENT_ERROR_CODES.notOwned]: 'You can only delete your own comments.',
    },
    byStatus: {
      401: SESSION_EXPIRED_MESSAGE,
      403: 'You can only delete your own comments.',
      404: 'This comment was already removed.',
      422: 'This comment can no longer be deleted.',
    },
    fallback: 'Failed to delete the comment. Please try again.',
  },
};
