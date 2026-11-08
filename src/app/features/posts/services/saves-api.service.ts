import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '@env/environment';
import { Observable } from 'rxjs';
import {
  PaginatedSavedPostsResponseDto,
  PostSaveResponseDto,
} from '../models/saves.dto';

/** Options for listing the Viewer's SavedPosts. */
interface GetSavedPostsOptions {
  /** Opaque base64 cursor from the previous page's nextCursor. */
  cursor?: string | null;
  /** Number of items per page. */
  limit?: number;
}

@Injectable({
  providedIn: 'root',
})
export class SavesApiService {
  private readonly baseUrl = environment.apiBaseUrl;
  private readonly http = inject(HttpClient);

  /**
   * Idempotent: repeating the call is a no-op and still returns the current
   * state. Only published posts are saveable (404 otherwise). Saves are
   * private: nothing about them is visible to other users.
   */
  save(postId: string): Observable<PostSaveResponseDto> {
    return this.http.post<PostSaveResponseDto>(
      `${this.baseUrl}/api/v1/posts/${postId}/save`,
      {}
    );
  }

  /**
   * Idempotent no-op when there is nothing to remove; answers 204 with no
   * body, so the caller keeps its projected state until the next
   * authoritative read.
   */
  unsave(postId: string): Observable<void> {
    return this.http.delete<void>(
      `${this.baseUrl}/api/v1/posts/${postId}/save`
    );
  }

  /**
   * Private list: only the authenticated Viewer sees their own saves, most
   * recently saved first. No `includeTotal` (no UI needs that COUNT query).
   */
  getSavedPosts(options: GetSavedPostsOptions = {}): Observable<PaginatedSavedPostsResponseDto> {
    let params = new HttpParams().set('limit', options.limit ?? 20);
    if (options.cursor) {
      params = params.set('cursor', options.cursor);
    }
    return this.http.get<PaginatedSavedPostsResponseDto>(
      `${this.baseUrl}/api/v1/me/saves`,
      { params }
    );
  }
}
