import { Injectable, inject } from '@angular/core';
import { AppStorageService } from '@core/services/storage/app-storage.service';
import { registerSessionScoped } from '@core/services/session/session-scoped';
import {
  MediaItem,
  POST_EDIT_STATE_NEUTRAL,
  PostEditState,
  SelectedPostImage,
} from '../models/post-creation.model';

/** Local key for the Composer draft. Never holds tokens or user identity. */
const DRAFT_STORAGE_KEY = 'COMPOSER_DRAFT';

/** A draft older than this is dropped the next time the Composer opens. */
export const DRAFT_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/** Approximate serialized budget for persisted media (caption is always kept). */
export const DRAFT_MEDIA_SIZE_CAP_BYTES = 4 * 1024 * 1024;

interface PersistedDraftMedia {
  id: string;
  image: SelectedPostImage;
  filter: string;
  edits: PostEditState;
}

interface PersistedDraft {
  caption: string;
  media: PersistedDraftMedia[];
  savedAt: number;
  /** Viewer the draft belongs to; a draft from another session is discarded. */
  viewerId: string | null;
}

/** A Composer draft ready to be replayed into the form and media grid. */
export interface ComposerDraft {
  caption: string;
  media: MediaItem[];
  savedAt: number;
  /** True when it was read back from storage instead of this session's memory. */
  fromStorage: boolean;
}

function isBlobUrl(src: string): boolean {
  return src.startsWith('blob:');
}

function isPersistedDraft(value: unknown): value is PersistedDraft {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const draft = value as Record<string, unknown>;
  return (
    typeof draft['caption'] === 'string' &&
    typeof draft['savedAt'] === 'number' &&
    Array.isArray(draft['media'])
  );
}

function belongsToViewer(
  draft: PersistedDraft,
  viewerId: string | null
): boolean {
  return viewerId !== null && draft.viewerId === viewerId;
}

function isPersistedMedia(value: unknown): value is PersistedDraftMedia {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const media = value as Record<string, unknown>;
  const image = media['image'] as Record<string, unknown> | undefined;
  return (
    !!image &&
    typeof image['src'] === 'string' &&
    typeof image['format'] === 'string' &&
    typeof image['origin'] === 'string'
  );
}

/**
 * Keeps the Composer draft across navigations and reloads.
 *
 * - The caption is always persisted.
 * - Media keeps its image src, Filter and Edits, but never `pendingMediaId`:
 *   an uploaded-but-unpublished media id is not valid for a later session.
 * - `blob:` images live only in memory (the URL dies with the page), so they
 *   survive leaving the Composer but not a reload.
 * - Persisted media is capped by serialized size, dropping the heaviest
 *   images first; if none fit, only the caption is written.
 * - Drafts expire after {@link DRAFT_TTL_MS}.
 * - Each draft carries the Viewer id that wrote it and is only restored for
 *   that same Viewer: a stale draft from another session is discarded.
 *
 * The store is session-scoped: a logout clears both the memory copy and the
 * stored value through the ADR 0012 seam. The Viewer tag covers the case
 * where the service was never instantiated during that logout.
 */
@Injectable({
  providedIn: 'root',
})
export class ComposerDraftService {
  private readonly storage = inject(AppStorageService);

  /** Full draft of this session, including `blob:` media that cannot persist. */
  private memoryDraft: PersistedDraft | null = null;
  /** Serializes storage writes so an older save can never overwrite a newer one. */
  private writeQueue: Promise<void> = Promise.resolve();

  constructor() {
    registerSessionScoped(this);
  }

