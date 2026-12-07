import { toCommentView } from './comment-view.adapter';
import { CommentResponseDto } from '../models/comment.dto';

describe('comment-view.adapter', () => {
  const COMMENT_DTO: CommentResponseDto = {
    id: 'comment-1',
    parentId: null,
    content: 'Nice one...',
    mentions: [],
    author: {
      id: 'user-18',
      username: 'ishankhatri',
      displayName: 'Ishan Khatri',
      avatarUrl: 'https://cdn.example.com/ishan.png',
    },
    createdAt: '2026-11-15T10:00:00Z',
    removedAt: null,
    replyCount: 2,
  };

  it('maps the live comment with its author block', () => {
    expect(toCommentView(COMMENT_DTO)).toEqual({
      id: 'comment-1',
      parentId: null,
      text: 'Nice one...',
      mentions: [],
      isRemoved: false,
      authorId: 'user-18',
      authorName: 'Ishan Khatri',
      authorUsername: 'ishankhatri',
      authorAvatar: 'https://cdn.example.com/ishan.png',
      createdAt: '2026-11-15T10:00:00Z',
      replyCount: 2,
    });
  });

  it('prefers the username when the display name is missing', () => {
    const view = toCommentView({
      ...COMMENT_DTO,
      author: {
        id: 'user-18',
        username: 'ishankhatri',
        displayName: '',
        avatarUrl: null,
      },
    });
    expect(view.authorName).toBe('ishankhatri');
    expect(view.authorUsername).toBe('ishankhatri');
    expect(view.authorAvatar).toBe('');
  });

  it('maps a tombstone without inventing author or body', () => {
    const view = toCommentView({
      ...COMMENT_DTO,
      content: null,
      mentions: [],
      author: null,
      removedAt: '2026-11-15T12:00:00Z',
    });

    expect(view.isRemoved).toBeTrue();
    expect(view.text).toBe('');
    expect(view.authorId).toBe('');
    expect(view.authorName).toBe('');
    expect(view.authorUsername).toBe('');
    expect(view.authorAvatar).toBe('');
    expect(view.replyCount).toBe(2);
  });
});
