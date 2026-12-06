import { ComponentFixture, TestBed, waitForAsync, fakeAsync, flush, tick } from '@angular/core/testing';
import { Router } from '@angular/router';
import { CameraService } from '@core/services/camera/camera.service';
import { LoggerService } from '@core/services/logger.service';
import { NotificationService } from '@core/services/notification.service';
import { MediaUpload } from '@core/services/media/upload/services/media-upload.service';
import { AuthService } from '@features/auth/services/auth.service';
import { ProfileApiService } from '@features/profile/services/profile-api.service';
import { FeedApiService } from '@features/home/services/feed-api.service';
import { FeedService } from '@features/home/services/feed.service';
import { LikesApiService } from '@features/posts/services/likes-api.service';
import { SavesApiService } from '@features/posts/services/saves-api.service';
import { of } from 'rxjs';
import { PostCreationService } from '../../services/post-creation.service';
import { DeviceGalleryService } from '../../services/device-gallery.service';
import {
  PostPublishError,
  PostPublishService,
  PublishParams,
  PublishResult,
} from '../../services/post-publish.service';
import { ErrorFacade } from '@core/errors/facades/error.facade';
import { PostResponseDto } from '../../models/post.dto';
import { PostsApiService } from '../../services/posts-api.service';
import { ComposerPage } from './composer.page';

