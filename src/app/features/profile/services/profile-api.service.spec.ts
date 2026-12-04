import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env/environment';
import { ProfileApiService } from './profile-api.service';

describe('ProfileApiService', () => {
  let service: ProfileApiService;
  let httpMock: HttpTestingController;
  const baseUrl = `${environment.apiBaseUrl}/api/v1`;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule] });
    service = TestBed.inject(ProfileApiService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('should request usernames by prefix and expose the author blocks', () => {
    let items: unknown;
    service.suggestUsernames('an').subscribe((response) => (items = response.items));

    const request = httpMock.expectOne(`${baseUrl}/users/suggest?q=an`);
    expect(request.request.method).toBe('GET');
    request.flush({
      items: [
        {
          id: 'u2',
          username: 'ana',
          displayName: 'Ana Ruiz',
          avatarUrl: null,
        },
      ],
    });

    expect(items).toEqual([
      { id: 'u2', username: 'ana', displayName: 'Ana Ruiz', avatarUrl: null },
    ]);
  });

  it('should not send a prefix shorter than two characters', () => {
    let failed = false;
    service.suggestUsernames('a').subscribe({ error: () => (failed = true) });

    httpMock.expectNone(`${baseUrl}/users/suggest?q=a`);
    expect(failed).toBeTrue();
  });

  it('should surface a short-prefix rejection from the server', () => {
    let status = 0;
    service.suggestUsernames('an').subscribe({ error: (error) => (status = error.status) });

    httpMock
      .expectOne(`${baseUrl}/users/suggest?q=an`)
      .flush({ message: 'Validation failed' }, { status: 422, statusText: 'Unprocessable' });

    expect(status).toBe(422);
  });
});
