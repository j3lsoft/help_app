import { Post } from '../models/post-view.model';
import {
  EMPTY_POST_OVERRIDES,
  PostOverrides,
  applyPostOverrides,
} from './post-overrides.util';

const BASE: Post = {
  id: 'p1',
  userProfilePic: '',
  userName: 'Alice',
  username: 'alice',
  aboutPost: 'hello',
  likeCount: 10,
  postComments: '0',
  postSaves: '4',
  postSaved: false,
  postImages: ['a.png'],
  hasLiked: false,
};

function overrides(partial: Partial<PostOverrides>): PostOverrides {
  return { ...EMPTY_POST_OVERRIDES, ...partial };
}

describe('applyPostOverrides', () => {
  it('returns the post untouched when there are no overrides', () => {
    expect(applyPostOverrides(BASE, EMPTY_POST_OVERRIDES)).toEqual(BASE);
  });

  it('returns null for a tombstoned post', () => {
    const result = applyPostOverrides(
      BASE,
      overrides({ removedIds: new Set(['p1']) }),
    );
    expect(result).toBeNull();
  });

  it('applies an edited caption without touching the rest', () => {
    const result = applyPostOverrides(
      BASE,
      overrides({ contentPatches: new Map([['p1', 'edited']]) }),
    );
    expect(result?.aboutPost).toBe('edited');
    expect(result?.likeCount).toBe(10);
  });

  it('applies the like overlay as the absolute projected state', () => {
    const result = applyPostOverrides(
      BASE,
      overrides({
        engagement: new Map([['p1', { hasLiked: true, likeCount: 11 }]]),
      }),
    );
    expect(result?.hasLiked).toBeTrue();
    expect(result?.likeCount).toBe(11);
  });

  it('shows the overlay likeCount over a base that includes foreign likes', () => {
    // The settled like override keeps the number the Viewer is shown even
    // when a fresher base carries another user's like; the next authoritative
    // read re-seeds the base.
    const result = applyPostOverrides(
      { ...BASE, likeCount: 12 },
      overrides({
        engagement: new Map([['p1', { hasLiked: true, likeCount: 11 }]]),
      }),
    );
    expect(result?.likeCount).toBe(11);
  });

  it('applies the save flag and shifts the save count', () => {
    const result = applyPostOverrides(
      BASE,
      overrides({
        engagement: new Map([['p1', { postSaved: true, saveDelta: 1 }]]),
      }),
    );
    expect(result?.postSaved).toBeTrue();
    expect(result?.postSaves).toBe('5');
  });

  it('leaves abbreviated save counts intact instead of corrupting them', () => {
    const result = applyPostOverrides(
      { ...BASE, postSaves: '10k' },
      overrides({ engagement: new Map([['p1', { postSaved: true, saveDelta: 1 }]]) }),
    );
    expect(result?.postSaves).toBe('10k');
  });

  it('floors a decremented save count at zero', () => {
    const result = applyPostOverrides(
      { ...BASE, postSaves: '0' },
      overrides({ engagement: new Map([['p1', { postSaved: false, saveDelta: -1 }]]) }),
    );
    expect(result?.postSaves).toBe('0');
  });

  it('keeps the base like count while the overlay only carries the save state', () => {
    const result = applyPostOverrides(
      BASE,
      overrides({
        engagement: new Map([['p1', { postSaved: true, saveDelta: 1 }]]),
      }),
    );
    expect(result?.likeCount).toBe(10);
    expect(result?.hasLiked).toBeFalse();
  });
});
