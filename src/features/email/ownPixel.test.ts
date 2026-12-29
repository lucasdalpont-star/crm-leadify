import { describe, expect, it } from "vitest";
import { env } from "@/config/env";
import { withoutOwnPixel } from "./ownPixel";

const own = `${env.BASE_URL}/t/open/abc`;
const proxied = `https://ci3.googleusercontent.com/meips/x#${own}`;

describe("withoutOwnPixel", () => {
  it.each([own, proxied])("removes %s so reading inside the CRM never counts as an open", (src) => {
    const html = `<p>Oi</p><img width="1" height="1" alt="" src="${src}"><img src="https://cliente.com/logo.png">`;

    expect(withoutOwnPixel(html)).toBe('<p>Oi</p><img src="https://cliente.com/logo.png">');
  });

  it("keeps images that are not ours", () => {
    const html = '<img src="https://outro.com/t/open/abc">';

    expect(withoutOwnPixel(html)).toBe(html);
  });
});
