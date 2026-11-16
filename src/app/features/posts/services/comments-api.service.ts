import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '@env/environment';
import { Observable } from 'rxjs';
import {
  CommentResponseDto,
  CreateCommentRequestDto,
  PaginatedCommentsResponseDto,
} from '../models/comment.dto';

/** Options for listing one level of the comments tree. */
interface GetCommentsOptions {
  /** Opaque base64 cursor from the previous page's nextCursor. */
  cursor?: string | null;
  /** Number of items per page. */
  limit?: number;
}

@Injectable({
  providedIn: 'root',
})
export class CommentsApiService {
  private readonly baseUrl = environment.apiBaseUrl;
  private readonly http = inject(HttpClient);

  /**
   * Creates a root comment for a published Post. Answers 201 with the created
   * resource (real id, author block, createdAt), so callers append the answer
   * instead of projecting a temporary comment.
   */
  create(postId: string, content: string): Observable<CommentResponseDto> {
    const body: CreateCommentRequestDto = { content };
    return this.http.post<CommentResponseDto>(
      `${this.baseUrl}/api/v1/posts/${postId}/comments`,
      body
    );
  }

  /**
   * Replies to a comment at any depth: the Post is inherited from the parent,
   * so it never travels in the path. A removed parent answers 422.
   */
  reply(commentId: string, content: string): Observable<CommentResponseDto> {
    const body: CreateCommentRequestDto = { content };
    return this.http.post<CommentResponseDto>(
      `${this.baseUrl}/api/v1/comments/${commentId}/replies`,
      body
    );
  }

  /**
   * Roots of a Post's comment tree, newest first. One level per request: a
   * cursor issued here can never be replayed at another level.
   */
  getRoots(
    postId: string,
    options: GetCommentsOptions = {}
  ): Observable<PaginatedCommentsResponseDto> {
    let params = new HttpParams().set('limit', options.limit ?? 20);
    if (options.cursor) {
      params = params.set('cursor', options.cursor);
    }
    return this.http.get<PaginatedCommentsResponseDto>(
      `${this.baseUrl}/api/v1/posts/${postId}/comments`,
      { params }
    );
  }

  /**
   * Direct replies of one comment, oldest first: a thread is read as a
   * conversation. Tombstones included (they are what `replyCount` counts).
   */
  getReplies(
    commentId: string,
    options: GetCommentsOptions = {}
  ): Observable<PaginatedCommentsResponseDto> {
    let params = new HttpParams().set('limit', options.limit ?? 20);
    if (options.cursor) {
      params = params.set('cursor', options.cursor);
    }
    return this.http.get<PaginatedCommentsResponseDto>(
      `${this.baseUrl}/api/v1/comments/${commentId}/replies`,
      { params }
    );
  }

  /**
   * Withdraws the Viewer's own comment (204, no body). Comments of other
   * authors answer 403: there is no moderation by the Post's owner. The
   * backend decides tombstone vs. physical removal from the surviving
   * descendants — the answer carries no state.
   */
  remove(commentId: string): Observable<void> {
    return this.http.delete<void>(
      `${this.baseUrl}/api/v1/comments/${commentId}`
    );
  }
}
