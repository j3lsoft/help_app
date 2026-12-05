# Testing

## Conventions

- **Test file location**: `*.spec.ts` colocated with source (`ng test` runs Karma + Jasmine, ChromeHeadless by default — see `karma.conf.js`)
- **`src/app/screens/**` is excluded from the default suite**: those are licensed template screens, outside the app's error-handling rules. Their specs rely on browser media autoplay and do not pass in ChromeHeadless, so including them aborts the whole run. Run them explicitly with `ng test --include="src/app/screens/**/*.spec.ts"` when working on that template code.
- **Single test file**: `ng test --include="src/app/features/auth/**/*.spec.ts"`
- **Coverage output**: `coverage/app/`

## Specs that must stay in sync with error handling

When modifying error-handling or validation logic, add or update these specs:

- `src/app/core/adapters/http-error.adapter.spec.ts`
- `src/app/core/interceptors/error.interceptor.spec.ts`
- `src/app/core/errors/global-error-handler.spec.ts`
- `src/app/core/utils/server-validation-errors.utils.spec.ts`
