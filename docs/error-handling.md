# Error Handling — App Guide

This guide defines the official approach to error handling in the app (Angular + Ionic), excluding `src/app/screens`.

## Goals

- Keep a consistent error flow from backend to UI.
- Avoid duplicated notifications (toasts/logs).
- Project server validations onto forms in a uniform way.
- Ease maintenance, testing, and debugging.

## Scope

- Includes: `src/app/core`, `src/app/features`, `src/app/shared`.
- Excludes: `src/app/screens/**`.

## Base contract

File: `src/app/core/models/app-error.model.ts`

```ts
export interface AppError {
  status: number;
  code?: string;
  message?: string;
  details?: AppErrorDetails;
  handled: boolean;
}
```

Key points:

- `handled` prevents double UX (interceptor/facade/global handler).
- `details.validation.fieldErrors` is the canonical format for field errors.
- `ServerValidationErrorItem.meta` enables dynamic messages (e.g. `minAge`).

## Official error pipeline

```mermaid
flowchart TD
  httpError[HttpErrorResponse] --> adapter[HttpErrorAdapter.adapt]
  adapter --> appError[AppError]
  appError --> interceptor[error.interceptor]
  interceptor -->|technical 0/429/5xx| toastGlobal[NotificationService.showError]
  interceptor -->|marks| handledFlag[markHandled]
  appError --> featureLayer[Feature page/facade]
  featureLayer -->|422/400 validation| formProjection[applyServerValidationErrors]
  featureLayer -->|business| inlineOrToast[serverError inline or facade toast]
  appError --> globalHandler[GlobalErrorHandler]
  handledFlag --> globalHandler
  globalHandler -->|if handled=true| skip[Do not duplicate notification]
```

## Responsibilities per layer

### 1) Adapter (normalization)

File: `src/app/core/adapters/http-error.adapter.ts`

- Converts `HttpErrorResponse` into `AppError`.
- Extracts `code`, `message`, `details`.
- Normalizes backend `errors` into `details.validation.fieldErrors`.

### 2) Interceptor (cross-cutting technical)

File: `src/app/core/interceptors/error.interceptor.ts`

- Retries only for `GET` + technical errors.
- Does not intercept `401` (handled by `auth.interceptor`).
- Logs according to severity (`http.utils`).
- Shows a global toast only for technical errors.
- Marks `handled=true` when it shows the technical toast.

### 3) Feature services (domain without UI)

Example: `src/app/features/profile/services/profile.service.ts`

- May log context.
- Must propagate errors (`throwError`) instead of consuming them with `EMPTY` if the UI needs to react.
- Must not show toasts or decide final UX.

### 4) Pages/Facades (presentation)

- Form pages: project server validation onto the form.
- Business errors: inline message (`serverError`) or facade depending on context.
- When displaying a message, the facade marks `error.handled = true` on the same object
  so that `GlobalErrorHandler` does not repeat the toast.
- Reuse the common helper:
  - `src/app/core/utils/form-error-handler.utils.ts`

### 5) Global handler (last safety net)

File: `src/app/core/errors/global-error-handler.ts`

- If `AppError.handled === true`, it does not notify again.
- Logs the unhandled error.
- Shows a generic fallback for unexpected errors.

## Server validation on forms

File: `src/app/core/utils/server-validation-errors.utils.ts`

Rules:

- `isServerValidationError` accepts `400` and `422` when the payload has a valid shape.
- `applyServerValidationErrors`:
  - inserts `serverError` per control.
  - stores metadata in `serverErrorMeta`.
  - supports backend field → control mapping (`controlNameByServerField`).
  - supports `messageFormatter` for dynamic messages.
- `clearServerFieldErrors` clears `serverError` and `serverErrorMeta` before submit.

### Usage example (register/login)

Real signature: `handleInlineFormError({ error, form, config, facade, validationOptions })`,
where `config` is an `ErrorMapConfig` and `facade` implements `ErrorMessageFacade`.

```ts
handleInlineFormError({
  error,
  form: this.form,
  config: AUTH_ERROR_MAP['register'],
  facade: this.errorFacade,
  validationOptions: {
    messageFormatter: ({ serverField, controlName, item }) => {
      if (serverField === 'birthDate' && typeof item.meta?.['minAge'] === 'number') {
        return `You must be at least ${item.meta['minAge']} years old to register`;
      }
      return item.message;
    },
  },
});
```

## Classification policy

Files:

- `src/app/core/utils/error-handling.utils.ts`
- `src/app/core/utils/http.utils.ts`

Summary:

- `status=0`: network/offline.
- `status=429`: rate limit.
- `status>=500`: technical server error.
- `400/401/403/404`: expected business/flow errors (no global technical toast).

## Logging and security

File: `src/app/core/services/logger.service.ts`

- In production, minimum level `ERROR`.
- Recursive redaction of sensitive keys (including nested ones).
- Always include `context` and useful data, never plaintext secrets.

## Recommended patterns

- Before submit:
  - `serverError.set(null)`
  - `clearServerFieldErrors(form)`
- In form `catchError`:
  - `handleInlineFormError(...)`
- On `unknown` errors:
  - normalize with `toAppError(...)`
- In templates:
  - prefer the control's `serverError` over a generic local message.

## Anti-patterns to avoid

- Consuming errors with `EMPTY` in services when an upper layer depends on `error`.
- Showing toasts in several layers for the same error.
- Casting directly `as AppError` without prior normalization.
- Mixing UX rules into the interceptor (the interceptor is only for cross-cutting technical issues).

## Recommended minimum testing

- `HttpErrorAdapter`: mapping of `code/message/details/validation`.
- `error.interceptor`: retry, 401 bypass, `handled=true` on technical.
- `GlobalErrorHandler`: skips handled; fallback for not handled.
- Critical forms: `serverError` mapping and prior cleanup.

Reference specs: see [Testing — Specs that must stay in sync with error handling](./testing.md).
