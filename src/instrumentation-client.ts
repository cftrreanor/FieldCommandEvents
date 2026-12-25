import * as Sentry from "@sentry/nextjs";
import { scrubEvent, sentryOptions } from "@/lib/sentry-options";

// Our booth's wheel, where students spin, tells no other company about its visitors: a report would carry their
// address (docs/decided.md). The server's own errors still send alerts.
const atTheWheel = () => /^\/tmea\/(spin|rules|booth|screen)(\/|$)/.test(window.location.pathname);

// Error alerts in the browser (lib/sentry-options.ts).
if (!atTheWheel())
  Sentry.init({
    ...sentryOptions,
    // Errors only: without this, every visit is reported when its page opens.
    integrations: (all) => all.filter((i) => i.name !== "BrowserSession"),
    beforeSend: (event) => (atTheWheel() ? null : scrubEvent(event)),
  });

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
