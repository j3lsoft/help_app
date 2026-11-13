# Post image exclusive Filters + composable Edits baked on canvas

> **Status:** Accepted · **Date:** unknown (predates git tracking)
> **Relations:** The UI page described here was superseded by ADR 0003 (single Composer); the state model (`PostEditState`, effective signals) and `bakeImageFilter` remain in force.


Context: `PostFilterPage` had a functional Filter tab (CSS string baked via `bakeImageFilter` with `ctx.filter`) and an inert Edit tab. We decided to give both real functionality and make the preview show exactly what gets published.

Decision: Filters remain exclusive (one preset at a time), Edits compose on top (Brightness/Contrast/Blur as an additional `filter` and Rotate as `transform`). State lives in `PostCreationService` as a typed `PostEditState` + `effectiveFilter`/`effectiveTransform` computeds; `bakeImageFilter` is extended to apply both on canvas (filter + rotate) and return the JPEG that `PostPublishService` uploads. In v1 only Brightness/Contrast/Blur/Rotate are real; Adjust/Curves/Crop/Perspective stay disabled with a "Coming soon" badge to avoid complex cropping in this delivery. Live preview via `[style.filter]`/`[style.transform]` with a single active slider/button panel and Reset. Changing the image resets Filters+Edits; navigating between `post-filter` and `post-caption-and-tag` preserves them and the thumbnail shows the `effectiveFilter`.

Considered Options: an editing library (glfx, tui.image-editor) vs native canvas — discarded for weight and lock-in, since canvas is already used for filters. Storing a single composed string vs structured state — discarded: not testable and prevents partial Reset. Full crop in v1 vs deferred — deferred for a 3x cost and the need for area-selection UX.
