# Logging System — Documentation

## Overview

The logging system provides an enterprise-grade solution for recording events in the Angular application, with support for multiple log levels, structured context, sensitive-data redaction, and different behavior between development and production environments.

## Features

- **Log levels**: DEBUG, INFO, WARN, ERROR, OFF
- **Structured logs**: JSON objects with timestamp, level, context, message, and metadata
- **Context**: identifier of the service or component emitting the log
- **Metadata**: additional data relevant to the log
- **Redaction**: automatically redacts sensitive data (passwords, tokens, cookies, etc.)
- **Production**: only outputs errors (ERROR) to console; debug, info, and warn are silenced

---

## Log Levels

| Level | Value | Description                      |
| ----- | ----- | -------------------------------- |
| DEBUG | 0     | Detailed logs for debugging      |
| INFO  | 1     | General information              |
| WARN  | 2     | Warnings                         |
| ERROR | 3     | Errors                           |
| OFF   | 4     | Silence all logs                 |

### Behavior per Environment

| Environment | Default Level | Console             |
| ----------- | ------------- | ------------------- |
| Development | DEBUG         | Visible (all)       |
| Production  | ERROR         | Errors only         |

---

## Using LoggerService

### Injection

```typescript
import { LoggerService } from '@core/services/logger.service';

constructor(private logger: LoggerService) {}
```

Or using the `inject()` function:

```typescript
private logger = inject(LoggerService);
```

### Available Methods

```typescript
// Basic logs
logger.debug(message: string, options?: LogOptions)
logger.info(message: string, options?: LogOptions)
logger.warn(message: string, options?: LogOptions)
logger.error(message: string, options?: LogOptions)

// Errors with stack trace
logger.logError(error: Error, options?: LogOptions)
```

### LogOptions Interface

```typescript
interface LogOptions {
  context?: string; // Context (e.g.: 'AuthService', 'ErrorInterceptor')
  data?: Record<string, unknown>; // Additional metadata
}
```

---

## Usage Examples

### Basic Logging

```typescript
logger.debug("Debug message");
logger.info("Info message");
logger.warn("Warning message");
logger.error("Error message");
```

### With Context

```typescript
logger.info("User logged in", { context: "AuthService" });
logger.error("Login failed", { context: "AuthService" });
```

### With Metadata

```typescript
logger.info("Request completed", {
  context: "ApiService",
  data: {
    endpoint: "/users",
    duration: 150,
    responseSize: 2048,
  },
});
```

### Errors with Stack Trace

```typescript
try {
  throw new Error("Something went wrong");
} catch (error) {
  if (error instanceof Error) {
    logger.logError(error, { context: "UserService" });
  }
}
```

### Sensitive Data (Redacted)

```typescript
logger.info("Login attempt", {
  context: "AuthService",
  data: {
    username: "user@example.com",
    password: "secret123", // Shown as '[REDACTED]'
    token: "abc123", // Shown as '[REDACTED]'
  },
});
```

**Console output**:

The `data` payload is sanitized and stored in the `LogEntry`, but **never emitted to console** — the console only receives the formatted string (plus `error.stack` when an `Error` is present):

```
[INFO ] [AuthService] Login attempt
```

---

## HTTP Error Classification

The system classifies HTTP errors to determine which log level to use:

### Helper Functions

`src/app/core/utils/http.utils.ts` exports three helpers: `HTTP_STATUS`, `isTechnicalError`, and `getHttpErrorLogLevel`:

```typescript
import { isTechnicalError, getHttpErrorLogLevel } from "@core/utils/http.utils";
```

### Classification

| Status      | Type            | Log Level |
| ----------- | --------------- | --------- |
| 0 (network) | Technical error | ERROR     |
| 400         | Expected error  | Ignored   |
| 401         | Expected error  | Ignored   |
| 403         | Expected error  | Ignored   |
| 404         | Expected error  | Ignored   |
| 429         | Rate limit      | WARN      |
| 500+        | Technical error | ERROR     |

### Usage in Services

```typescript
if (isTechnicalError(status)) {
  // 0, 500+ — log as ERROR
  logger.error("HTTP Error", { context: "ApiService", data: { status } });
}
```

Expected errors (400–404) are classified as `ignore` by `getHttpErrorLogLevel(status)`, so there is no dedicated "expected error" helper: services that need to react to them handle them as business errors (see `docs/error-handling.md`).

