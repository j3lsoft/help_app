# Code Conventions

## Component naming

- **Selector prefix**: `app` (e.g., `app-profile-card`), kebab-case selectors
- **Component files**: `*.component.ts` for components, `*.page.ts` for routable pages

## Component structure

- **Change detection**: add `changeDetection: ChangeDetectionStrategy.OnPush` manually on every component — schematics do not apply it. Exception: legacy pages under `src/app/screens/**` are excluded from this rule (they still run with the default change detection); do not copy their style into new code.
- **Templates**: use Ionic components (`ion-*`) and follow reactive forms patterns

## Styles

- SCSS throughout: `src/global.scss` + `src/theme/variables.scss` for global/theme tokens, component-scoped styles for everything else

## Linting

- ESLint with `@angular-eslint`; rules apply to both `.ts` and `.html` files (template linting is on)
- Configure across `src/**/*.ts` and `src/**/*.html`
