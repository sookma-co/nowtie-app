import { describe, expect, it } from "vitest";
import { chromeIntentUrl, detectAlertMode } from "@/lib/browser-support";

const chrome = "Mozilla/5.0 (Linux; Android 14; Redmi Note 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const samsung = "Mozilla/5.0 (Linux; Android 14; SM-A155F) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36";
const webview = "Mozilla/5.0 (Linux; Android 13; V2207; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36";
const instagram = chrome + " Instagram 300.0.0.0 Android";
const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";

describe("detectAlertMode", () => {
  it("uses push in Chrome and Samsung Internet", () => {
    expect(detectAlertMode(chrome, true)).toBe("push");
    expect(detectAlertMode(samsung, true)).toBe("push");
  });
  it("sends in-app browsers to Chrome", () => {
    expect(detectAlertMode(webview, false)).toBe("in-app");
    expect(detectAlertMode(instagram, true)).toBe("in-app");
  });
  it("keeps iPhone on page alerts", () => {
    expect(detectAlertMode(iphone, true)).toBe("ios");
  });
  it("falls back to page-only without push", () => {
    expect(detectAlertMode(chrome, false)).toBe("page-only");
  });
});

describe("chromeIntentUrl", () => {
  it("reopens the same path in Chrome with a web fallback", () => {
    const url = chromeIntentUrl("https://nowtie.sookma.works/t/abc");
    expect(url.startsWith("intent://nowtie.sookma.works/t/abc#Intent;scheme=https;package=com.android.chrome;")).toBe(true);
    expect(url).toContain(encodeURIComponent("https://nowtie.sookma.works/t/abc"));
  });
});
