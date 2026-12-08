---
name: Help
description: Social media app with an electric-cyan pulse on deep ink navy.
colors:
  electric-cyan: "#12c3ec"
  ink-navy: "#041331"
  white: "#ffffff"
  black: "#000000"
  gray: "#949494"
  dark-gray: "#6b6b6b"
  light-gray: "#b7b7b7"
  extra-light-gray: "#e6e6e6"
  danger: "#c81e3f"
  signal-red: "#ff0000"
  signal-blue: "#3a7bd5"
  signal-green: "#35cb00"
  signal-orange: "#ffac33"
typography:
  display:
    fontFamily: "OpenSans, sans-serif"
    fontSize: "22px"
    fontWeight: 700
    lineHeight: 1.2
  headline:
    fontFamily: "OpenSans, sans-serif"
    fontSize: "20px"
    fontWeight: 800
    lineHeight: 1.25
  title:
    fontFamily: "OpenSans, sans-serif"
    fontSize: "18px"
    fontWeight: 700
    lineHeight: 1.3
  body:
    fontFamily: "OpenSans, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.4
  label:
    fontFamily: "OpenSans, sans-serif"
    fontSize: "12px"
    fontWeight: 600
    letterSpacing: "0.02em"
rounded:
  xs: "4px"
  sm: "5px"
  md: "10px"
  lg: "18px"
  pill: "999px"
  circle: "50%"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "20px"
  xl: "25px"
components:
  button-primary:
    backgroundColor: "{colors.electric-cyan}"
    textColor: "{colors.white}"
    rounded: "{rounded.md}"
    padding: "15px"
  button-follow:
    backgroundColor: "{colors.electric-cyan}"
    textColor: "{colors.white}"
    rounded: "{rounded.md}"
    padding: "8px 5px"
  button-follow-following:
    backgroundColor: "{colors.white}"
    textColor: "{colors.electric-cyan}"
    rounded: "{rounded.md}"
    padding: "8px 5px"
  card-media:
    backgroundColor: "{colors.white}"
    rounded: "{rounded.lg}"
    padding: "0"
  input-auth:
    backgroundColor: "transparent"
    textColor: "{colors.white}"
    rounded: "{rounded.sm}"
    padding: "4px 0"
  nav-tabbar:
    backgroundColor: "{colors.white}"
    textColor: "{colors.light-gray}"
    height: "60px"
  toast-glass:
    backgroundColor: "{colors.ink-navy}"
    textColor: "{colors.white}"
    rounded: "{rounded.lg}"
    padding: "16px"
---

# Design System: Help

## Overview

**Creative North Star: "El Pulso Cian"**

This is a mobile social app whose visual identity is a pulse of electric cyan against deep ink navy. The feed itself stays light and quiet — white surfaces carrying people, photos and text — while immersion happens in the dark: the auth shell, avatar fallbacks, image scrims, lightbox and glass toasts all drop to navy. Cyan is the signal that something can be acted on or is active now: the primary button, the selected tab, a link, an unseen story ring, the focus ring. The pairing reads sharp, fast and technological, never decorative for its own sake.

Density is high but controlled. A 44px top bar and a 60px tab bar frame a full-width feed; content groups repeat at 20px horizontal margins, avatars are circular, media is a soft 18px rectangle, and a 2px indicator under a tab or segment does the work a heavier shape would elsewhere. Micro-interactions carry the personality: like and save icons pop on a cubic-bezier curve, carousel dots stretch, onboarding dots widen. Motion is short, purposeful and disabled under `prefers-reduced-motion`.

It is not a warm editorial canvas and not a playful neon playground — both directions were explicitly declined. Depth is reserved for moments that lift off the page: a glass toast, a modal backdrop, a scrim over a bright photo. Everywhere else the interface is flat at rest.

**Key Characteristics:**
- Electric cyan `#12c3ec` is the action and active-state color; ink navy `#041331` owns immersive backgrounds.
- Open Sans in seven text steps (10/12/14/16/18/20/22px) with weights 400–800, no second family.
- Circular people (avatars, story rings), 10px interactive rectangles, 18px media cards.
- Flat content, glass overlays; depth only when something rises above the feed.
- Compact touch targets with visible 2px cyan focus rings and reduced-motion fallbacks.

## Colors

The palette is a cool two-tone core — one electric accent, one near-black navy — held together by a neutral gray ladder and four small semantic hues.

### Primary
- **Electric Cyan** (`#12c3ec`): the pulse. Fills the primary auth button and the floating create button, marks selected tabs and segment buttons, underlines valid inputs, draws story rings and the keyboard focus ring, and accents toasts. Defined as both `--primaryColor` and `--ion-color-primary`.

### Secondary
- **Ink Navy** (`#041331`): the depth. Background of the auth shell and the app pre-render shell, avatar and post initials fallback, media scrims and the base of the glass toast gradient. Defined as `--secondaryColor`.

