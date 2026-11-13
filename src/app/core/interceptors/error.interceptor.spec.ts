import {
  HttpClient,
  HttpInterceptorFn,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { throwError } from 'rxjs';
import { errorInterceptor } from './error.interceptor';
import { AppError } from '../models/app-error.model';
import { LoggerService } from '../services/logger.service';
import { NetworkService } from '../services/network.service';
import { NotificationService } from '../services/notification.service';

describe('errorInterceptor', () => {
  let notification: jasmine.SpyObj<NotificationService>;
  let network: jasmine.SpyObj<NetworkService>;
  let logger: jasmine.SpyObj<LoggerService>;

  beforeEach(() => {
    notification = jasmine.createSpyObj('NotificationService', ['showError']);
    notification.showError.and.resolveTo();

    network = jasmine.createSpyObj('NetworkService', ['isOnline']);
    network.isOnline.and.returnValue(true);

    logger = jasmine.createSpyObj('LoggerService', [
      'debug',
      'warn',
      'error',
      'info',
    ]);
  });

  function configure(extra: HttpInterceptorFn[] = []) {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([errorInterceptor, ...extra])),
        provideHttpClientTesting(),
        { provide: NotificationService, useValue: notification },
        { provide: NetworkService, useValue: network },
        { provide: LoggerService, useValue: logger },
      ],
    });

    return {
      http: TestBed.inject(HttpClient),
      httpMock: TestBed.inject(HttpTestingController),
    };
  }

  it('shows a global toast and marks a technical error as handled', (done) => {
    const { http, httpMock } = configure();

    http.post('/api/v1/auth/login', {}).subscribe({
      error: (error: AppError) => {
        expect(error.status).toBe(500);
        expect(error.handled).toBeTrue();
        expect(notification.showError).toHaveBeenCalledTimes(1);
        done();
      },
    });

    httpMock
      .expectOne('/api/v1/auth/login')
      .flush({}, { status: 500, statusText: 'Server Error' });
  });

  it('does not re-adapt nor toast an error already marked as handled', (done) => {
    const handled: AppError = {
      status: 500,
      handled: true,
      message: 'already shown',
    };
    const { http } = configure([() => throwError(() => handled)]);

    http.get('/api/v1/posts').subscribe({
      error: (error: AppError) => {
        expect(error).toBe(handled);
        expect(notification.showError).not.toHaveBeenCalled();
        done();
      },
    });
  });

  it('retries a technical GET error and succeeds on the third attempt', fakeAsync(() => {
    const { http, httpMock } = configure();
    let result: object | undefined;

    http.get('/api/v1/posts').subscribe({
      next: (response) => (result = response as object),
    });

    const attempt = () => httpMock.expectOne('/api/v1/posts');
    attempt().flush({}, { status: 500, statusText: 'Server Error' });
    tick(1000); // first retry delay: timer(0 * 1000)
    attempt().flush({}, { status: 500, statusText: 'Server Error' });
    tick(2000); // second retry delay: timer(1 * 1000) — advance past the interval
    attempt().flush({ items: [] });

    expect(result).toEqual({ items: [] });
    expect(notification.showError).not.toHaveBeenCalled();
    expect(logger.error).not.toHaveBeenCalled();
  }));

  it('does not retry a technical POST error', fakeAsync(() => {
    const { http, httpMock } = configure();
    let error: AppError | undefined;

    http.post('/api/v1/auth/login', {}).subscribe({
      error: (e: AppError) => (error = e),
    });

    httpMock
      .expectOne('/api/v1/auth/login')
      .flush({}, { status: 500, statusText: 'Server Error' });
    tick();

    expect(error?.status).toBe(500);
    expect(error?.handled).toBeTrue();
    expect(notification.showError).toHaveBeenCalledTimes(1);
  }));

  it('does not retry, toast, nor mark a 401 (business error owned by auth)', (done) => {
    const { http, httpMock } = configure();

    http.get('/api/v1/me').subscribe({
      error: (error: AppError) => {
        expect(error.status).toBe(401);
        expect(error.handled).toBeFalse();
        expect(notification.showError).not.toHaveBeenCalled();
        done();
      },
    });

    httpMock
      .expectOne('/api/v1/me')
      .flush({}, { status: 401, statusText: 'Unauthorized' });
  });
});
