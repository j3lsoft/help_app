import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
} from '@angular/forms';
import { Router } from '@angular/router';
import {
  AlertController,
  IonContent,
  IonIcon,
  IonModal,
  IonSpinner,
  IonText,
  IonTextarea,
  ToastController,
  ViewWillLeave,
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
  cameraOutline,
  close,
  imageOutline,
} from 'ionicons/icons';
import {
  Subject,
} from 'rxjs';
import { CameraService } from '@core/services/camera/camera.service';
import { LoggerService } from '@core/services/logger.service';
import { NotificationService } from '@core/services/notification.service';
import { MediaUpload } from '@core/services/media/upload/services/media-upload.service';
import { clearServerFieldErrors } from '@core/utils/server-validation-errors.utils';
import { handleInlineFormError } from '@core/utils/form-error-handler.utils';
import { AuthService } from '@features/auth/services/auth.service';
import { ProfileApiService } from '@features/profile/services/profile-api.service';
import { FeedService } from '@features/home/services/feed.service';
import { BackHeaderComponent } from '@shared/components/back-header/back-header.component';
import { MentionHighlightComponent } from '@shared/components/mention-highlight/mention-highlight.component';
import { MentionSuggestion } from '@shared/models/mention.model';
import {
  HASHTAG_LIMIT,
  completeHashtag,
  countHashtags,
  currentHashtagQuery,
  hashtagSuggestions as hashtagSuggestionsPipeline,
} from '@shared/utils/hashtag.utils';
import {
  completeMention,
  mentionSuggestions,
  readMentionQuery,
  restoreMentionFocus,
} from '@shared/utils/mention.utils';
import { ErrorFacade } from 'src/app/core/errors/facades/error.facade';
import { POST_ERROR_MAP } from '../../errors/post-error.config';
import { PostsApiService } from '../../services/posts-api.service';
import { DeviceGalleryService } from '../../services/device-gallery.service';
import { PostCreationService } from '../../services/post-creation.service';
import {
  ComposerDraft,
  ComposerDraftService,
} from '../../services/composer-draft.service';
import {
  PostPublishError,
  PostPublishService,
  PublishStage,
} from '../../services/post-publish.service';
import { toPostView } from '../../adapters/post-view.adapter';
import { PhotoEditorComponent } from '../../components/photo-editor/photo-editor.component';
import { MediaGridComponent } from '../../components/media-grid/media-grid.component';
import { MediaItem } from '../../models/post-creation.model';
import { SocialUserAvatarComponent } from '@shared/components/social-user-avatar/social-user-avatar.component';
export const CAPTION_MAX_LENGTH = 2200;

/** One row of the caption autocomplete: a Hashtag or a Mention. */
export interface CaptionSuggestion {
  id: string;
  kind: 'hashtag' | 'mention';
  hashtag?: string;
  user?: MentionSuggestion;
}

/** Counts Content the way the backend does: Unicode code points, not UTF-16. */
export function contentLengthValidator(
  control: AbstractControl
): ValidationErrors | null {
  const value = control.value as string | null | undefined;
  const actualLength = value ? [...value].length : 0;
  return actualLength > CAPTION_MAX_LENGTH
    ? {
        maxlength: {
          requiredLength: CAPTION_MAX_LENGTH,
          actualLength,
        },
      }
    : null;
}

