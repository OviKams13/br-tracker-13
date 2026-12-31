/**
 * Makes the icons of the installed app from the SVG logo (plan 8.1):
 * `npm run icons`. It reads the local `a.photo/` folder, which is not on GitHub,
 * so it runs on the PC only and its output is committed. Never part of a build.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { ico } from "./ico";

const SOURCE = "a.photo";
const OUT = path.join("public", "icons");
/** `page`, behind the icons that must have no transparent corner */
const BACKGROUND = "#0D1117";

const SVG = {
  main: ["15 - Icon main.svg", "icon.svg"],
  phone: ["16 - Icon phone.svg", "icon-phone.svg"],
  small: ["17 - Icon 16px.svg", "icon-16.svg"],
  header: ["18 - Logo header.svg", "logo.svg"],
} as const;

/** The logo without its content-credentials metadata. */
async function readSvg(file: string): Promise<string> {
  const svg = await readFile(path.join(SOURCE, file), "utf8");
  return svg
    .replace(/<metadata>[\s\S]*?<\/metadata>/g, "")
    .replace(/\s+xmlns:c2pa="[^"]*"/g, "")
    .trim();
}

function render(svg: string, size: number) {
  return sharp(Buffer.from(svg)).resize(size, size).ensureAlpha();
}

/** A square with a full background, without an alpha channel. */
function opaque(svg: string, size: number) {
  return sharp(Buffer.from(svg))
    .resize(size, size)
    .flatten({ background: BACKGROUND });
}

async function main() {
  await mkdir(OUT, { recursive: true });

  const svg = {} as Record<keyof typeof SVG, string>;
  for (const [key, [from, to]] of Object.entries(SVG)) {
    const content = await readSvg(from);
    svg[key as keyof typeof SVG] = content;
    await writeFile(path.join(OUT, to), `${content}\n`);
  }

  for (const size of [192, 512]) {
    await render(svg.main, size)
      .png()
      .toFile(path.join(OUT, `icon-${size}.png`));
  }
  await opaque(svg.phone, 512)
    .png()
    .toFile(path.join(OUT, "icon-maskable-512.png"));
  await opaque(svg.phone, 180)
    .png()
    .toFile(path.join(OUT, "apple-icon-180.png"));

  // 16 px is drawn apart: "13" only. "BR 13" cannot be read at that size.
  const favicon = await Promise.all(
    (
      [
        [svg.small, 16],
        [svg.main, 32],
        [svg.main, 48],
      ] as const
    ).map(async ([source, size]) => ({
      size,
      png: await render(source, size).png().toBuffer(),
    })),
  );
  await writeFile(path.join("public", "favicon.ico"), ico(favicon));

  console.log(`Icons written to ${OUT} and public/favicon.ico.`);
}

main().catch((error: unknown) => {
  console.error(
    "Icons failed:",
    error instanceof Error ? error.message : error,
  );
  process.exitCode = 1;
});
