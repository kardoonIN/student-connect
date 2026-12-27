import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { UserError } from "./act";
import { DATA_DIR } from "./db";

const PHOTOS = path.join(DATA_DIR, "photos");
export const MAX_PHOTO = 8 * 1024 * 1024;
export const isPhotoName = (name: string) => /^[a-f0-9]{32}\.webp$/.test(name);
export const photoPath = (name: string) => path.join(PHOTOS, name);

/** Redraws the picture instead of storing the upload: this proves it is a picture and drops hidden details such as location. */
export async function savePhoto(file: File): Promise<{ name: string; width: number; height: number }> {
  if (file.size > MAX_PHOTO) throw new UserError("That photo is larger than 8 MB. Choose a smaller one.");
  try {
    const input = Buffer.from(await file.arrayBuffer());
    // Looks at the file itself. The type the browser sends can be faked, and formats such as SVG can carry other content.
    if (!["jpeg", "png", "webp"].includes((await sharp(input).metadata()).format ?? "")) throw new Error("format");
    const { data, info } = await sharp(input, { limitInputPixels: 60_000_000 }).rotate()
      .resize({ width: 1600, height: 2000, fit: "inside", withoutEnlargement: true }).webp({ quality: 80 }).toBuffer({ resolveWithObject: true });
    const name = randomBytes(16).toString("hex") + ".webp";
    fs.mkdirSync(PHOTOS, { recursive: true });
    fs.writeFileSync(photoPath(name), data);
    return { name, width: info.width, height: info.height };
  } catch { throw new UserError("That file is not a photo we can open. Use a JPG, PNG or WebP picture."); }
}
export const deletePhoto = (name: string) => fs.rmSync(photoPath(name), { force: true });
