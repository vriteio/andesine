import { getImage } from "astro:assets";
import { type ImageMetadata } from "astro";
import { type ScreenshotImage } from ".";

// The entry column is at most 44rem wide; 2x covers high-density screens.
const getWebP = (src: ImageMetadata) =>
  getImage({ src, width: 704, densities: [1, 2], format: "webp" });
const getScreenshot = async (
  image: ImageMetadata,
  darkImage: ImageMetadata
): Promise<ScreenshotImage> => {
  const [{ src, srcSet, attributes }, dark] = await Promise.all([
    getWebP(image),
    getWebP(darkImage)
  ]);

  return {
    src,
    srcset: srcSet.attribute,
    darkSrcset: dark.srcSet.attribute,
    width: attributes.width,
    height: attributes.height
  };
};

export { getScreenshot };
