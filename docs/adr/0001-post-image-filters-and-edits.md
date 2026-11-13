# Post image exclusive Filters + composable Edits baked on canvas

> **Status:** Accepted · **Date:** unknown (predates git tracking)
> **Relations:** The dedicated UI page originally described here was superseded by ADR 0002 (single Composer), which hosts the live preview; the state model (`PostEditState`, effective signals) and `bakeImageFilter` remain in force. This ADR also absorbs the former ADR 0002 ("Differentiated BakedImage JPEG/WebP with a 2MB budget") as the "Bake output format & budget" section below.


Context: `PostFilterPage` had a functional Filter tab (CSS string baked via `bakeImageFilter` with `ctx.filter`) and an inert Edit tab. We decided to give both real functionality and make the preview show exactly what gets published.

Decision: Filters remain exclusive (one preset at a time), Edits compose on top (Brightness/Contrast/Blur as an additional `filter` and Rotate as `transform`). State lives in `PostCreationService` as a typed `PostEditState` + `effectiveFilter`/`effectiveTransform` computeds; `bakeImageFilter` is extended to apply both on canvas (filter + rotate) and return the baked blob (see Bake output format & budget) that `PostPublishService` uploads. In v1 only Brightness/Contrast/Blur/Rotate are real; Adjust/Curves/Crop/Perspective stay disabled with a "Coming soon" badge to avoid complex cropping in this delivery. Live preview via `[style.filter]`/`[style.transform]` with a single active slider/button panel and Reset. Changing the image resets Filters+Edits; the state survives inside the Composer (the `post-filter` / `post-caption-and-tag` routes it originally navigated between no longer exist — see ADR 0002) and the thumbnail shows the `effectiveFilter`.

Considered Options: an editing library (glfx, tui.image-editor) vs native canvas — discarded for weight and lock-in, since canvas is already used for filters. Storing a single composed string vs structured state — discarded: not testable and prevents partial Reset. Full crop in v1 vs deferred — deferred for a 3x cost and the need for area-selection UX.

## Bake output format & budget

*(Absorbed from the former ADR 0002 — same artifact, same bake function: this section decides how the canvas `bakeImageFilter` produces is encoded.)*

Context: BakedImage was generated as WebP q=0.80 with a JPEG q=0.80 fallback, long side ≤1920, and a retry at q=0.70 if >800KB. For JPEG photographs this remains practical for initial upload (quality/size ratio, universal support, fast compression, no dependency on WebP/AVIF on every device) and the backend already converts to WebP/AVIF afterwards for distribution. 0.95 is excessive in weight; 0.60–0.70 introduces artifacts on faces/text.

Decision: automatic differentiated pipeline with no manual switch. Photo → JPEG q=0.85, screenshot/illustration → WebP q=0.88, image with transparency → WebP q=0.88 with alpha (PNG fallback if canvas does not support WebP with alpha). Long side ≤2048 (enough for Retina/zoom/cropping, without discarding information at 1080). EXIF strip implied by redraw. Client budget 2MB: if the blob is >2MB, retry stepped 0.85→0.80→0.75; it does not go down to 0.70 unless it is still >2MB. The backend worker generates variants (1080/720/thumbnail, WebP/AVIF). v1 heuristic without Sobel: hasAlpha via 32×32 sampling; if PNG and (width≤1600 or size<900KB) → screenshot. The `mimeType` and extension (`jpeg`/`webp`/`png`) travel in `MediaFile`. No migration: storage already stores mimeType-agnostic files. Only applies to `post_image`; `avatar:512` and `story:1080` keep their own rules.

Considered Options: always-WebP q=0.80 (leaves quality on the table and does not distinguish text), JPEG 0.95 (huge weight), JPEG 0.60–0.70 initially (artifacts), fixed frontend 1080 (discards information), client AVIF (irregular canvas support), manual "Preserve sharpness" switch (friction, discarded).
