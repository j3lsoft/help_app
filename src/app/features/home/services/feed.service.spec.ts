import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { EngagementStore } from '@features/posts/services/engagement.store';
import { LikesApiService } from '@features/posts/services/likes-api.service';
import { SavesApiService } from '@features/posts/services/saves-api.service';
import { FeedService } from './feed.service';
import { FeedApiService } from './feed-api.service';
import {
  FeedItemResponseDto,
  PaginatedFeedResponseDto,
} from '../models/feed.dto';

function makeFeedItem(id: string, overrides: Partial<FeedItemResponseDto> = {}): FeedItemResponseDto {
  return {
    id,
    content: `content ${id}`,
    hashtags: [],
    mentions: [],
    status: 'published',
    createdAt: '2026-10-20T10:00:00Z',
    updatedAt: '2026-10-20T10:00:00Z',
    likeCount: 7,
    commentCount: 3,
    hasLiked: false,
    hasSaved: false,
    media: [
      {
        id: `m-${id}`,
        mediaFileId: `f-${id}`,
        position: 0,
        publicUrl: `https://cdn.example.com/${id}.png`,
        mimeType: 'image/png',
      },
    ],
    author: {
      id: 'u1',
      username: 'alice',
      displayName: 'Alice Sierra',
      avatarUrl: null,
    },
    ...overrides,
  };
}

function makePage(
  items: FeedItemResponseDto[],
  nextCursor: string | null = null
): PaginatedFeedResponseDto {
  return { items, nextCursor };
}

