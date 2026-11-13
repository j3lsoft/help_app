# Single-Composer Post creation

Context: Post creation was a three-page wizard (`create-post` → `post-filter` → `post-caption-and-tag`), each with its own navigation, guards, and ephemeral state; the edit step showed a grid of 8 cells with 4 disabled placeholders and publishing only offered a spinner with no progress.

Decision: a single `Composer` screen at `tabs/create-post` that brings together live preview, a `Filters | Adjust` panel trimmed to what is functional (7 real Filters + Brightness/Contrast/Blur/Rotate, no placeholders), Content/Hashtags, and publishing with a fullscreen staged overlay (baking → uploading with a progress bar → creating). The `post-filter` and `post-caption-and-tag` routes are removed; state remains singular in `PostCreationService` to not pre-empt the per-item restructuring that will land on this same composer (`posts-interface` spec). Tag People and Add Location stay hidden; drafts remain in memory.

Considered Options: keeping the 3-page wizard with only a redesign (rejected: duplicates navigation and state with no UX benefit); composer in a modal sheet (rejected: competes with the tabs pattern and complicates the keyboard); grid of 8 with placeholders (rejected: false affordance with no contract). Web drag & drop without new plugins; inline recent-photos picker discarded because it requires a plugin that is not integrated.
