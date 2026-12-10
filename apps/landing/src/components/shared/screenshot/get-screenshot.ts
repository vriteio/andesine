import { getImage } from "astro:assets";
import { type ImageMetadata } from "astro";
import { type ScreenshotImage } from ".";

// The entry column is at most 44rem wide; 2x covers high-density screens.
const getScreenshot = async (image: ImageMetadata): Promise<ScreenshotImage> => {
  const { src, srcSet, attributes } = await getImage({
    src: image,
    width: 704,
    densities: [1, 2],
    format: "webp"
  });

  return { src, srcset: srcSet.attribute, width: attributes.width, height: attributes.height };
};

export { getScreenshot };
