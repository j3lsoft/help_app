import { AuthUserDto } from '@features/auth/models/auth.dto';
import { PostResponseDto } from '../models/post.dto';
import {
  collectPostImages,
  postImageUrls,
  postMediaIds,
  toPostView,
} from './post-view.adapter';

describe('post-view.adapter', () => {
  const POST_DTO: PostResponseDto = {
    id: 'post-1',
    authorId: 'user-1',
    content: 'hello world',
    media: [
      {
        id: 'ref-1',
        mediaFileId: 'media-1',
        position: 0,
        publicUrl: 'https://storage.example.com/uploads/post.jpg',
        mimeType: 'image/jpeg',
      },
    ],
    author: { id: 'author-1', username: 'author', displayName: 'Author', avatarUrl: null },
    hashtags: [],
    mentions: [],
    status: 'published',
    createdAt: '2026-08-25T00:00:00Z',
    updatedAt: '2026-08-25T00:00:00Z',
    likeCount: 7,
    commentCount: 3,
    hasLiked: false,
    hasSaved: false,
  };

  const AUTHOR: AuthUserDto = {
    id: 'user-1',
    email: 'a@b.com',
    emailVerified: true,
    username: 'tester',
    displayName: 'Tester One',
    avatarUrl: 'https://cdn.example.com/avatar.png',
  };

  it('maps the embedded author over provided session data using server media urls', () => {
    const post = toPostView(POST_DTO, {
      author: AUTHOR,
      fallbackImageUrls: ['blob:image-src'],
    });

    expect(post).toEqual({
      id: 'post-1',
      // The embedded block has no avatar: the session author backstops it.
      userProfilePic: 'https://cdn.example.com/avatar.png',
      userName: 'Author',
      username: 'author',
      aboutPost: 'hello world',
      mentions: [],
      likeCount: 7,
      commentCount: 3,
      hasLiked: false,
      postSaved: false,
      postImages: ['https://storage.example.com/uploads/post.jpg'],
      createdAt: '2026-08-25T00:00:00Z',
    });
  });

  it('maps the embedded engagement as numbers, including the comment total', () => {
    const post = toPostView(POST_DTO, { author: AUTHOR });

    expect(post.likeCount).toBe(7);
    expect(post.hasLiked).toBeFalse();
    expect(post.commentCount).toBe(3);
    expect(post.postSaved).toBeFalse();

    const liked = toPostView(
      { ...POST_DTO, likeCount: 12000, hasLiked: true },
      { author: AUTHOR },
    );
    expect(liked.likeCount).toBe(12000);
    expect(liked.hasLiked).toBeTrue();
  });

  it('seeds the save flag from the server `hasSaved` mark', () => {
    const saved = toPostView({ ...POST_DTO, hasSaved: true }, { author: AUTHOR });
    expect(saved.postSaved).toBeTrue();
  });

  it('orders carousel urls by media position', () => {
    const dto: PostResponseDto = {
      ...POST_DTO,
      media: [
        {
          id: 'ref-2',
          mediaFileId: 'media-2',
          position: 1,
          publicUrl: 'https://cdn.example.com/second.jpg',
          mimeType: 'image/jpeg',
        },
        {
          id: 'ref-1',
          mediaFileId: 'media-1',
          position: 0,
          publicUrl: 'https://cdn.example.com/first.jpg',
          mimeType: 'image/jpeg',
        },
      ],
    };

    expect(postImageUrls(dto)).toEqual([
      'https://cdn.example.com/first.jpg',
      'https://cdn.example.com/second.jpg',
    ]);
  });

  it('falls back to local urls when publicUrl is missing', () => {
    const dto: PostResponseDto = {
      ...POST_DTO,
      media: [
        {
          id: 'ref-1',
          mediaFileId: 'media-1',
          position: 0,
          publicUrl: '',
          mimeType: 'image/jpeg',
        },
      ],
    };

    expect(postImageUrls(dto, ['blob:local'])).toEqual(['blob:local']);
  });

  it('falls back to username and an empty avatar when the embedded block is empty', () => {
    const emptyBlock = {
      ...POST_DTO,
      author: { id: 'user-1', username: '', displayName: '', avatarUrl: null },
    };
    const noAvatar = { ...AUTHOR, avatarUrl: null, displayName: null };
    const post = toPostView(emptyBlock, { author: noAvatar, fallbackImageUrls: 'blob:x' });
    expect(post.userName).toBe('tester');
    expect(post.userProfilePic).toBe('');

    const postNoAuthor = toPostView(emptyBlock, { author: null, fallbackImageUrls: 'blob:x' });
    expect(postNoAuthor.userName).toBe('You');
    expect(postNoAuthor.userProfilePic).toBe('');
  });

  it('maps null content to empty caption', () => {
    const post = toPostView(
      { ...POST_DTO, content: null },
      { author: AUTHOR, fallbackImageUrls: 'blob:x' },
    );
    expect(post.aboutPost).toBe('');
  });

  it('maps text-only posts with empty image url', () => {
    const textOnly = { ...POST_DTO, media: [] };
    const post = toPostView(textOnly, { author: AUTHOR, fallbackImageUrls: '' });
    expect(post.postImages).toEqual([]);
    expect(post.aboutPost).toBe('hello world');
  });

  it('returns the media file ids in carousel order for the edit payload', () => {
    const dto: PostResponseDto = {
      ...POST_DTO,
      media: [
        {
          id: 'ref-2',
          mediaFileId: 'media-2',
          position: 1,
          publicUrl: 'https://cdn.example.com/second.jpg',
          mimeType: 'image/jpeg',
        },
        {
          id: 'ref-1',
          mediaFileId: 'media-1',
          position: 0,
          publicUrl: 'https://cdn.example.com/first.jpg',
          mimeType: 'image/jpeg',
        },
      ],
    };

    expect(postMediaIds(dto)).toEqual(['media-1', 'media-2']);
  });

  it('projects a feed-shaped source, which carries no authorId nor hashtags', () => {
    const feedItem = {
      id: 'feed-1',
      content: 'feed post',
      status: 'published' as const,
      createdAt: '2026-09-01T00:00:00Z',
      updatedAt: '2026-09-01T00:00:00Z',
      media: [],
      author: { id: 'a1', username: 'alice', displayName: 'Alice', avatarUrl: null },
      likeCount: 3,
      hasLiked: false,
      hasSaved: false,
    };

    const post = toPostView(feedItem, { author: null, fallbackName: '' });
    expect(post.userName).toBe('Alice');
    expect(post.username).toBe('alice');
    expect(post.postImages).toEqual([]);
  });

  it('keeps an empty feed name instead of inventing one', () => {
    const emptyFeedAuthor = {
      id: 'feed-1',
      content: 'feed post',
      status: 'published' as const,
      createdAt: '2026-09-01T00:00:00Z',
      updatedAt: '2026-09-01T00:00:00Z',
      media: [],
      author: { id: 'a1', username: '', displayName: '', avatarUrl: null },
      likeCount: 3,
      hasLiked: false,
      hasSaved: false,
    };

    expect(toPostView(emptyFeedAuthor, { author: null, fallbackName: '' }).userName).toBe('');
  });

  it('collects ordered media refs across posts', () => {
    const second: PostResponseDto = {
      ...POST_DTO,
      id: 'post-2',
      media: [
        {
          id: 'ref-2',
          mediaFileId: 'media-2',
          position: 1,
          publicUrl: 'https://cdn.example.com/two-b.jpg',
          mimeType: 'image/jpeg',
        },
        {
          id: 'ref-3',
          mediaFileId: 'media-3',
          position: 0,
          publicUrl: 'https://cdn.example.com/two-a.jpg',
          mimeType: 'image/jpeg',
        },
      ],
    };
    const textOnly: PostResponseDto = { ...POST_DTO, id: 'post-3', media: [] };

    expect(collectPostImages([POST_DTO, second, textOnly])).toEqual([
      {
        postId: 'post-1',
        index: 0,
        image: 'https://storage.example.com/uploads/post.jpg',
      },
      { postId: 'post-2', index: 0, image: 'https://cdn.example.com/two-a.jpg' },
      { postId: 'post-2', index: 1, image: 'https://cdn.example.com/two-b.jpg' },
    ]);
  });
});