describe('ComposerPage', () => {
  let component: ComposerPage;
  let fixture: ComponentFixture<ComposerPage>;
  let routerSpy: jasmine.SpyObj<Router>;
  let gallerySpy: jasmine.SpyObj<DeviceGalleryService>;
  let cameraSpy: jasmine.SpyObj<CameraService>;
  let mediaUploadSpy: jasmine.SpyObj<MediaUpload>;
  let publishSpy: jasmine.SpyObj<PostPublishService>;
  let notificationSpy: jasmine.SpyObj<NotificationService>;
  let postsApiSpy: jasmine.SpyObj<PostsApiService>;
  let profileApiSpy: jasmine.SpyObj<ProfileApiService>;
  let likesApiSpy: jasmine.SpyObj<LikesApiService>;
  let postCreationService: PostCreationService;

  const POST_DTO: PostResponseDto = {
    id: 'post-1',
    authorId: 'user-1',
    content: 'hello #test',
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
    commentCount: 0,
    hasLiked: false,
    hasSaved: false,
  };

  beforeEach(waitForAsync(() => {
    routerSpy = jasmine.createSpyObj('Router', ['navigate', 'navigateByUrl']);
    gallerySpy = jasmine.createSpyObj('DeviceGalleryService', [
      'pickFromGallery',
      'fromFile',
      'fromFiles',
    ]);
    cameraSpy = jasmine.createSpyObj('CameraService', ['takePhoto']);
    mediaUploadSpy = jasmine.createSpyObj('MediaUpload', ['upload', 'remove']);
    mediaUploadSpy.remove.and.resolveTo();
    publishSpy = jasmine.createSpyObj('PostPublishService', ['publish']);
    likesApiSpy = jasmine.createSpyObj('LikesApiService', [
      'like',
      'unlike',
      'getLikedPosts',
    ]);
    likesApiSpy.like.and.returnValue(of({ likeCount: 1, hasLiked: true }));
    likesApiSpy.unlike.and.returnValue(of(void 0));

    const savesApiSpy = jasmine.createSpyObj('SavesApiService', [
      'save',
      'unsave',
      'getSavedPosts',
    ]);
    savesApiSpy.save.and.returnValue(of({ hasSaved: true }));
    savesApiSpy.unsave.and.returnValue(of(void 0));
    postsApiSpy = jasmine.createSpyObj('PostsApiService', [
      'getHashtagSuggestions',
    ]);
    postsApiSpy.getHashtagSuggestions.and.returnValue(of({ items: [] }));
    profileApiSpy = jasmine.createSpyObj('ProfileApiService', [
      'suggestUsernames',
    ]);
    profileApiSpy.suggestUsernames.and.returnValue(of({ items: [] }));
    notificationSpy = jasmine.createSpyObj('NotificationService', [
      'showSuccess',
    ]);

    const publishResult: PublishResult = {
      post: POST_DTO,
      mediaFileId: 'media-1',
      mediaFileIds: ['media-1'],
    };
    publishSpy.publish.and.resolveTo(publishResult);

    const authSpy = jasmine.createSpyObj<AuthService>('AuthService', [], [
      'currentUser',
    ]);
    Object.defineProperty(authSpy, 'currentUser', {
      value: () => ({
        id: 'user-1',
        email: 'a@b.com',
        emailVerified: true,
        username: 'tester',
        displayName: 'Tester',
        avatarUrl: null,
      }),
    });

    TestBed.configureTestingModule({
      imports: [ComposerPage],
      providers: [
        { provide: Router, useValue: routerSpy },
        { provide: DeviceGalleryService, useValue: gallerySpy },
        { provide: CameraService, useValue: cameraSpy },
        { provide: MediaUpload, useValue: mediaUploadSpy },
        { provide: PostPublishService, useValue: publishSpy },
        { provide: NotificationService, useValue: notificationSpy },
        {
          provide: ErrorFacade,
          useValue: jasmine.createSpyObj('ErrorFacade', ['handle']),
        },
        { provide: AuthService, useValue: authSpy },
        {
          provide: FeedApiService,
          useValue: jasmine.createSpyObj('FeedApiService', ['getFeed']),
        },
        { provide: PostsApiService, useValue: postsApiSpy },
        { provide: ProfileApiService, useValue: profileApiSpy },
        { provide: LikesApiService, useValue: likesApiSpy },
        { provide: SavesApiService, useValue: savesApiSpy },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ComposerPage);
    component = fixture.componentInstance;
    postCreationService = TestBed.inject(PostCreationService);
    TestBed.inject(LoggerService);
    fixture.detectChanges();
  }));

  it('should create with no image and Post action disabled', () => {
    expect(component).toBeTruthy();
    expect(component.canPublish()).toBeFalse();
  });

  it('should enable Post with a selected image', () => {
    postCreationService.addImage({
      src: 'blob:x',
      format: 'jpeg',
      origin: 'gallery',
    });
    fixture.detectChanges();
    expect(component.canPublish()).toBeTrue();
  });

  it('should enable Post for text-only content', () => {
    component.form.controls.caption.setValue('hello');
    fixture.detectChanges();
    expect(component.canPublish()).toBeTrue();
  });

  it('should store images selected from device gallery', async () => {
    gallerySpy.pickFromGallery.and.resolveTo([
      {
        src: 'blob:image-src',
        format: 'jpeg',
        origin: 'gallery',
      },
    ]);

    await component.pickFromGallery();

    expect(postCreationService.selectedImageSrc()).toBe('blob:image-src');
    expect(postCreationService.hasMedia()).toBeTrue();
  });

  it('should keep nothing selected when user dismisses picker', async () => {
    gallerySpy.pickFromGallery.and.resolveTo([]);

    await component.pickFromGallery();

    expect(postCreationService.hasMedia()).toBeFalse();
  });

  it('should map camera result to selected image', async () => {
    cameraSpy.takePhoto.and.resolveTo({
      dataUrl: 'data:image/jpeg;base64,abc',
      format: 'jpeg',
    });

    await component.takePhoto();

    expect(postCreationService.selectedImageSrc()).toBe(
      'data:image/jpeg;base64,abc'
    );
  });

  it('should select dropped files as images', () => {
    const file = new File(['x'], 'photo.png', { type: 'image/png' });
    gallerySpy.fromFiles.and.returnValue([
      {
        src: 'blob:dropped',
        format: 'png',
        origin: 'web',
      },
    ]);

    component.onDrop({
      preventDefault: () => undefined,
      dataTransfer: { files: [file] },
    } as unknown as DragEvent);

    expect(gallerySpy.fromFiles).toHaveBeenCalled();
    expect(postCreationService.selectedImageSrc()).toBe('blob:dropped');
  });

  it('should ignore drops without a file', () => {
    component.onDrop({
      preventDefault: () => undefined,
      dataTransfer: { files: [] },
    } as unknown as DragEvent);

    expect(postCreationService.hasMedia()).toBeFalse();
  });

  it('should remove image keeping form content', () => {
    const id = postCreationService.addImage({
      src: 'blob:x',
      format: 'jpeg',
      origin: 'gallery',
    })!;
    component.form.controls.caption.setValue('keep me');

    component.removeItem(id);

    expect(postCreationService.hasMedia()).toBeFalse();
    expect(component.form.controls.caption.value).toBe('keep me');
  });

  it('should open photo editor for specific item id', () => {
    const id = postCreationService.addImage({
      src: 'blob:x',
      format: 'jpeg',
      origin: 'gallery',
    })!;

    component.openEditor(id);
    expect(component.isEditorOpen()).toBeTrue();
    expect(postCreationService.activeItemId()).toBe(id);

    component.closeEditor();
    expect(component.isEditorOpen()).toBeFalse();
  });

  it('should publish, prepend to feed and navigate home', async () => {
    postCreationService.addImage({
      src: 'blob:image-src',
      format: 'jpeg',
      origin: 'gallery',
    });
    component.form.controls.caption.setValue('hello');

    await component.publish();

    expect(publishSpy.publish).toHaveBeenCalledWith(
      jasmine.objectContaining({
        content: 'hello',
      })
    );
    expect(notificationSpy.showSuccess).toHaveBeenCalled();
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/tabs/home'], {
      replaceUrl: true,
    });
    expect(postCreationService.hasMedia()).toBeFalse();
    expect(TestBed.inject(FeedService).createdPosts()[0]?.authorId).toBe(
      'user-1',
    );
  });

  it('should publish text-only posts without an image when content is present', async () => {
    component.form.controls.caption.setValue('hello text');

    await component.publish();

    expect(publishSpy.publish).toHaveBeenCalledWith(
      jasmine.objectContaining({ content: 'hello text' })
    );
    expect(notificationSpy.showSuccess).toHaveBeenCalled();
  });

  it('should block empty posts with no image and no content', async () => {
    publishSpy.publish.calls.reset();
    component.form.controls.caption.setValue('   ');

    await component.publish();

    expect(publishSpy.publish).not.toHaveBeenCalled();
  });

  it('should show publishing overlay with stage and progress', fakeAsync(() => {
    postCreationService.addImage({
      src: 'blob:image-src',
      format: 'jpeg',
      origin: 'gallery',
    });
    let resolvePublish!: (result: PublishResult) => void;
    publishSpy.publish.and.callFake((params: PublishParams) => {
      params.onStage?.('uploading');
      params.onUploadProgress?.(42);
      return new Promise<PublishResult>((resolve) => {
        resolvePublish = resolve;
      });
    });
    component.form.controls.caption.setValue('hello');

    const promise = component.publish();

    expect(component.isPublishing()).toBeTrue();
    expect(component.publishStage()).toBe('uploading');
    expect(component.uploadProgress()).toBe(42);

    resolvePublish({ post: POST_DTO, mediaFileId: 'media-1', mediaFileIds: ['media-1'] });
    flush();

    expect(component.isPublishing()).toBeFalse();
    expect(component.publishStage()).toBeNull();
    void promise;
  }));

  it('should keep content and reuse pending media for retry when publish fails', async () => {
    postCreationService.addImage({
      src: 'blob:image-src',
      format: 'jpeg',
      origin: 'gallery',
    });
    publishSpy.publish.and.rejectWith(
      new PostPublishError('Post creation failed', 'creating', undefined, 'media-uploaded', ['media-uploaded'])
    );
    component.form.controls.caption.setValue('keep me');

    await component.publish();

    expect(component.form.controls.caption.value).toBe('keep me');
    expect(postCreationService.pendingMediaId()).toBe('media-uploaded');
    expect(mediaUploadSpy.remove).not.toHaveBeenCalled();
  });

  it('should clean up pending media when leaving without publishing', () => {
    mediaUploadSpy.remove.and.resolveTo();
    postCreationService.addImage({
      src: 'blob:x',
      format: 'jpeg',
      origin: 'gallery',
    });
    postCreationService.setPendingMediaId('media-orphan');

    component.ionViewWillLeave();

    expect(mediaUploadSpy.remove).toHaveBeenCalledWith('media-orphan');
    expect(postCreationService.pendingMediaId()).toBeNull();
  });

  it('should clear local draft when leaving without server pending media', () => {
    postCreationService.addImage({
      src: 'blob:local',
      format: 'jpeg',
      origin: 'gallery',
    });
    component.form.controls.caption.setValue('draft caption');

    component.ionViewWillLeave();

    expect(postCreationService.hasMedia()).toBeFalse();
    expect(component.form.controls.caption.value).toBe('');
    expect(mediaUploadSpy.remove).not.toHaveBeenCalled();
  });

  it('should not clean up media after a successful publish', async () => {
    mediaUploadSpy.remove.and.resolveTo();
    postCreationService.addImage({
      src: 'blob:image-src',
      format: 'jpeg',
      origin: 'gallery',
    });

    await component.publish();

    expect(mediaUploadSpy.remove).not.toHaveBeenCalled();
  });

  it('should clean up orphaned media and navigate home on exit', async () => {
    mediaUploadSpy.remove.and.resolveTo();
    postCreationService.addImage({
      src: 'blob:x',
      format: 'jpeg',
      origin: 'gallery',
    });
    postCreationService.setPendingMediaId('media-1');

    await component.goHome();

    expect(mediaUploadSpy.remove).toHaveBeenCalledWith('media-1');
    expect(routerSpy.navigateByUrl).toHaveBeenCalledWith('/tabs/home');
    expect(postCreationService.pendingMediaId()).toBeNull();
  });

  it('should complete a typed hashtag from the suggestions', fakeAsync(() => {
    postsApiSpy.getHashtagSuggestions.and.returnValue(
      of({ items: ['travel'] })
    );

    component.form.setValue({ caption: 'hello #trav' });
    tick(300);

    expect(postsApiSpy.getHashtagSuggestions).toHaveBeenCalledWith('trav');
    expect(component.hashtagSuggestions()).toEqual(['travel']);

    component.applyHashtagSuggestion('travel');

    expect(component.form.getRawValue().caption).toBe('hello #travel ');
    expect(component.hashtagSuggestions()).toEqual([]);
    tick(300);
  }));

  it('should not query suggestions for a partial hashtag shorter than 2 chars', fakeAsync(() => {
    component.form.setValue({ caption: 'hello #t' });
    tick(300);

    expect(postsApiSpy.getHashtagSuggestions).not.toHaveBeenCalled();
    expect(component.hashtagSuggestions()).toEqual([]);
  }));

  it('should count hashtags and flag the backend cap', fakeAsync(() => {
    const caption = Array.from({ length: 11 }, (_, i) => `#tag${i}`).join(' ');

    component.form.setValue({ caption });
    tick(300);

    expect(component.hashtagCount()).toBe(11);
    expect(component.overHashtagLimit()).toBeTrue();
  }));

  it('should offer usernames for the @prefix being typed', fakeAsync(() => {
    const ana = { id: 'u2', username: 'ana', displayName: 'Ana', avatarUrl: null };
    profileApiSpy.suggestUsernames.and.returnValue(of({ items: [ana] }));

    component.form.setValue({ caption: 'hola @an' });
    tick(300);

    expect(profileApiSpy.suggestUsernames).toHaveBeenCalledWith('an');
    expect(component.mentionSuggestions()).toEqual([ana]);

    fixture.detectChanges();
    const input = (fixture.nativeElement as HTMLElement).querySelector(
      '.composer-caption__input'
    ) as HTMLElement;
    const panel = input.querySelector(
      '.composer-caption__suggestions'
    ) as HTMLElement;
    expect(panel).not.toBeNull();
    // Dropdown anchored below the editor, not the comments-style overlay
    // floating above the input.
    expect(getComputedStyle(panel).position).toBe('absolute');
    expect(
      input.querySelector('.composer-caption__editor')?.nextElementSibling
    ).toBe(panel);
    tick(300);
  }));

  it('should replace the typed @token with the chosen username', fakeAsync(() => {
    const ana = { id: 'u2', username: 'ana', displayName: 'Ana', avatarUrl: null };
    profileApiSpy.suggestUsernames.and.returnValue(of({ items: [ana] }));
    component.form.setValue({ caption: 'hola @an' });
    tick(300);

    component.applyMentionSuggestion(ana);

    expect(component.form.getRawValue().caption).toBe('hola @ana ');
    expect(component.mentionSuggestions()).toEqual([]);
    tick(300);
  }));

  it('should not query usernames for a one-letter @prefix or an email', fakeAsync(() => {
    component.form.setValue({ caption: 'hola @a' });
    tick(300);
    component.form.setValue({ caption: 'hola@juan.com' });
    tick(300);

    expect(profileApiSpy.suggestUsernames).not.toHaveBeenCalled();
    expect(component.mentionSuggestions()).toEqual([]);
  }));

  it('should complete an @prefix in the middle of Content', fakeAsync(() => {
    const ana = { id: 'u2', username: 'ana', displayName: 'Ana', avatarUrl: null };
    profileApiSpy.suggestUsernames.and.returnValue(of({ items: [ana] }));
    component.form.setValue({ caption: 'hola @an mundo' });
    component.onCaptionInput({
      target: { value: 'hola @an mundo', selectionStart: 8 },
    } as unknown as Event);
    tick(300);

    expect(profileApiSpy.suggestUsernames).toHaveBeenCalledWith('an');
    component.applyMentionSuggestion(ana);

    expect(component.form.getRawValue().caption).toBe('hola @ana mundo');
    tick(300);
  }));

  it('should highlight @username tokens in the draft but not email addresses', () => {
    component.form.setValue({ caption: 'hola @ana y hola@juan.com' });
    fixture.detectChanges();

    const tokens = (fixture.nativeElement as HTMLElement).querySelectorAll(
      '.composer-caption__mirror .mention-highlight__token'
    );
    expect(tokens.length).toBe(1);
    expect(tokens[0].textContent).toBe('@ana');
  });

  it('should render typed mentions and hashtags as blue link-coloured tokens', () => {
    component.form.setValue({ caption: '@yaniel #coff' });
    fixture.detectChanges();

    const tokens = (fixture.nativeElement as HTMLElement).querySelectorAll(
      '.composer-caption__mirror .mention-highlight__token'
    );
    expect(tokens.length).toBe(2);
    expect(tokens[0].textContent).toBe('@yaniel');
    expect(tokens[0].classList).toContain('mention-highlight__token--mention');
    expect(tokens[1].textContent).toBe('#coff');
    expect(tokens[1].classList).toContain('mention-highlight__token--hashtag');
    expect(getComputedStyle(tokens[0]).backgroundColor).toBe('rgba(0, 0, 0, 0)');
  });

  it('should keep focus in the caption after choosing a mention', fakeAsync(() => {
    const ana = { id: 'u2', username: 'ana', displayName: 'Ana', avatarUrl: null };
    profileApiSpy.suggestUsernames.and.returnValue(of({ items: [ana] }));
    component.form.setValue({ caption: 'hola @an' });
    component.onCaptionInput({
      target: { value: 'hola @an', selectionStart: 8 },
    } as unknown as Event);
    tick(300);

    component.applyMentionSuggestion(ana);
    tick(300);

    const host = fixture.nativeElement.querySelector('ion-textarea') as HTMLElement;
    const native = (host.shadowRoot?.querySelector('textarea') ??
      host.querySelector('textarea')) as HTMLTextAreaElement;
    expect(document.activeElement === host || document.activeElement === native).toBeTrue();
    expect(native.selectionStart).toBe(10);
  }));

  it('should count Content length in code points, not UTF-16 units', () => {
    component.form.setValue({ caption: '😀'.repeat(2200) });
    expect(component.form.controls.caption.hasError('maxlength')).toBeFalse();

    component.form.setValue({ caption: '😀'.repeat(2201) });
    expect(component.form.controls.caption.hasError('maxlength')).toBeTrue();
  });
});