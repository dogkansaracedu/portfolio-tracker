import { POSTHOG_KEY, POSTHOG_HOST } from "@/lib/constants/analytics"

// Usage analytics (PostHog, EU cloud), production builds only. Loaded as a
// lazy chunk after mount so the ~50KB+ SDK never delays first paint.
// Autocapture handles screen views (SPA history changes) and taps; no
// per-screen or per-button code needed.
export function initAnalytics() {
  if (!import.meta.env.PROD) return
  import("posthog-js")
    .then(({ default: posthog }) => {
      posthog.init(POSTHOG_KEY, {
        api_host: POSTHOG_HOST,
        // Opt into the current SDK behaviour set: pageviews on history
        // changes (SPA routing), pageleave events, sane autocapture.
        defaults: "2025-05-24",
        // The text and attributes of a tapped element can hold amounts.
        mask_all_text: true,
        mask_all_element_attributes: true,
        disable_session_recording: true,
      })
    })
    .catch(() => {
      // Blocked or offline: the app works the same without analytics.
    })
}
