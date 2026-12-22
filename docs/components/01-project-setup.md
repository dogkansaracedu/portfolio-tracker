# Component 1: Project Setup — Behavioral Spec

> Layer: behavioral (tech-agnostic).

## Purpose

The application is a client-rendered single-page app: it loads once, then routes and renders entirely on the client with no full-page reloads. This component defines the foundation every other component sits on — the set of named screens, the navigation shell that wraps them, the light/dark theme, and the rule that the app is private (sign-in required) while only the login and signup screens are public. It owns no domain data; it provides the frame.

## Depends on

None. This is the foundation.

## Concepts used

None — this component is pre-domain. It defines structure (routes, shell, theme, auth gate), not any portfolio concept. Domain meaning enters from Component 2 onward.

## Behaviors / rules

- **Single-page navigation.** Moving between screens swaps content in place; no full reload. Each screen has a stable, bookmarkable URL path. Deep-linking directly to any path works (loading that URL lands on that screen, subject to the auth gate).
- **Named screens.** Exactly these authenticated screens exist:
  - `dashboard` — the default/home screen (the app root path).
  - `portfolio`
  - `transactions`
  - `performance` (currently disabled behind a feature flag; its screen is not reachable while off)
  - `retirement`
  - `budget`
  - `campaigns`
  - `settings`
  - `more` — a mobile navigation hub listing the secondary screens (see App shell below).