### Neutral
- **White** (`#ffffff`): the canonical content surface and the text color on navy; top bars, tab bar, cards and the `--background` of `ion-content`.
- **Black** (`#000000`): high-emphasis text on white and the full-screen lightbox background.
- **Gray** (`#949494`): primary secondary text — timestamps, labels, usernames and inactive counts.
- **Dark Gray** (`#6b6b6b`): secondary text one notch darker, used for compact badges.
- **Light Gray** (`#b7b7b7`): unselected tab icons and tertiary hints.
- **Extra Light Gray** (`#e6e6e6`): hairline dividers, auth form separators and subtle badge backgrounds.

### Semantic accents
- **Signal Red** (`#ff0000`): liked state and its radiating burst; **Danger** (`#c81e3f`): form errors and error toasts.
- **Signal Green** (`#35cb00`): success toast and green inline text; **Signal Orange** (`#ffac33`): warning toast and orange inline text.
- **Signal Blue** (`#3a7bd5`): secondary link text, quieter than cyan.

Named rules:

**The Cyan Spark Rule.** Cyan marks what can be done or is active. It never becomes a large background field; navy owns the immersive surfaces.

**The One Accent Rule.** Status hues appear only inside their state (error, success, warning, like). They never compete with cyan for action color.

## Typography

**Display Font:** Open Sans (no fallback stack is declared in the project; `*` sets `font-family: "OpenSans"`)
**Body Font:** Open Sans (same family across all roles)
**Label/Mono Font:** none

**Character:** Single-family, geometric and unpretentious. Weight, size and color do all the hierarchy work; there is no display face and no italic voice. Labels lean on 600/800 weights to stay readable at 10–12px on dark backgrounds.

### Hierarchy
- **Display** (700, 22px, 1.2): largest text step (`whiteColor22Bold`), used for large onboarding/auth statements.
- **Headline** (800, 20px, 1.25): high-emphasis points such as `primaryColor20ExtraBold`; 20px/700 is the common headline weight.
- **Title** (600–700, 18px, 1.3): page titles, profile name, primary button labels, input text.
- **Body** (400, 14px, 1.4): feed text, descriptions, statistics labels, inline links. 16px/400 is the roomier body variant on auth screens.
- **Label** (600, 12px, 0.02em): metadata, action counts, badges; 10px/600 is reserved for micro-labels on dark surfaces.

The reusable utility classes follow a strict `color + size + weight` naming pattern (for example `grayColor14Regular`, `whiteColor16SemiBold`, `primaryColor14Bold`), defined in `src/theme/styles.scss`.

**The Seven-Step Rule.** Text uses only the 10/12/14/16/18/20/22px steps and the declared weights 400/500/600/700/800. Larger numbers in the codebase are icon sizes or initials, not new text steps.

## Layout

Mobile-first and edge-to-edge. Ionic provides the shell: `ion-content` is white; the tab bar is 60px plus `env(safe-area-inset-bottom)`, with the floating create button lifted above it; shared `app-top-bar` and `app-back-header` hold a 44px white bar with 12px/20px padding and a 1–2px shadow separator. Pages that have no header use `.safe-area-top-content` for `env(safe-area-inset-top)` instead of a hardcoded status-bar offset.

Horizontal rhythm is 20px on page content (`.margin20`), 12–20px inside controls, and 5–10px between compact list items. The feed is a single full-width column; stories, suggestions and media use horizontal scroll with hidden scrollbars. Media fills the card width and takes its height from `--post-carousel-height` instead of a fixed global value. Auth screens invert to the navy shell with 20px margins and 25px vertical field spacing.

## Elevation & Depth

Hybrid, and deliberately restrained. Content surfaces are flat; the small shadows on headers and segment bars are separators, not lift. Real depth appears only on overlays: toasts use layered navy gradients, a 1px white hairline, `backdrop-filter: blur(18px) saturate(140%)` and a long soft shadow; modals blur their backdrop by 6px; the lightbox is pure black at full screen. Photos get a navy gradient scrim so floating controls stay legible.

### Shadow Vocabulary
- **Header separator** (`box-shadow: 0 1px 3px rgba(0, 0, 0, 0.15)`): top bar; back header uses `0 2px 3px rgba(0, 0, 0, 0.15)`.
- **Control lift** (`box-shadow: 0 2px 9px rgba(0, 0, 0, 0.15)`): sheets and popover action buttons.
- **Floating action** (`box-shadow: 0 3px 6px rgba(0, 0, 0, 0.3)`): the circular create button over the tab bar.
- **Media lift** (`box-shadow: 0 10px 30px rgba(4, 19, 49, 0.1)`): post media card.
- **Glass overlay** (`box-shadow: 0 26px 50px -18px rgba(2, 10, 28, 0.78), 0 8px 20px -6px rgba(2, 10, 28, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.09)`): toast wrapper.
- **Accent glow** (`box-shadow: 0 8px 24px rgba(18, 195, 236, 0.42)`): cyan glowing accents on dark surfaces.

**The Crystal-at-Rest Rule.** Surfaces sit flat. Blur, gradients and long shadows belong to overlays — toast, modal, lightbox, photo scrim — never to ordinary feed rows.