describe('FeedService', () => {
  let service: FeedService;
  let api: jasmine.SpyObj<FeedApiService>;

  beforeEach(() => {
    api = jasmine.createSpyObj('FeedApiService', ['getFeed']);
    api.getFeed.and.returnValue(of(makePage([makeFeedItem('p1')])));

    TestBed.configureTestingModule({
      providers: [
        { provide: FeedApiService, useValue: api },
        {
          provide: LikesApiService,
          useValue: jasmine.createSpyObj('LikesApiService', [
            'like',
            'unlike',
            'getLikedPosts',
          ]),
        },
        {
          provide: SavesApiService,
          useValue: (() => {
            const spy = jasmine.createSpyObj('SavesApiService', [
              'save',
              'unsave',
              'getSavedPosts',
            ]);
            spy.save.and.returnValue(of({ hasSaved: true }));
            spy.unsave.and.returnValue(of(void 0));
            return spy;
          })(),
        },
      ],
    });
    service = TestBed.inject(FeedService);
  });

  it('should project feed items into view posts with the embedded author and like engagement', () => {
    service.refresh().subscribe();

    const post = service.posts()[0];
    expect(post.id).toBe('p1');
    expect(post.username).toBe('alice');
    expect(post.userName).toBe('Alice Sierra');
    expect(post.aboutPost).toBe('content p1');
    expect(post.postImages).toEqual(['https://cdn.example.com/p1.png']);
    expect(post.likeCount).toBe(7);
    expect(post.hasLiked).toBeFalse();
    expect(post.commentCount).toBe(3);
    expect(post.postSaved).toBeFalse();
  });

  it('should request the first page without cursor and track the next one', () => {
    api.getFeed.and.returnValue(of(makePage([makeFeedItem('p1')], 'cursor-2')));

    service.refresh().subscribe();

    expect(api.getFeed).toHaveBeenCalledWith({ limit: 20 });
    expect(service.hasMore()).toBeTrue();

    api.getFeed.and.returnValue(of(makePage([makeFeedItem('p2')])));
    service.loadMore().subscribe();

    expect(api.getFeed).toHaveBeenCalledWith({ limit: 20, cursor: 'cursor-2' });
    expect(service.posts().map((p) => p.id)).toEqual(['p1', 'p2']);
    expect(service.hasMore()).toBeFalse();
  });

  it('should anchor firstPageEndId to the last post of the first page only', () => {
    api.getFeed.and.returnValues(
      of(makePage([makeFeedItem('p1'), makeFeedItem('p2')], 'cursor-2')),
      of(makePage([makeFeedItem('p3'), makeFeedItem('p4')]))
    );

    service.refresh().subscribe();
    expect(service.firstPageEndId()).toBe('p2');

    service.loadMore().subscribe();
    expect(service.firstPageEndId()).toBe('p2');
    expect(service.posts().map((p) => p.id)).toEqual(['p1', 'p2', 'p3', 'p4']);
  });

  it('should update firstPageEndId on refresh and clear it on reset', () => {
    api.getFeed.and.returnValue(of(makePage([makeFeedItem('p1')])));
    service.refresh().subscribe();
    expect(service.firstPageEndId()).toBe('p1');

    api.getFeed.and.returnValue(of(makePage([])));
    service.refresh().subscribe();
    expect(service.firstPageEndId()).toBeNull();

    api.getFeed.and.returnValue(of(makePage([makeFeedItem('p9')])));
    service.refresh().subscribe();
    service.reset();
    expect(service.firstPageEndId()).toBeNull();
  });

  it('should project Mention offsets from code points into UTF-16 spans', () => {
    api.getFeed.and.returnValue(
      of(
        makePage([
          makeFeedItem('p1', {
            content: 'Hola 😀 @ana y @ana',
            mentions: [
              { userId: 'u2', username: 'ana', startOffset: 7, endOffset: 11 },
              { userId: 'u2', username: 'ana', startOffset: 14, endOffset: 18 },
            ],
          }),
        ])
      )
    );

    service.refresh().subscribe();

    expect(service.posts()[0].mentions).toEqual([
      { userId: 'u2', username: 'ana', startOffset: 8, endOffset: 12 },
      { userId: 'u2', username: 'ana', startOffset: 15, endOffset: 19 },
    ]);
  });

  it('should restart the first page once when a stale cursor is rejected with 422', () => {
    api.getFeed.and.returnValues(
      of(makePage([makeFeedItem('p1')], 'stale-cursor')),
      throwError(() => ({
        status: 422,
        code: 'INVALID_CURSOR',
        message: 'The provided cursor is not valid',
        handled: false,
      })),
      of(makePage([makeFeedItem('fresh')]))
    );

    service.refresh().subscribe();
    service.loadMore().subscribe();

    expect(api.getFeed.calls.allArgs()).toEqual([
      [{ limit: 20 }],
      [{ limit: 20, cursor: 'stale-cursor' }],
      [{ limit: 20 }],
    ]);
    expect(service.posts().map((post) => post.id)).toEqual(['fresh']);
    expect(service.hasMore()).toBeFalse();
  });

  it('should not request more pages once the cursor is exhausted', () => {
    service.refresh().subscribe();
    api.getFeed.calls.reset();

    service.loadMore().subscribe();

    expect(api.getFeed).not.toHaveBeenCalled();
  });

  it('should merge session-created posts on top and collapse duplicates', () => {
    const created = {
      id: 'mine',
      userProfilePic: '',
      userName: 'You',
      username: 'me',
      aboutPost: 'hello',
      postImages: [],
      hasLiked: false,
    };

    service.prependPost(created, 'u1');
    expect(service.posts()[0].id).toBe('mine');

    api.getFeed.and.returnValue(
      of(makePage([makeFeedItem('mine'), makeFeedItem('p1')]))
    );
    service.refresh().subscribe();

    expect(service.posts().map((p) => p.id)).toEqual(['mine', 'p1']);
    expect(service.createdPosts()[0].authorId).toBe('u1');
  });

  it('should expose the shared engagement store in its overrides', () => {
    service.refresh().subscribe();

    TestBed.inject(EngagementStore).toggleSave({ id: 'p1' });

    expect(service.posts()[0].postSaved).toBeTrue();
    expect(service.overrides().engagement.get('p1')?.postSaved).toBeTrue();
  });

  it('should expose edited content as an overlay for other lists', () => {
    service.refresh().subscribe();

    service.updatePostContent('p1', 'patched');

    expect(service.posts()[0].aboutPost).toBe('patched');
    expect(service.overrides().contentPatches.get('p1')).toBe('patched');
  });

  it('should tombstone a removed post and restore it on rollback', () => {
    api.getFeed.and.returnValue(
      of(makePage([makeFeedItem('p1'), makeFeedItem('p2')], 'cursor-2'))
    );
    service.refresh().subscribe();

    service.removePost('p1');

    expect(service.posts().map((p) => p.id)).toEqual(['p2']);
    expect(service.overrides().removedIds.has('p1')).toBeTrue();

    service.restorePost('p1');

    expect(service.posts().map((p) => p.id)).toEqual(['p1', 'p2']);
    expect(service.overrides().removedIds.has('p1')).toBeFalse();
  });

  it('should clear the fetched pages and every mutation on reset', () => {
    service.refresh().subscribe();
    TestBed.inject(EngagementStore).toggleSave({ id: 'p1' });
    service.updatePostContent('p1', 'patched');
    service.prependPost(
      { id: 'mine', userProfilePic: '', userName: 'You', username: 'me', aboutPost: '', postImages: [], hasLiked: false },
      'u1'
    );

    service.reset();

    expect(service.posts()).toEqual([]);
    expect(service.hasMore()).toBeFalse();
    expect(service.overrides().removedIds.size).toBe(0);
    expect(service.overrides().contentPatches.size).toBe(0);
    expect(service.overrides().engagement.size).toBe(0);
    expect(service.createdPosts()).toEqual([]);
  });
});
