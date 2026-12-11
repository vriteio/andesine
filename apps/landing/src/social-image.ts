// Link preview image of a page; `social-images.ts` renders them after the build.
const socialImagePath = (pagePath: string): string => {
  const name = pagePath.replace(/^\/|\/$/g, "").replaceAll("/", "-") || "home";

  return `/_landing/social/${name}.png`;
};

export { socialImagePath };