---

## HttpInterceptor

The `ErrorInterceptor` uses the logging system to record HTTP errors. Simplified:

```typescript
export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  return next(req).pipe(
    catchError((error: HttpErrorResponse) => {
      const logLevel = getHttpErrorLogLevel(error.status);

      if (logLevel !== "ignore") {
        logger.error("HTTP Error", {
          context: "ErrorInterceptor",
          data: { url: req.url, status: error.status },
        });
      }

      return throwError(() => error);
    }),
  );
};
```

> The snippet above is simplified. The real interceptor also skips errors already marked `handled` and accounts for the offline retry flow — see `docs/error-handling.md` for the full picture.

### Behavior

- **Technical errors** (0, 500+): logged as ERROR
- **Rate limit** (429): logged as WARN
- **Expected errors** (400-404): ignored entirely
- **Notifications**: only for technical errors and rate limit

---

## GlobalErrorHandler

Handles uncaught errors in the application:

```typescript
@Injectable()
export class GlobalErrorHandler implements ErrorHandler {
  handleError(error: unknown): void {
    if (error instanceof Error) {
      logger.logError(error, { context: "GlobalErrorHandler" });
    } else {
      logger.error("Unhandled Error", {
        context: "GlobalErrorHandler",
        data: { error: String(error) },
      });
    }
  }
}
```

> The snippet above is simplified. The real handler also skips errors already marked `handled` and shows a generic fallback via `NotificationService` — see `docs/error-handling.md` for the full picture.

---

## LogEntry Structure

```typescript
interface LogEntry {
  timestamp: string; // ISO 8601
  level: LogLevel; // Numeric level
  levelName: string; // 'DEBUG', 'INFO', 'WARN', 'ERROR'
  context: string; // Log context
  message: string; // Main message
  data?: Record<string, unknown>; // Metadata
  error?: {
    name: string; // Error.name
    message: string; // Error.message
    stack?: string; // Error.stack — attached whenever an Error object is present (ERROR entries therefore carry a stack in production too)
  };
}
```

### Output Example

The `LogEntry` above is the in-memory structure. What actually reaches the console is the formatted string only:

```
[ERROR] [ErrorInterceptor] HTTP Error
```

(`data` is sanitized into the entry but not emitted; if an `Error` object is attached, `error.stack` is printed after the line — in production too.)

---

## Best Practices

### 1. Use Meaningful Context

```typescript
// ✅ Good
logger.error("Login failed", { context: "AuthService" });

// ❌ Bad
logger.error("Login failed");
```

### 2. Include Relevant Metadata

```typescript
logger.info("Request completed", {
  context: "ApiService",
  data: { endpoint: "/users", duration: 150 },
});
```

### 3. Use logError for Real Exceptions

```typescript
try {
  await userService.updateProfile(data);
} catch (error) {
  if (error instanceof Error) {
    logger.logError(error, { context: "UserService" });
  }
}
```

### 4. Do Not Expose Sensitive Data

The logger automatically redacts `password`, `token`, `secret`, `apiKey`, `credential`, `authorization`, `cookie`, and `session` (case-insensitive substring match, recursive through nested objects and arrays, **capped at depth 4**; deeper values are left as-is).

### 5. Ignore Expected Errors in UI

Errors 400-404 must not be shown to the user as critical errors. The system already ignores them to avoid noise.

---

## Future Extensions

### Integration with External Services

The system is ready to send logs to services like Sentry, Datadog, New Relic, etc. You only need to modify the `output()` method in `LoggerService`:

```typescript
private output(entry: LogEntry): void {
  if (this.isProduction) {
    // Send to external service
    this.sendToExternalService(entry);
    return;
  }

  console.log(formatted);
}
```

### Level Customization

The log level can be configured dynamically:

```typescript
// In environment or configuration
export const environment = {
  production: true,
  logLevel: LogLevel.ERROR, // Errors only in staging
};
```

---

## Related Files

- `src/app/core/services/logger.service.ts` - Main implementation
- `src/app/core/utils/http.utils.ts` - HTTP error helpers
- `src/app/core/interceptors/error.interceptor.ts` - HTTP error interceptor
- `src/app/core/errors/global-error-handler.ts` - Global error handler