  /**
   * Stores the current Composer state. Callers do not await it: autosave runs
   * on every change and failures are already swallowed by AppStorageService.
   */
  save(
    caption: string,
    items: readonly MediaItem[],
    viewerId: string | null
  ): Promise<void> {
    const media = items.map((item) => this.toPersistedMedia(item));
    const draft: PersistedDraft = {
      caption,
      media,
      savedAt: Date.now(),
      viewerId,
    };
    this.memoryDraft =
      caption.trim().length > 0 || media.length > 0 ? draft : null;

    const persistedMedia = this.fitMediaUnderCap(media);
    if (caption.trim().length === 0 && persistedMedia.length === 0) {
      return this.enqueueWrite(() => this.storage.remove(DRAFT_STORAGE_KEY));
    }

    const persisted: PersistedDraft = {
      caption,
      media: persistedMedia,
      savedAt: draft.savedAt,
      viewerId,
    };
    return this.enqueueWrite(() =>
      this.storage.setString(DRAFT_STORAGE_KEY, JSON.stringify(persisted))
    );
  }

  /**
   * Returns the draft to restore, or null when there is none (or it expired).
   * This session's memory copy wins so `blob:` media survives navigation.
   */
  async load(viewerId: string | null): Promise<ComposerDraft | null> {
    const memory = this.memoryDraft;
    if (memory) {
      if (this.isExpired(memory)) {
        this.memoryDraft = null;
      } else if (belongsToViewer(memory, viewerId)) {
        return this.toDraft(memory, false);
      } else {
        this.memoryDraft = null;
      }
    }

    const raw = await this.storage.getString(DRAFT_STORAGE_KEY);
    if (!raw) {
      return null;
    }

    try {
      const parsed: unknown = JSON.parse(raw);
      if (
        !isPersistedDraft(parsed) ||
        this.isExpired(parsed) ||
        !belongsToViewer(parsed, viewerId)
      ) {
        // A draft from another Viewer's session must never come back.
        await this.clear();
        return null;
      }
      return this.toDraft(parsed, true);
    } catch {
      await this.clear();
      return null;
    }
  }

  /** Explicit discard or successful publish: no draft remains. */
  clear(): Promise<void> {
    this.memoryDraft = null;
    return this.enqueueWrite(() => this.storage.remove(DRAFT_STORAGE_KEY));
  }

  /** SessionScoped: logout drops this Viewer's draft on every logout path. */
  reset(): void {
    this.memoryDraft = null;
    void this.enqueueWrite(() => this.storage.remove(DRAFT_STORAGE_KEY));
  }

  private isExpired(draft: PersistedDraft): boolean {
    return Date.now() - draft.savedAt > DRAFT_TTL_MS;
  }

  private toPersistedMedia(item: MediaItem): PersistedDraftMedia {
    return {
      id: item.id,
      image: { ...item.image },
      filter: item.filter,
      edits: { ...item.edits },
    };
  }

  /**
   * Keeps media under the serialized budget, dropping the heaviest first.
   * `blob:` images are excluded: they cannot be reloaded anyway.
   */
  private fitMediaUnderCap(
    media: readonly PersistedDraftMedia[]
  ): PersistedDraftMedia[] {
    const candidates = media
      .filter((item) => !isBlobUrl(item.image.src))
      .map((item) => ({ item, size: JSON.stringify(item).length }));

    let total = candidates.reduce((sum, candidate) => sum + candidate.size, 0);
    const dropped = new Set<string>();
    for (const candidate of [...candidates].sort((a, b) => b.size - a.size)) {
      if (total <= DRAFT_MEDIA_SIZE_CAP_BYTES) {
        break;
      }
      dropped.add(candidate.item.id);
      total -= candidate.size;
    }

    return candidates
      .filter((candidate) => !dropped.has(candidate.item.id))
      .map((candidate) => candidate.item);
  }

  private toDraft(draft: PersistedDraft, fromStorage: boolean): ComposerDraft {
    return {
      caption: draft.caption,
      savedAt: draft.savedAt,
      fromStorage,
      media: draft.media.filter(isPersistedMedia).map((media, index) => ({
        id: media.id || `draft-${index}`,
        image: media.image,
        filter: media.filter ?? '',
        edits: { ...POST_EDIT_STATE_NEUTRAL, ...media.edits },
        pendingMediaId: null,
      })),
    };
  }

  private enqueueWrite(write: () => Promise<void>): Promise<void> {
    this.writeQueue = this.writeQueue.then(write, write);
    return this.writeQueue;
  }
}
