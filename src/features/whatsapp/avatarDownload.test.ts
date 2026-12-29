import { describe, expect, test } from "vitest";
import { WHATSAPP_AVATAR_MAX_BYTES } from "@/constants/whatsapp";
import { downloadProfilePicture, sniffImageMime } from "./avatarDownload";
import { sig } from "./whatsapp.test-helpers";

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const URL_OK = "https://pps.whatsapp.net/v/t61/abc.jpg?oe=1";

const answering = (body: Buffer, status = 200) => {
  const seen: string[] = [];
  const fetcher = (input: string): Promise<Response> => {
    seen.push(input);
    return Promise.resolve(new Response(new Uint8Array(body), { status }));
  };
  return { fetcher, seen };
};

describe("downloadProfilePicture", () => {
  test("returns the bytes with the sniffed image type", async () => {
    const got = await downloadProfilePicture(URL_OK, sig(), answering(JPEG).fetcher);
    expect(got).toEqual({ bytes: JPEG, mime: "image/jpeg" });
  });

  test("never fetches anything that is not a https whatsapp.net address", async () => {
    const { fetcher, seen } = answering(JPEG);
    for (const url of [
      "http://pps.whatsapp.net/a.jpg",
      "https://evil.test/a.jpg",
      "https://whatsapp.net.evil.test/a.jpg",
      "https://garage:3900/a",
      "nonsense",
    ]) {
      expect(await downloadProfilePicture(url, sig(), fetcher)).toBeNull();
    }
    expect(seen).toEqual([]);
  });

  test("rejects failed responses, non images, empty and oversized bodies", async () => {
    const huge = Buffer.concat([JPEG, Buffer.alloc(WHATSAPP_AVATAR_MAX_BYTES)]);
    for (const answer of [
      answering(JPEG, 403),
      answering(Buffer.from("<html></html>")),
      answering(Buffer.alloc(0)),
      answering(huge),
    ]) {
      expect(await downloadProfilePicture(URL_OK, sig(), answer.fetcher)).toBeNull();
    }
  });

  test("recognizes png and webp", () => {
    expect(sniffImageMime(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d]))).toBe("image/png");
    expect(sniffImageMime(Buffer.from("RIFF0000WEBPVP8 "))).toBe("image/webp");
    expect(sniffImageMime(Buffer.from("<svg/>"))).toBeNull();
  });
});
