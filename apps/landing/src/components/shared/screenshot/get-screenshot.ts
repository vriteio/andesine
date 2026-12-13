import { getImage } from "astro:assets";
import { type ImageMetadata } from "astro";
import { type ScreenshotImage } from ".";
import type { ScreenshotDetail } from "./details";

// The entry column is at most 44rem wide; 2x covers high-density screens.
const getWebP = (src: ImageMetadata, width = 704) =>
  getImage({ src, width, densities: [1, 2], format: "webp" });
const getScreenshot = async (
  image: ImageMetadata,
  darkImage: ImageMetadata,
  details: ScreenshotDetail[]
): Promise<ScreenshotImage> => {
  // The enlarged view fills most of the screen; 1512px is the screenshots' 1x size.
  const [{ src, srcSet, attributes }, dark, large, darkLarge] = await Promise.all([
    getWebP(image),
    getWebP(darkImage),
    getWebP(image, 1512),
    getWebP(darkImage, 1512)
  ]);

  return {
    src,
    srcset: srcSet.attribute,
    darkSrcset: dark.srcSet.attribute,
    largeSrc: large.src,
    largeSrcset: large.srcSet.attribute,
    darkLargeSrcset: darkLarge.srcSet.attribute,
    width: attributes.width,
    height: attributes.height,
    details
  };
};

export { getScreenshot };
