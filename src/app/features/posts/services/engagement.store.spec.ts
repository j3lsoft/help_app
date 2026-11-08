import { TestBed } from '@angular/core/testing';
import {
  HttpClientTestingModule,
  HttpTestingController,
} from '@angular/common/http/testing';
import { LoggerService } from '@core/services/logger.service';
import { NotificationService } from '@core/services/notification.service';
import { environment } from '@env/environment';
import { EMPTY_POST_OVERRIDES, applyPostOverrides, PostOverrides } from '../utils/post-overrides.util';
import { Post } from '../models/post-view.model';
import { EngagementStore } from './engagement.store';

const API = `${environment.apiBaseUrl}/api/v1`;

/** Server/base view of one Post, as every list projects it. */
function makePost(partial: Partial<Post> = {}): Post {
  return {
    id: 'p1',
    userProfilePic: '',
    userName: 'Alice',
    username: 'alice',
    aboutPost: 'hello',
    postImages: [],
    hasLiked: false,
    likeCount: 7,
    ...partial,
  };
}

/** What the shared lists would render given the store's engagement overlay. */
function projected(post: Post, store: EngagementStore): Post | null {
  const overrides: PostOverrides = {
    ...EMPTY_POST_OVERRIDES,
    engagement: store.engagement(),
  };
  return applyPostOverrides(post, overrides);
}

