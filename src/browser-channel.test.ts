import { expect, it, vi } from "vitest";
import { browserChannel } from "../scripts/browser-channel.mts";

it("defaults to Edge and lets contributors select Chrome for browser checks", () => {
  try {
    vi.stubEnv("BROWSER_CHANNEL", undefined);
    expect(browserChannel()).toBe("msedge");
    vi.stubEnv("BROWSER_CHANNEL", " ");
    expect(browserChannel()).toBe("msedge");
    vi.stubEnv("BROWSER_CHANNEL", "chrome");
    expect(browserChannel()).toBe("chrome");
  } finally {
    vi.unstubAllEnvs();
  }
});
