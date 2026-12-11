/**
 * Decide how the customer page can alert someone, from the user agent and
 * the APIs the browser exposes. Kept pure so it can be unit tested.
 */
export type AlertMode =
  | "push" // Web Push works (Chrome, Samsung Internet, Firefox on Android)
  | "in-app" // inside another app's browser (WebView): offer "Buka di Chrome"
  | "ios" // iPhone/iPad Safari: page alert only, out of scope for push
  | "page-only"; // anything else without push support

export function detectAlertMode(ua: string, hasPush: boolean): AlertMode {
  const isIOS = /iPhone|iPad|iPod/i.test(ua);
  if (isIOS) return "ios";
  const isAndroidWebView = /Android/i.test(ua) && (/; wv\)/.test(ua) || /Version\/[\d.]+ Chrome/.test(ua));
  const isKnownInApp = /FBAN|FBAV|Instagram|Line\/|TikTok|musical_ly|GSA\//i.test(ua);
  if (isAndroidWebView || isKnownInApp) return "in-app";
  return hasPush ? "push" : "page-only";
}

/** An Android intent link that reopens the same page in Chrome. */
export function chromeIntentUrl(href: string): string {
  const url = new URL(href);
  return `intent://${url.host}${url.pathname}${url.search}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(href)};end`;
}
