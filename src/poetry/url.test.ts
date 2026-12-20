import { describe, expect, it } from "vitest";
import { poetryUrl } from "./catalog";

describe("poetry addresses", () => {
  it("end in a slash so GitHub Pages serves them without a redirect", () => {
    expect(poetryUrl()).toBe("/poetry/");
    expect(poetryUrl("akaki-tsereteli")).toBe("/poetry/akaki-tsereteli/");
    expect(poetryUrl("akaki", "სულიკო")).toBe("/poetry/akaki/%E1%83%A1%E1%83%A3%E1%83%9A%E1%83%98%E1%83%99%E1%83%9D/");
  });
});