- **Primary vs. secondary screens.** `dashboard`, `portfolio`, and `transactions` are the primary (most-used) screens; the rest are secondary. The split only affects mobile navigation — desktop navigation and routing treat all screens equally.
- **Public screens.** `login` and `signup` are reachable without being signed in.
- **Auth gate.** All authenticated screens require a signed-in user. An unauthenticated visit to any authenticated path is redirected to `login` (the redirect replaces history so Back doesn't bounce). While the app is still determining whether a session exists, a neutral loading state shows instead of either the screen or a premature redirect.
- **Full-screen vs. shell screens.** Most authenticated screens render inside the app shell (navigation + header). At least one authenticated flow — the dedicated transaction-editing screen — renders full-screen with no side navigation and no header, so the user can focus on data entry. (Detail of which flows are full-screen is part of those components; the setup contract is only that the routing layer supports both shell-wrapped and full-screen authenticated screens.)
- **App shell.** Authenticated shell screens are wrapped by a persistent layout:
  - **Desktop:** a persistent side navigation listing all named screens, plus a top header.
  - **Mobile:** the side navigation is hidden; a fixed bottom navigation bar shows the three primary screens plus a "More" tab, plus the top header remains. The More tab opens the `more` hub screen: a list of the secondary screens (icon + label), each one tap away — so every screen is reachable in at most two taps, and adding a screen grows the hub list, never the bar.
  - The active screen is visually indicated in whichever navigation is showing, and a drill-down screen (e.g. an asset's detail) keeps its parent screen's entry highlighted in both navigations, with a matching header title on mobile. On mobile, while the user is on any secondary screen (or the hub itself), the More tab is the highlighted one.
  - Only the content region scrolls; navigation and header stay fixed.
- **Build identity.** The shell displays the running build's version and source-revision identifier, unobtrusively, at the foot of the desktop side navigation — so the user can tell at a glance which build is live after a deploy. Hovering reveals the full revision identifier and the build timestamp. The values are fixed when the bundle is built, not read at runtime; a build made outside version control still renders a stable placeholder rather than failing.
- **Failure screen.** An error that would leave a blank page shows a short message and a **Reload** button instead. If a screen cannot load because a newer version was deployed, the app first reloads itself once to pick that version up.
- **Theme.** The app supports a light and a dark theme. The choice is user-toggleable, persists across reloads and sessions, and on first visit defaults to the operating-system preference. The correct theme must be applied before first paint (no flash of the wrong theme).
- **Lazy screens.** Screens may load on demand the first time they're visited; while a screen's content is loading, a neutral placeholder shows in the content region.
- **Usage analytics.** The app reports usage events — screen views (including in-place route changes) and interactions — to an external analytics service, so the owner can review which screens and features get used from a dashboard outside the app. Reporting is fire-and-forget: it must not delay first paint, and the app behaves identically if the service is unreachable or blocked. Only production builds report, sessions are not recorded, and the text and attributes of a tapped element are never sent, since they can hold amounts.

## Contract (I/O)

Provides to all other components:

- A routing surface: the named authenticated paths, the two public paths, plus support for full-screen authenticated paths — so any component can own a screen by name.
- The app shell (side nav + bottom nav + header) into which shell screens render their content.
- A global theme state (current theme + a toggle) that any component may read or flip.
- The auth-gate guarantee: code rendered inside an authenticated screen can assume a signed-in user exists.

Consumes: a signed-in/anonymous session signal and a sign-out action (owned by the auth component) to drive the gate and the account menu.

## UI contract

What the user sees and can do:

- **App shell (authenticated, shell screens):**
  - Desktop: left side navigation with the product name/logo and all screen links (icon + label); a top header. The side navigation's bottom-left corner carries a muted build stamp (`v<version> · <short revision>`), selectable for copying, with the full revision and build time on hover.
  - Mobile: a fixed bottom bar with four tabs (icon + label) — the three primary screens and More; the side navigation is not shown; the header shows the current screen's title (including on secondary screens and the More hub). Because the header names the screen, no page repeats its own title on a mobile-width viewport — the title block and its subtitle belong to the wider layouts.
  - Header controls (right-aligned): hide/show-values toggle, theme toggle, display-currency toggle, a price-refresh control, and an account menu. (Each control's behavior belongs to its own component; setup only guarantees the header hosts them.)
  - Account menu: shows who is signed in and offers sign-out; sign-out asks for confirmation, then returns the user to `login`.
- **Public screens:** `login` and `signup` render standalone, without the app shell.
- **States:**
  - *Determining session* — neutral full-screen loading indicator (neither screen nor redirect yet).
  - *Screen loading on demand* — neutral placeholder in the content region.
  - *Unauthenticated on a private path* — redirect to `login`.
- **Dialogs on a phone:** below the small breakpoint every dialog is a full-height sheet measured against the *visible* viewport, so it follows the on-screen keyboard: a fixed header (title + close), a scrolling field area, and a footer pinned to the bottom holding the dialog's actions on **one** row. From the small breakpoint up the same dialog is the familiar centred card, capped in height, with the same scrolling middle. In both shapes the submit action is on screen without scrolling.
- **Responsive intent:** a single breakpoint splits desktop (side nav) from mobile (bottom nav). Content padding leaves room for the bottom bar on mobile so it never overlaps content, and on devices with a bottom gesture area (a notched phone) the bottom bar, the content padding and any bottom-pinned footer clear that area as well.

## Acceptance

Any stack must pass these:

- Navigating between all authenticated screens works on both a desktop-width and a mobile-width viewport, swapping content with no full reload.
- On desktop the side navigation is visible and the bottom bar is not; on mobile the bottom bar is visible and the side navigation is not. The active screen is highlighted in the visible navigation.
- On mobile, the primary screens are one tap away and every secondary screen is reachable in two (More → screen). On a secondary screen the More tab shows as active.
- On a phone-width viewport, opening any dialog shows its submit action without scrolling, and with the on-screen keyboard up the field being typed into stays visible.
- Toggling the theme switches light/dark immediately, the choice persists across a reload, and a fresh visitor with no saved choice gets the OS preference — with no wrong-theme flash on load.
- Visiting any authenticated path while signed out redirects to `login`; visiting `login` or `signup` while signed out succeeds.
- A signed-in user can open the account menu, confirm sign-out, and is returned to `login`.
- Deep-linking to any authenticated path while signed in lands on that screen inside the shell (or full-screen, for full-screen flows).
- Visiting a not-yet-loaded screen shows a neutral placeholder, then the screen.
- The desktop side navigation shows the running build's version and short revision; the deployed value matches the revision the bundle was built from, and a build made without version-control metadata still renders without error.