## Shapes

People are circles; controls are softly rounded rectangles. Avatars, story rings, icon buttons and the floating create button are all `border-radius: 50%`. Interactive rectangles use 5px for small controls and OTP boxes, 10px for buttons, follow controls, chips, popovers and modals, and 18px for media cards and toasts. Pills and counters use `999px`; dividers are 1px, story and follow outlines are 2px/1.5px cyan or gray strokes.

**The Circle-and-Ten Rule.** A person or an action that floats is circular; a button, chip or dialog is 10px. Keep the 18px radius for image surfaces only.

## Components

### Buttons
- **Shape:** 10px radius; compact variants 5px; circular icon actions 50%.
- **Primary:** electric cyan fill, white label, 15px padding (`app-auth-primary-button`). Disabled state keeps the fill but drops to `opacity: 0.7` and `pointer-events: none`.
- **Follow:** 1.5px cyan border, cyan fill with white text; the following state swaps to white fill with cyan text. Padding is 8px/5px in cards and profile, 5px/15px in lists.
- **Hover / Focus / Active:** press feedback is a 160ms scale (0.9 on press, 1.08 on hover for post actions); keyboard focus is a 2px cyan outline with 2px offset on the circular hit area.

### Chips
- **Style:** pill (`999px`), `rgba(4, 19, 49, 0.42)` background with `blur(8px) saturate(140%)`, white 11px/700 text; the profile "follows you" badge is instead 4px radius on extra-light-gray with dark-gray 11px/500 text.
- **State:** selected carousel dots stretch from 6px to 18px and turn white; unselected dots are 6px at 55% white.

### Cards / Containers
- **Corner Style:** 18px for post media, 10px for dialogs and popovers, 5px for small sheets.
- **Background:** white; media placeholder `#eef1f4`; avatar fallback is a cyan-to-navy 135° gradient.
- **Shadow Strategy:** see Elevation & Depth — media lift, glass overlay for toasts, none for plain rows.
- **Border:** 1px extra-light-gray around media; 1px `rgba(255, 255, 255, 0.1)` hairline on glass overlays.
- **Internal Padding:** 20px for page-level blocks, 8–10px for media controls, 4px for mastheads.

### Inputs / Fields
- **Style:** transparent on navy, 18px white text, gray 16px labels, placeholder white at full opacity; a 1px extra-light-gray divider replaces a box border. OTP boxes are 40×40px, 5px radius, 1.5px light-gray outline, 2px cyan on focus.
- **Focus:** 2px cyan outline or Ionic's `--highlight-color: var(--primaryColor)`.
- **Error / Disabled:** 14px/600 signal-red inline messages; disabled controls drop to 0.6–0.7 opacity.

### Navigation
- **Top bar / back header:** 44px white bar, 12px/20px padding, `0 1–2px 3px rgba(0, 0, 0, 0.15)` shadow, 18px back icon, centered title, 22px menu icons. Selected tab and segment use cyan; unselected icons use light gray or gray.
- **Tab bar:** 60px white bar plus safe-area inset; three/four 24px icons; a 65px cyan circle with a 5px white border floats above as the create action.
- **Mobile treatment:** full-width, thumb-reachable bottom navigation; shared headers are preferred over bespoke ones.

### Signature: Glass Toast
Anchored above the tab bar, `max-width: min(92vw, 460px)`, 16px radius, navy gradient with an inset white hairline, a 36px rounded icon tile tinted by state color, 14px/500 message, round action button, and a 2px cyan progress line that scales down over the toast duration. Success, error, warning and info swap the accent to green, danger, orange and cyan.

### Signature: Story Ring
60px circle, 52px image inside, 2px border: cyan when unseen, gray when seen, dashed cyan for the add tile on a pale-blue fill. The dot beside a username is the same accent logic at small scale.

## Do's and Don'ts

### Do:
- **Do** use `--primaryColor` for actions, active states, links, story rings and focus rings, and `--secondaryColor` for immersive dark surfaces.
- **Do** keep touch targets around 44–48px and give keyboard users a 2px cyan focus ring with 2px offset.
- **Do** use the shared `app-top-bar` and `app-back-header`, and `.safe-area-top-content` on headerless screens.
- **Do** respect `env(safe-area-inset-bottom)` on the tab bar and `env(safe-area-inset-top)` on overlays.
- **Do** use the seven text steps and the `color + size + weight` utility classes from `theme/styles.scss`.
- **Do** preserve the `prefers-reduced-motion` fallbacks on animated actions and toasts.

### Don't:
- **Don't** hardcode status-bar spacing; insets are resolved at layout level.
- **Don't** put glass blur or long shadows on resting feed rows — depth is for overlays only.
- **Don't** use a second typeface, italic text or arbitrary text sizes for body copy.
- **Don't** let status colors replace cyan as the action color.
- **Don't** hide scrollbars globally except in the dedicated horizontal-scroll utilities, and never remove a focus indicator without a replacement.