@Component({
  selector: 'app-composer',
  templateUrl: './composer.page.html',
  styleUrls: ['./composer.page.scss'],
  imports: [
    BackHeaderComponent,
    IonContent,
    IonIcon,
    IonModal,
    IonSpinner,
    IonText,
    IonTextarea,
    MediaGridComponent,
    PhotoEditorComponent,
    MentionHighlightComponent,
    ReactiveFormsModule,
    SocialUserAvatarComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ComposerPage implements ViewWillLeave {
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);
  private readonly logger = inject(LoggerService);
  private readonly deviceGallery = inject(DeviceGalleryService);
  private readonly camera = inject(CameraService);
  private readonly mediaUpload = inject(MediaUpload);
  readonly postCreation = inject(PostCreationService);
  private readonly postPublish = inject(PostPublishService);
  private readonly postsApi = inject(PostsApiService);
  private readonly profileApi = inject(ProfileApiService);
  private readonly errorFacade = inject(ErrorFacade);
  private readonly notification = inject(NotificationService);
  private readonly auth = inject(AuthService);
  private readonly feed = inject(FeedService);
  private readonly alertController = inject(AlertController);
  private readonly toastController = inject(ToastController);
  private readonly draftStore = inject(ComposerDraftService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly elementRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private ariaSyncToken = 0;

  readonly currentUser = this.auth.currentUser;
  readonly viewerAvatar = computed(() => this.auth.currentUser()?.avatarUrl ?? '');
  readonly viewerInitial = computed(() => {
    const user = this.auth.currentUser();
    const name = (user?.displayName || user?.username || '').trim();
    return (name.charAt(0) || '•').toUpperCase();
  });

  readonly isEditorOpen = signal(false);
  readonly isSelecting = signal(false);
  readonly isPublishing = signal(false);
  readonly publishStage = signal<PublishStage | null>(null);
  readonly uploadProgress = signal(0);
  /** Per-file life: progress 0..100 keyed by MediaItem.id. */
  readonly itemProgress = signal<Record<string, number>>({});
  /** Per-file stage keyed by MediaItem.id. */
  readonly itemStatus = signal<Record<string, 'baking' | 'uploading' | 'creating' | 'done'>>({});
  private publishedSuccessfully = false;
  /** True once an autosaved draft may be written (never before the restore). */
  private readonly draftReady = signal(false);
  readonly draftRestored = signal(false);

  /** Count of media items while publishing (text-only posts use 0 for overlay branch). */
  readonly publishingMediaCount = computed(() =>
    this.isPublishing() ? this.postCreation.mediaItems().length : 0
  );

  /** Media files whose upload already finished, for the "Uploading 2/3…" label. */
  readonly uploadedMediaCount = computed(() => {
    const statuses = this.itemStatus();
    return this.postCreation
      .mediaItems()
      .filter((item) => statuses[item.id] === 'done').length;
  });

  /**
   * Human-readable stage announced to assistive tech. Deliberately excludes
   * the upload percentage so it only changes when the stage (or file count)
   * does, not on every progress tick.
   */
  readonly publishStageLabel = computed(() => {
    if (!this.isPublishing()) {
      return '';
    }
    switch (this.publishStage()) {
      case 'baking':
        return 'Preparing media…';
      case 'uploading':
        return `Uploading ${this.uploadedMediaCount()}/${this.postCreation.mediaItems().length}…`;
      case 'creating':
        return 'Creating post…';
      default:
        return 'Publishing…';
    }
  });

  /** Header label: the percentage is reserved for the upload stage. */
  readonly publishHeaderLabel = computed(() => {
    const label = this.publishStageLabel();
    return this.publishStage() === 'uploading'
      ? `${label} ${this.uploadProgress()}%`
      : label;
  });

  readonly form = this.fb.nonNullable.group({
    caption: ['', [contentLengthValidator]],
  });

  private readonly contentSignal = signal(this.form.getRawValue());
  /** Draft text for the inline mention highlighter. */
  readonly draftText = computed(() => this.contentSignal().caption);

  readonly captionMaxLength = CAPTION_MAX_LENGTH;
  /** Content length in code points, the unit the backend counts. */
  readonly captionLength = computed(() => [...this.contentSignal().caption].length);
  readonly captionCounterTone = computed<'muted' | 'warn' | 'danger'>(() => {
    const length = this.captionLength();
    if (length > CAPTION_MAX_LENGTH) {
      return 'danger';
    }
    return length >= CAPTION_MAX_LENGTH * 0.9 ? 'warn' : 'muted';
  });
  /** Announced only when the counter crosses a threshold, not per keystroke. */
  readonly captionCounterAnnouncement = signal('');
  private counterZone: 'muted' | 'warn' | 'danger' = 'muted';

  /** Re-runs the error computeds when the caption control changes status. */
  private readonly captionEvents = toSignal(
    this.form.controls.caption.events,
    { initialValue: null }
  );
  /**
   * Client-side caption errors only: a `serverError` is cleared on the next
   * submit, so it must not leave the Post button permanently disabled.
   */
  private readonly hasBlockingCaptionError = computed(() => {
    this.captionEvents();
    const errors = this.form.controls.caption.errors;
    if (!errors) {
      return false;
    }
    return Object.keys(errors).some(
      (key) => key !== 'serverError' && key !== 'serverErrorMeta'
    );
  });

  /** First caption problem to show under the textarea, if any. */
  readonly captionErrorMessage = computed<string | null>(() => {
    this.captionEvents();
    const errors = this.form.controls.caption.errors;
    if (!errors) {
      return null;
    }
    const maxlength = errors['maxlength'] as
      | { actualLength?: number }
      | undefined;
    if (maxlength) {
      const actual =
        maxlength.actualLength ??
        [...(this.form.controls.caption.value ?? '')].length;
      return `Your post is ${actual} characters. Trim it to ${CAPTION_MAX_LENGTH.toLocaleString('en-US')} or fewer.`;
    }
    const serverError = errors['serverError'];
    if (typeof serverError === 'string' && serverError.length > 0) {
      return serverError;
    }
    return null;
  });

  /** Hashtag completions for the `#partial` being typed at the caret. */
  readonly hashtagSuggestions = signal<readonly string[]>([]);
  readonly hashtagLimit = HASHTAG_LIMIT;
  readonly hashtagCount = computed(() =>
    countHashtags(this.contentSignal().caption)
  );
  readonly overHashtagLimit = computed(
    () => this.hashtagCount() > HASHTAG_LIMIT
  );

  /** Usernames matching the `@prefix` being typed at the caret. */
  readonly mentionSuggestions = signal<readonly MentionSuggestion[]>([]);

  /** Hashtags first, mentions after: one listbox backs both. */
  readonly captionSuggestions = computed<readonly CaptionSuggestion[]>(() => [
    ...this.hashtagSuggestions().map((hashtag, index) => ({
      id: `hashtag-${index}-${hashtag}`,
      kind: 'hashtag' as const,
      hashtag,
    })),
    ...this.mentionSuggestions().map((user) => ({
      id: `mention-${user.id}`,
      kind: 'mention' as const,
      user,
    })),
  ]);

  readonly suggestionsDismissed = signal(false);
  readonly activeSuggestionIndex = signal(-1);
  readonly suggestionsOpen = computed(
    () =>
      !this.suggestionsDismissed() && this.captionSuggestions().length > 0
  );
  readonly activeSuggestionId = computed(() => {
    const index = this.activeSuggestionIndex();
    return this.suggestionsOpen() &&
      index >= 0 &&
      index < this.captionSuggestions().length
      ? `composer-suggestion-${index}`
      : null;
  });

  private readonly hashtagQueryChange = new Subject<string | null>();
  private readonly mentionQueryChange = new Subject<string | null>();
  /** Caret shared by hashtag and mention completion. */
  private captionCaret: number | null = null;

  readonly canPublish = computed(() => {
    if (this.isPublishing() || this.hasBlockingCaptionError()) {
      return false;
    }
    if (this.postCreation.hasMedia()) {
      return true;
    }
    const { caption } = this.contentSignal();
    return caption.trim().length > 0;
  });

  /** Why Post is disabled, for the button's tooltip and aria-describedby. */
  readonly publishDisabledHint = computed<string | null>(() => {
    if (this.canPublish() || this.isPublishing()) {
      return null;
    }
    if (this.hasBlockingCaptionError()) {
      return 'Fix the caption to post';
    }
    return 'Add text or media to post';
  });

  constructor() {
    addIcons({
      close,
      imageOutline,
      cameraOutline,
    });
    // Text state only: both autocomplete queries come from the caret-aware
    // onCaptionInput path, so a token typed mid-text completes at the caret.
    this.form.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        const { caption } = this.form.getRawValue();
        this.contentSignal.set(this.form.getRawValue());
        this.updateCounterAnnouncement(caption);
      });

    // Ionic inherits ARIA attributes once, when ion-textarea connects, so the
    // dynamic combobox state has to be mirrored onto the native textarea.
    effect(() => {
      const expanded = this.suggestionsOpen();
      const controls = expanded ? 'composer-suggestions' : null;
      const active = this.activeSuggestionId();
      const host = this.elementRef.nativeElement.querySelector(
        'ion-textarea'
      ) as HTMLIonTextareaElement | null;
      if (!host) {
        return;
      }
      const token = ++this.ariaSyncToken;
      void host.getInputElement().then((native) => {
        if (token !== this.ariaSyncToken) {
          return;
        }
        native.setAttribute('role', 'combobox');
        native.setAttribute('aria-autocomplete', 'list');
        native.setAttribute('aria-expanded', String(expanded));
        if (controls) {
          native.setAttribute('aria-controls', controls);
        } else {
          native.removeAttribute('aria-controls');
        }
        if (active) {
          native.setAttribute('aria-activedescendant', active);
        } else {
          native.removeAttribute('aria-activedescendant');
        }
      });
    });

    // Ambient completions share the Comment/Reply pipeline: a failed lookup
    // clears the row instead of interrupting the author.
    hashtagSuggestionsPipeline(this.hashtagQueryChange, this.postsApi, HASHTAG_LIMIT)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((items) => this.hashtagSuggestions.set(items));

    // A failed username lookup clears the picker instead of interrupting the
    // author; short prefixes are rejected before a request is sent.
    mentionSuggestions(this.mentionQueryChange, this.profileApi)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((items) => this.mentionSuggestions.set(items));

    // Autosave on every change once the initial restore has run, so a reload
    // or an unexpected navigation never loses the draft. Skipped after a
    // successful publish: the draft is cleared, not re-created from the
    // still-mounted form.
    effect(() => {
      if (!this.draftReady() || this.publishedSuccessfully) {
        return;
      }
      const { caption } = this.contentSignal();
      const items = this.postCreation.mediaItems();
      void this.draftStore.save(
        caption,
        items,
        this.auth.currentUser()?.id ?? null
      );
    });
  }

  /**
   * Restores an autosaved draft the first time the Composer is entered.
   * Runs before autosave is enabled so an empty form cannot erase it.
   */
  async ionViewWillEnter(): Promise<void> {
    if (this.draftReady()) {
      return;
    }
    const skipRestore = this.publishedSuccessfully;
    this.publishedSuccessfully = false;
    try {
      if (!skipRestore) {
        const draft = await this.draftStore.load(
          this.auth.currentUser()?.id ?? null
        );
        if (draft && (draft.caption.trim().length > 0 || draft.media.length > 0)) {
          this.applyDraft(draft);
        }
      }
    } finally {
      this.draftReady.set(true);
    }
  }

  /** Banner action: throw away the restored draft and empty the Composer. */
  async discardRestoredDraft(): Promise<void> {
    this.draftRestored.set(false);
    await this.draftStore.clear();
    this.clearComposerDraft();
  }

  private applyDraft(draft: ComposerDraft): void {
    this.form.setValue({ caption: draft.caption });
    for (const item of draft.media) {
      const id = this.postCreation.addImage(item.image);
      if (!id) {
        break;
      }
      this.postCreation.setActiveItem(id);
      if (item.filter) {
        this.postCreation.setFilter(item.filter);
      }
      this.postCreation.setEdit(item.edits);
    }
    if (draft.media.length > 0) {
      this.postCreation.setActiveItem(null);
    }
    this.draftRestored.set(true);
  }

  /** Completes the `#partial` at the caret with the picked hashtag. */
  applyHashtagSuggestion(hashtag: string): void {
    const { caption } = this.form.getRawValue();
    const completion = completeHashtag(
      { text: caption, caret: this.captionCaret ?? caption.length },
      hashtag
    );
    this.form.setValue({ caption: completion.text });
    this.clearSuggestions();
    this.captionCaret = completion.caret;
    this.restoreCaptionFocus(completion.caret, completion.text);
  }

  /** Tracks the caret so hashtags and mentions complete where they are typed. */
  onCaptionInput(event: Event): void {
    const target = event.target as HTMLIonTextareaElement;
    const caption = target.value ?? '';
    this.suggestionsDismissed.set(false);
    this.activeSuggestionIndex.set(-1);
    readMentionQuery(target, caption, (query, caret) => {
      this.captionCaret = caret;
      this.hashtagQueryChange.next(
        currentHashtagQuery({ text: caption, caret })
      );
      this.mentionQueryChange.next(query);
    });
  }

  /** ARIA combobox keyboard model for the suggestion listbox. */
  onCaptionKeydown(event: KeyboardEvent): void {
    if (!this.suggestionsOpen()) {
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      this.moveSuggestion(event.key === 'ArrowDown' ? 1 : -1);
      return;
    }
    if (event.key === 'Enter') {
      const suggestion =
        this.captionSuggestions()[this.activeSuggestionIndex()];
      if (suggestion) {
        event.preventDefault();
        this.applySuggestion(suggestion);
      }
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      this.suggestionsDismissed.set(true);
      this.activeSuggestionIndex.set(-1);
    }
  }

  applySuggestion(suggestion: CaptionSuggestion): void {
    if (suggestion.kind === 'hashtag' && suggestion.hashtag) {
      this.applyHashtagSuggestion(suggestion.hashtag);
    } else if (suggestion.user) {
      this.applyMentionSuggestion(suggestion.user);
    }
  }

  /** Completes the `@partial` ending at the caret with the picked Username. */
  applyMentionSuggestion(user: MentionSuggestion): void {
    const { caption } = this.form.getRawValue();
    const completion = completeMention(
      caption,
      user.username,
      this.captionCaret ?? undefined
    );
    this.form.setValue({ caption: completion.text });
    this.clearSuggestions();
    this.captionCaret = completion.caret;
    this.restoreCaptionFocus(completion.caret, completion.text);
  }

  private moveSuggestion(delta: number): void {
    const count = this.captionSuggestions().length;
    if (count === 0) {
      return;
    }
    const current = this.activeSuggestionIndex();
    const next =
      current < 0
        ? delta > 0
          ? 0
          : count - 1
        : Math.max(0, Math.min(count - 1, current + delta));
    this.activeSuggestionIndex.set(next);
  }

  private clearSuggestions(): void {
    this.hashtagSuggestions.set([]);
    this.mentionSuggestions.set([]);
    this.activeSuggestionIndex.set(-1);
    this.suggestionsDismissed.set(false);
  }

  private restoreCaptionFocus(caret: number, text: string): void {
    restoreMentionFocus(
      this.elementRef.nativeElement.querySelector('ion-textarea'),
      caret,
      text
    );
  }

  /**
   * Announces a character-limit threshold only when it is crossed, so the
   * live region is silent on ordinary keystrokes.
   */
  private updateCounterAnnouncement(caption: string): void {
    const length = [...caption].length;
    const zone =
      length > CAPTION_MAX_LENGTH
        ? 'danger'
        : length >= CAPTION_MAX_LENGTH * 0.9
          ? 'warn'
          : 'muted';
    if (zone === this.counterZone) {
      return;
    }
    this.counterZone = zone;
    this.captionCounterAnnouncement.set(
      zone === 'danger'
        ? 'You are over the character limit.'
        : zone === 'warn'
          ? 'You are close to the character limit.'
          : ''
    );
  }

  async goHome(): Promise<void> {
    if (this.isPublishing()) {
      // Back during a publish cannot silently no-op: say why it is ignored.
      const alert = await this.alertController.create({
        header: 'Publishing in progress',
        message:
          "Your post is being published and can't be interrupted. Please wait a moment.",
        buttons: ['OK'],
      });
      await alert.present();
      return;
    }

    if (this.hasComposerContent()) {
      const discard = await this.confirmDiscard();
      if (!discard) {
        return;
      }
    }

    await this.cleanupPendingMedia();
    await this.draftStore.clear();
    this.draftRestored.set(false);
    this.clearComposerDraft();
    await this.router.navigateByUrl('/tabs/home');
  }

  private hasComposerContent(): boolean {
    return (
      this.form.getRawValue().caption.trim().length > 0 ||
      this.postCreation.mediaItems().length > 0
    );
  }

  private async confirmDiscard(): Promise<boolean> {
    const alert = await this.alertController.create({
      header: 'Discard post?',
      message: 'Your draft will be deleted.',
      buttons: [
        { text: 'Keep editing', role: 'cancel' },
        { text: 'Discard', role: 'destructive' },
      ],
    });
    await alert.present();
    const { role } = await alert.onDidDismiss();
    return role === 'destructive';
  }

  async pickFromGallery(): Promise<void> {
    if (this.isSelecting() || this.isPublishing() || !this.postCreation.canAddMedia()) {
      return;
    }
    this.isSelecting.set(true);
    try {
      const remaining = this.postCreation.remainingSlots();
      const selected = await this.deviceGallery.pickFromGallery(remaining);
      if (selected.length > 0) {
        this.postCreation.addImages(selected);
      }
    } catch (error) {
      this.logger.error('Photo selection from gallery failed', {
        context: 'ComposerPage',
        data: { message: String(error) },
      });
    } finally {
      this.isSelecting.set(false);
    }
  }

  async takePhoto(): Promise<void> {
    if (this.isSelecting() || this.isPublishing() || !this.postCreation.canAddMedia()) {
      return;
    }
    this.isSelecting.set(true);
    try {
      const result = await this.camera.takePhoto({ quality: 90 });
      if (result?.dataUrl) {
        this.postCreation.addImage({
          src: result.dataUrl,
          format: result.format ?? 'jpeg',
          origin: 'camera',
        });
      }
    } catch (error) {
      this.logger.error('Photo capture from camera failed', {
        context: 'ComposerPage',
        data: { message: String(error) },
      });
    } finally {
      this.isSelecting.set(false);
    }
  }

  openEditor(itemId: string): void {
    if (this.isPublishing()) {
      return;
    }
    this.postCreation.setActiveItem(itemId);
    this.isEditorOpen.set(true);
  }

  closeEditor(): void {
    this.isEditorOpen.set(false);
  }

  async removeItem(itemId: string): Promise<void> {
    if (this.isPublishing()) {
      return;
    }
    const items = this.postCreation.mediaItems();
    const index = items.findIndex((item) => item.id === itemId);
    if (index === -1) {
      return;
    }
    const activeBefore = this.postCreation.activeItemId();
    // Removal revokes a web blob URL, so keep a data-URL copy first: the Undo
    // action must restore a loadable image, not a dead URL.
    const removed = await this.restorableItem(items[index]);
    this.postCreation.removeItem(itemId);
    await this.showRemoveUndo(removed, index, activeBefore);
  }

  private async restorableItem(item: MediaItem): Promise<MediaItem> {
    if (item.image.origin !== 'web' || !item.image.src.startsWith('blob:')) {
      return item;
    }
    try {
      const blob = await (await fetch(item.image.src)).blob();
      const src = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
      });
      return { ...item, image: { ...item.image, src } };
    } catch {
      return item;
    }
  }

  /** Toast with Undo: restores the item at the index it was removed from. */
  private async showRemoveUndo(
    item: MediaItem,
    index: number,
    activeBefore: string | null
  ): Promise<void> {
    const toast = await this.toastController.create({
      message: 'Photo removed',
      duration: 4000,
      position: 'bottom',
      buttons: [{ text: 'Undo', role: 'undo' }],
    });
    await toast.present();
    const { role } = await toast.onDidDismiss();
    if (role === 'undo') {
      this.restoreRemovedItem(item, index, activeBefore);
    }
  }

  private restoreRemovedItem(
    item: MediaItem,
    index: number,
    activeBefore: string | null
  ): void {
    const id = this.postCreation.addImage(item.image);
    if (!id) {
      return;
    }
    this.postCreation.setActiveItem(id);
    if (item.filter) {
      this.postCreation.setFilter(item.filter);
    }
    this.postCreation.setEdit(item.edits);
    if (item.pendingMediaId) {
      this.postCreation.setItemPendingMediaId(id, item.pendingMediaId);
    }
    const orderedIds = this.postCreation
      .mediaItems()
      .map((entry) => entry.id)
      .filter((entryId) => entryId !== id);
    orderedIds.splice(Math.min(index, orderedIds.length), 0, id);
    this.postCreation.reorderItems(orderedIds);

    const activeStillExists =
      activeBefore !== null &&
      activeBefore !== item.id &&
      this.postCreation.mediaItems().some((entry) => entry.id === activeBefore);
    this.postCreation.setActiveItem(activeStillExists ? activeBefore : null);
  }

  onReorder(orderedIds: string[]): void {
    if (this.isPublishing()) {
      return;
    }
    this.postCreation.reorderItems(orderedIds);
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    if (this.isPublishing()) {
      return;
    }
    const files = event.dataTransfer?.files;
    if (!files || files.length === 0 || !this.postCreation.canAddMedia()) {
      return;
    }
    const remaining = this.postCreation.remainingSlots();
    const items = this.deviceGallery.fromFiles(files, remaining);
    this.postCreation.addImages(items);
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
  }

  async publish(): Promise<void> {
    clearServerFieldErrors(this.form);

    if (this.isPublishing()) {
      return;
    }
    // Validity gates the publish with or without media: an over-long caption
    // must not ride along behind an image. The media stays for the retry.
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const content = this.buildContent();
    const items = this.postCreation.mediaItems();
    const hasMedia = items.length > 0;
    if (!hasMedia && !content) {
      return;
    }

    this.isPublishing.set(true);
    this.uploadProgress.set(0);
    this.publishStage.set('baking');
    const initialProgress: Record<string, number> = {};
    const initialStatus: Record<string, 'baking' | 'uploading' | 'creating' | 'done'> = {};
    for (const item of items) {
      initialProgress[item.id] = item.pendingMediaId ? 100 : 0;
      initialStatus[item.id] = item.pendingMediaId ? 'done' : 'baking';
    }
    this.itemProgress.set(initialProgress);
    this.itemStatus.set(initialStatus);

    try {
      const result = await this.postPublish.publish({
        items: [...items],
        content,
        onStage: (stage) => {
          this.publishStage.set(stage);
          if (stage === 'baking') {
            this.itemStatus.update((prev) => {
              const next = { ...prev };
              for (const item of items) {
                if ((this.itemProgress()[item.id] ?? 0) < 100) next[item.id] = 'baking';
              }
              return next;
            });
          } else if (stage === 'creating') {
            this.itemStatus.update((prev) => {
              const next = { ...prev };
              for (const item of items) {
                next[item.id] = 'creating';
              }
              return next;
            });
          }
        },
        onUploadProgress: (percent) => this.uploadProgress.set(percent),
        onItemProgress: (_index, percent, itemId) => {
          this.itemProgress.update((prev) => ({ ...prev, [itemId]: percent }));
          this.itemStatus.update((prev) => ({
            ...prev,
            [itemId]: percent >= 100 ? 'done' : 'uploading',
          }));
        },
      });

      this.publishedSuccessfully = true;
      // Stop autosave before the form is emptied: a published post must not
      // come back as a draft on the next visit.
      this.draftReady.set(false);
      await this.draftStore.clear();

      // Optimistic insert into feed
      this.feed.prependPost(
        toPostView(result.post, {
          author: this.auth.currentUser(),
          fallbackImageUrls: items.map((item) => item.image.src),
        }),
        result.post.authorId
      );

      this.form.reset({ caption: '' });
      this.postCreation.reset();
      await this.notification.showSuccess('Post published');
      await this.router.navigate(['/tabs/home'], { replaceUrl: true });
    } catch (error) {
      this.logger.error('Failed to publish post', {
        context: 'ComposerPage',
        data: { message: String(error) },
      });

      if (error instanceof PostPublishError && error.uploadedMediaIds) {
        // Save pending ids back on items
        items.forEach((item, idx) => {
          const uploadedId = error.uploadedMediaIds?.[idx];
          if (uploadedId) {
            this.postCreation.setItemPendingMediaId(item.id, uploadedId);
          }
        });
      }

      handleInlineFormError({
        error,
        form: this.form,
        config: POST_ERROR_MAP['publish'],
        facade: this.errorFacade,
        validationOptions: {
          // The API calls the field `content`; the form control is `caption`.
          controlNameByServerField: { content: 'caption' },
        },
      });
    } finally {
      this.isPublishing.set(false);
      this.publishStage.set(null);
    }
  }

  /**
   * Leaving through a path that is not the back header (hardware back, router)
   * keeps the autosaved draft: there is no cancellable moment here to ask
   * "Discard post?". A CanDeactivate guard would cover those paths, but it has
   * to be declared on the route in app.routes.ts, which this page cannot do on
   * its own; the autosave (and the viewer-tagged draft) is the protection until
   * that guard is wired. Only orphaned server uploads are cleaned up here.
   */
  async ionViewWillLeave(): Promise<void> {
    if (this.isPublishing() || this.publishedSuccessfully) {
      return;
    }

    await this.cleanupPendingMedia();
    if (!this.hasComposerContent()) {
      await this.draftStore.clear();
    }
  }

  private clearComposerDraft(): void {
    this.form.reset({ caption: '' });
    this.contentSignal.set(this.form.getRawValue());
    this.postCreation.reset();
  }

  /** Removes uploaded-but-unpublished media from the server, keeping the
   * local draft (its image src is re-uploaded on restore). */
  private async cleanupPendingMedia(): Promise<void> {
    for (const item of this.postCreation.mediaItems()) {
      const mediaFileId = item.pendingMediaId;
      if (!mediaFileId) {
        continue;
      }
      try {
        await this.mediaUpload.remove(mediaFileId);
      } catch (error) {
        this.logger.warn('Could not clean up orphaned media', {
          context: 'ComposerPage',
          data: { mediaFileId, message: String(error) },
        });
      } finally {
        this.postCreation.setItemPendingMediaId(item.id, null);
      }
    }
  }

  private buildContent(): string | null {
    const caption = this.form.getRawValue().caption.trim();
    return caption.length > 0 ? caption : null;
  }
}