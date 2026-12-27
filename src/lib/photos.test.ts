import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { expect, it, vi } from "vitest";

vi.stubEnv("SC_DATA_DIR", mkdtempSync(path.join(tmpdir(), "sc-")));
const { deletePhoto, isPhotoName, photoPath, savePhoto } = await import("./photos");
const file = (data: Uint8Array | string, type = "image/jpeg") => new File([data as BlobPart], "x.jpg", { type });

it("stores a real photo smaller, as WebP, without its hidden details", async () => {
  const jpg = await sharp({ create: { width: 3000, height: 1500, channels: 3, background: "#c81e5b" } }).withExif({ IFD0: { Copyright: "secret place" } }).jpeg().toBuffer();
  const p = await savePhoto(file(new Uint8Array(jpg)));
  expect(p).toMatchObject({ width: 1600, height: 800 });
  expect(isPhotoName(p.name)).toBe(true);
  const saved = readFileSync(photoPath(p.name));
  expect((await sharp(saved).metadata()).exif).toBeUndefined();
  expect(saved.includes("secret place")).toBe(false);
  deletePhoto(p.name);
  expect(existsSync(photoPath(p.name))).toBe(false);
});
it("refuses files that only pretend to be photos, whatever type the browser claims", async () => {
  for (const bad of ['<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>', "<html></html>", "%PDF-1.7"]) await expect(savePhoto(file(bad))).rejects.toThrow(/not a photo/);
  const gif = await sharp({ create: { width: 9, height: 9, channels: 3, background: "red" } }).gif().toBuffer();
  await expect(savePhoto(file(new Uint8Array(gif)))).rejects.toThrow(/not a photo/);
});
it("never accepts a name that could point outside the photo folder", () => {
  for (const n of ["../student-connect.db", "a.webp", "x".repeat(32) + ".webp", ""]) expect(isPhotoName(n)).toBe(false);
});
