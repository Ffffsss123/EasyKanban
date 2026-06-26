import { formatHashtagLabel } from "@/lib/labels";

describe("formatHashtagLabel", () => {
  it("prefixes labels with a hashtag", () => {
    expect(formatHashtagLabel("mobile")).toBe("#mobile");
  });

  it("preserves existing hashtags and trims whitespace", () => {
    expect(formatHashtagLabel(" #blocked ")).toBe("#blocked");
  });
});
