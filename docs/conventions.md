# Code Conventions

## Component naming

- **Selector prefix**: `app` (e.g., `app-profile-card`), kebab-case selectors
- **Component files**: `*.component.ts` for components, `*.page.ts` for routable pages

## Component structure

- **Change detection**: add `changeDetection: ChangeDetectionStrategy.OnPush` manually on every component — schematics do not apply it
- **Templates**: use Ionic components (`ion-*`) and follow reactive forms patterns

## Styles

- SCSS throughout: `src/global.scss` + `src/theme/variables.scss` for global/theme tokens, component-scoped styles for everything else

## Linting

- ESLint with `@angular-eslint`; rules apply to both `.ts` and `.html` files (template linting is on)
- Configure across `src/**/*.ts` and `src/**/*.html`
