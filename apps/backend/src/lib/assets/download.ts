import { ORPCError } from "@orpc/server";
import { downloadPublicFile } from "#backend/lib/security";

const downloadImage = async (source: string, maxBytes: number) => {
  try {
    const { body } = await downloadPublicFile(source, {
      accept: ["image/jpeg", "image/png", "image/webp", "application/octet-stream"],
      maxBytes
    });

    return { body, filename: "Imported image" };
  } catch {
    // Do not expose DNS, internal network, or signed source URL details to clients/logs.
    throw new ORPCError("BAD_REQUEST", {
      message:
        "Could not import this image. Use a public HTTPS URL for a JPEG, PNG, or WebP within the upload size limit."
    });
  }
};

export { downloadImage };
