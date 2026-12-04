import { TestBed } from '@angular/core/testing';
import {
  HttpClientTestingModule,
  HttpTestingController,
} from '@angular/common/http/testing';
import { CommentsApiService } from './comments-api.service';
import {
  CommentResponseDto,
  PaginatedCommentsResponseDto,
} from '../models/comment.dto';
import { environment } from '@env/environment';

describe('CommentsApiService', () => {
  let service: CommentsApiService;
  let httpMock: HttpTestingController;
  const baseUrl = `${environment.apiBaseUrl}/api/v1`;

  const COMMENT_DTO: CommentResponseDto = {
    id: 'comment-1',
    parentId: null,
    content: 'Nice one...',
    mentions: [],
    author: {
      id: 'user-18',
      username: 'ishankhatri',
      displayName: 'Ishan',
      avatarUrl: null,
    },
    createdAt: '2026-11-15T10:00:00Z',
    removedAt: null,
    replyCount: 2,
  };

  const PAGE: PaginatedCommentsResponseDto = {
    items: [COMMENT_DTO],
    nextCursor: null,
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
    });
    service = TestBed.inject(CommentsApiService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should POST a root comment to the post comments endpoint', () => {
    service.create('post-1', 'Nice one...').subscribe((result) => {
      expect(result).toEqual(COMMENT_DTO);
    });

    const req = httpMock.expectOne(`${baseUrl}/posts/post-1/comments`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ content: 'Nice one...' });
    req.flush(COMMENT_DTO);
  });

  it('should POST a reply to the comment replies endpoint', () => {
    service.reply('comment-1', 'So true').subscribe();

    const req = httpMock.expectOne(`${baseUrl}/comments/comment-1/replies`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ content: 'So true' });
    req.flush(COMMENT_DTO);
  });

  it('should GET roots with limit and without cursor on the first page', () => {
    service.getRoots('post-1').subscribe((result) => {
      expect(result).toEqual(PAGE);
    });

    const req = httpMock.expectOne(
      `${baseUrl}/posts/post-1/comments?limit=20`
    );
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('cursor')).toBeNull();
    req.flush(PAGE);
  });

  it('should GET roots with the previous nextCursor on later pages', () => {
    service.getRoots('post-1', { cursor: 'cursor-1' }).subscribe();

    const req = httpMock.expectOne(
      `${baseUrl}/posts/post-1/comments?limit=20&cursor=cursor-1`
    );
    expect(req.request.method).toBe('GET');
    req.flush({ items: [], nextCursor: null });
  });

  it('should GET one level of replies of a comment', () => {
    service.getReplies('comment-1').subscribe();

    const req = httpMock.expectOne(
      `${baseUrl}/comments/comment-1/replies?limit=20`
    );
    expect(req.request.method).toBe('GET');
    req.flush(PAGE);
  });

  it('should DELETE the comment and tolerate a 204 without body', () => {
    service.remove('comment-1').subscribe((result) => {
      expect(result).toBeNull();
    });

    const req = httpMock.expectOne(`${baseUrl}/comments/comment-1`);
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });
  });
});
