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

  it('applies the save overlay flag over the server state', () => {
    const result = applyPostOverrides(
      BASE,
      overrides({
        engagement: new Map([['p1', { postSaved: true }]]),
      }),
    );
    expect(result?.postSaved).toBeTrue();
  });

  it('keeps the save flag false when the overlay un-saves without a count model', () => {
    const result = applyPostOverrides(
      { ...BASE, postSaved: true },
      overrides({
        engagement: new Map([['p1', { postSaved: false }]]),
      }),
    );
    expect(result?.postSaved).toBeFalse();
  });

  it('keeps the base like count while the overlay only carries the save state', () => {
    const result = applyPostOverrides(
      BASE,
      overrides({
        engagement: new Map([['p1', { postSaved: true }]]),
      }),
    );
    expect(result?.likeCount).toBe(10);
    expect(result?.hasLiked).toBeFalse();
  });
});
