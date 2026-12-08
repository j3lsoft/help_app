import { TestBed } from '@angular/core/testing';
import { AppStorageService } from '@core/services/storage/app-storage.service';
import { MediaItem, POST_EDIT_STATE_NEUTRAL } from '../models/post-creation.model';
import {
  ComposerDraftService,
  DRAFT_MEDIA_SIZE_CAP_BYTES,
  DRAFT_TTL_MS,
} from './composer-draft.service';

describe('ComposerDraftService', () => {
  let service: ComposerDraftService;
  let storage: jasmine.SpyObj<AppStorageService>;

  function mediaItem(overrides: Partial<MediaItem> = {}): MediaItem {
    return {
      id: 'item-1',
      image: { src: 'data:image/jpeg;base64,abc', format: 'jpeg', origin: 'camera' },
      filter: 'grayscale(1)',
      edits: { ...POST_EDIT_STATE_NEUTRAL, brightness: 20 },
      pendingMediaId: 'uploaded-but-unpublished',
      ...overrides,
    };
  }

  function storedDraft(): {
    caption: string;
    media: { id: string; image: { src: string } }[];
    savedAt: number;
    viewerId: string | null;
  } {
    const [, raw] = storage.setString.calls.mostRecent().args;
    return JSON.parse(raw);
  }

  beforeEach(() => {
    storage = jasmine.createSpyObj<AppStorageService>('AppStorageService', [
      'getString',
      'setString',
      'remove',
    ]);
    storage.getString.and.resolveTo(null);
    storage.setString.and.resolveTo();
    storage.remove.and.resolveTo();

    TestBed.configureTestingModule({
      providers: [{ provide: AppStorageService, useValue: storage }],
    });
    service = TestBed.inject(ComposerDraftService);
  });

  it('persists caption, image, filter and edits but never pendingMediaId', async () => {
    await service.save('hello', [mediaItem()], 'viewer-1');

    const draft = storedDraft();
    expect(draft.caption).toBe('hello');
    expect(draft.media.length).toBe(1);
    expect(draft.media[0].image.src).toBe('data:image/jpeg;base64,abc');
    expect(draft.media[0].id).toBe('item-1');
    expect(JSON.stringify(draft)).not.toContain('uploaded-but-unpublished');
  });

  it('keeps blob media in memory but not in storage', async () => {
    await service.save(
      'blob caption',
      [
        mediaItem({ id: 'blob-1', image: { src: 'blob:x', format: 'jpeg', origin: 'web' } }),
      ],
      'viewer-1'
    );

    expect(storedDraft().media).toEqual([]);

    const restored = await service.load('viewer-1');
    expect(restored?.media.map((item) => item.id)).toEqual(['blob-1']);
    expect(restored?.fromStorage).toBeFalse();
  });

  it('drops the heaviest images first when media exceeds the size cap', async () => {
    const heavy = mediaItem({
      id: 'heavy',
      image: {
        src: 'data:image/jpeg;base64,' + 'a'.repeat(DRAFT_MEDIA_SIZE_CAP_BYTES - 1024),
        format: 'jpeg',
        origin: 'camera',
      },
    });
    const light = mediaItem({
      id: 'light',
      image: {
        src: 'data:image/jpeg;base64,' + 'b'.repeat(1024),
        format: 'jpeg',
        origin: 'camera',
      },
    });

    await service.save('two images', [heavy, light], 'viewer-1');

    expect(storedDraft().media.map((item) => item.id)).toEqual(['light']);
  });

  it('persists caption only when no image fits', async () => {
    const giant = mediaItem({
      id: 'giant',
      image: {
        src: 'data:image/jpeg;base64,' + 'a'.repeat(DRAFT_MEDIA_SIZE_CAP_BYTES + 1),
        format: 'jpeg',
        origin: 'camera',
      },
    });

    await service.save('caption survives', [giant], 'viewer-1');

    const draft = storedDraft();
    expect(draft.caption).toBe('caption survives');
    expect(draft.media).toEqual([]);
  });

  it('drops a draft older than the TTL', async () => {
    const now = Date.now();
    spyOn(Date, 'now').and.returnValue(now);
    await service.save('old', [mediaItem()], 'viewer-1');
    const raw = JSON.stringify(storedDraft());
    storage.getString.and.resolveTo(raw);

    // A new instance would not have the memory copy; simulate a reload.
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [{ provide: AppStorageService, useValue: storage }],
    });
    const reloaded = TestBed.inject(ComposerDraftService);

    (Date.now as jasmine.Spy).and.returnValue(now + DRAFT_TTL_MS + 1);
    expect(await reloaded.load('viewer-1')).toBeNull();
    expect(storage.remove).toHaveBeenCalled();
  });

  it('discards a stored draft that belongs to another Viewer', async () => {
    await service.save('another session', [mediaItem()], 'viewer-2');
    const raw = JSON.stringify(storedDraft());
    storage.getString.and.resolveTo(raw);
    storage.remove.calls.reset();

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [{ provide: AppStorageService, useValue: storage }],
    });
    const reloaded = TestBed.inject(ComposerDraftService);

    expect(await reloaded.load('viewer-1')).toBeNull();
    expect(storage.remove).toHaveBeenCalled();
  });

  it('drops the in-memory draft when another Viewer asks for it', async () => {
    await service.save('private', [mediaItem()], 'viewer-2');

    expect(await service.load('viewer-1')).toBeNull();
    expect(await service.load('viewer-2')).toBeNull();
  });

  it('clears the stored draft on discard', async () => {
    await service.save('bye', [mediaItem()], 'viewer-1');
    await service.clear();

    expect(storage.remove).toHaveBeenCalled();
    expect(await service.load('viewer-1')).toBeNull();
  });

  it('clears memory and storage on session reset', async () => {
    await service.save('logout', [mediaItem()], 'viewer-1');
    storage.remove.calls.reset();

    service.reset();

    // The removal is queued; flush the write queue through a no-op save.
    await service.save('', [], 'viewer-1');
    expect(storage.remove).toHaveBeenCalled();
    expect(await service.load('viewer-1')).toBeNull();
  });
});
