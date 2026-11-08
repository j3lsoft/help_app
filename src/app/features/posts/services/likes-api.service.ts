import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '@env/environment';
import { Observable } from 'rxjs';
import { PaginatedLikedPostsResponseDto, PostLikeResponseDto } from '../models/likes.dto';

/** Options for listing the Viewer's LikedPosts. */
interface GetLikedPostsOptions {
  /** Opaque base64 cursor from the previous page's nextCursor. */
  cursor?: string | null;
  /** Number of items per page. */
  limit?: number;
}

@Injectable({
  providedIn: 'root',
})
export class LikesApiService {
  private readonly baseUrl = environment.apiBaseUrl;
  private readonly http = inject(HttpClient);

  /**
   * Idempotent: repeating the call is a no-op and still returns the current
   * state. Only published posts are likeable (404 otherwise).
   */
  like(postId: string): Observable<PostLikeResponseDto> {
    return this.http.post<PostLikeResponseDto>(
      `${this.baseUrl}/api/v1/posts/${postId}/like`,
      {}
    );
  }

  /**
   * Idempotent no-op when there is nothing to remove; answers 204 with no
   * counter, so the caller keeps its client-trusted decrement until the next
   * authoritative read.
   */
  unlike(postId: string): Observable<void> {
    return this.http.delete<void>(
      `${this.baseUrl}/api/v1/posts/${postId}/like`
    );
  }

  /**
   * Private list: only the authenticated Viewer sees their own likes, newest
   * like first. No `includeTotal` (no UI needs that COUNT query).
   */
  getLikedPosts(options: GetLikedPostsOptions = {}): Observable<PaginatedLikedPostsResponseDto> {
    let params = new HttpParams().set('limit', options.limit ?? 20);
    if (options.cursor) {
      params = params.set('cursor', options.cursor);
    }
    return this.http.get<PaginatedLikedPostsResponseDto>(
      `${this.baseUrl}/api/v1/me/likes`,
      { params }
    );
  }
}