describe('EngagementStore', () => {
  let store: EngagementStore;
  let httpMock: HttpTestingController;
  let notificationSpy: jasmine.SpyObj<NotificationService>;
  let loggerSpy: jasmine.SpyObj<LoggerService>;

  beforeEach(() => {
    notificationSpy = jasmine.createSpyObj('NotificationService', ['showError']);
    loggerSpy = jasmine.createSpyObj('LoggerService', ['error', 'debug']);

    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [
        { provide: NotificationService, useValue: notificationSpy },
        { provide: LoggerService, useValue: loggerSpy },
      ],
    });
    store = TestBed.inject(EngagementStore);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('shows the server like state before any session engagement', () => {
    expect(store.engagement().size).toBe(0);
    expect(projected(makePost(), store)).toEqual(makePost());
  });

  it('applies the optimistic like and settles the authoritative count of the response', () => {
    store.toggleLike(makePost());

    const optimistic = projected(makePost(), store);
    expect(optimistic?.hasLiked).toBeTrue();
    expect(optimistic?.likeCount).toBe(8);

    const req = httpMock.expectOne(`${API}/posts/p1/like`);
    expect(req.request.method).toBe('POST');
    req.flush({ likeCount: 9, hasLiked: true });

    const settled = projected(makePost(), store);
    expect(settled?.hasLiked).toBeTrue();
    expect(settled?.likeCount).toBe(9);
  });

  it('applies the optimistic unlike and keeps the client-trusted count on a 204', () => {
    // Settled like from an earlier tap in the session.
    store.toggleLike(makePost());
    httpMock.expectOne(`${API}/posts/p1/like`).flush({ likeCount: 9, hasLiked: true });

    store.toggleLike({ id: 'p1', hasLiked: true, likeCount: 9 });

    const optimistic = projected(makePost(), store);
    expect(optimistic?.hasLiked).toBeFalse();
    expect(optimistic?.likeCount).toBe(8);

    const req = httpMock.expectOne(`${API}/posts/p1/like`);
    expect(req.request.method).toBe('DELETE');
    req.flush(null);

    const settled = projected(makePost(), store);
    expect(settled?.hasLiked).toBeFalse();
    expect(settled?.likeCount).toBe(8);
  });

  it('rolls back the optimistic state and shows a single error toast when the like fails', () => {
    store.toggleLike(makePost());
    httpMock.expectOne(`${API}/posts/p1/like`).flush(null, {
      status: 500,
      statusText: 'Server Error',
    });

    expect(projected(makePost(), store)).toEqual(makePost());
    expect(store.engagement().has('p1')).toBeFalse();
    expect(notificationSpy.showError).toHaveBeenCalledTimes(1);
    expect(loggerSpy.error).toHaveBeenCalled();
  });

  it('rolls back an unlike and restores the settled like when the delete fails', () => {
    store.toggleLike(makePost());
    httpMock.expectOne(`${API}/posts/p1/like`).flush({ likeCount: 9, hasLiked: true });

    store.toggleLike({ id: 'p1', hasLiked: true, likeCount: 9 });
    httpMock.expectOne(`${API}/posts/p1/like`).flush(null, {
      status: 503,
      statusText: 'Service Unavailable',
    });

    const restored = projected(makePost(), store);
    expect(restored?.hasLiked).toBeTrue();
    expect(restored?.likeCount).toBe(9);
    expect(notificationSpy.showError).toHaveBeenCalledTimes(1);
  });

  it('does not flip back to liked when a settled like response arrives after an unlike', () => {
    // Like tapped; its response is still in flight.
    store.toggleLike(makePost());

    // Unlike arrives before the like response: the Viewer's last intent must win.
    store.toggleLike({ id: 'p1', hasLiked: true, likeCount: 8 });

    const latePost = httpMock.expectOne(
      (req) => req.method === 'POST' && req.urlWithParams === `${API}/posts/p1/like`,
    );
    expect(latePost.request.method).toBe('POST');
    latePost.flush({ likeCount: 9, hasLiked: true });

    expect(projected(makePost(), store)?.hasLiked).toBeFalse();

    const deleteResponse = httpMock.expectOne(
      (req) =>
        req.method === 'DELETE' && req.urlWithParams === `${API}/posts/p1/like`,
    );
    expect(deleteResponse.request.method).toBe('DELETE');
    deleteResponse.flush(null);

    const result = projected(makePost(), store);
    expect(result?.hasLiked).toBeFalse();
    expect(result?.likeCount).toBe(7);
  });

  it('applies the optimistic save and settles the authoritative flag of the response', () => {
    store.toggleSave(makePost());

    const optimistic = projected(makePost(), store);
    expect(optimistic?.postSaved).toBeTrue();

    const req = httpMock.expectOne(`${API}/posts/p1/save`);
    expect(req.request.method).toBe('POST');
    req.flush({ hasSaved: true });

    const settled = projected(makePost(), store);
    expect(settled?.postSaved).toBeTrue();
    expect(store.engagement().get('p1')?.postSaved).toBeTrue();
  });

  it('applies the optimistic unsave and keeps the flag after a 204 without body', () => {
    // Settled save from an earlier tap in the session.
    store.toggleSave(makePost());
    httpMock.expectOne(`${API}/posts/p1/save`).flush({ hasSaved: true });

    store.toggleSave({ id: 'p1', postSaved: true });

    const optimistic = projected(makePost(), store);
    expect(optimistic?.postSaved).toBeFalse();

    const req = httpMock.expectOne(`${API}/posts/p1/save`);
    expect(req.request.method).toBe('DELETE');
    req.flush(null);

    expect(projected(makePost(), store)?.postSaved).toBeFalse();
  });

  it('rolls back the optimistic save and shows a single error toast when it fails', () => {
    store.toggleSave(makePost());
    httpMock.expectOne(`${API}/posts/p1/save`).flush(null, {
      status: 500,
      statusText: 'Server Error',
    });

    expect(projected(makePost(), store)).toEqual(makePost());
    expect(store.engagement().has('p1')).toBeFalse();
    expect(notificationSpy.showError).toHaveBeenCalledTimes(1);
    expect(loggerSpy.error).toHaveBeenCalled();
  });

  it('rolls back an unsave and restores the settled save when the delete fails', () => {
    store.toggleSave(makePost());
    httpMock.expectOne(`${API}/posts/p1/save`).flush({ hasSaved: true });

    store.toggleSave({ id: 'p1', postSaved: true });
    httpMock.expectOne(`${API}/posts/p1/save`).flush(null, {
      status: 503,
      statusText: 'Service Unavailable',
    });

    expect(projected(makePost(), store)?.postSaved).toBeTrue();
    expect(notificationSpy.showError).toHaveBeenCalledTimes(1);
  });

  it('keeps the settled save flag when a like settles afterwards', () => {
    // Save the post first and let its answer settle.
    store.toggleSave(makePost());
    httpMock.expectOne(`${API}/posts/p1/save`).flush({ hasSaved: true });

    store.toggleLike(makePost({ ...makePost(), postSaved: true }));
    httpMock.expectOne(`${API}/posts/p1/like`).flush({ likeCount: 9, hasLiked: true });

    const settled = projected(makePost(), store);
    expect(settled?.postSaved).toBeTrue();
    expect(settled?.hasLiked).toBeTrue();
    expect(settled?.likeCount).toBe(9);
  });

  it('does not clobber a newer save toggle when the like request fails late', () => {
    store.toggleLike(makePost());
    store.toggleSave({ id: 'p1', postSaved: false });

    const likeRequest = httpMock.expectOne(`${API}/posts/p1/like`);
    expect(likeRequest.request.method).toBe('POST');
    likeRequest.flush(null, { status: 500, statusText: 'Server Error' });

    const result = projected(makePost(), store);
    // The like toggle's failure must not undo the newer save toggle.
    expect(result?.postSaved).toBeTrue();
    expect(store.engagement().get('p1')?.postSaved).toBeTrue();
    expect(loggerSpy.error).toHaveBeenCalledTimes(1);

    httpMock.expectOne(`${API}/posts/p1/save`).flush({ hasSaved: true });
  });

  it('does not resurrect the liked state when a failing like response arrives after an unlike', () => {
    store.toggleLike(makePost());
    store.toggleLike({ id: 'p1', hasLiked: true, likeCount: 8 });

    const latePost = httpMock.expectOne(
      (req) => req.method === 'POST' && req.urlWithParams === `${API}/posts/p1/like`,
    );
    latePost.flush(null, { status: 500, statusText: 'Server Error' });

    const deleteRequest = httpMock.expectOne(
      (req) =>
        req.method === 'DELETE' && req.urlWithParams === `${API}/posts/p1/like`,
    );
    deleteRequest.flush(null);

    const result = projected(makePost(), store);
    expect(result?.hasLiked).toBeFalse();
    expect(result?.likeCount).toBe(7);
  });

  it('keeps a like visible even when the base count is unknown, and settles it with the response', () => {
    store.toggleLike(makePost({ likeCount: undefined }));

    const optimistic = projected(makePost({ likeCount: undefined }), store);
    expect(optimistic?.hasLiked).toBeTrue();
    expect(optimistic?.likeCount).toBeUndefined();

    httpMock.expectOne(`${API}/posts/p1/like`).flush({ likeCount: 1, hasLiked: true });

    const settled = projected(makePost({ likeCount: undefined }), store);
    expect(settled?.likeCount).toBe(1);
  });

  it('clears every overlay state on reset', () => {
    store.toggleLike(makePost());
    httpMock.expectOne(`${API}/posts/p1/like`).flush({ likeCount: 9, hasLiked: true });

    store.reset();

    expect(store.engagement().size).toBe(0);
    expect(projected(makePost(), store)).toEqual(makePost());
  });
});
