import { isPublicAddress } from "@andesine/server/security";
import { lookup } from "node:dns/promises";
import { request } from "node:https";
import { isIP } from "node:net";
import { checkServerIdentity } from "node:tls";
import type { IncomingMessage } from "node:http";

interface DownloadOptions {
  accept: string[];
  maxBytes: number;
}

const readResponse = async (
  url: URL,
  accept: string[],
  signal: AbortSignal
): Promise<IncomingMessage> => {
  const hostname = url.hostname.replace(/^\[|\]$/g, "");
  const addresses = isIP(hostname)
    ? [{ address: hostname }]
    : await lookup(hostname, { all: true });

  signal.throwIfAborted();

  if (!addresses.length || addresses.some(({ address }) => !isPublicAddress(address))) {
    throw new Error("Non-public address");
  }

  return new Promise((resolve, reject) => {
    // Use the checked address, but validate TLS and Host by the original hostname.
    const download = request(
      {
        hostname: addresses[0].address,
        port: 443,
        servername: isIP(hostname) ? undefined : hostname,
        checkServerIdentity: (_hostname, certificate) => checkServerIdentity(hostname, certificate),
        path: `${url.pathname}${url.search}`,
        method: "GET",
        agent: false,
        signal,
        maxHeaderSize: 16 * 1024,
        headers: {
          "Host": url.host,
          "Accept": accept.join(","),
          "User-Agent": "Mozilla/5.0 (compatible; Andesine)",
          "Accept-Encoding": "identity"
        }
      },
      resolve
    );

    download.on("error", reject);
    download.end();
  });
};
/** Callers must hide the error, as it can have details of the network. */
const downloadPublicFile = async (
  source: string,
  { accept, maxBytes }: DownloadOptions
): Promise<{ body: Buffer; contentType: string; url: string }> => {
  const controller = new AbortController();
  const signal = controller.signal;
  const timer = setTimeout(() => controller.abort(), 30_000);
  const aborted = new Promise<never>((_resolve, reject) => {
    signal.addEventListener("abort", () => reject(signal.reason), { once: true });
  });
  const download = async () => {
    let url = new URL(source);

    for (let redirects = 0; redirects <= 3; redirects++) {
      const hasOtherPort = url.port && url.port !== "443";
      const isSupported =
        url.protocol === "https:" && !url.username && !url.password && !hasOtherPort;

      if (!isSupported) throw new Error("Unsupported URL");

      const response = await readResponse(url, accept, signal);

      try {
        if ([301, 302, 303, 307, 308].includes(response.statusCode || 0)) {
          if (!response.headers.location) throw new Error("Missing redirect URL");
          url = new URL(response.headers.location, url);
          continue;
        }

        if (response.statusCode !== 200) throw new Error("Download failed");

        const encoding = response.headers["content-encoding"];

        if (encoding && encoding !== "identity") throw new Error("Encoded response");

        const contentType = response.headers["content-type"]?.toLowerCase() ?? "";
        const mediaType = contentType.split(";")[0].trim();
        const length = Number(response.headers["content-length"]);
        const chunks: Buffer[] = [];

        let byteSize = 0;

        if (!accept.includes(mediaType)) throw new Error("Unsupported file type");
        if (length > maxBytes) throw new Error("File too large");

        for await (const chunk of response) {
          byteSize += chunk.length;
          if (byteSize > maxBytes) throw new Error("File too large");
          chunks.push(chunk);
        }

        if (!byteSize) throw new Error("Empty file");

        return { body: Buffer.concat(chunks, byteSize), contentType, url: url.href };
      } finally {
        response.destroy();
      }
    }

    throw new Error("Too many redirects");
  };

  try {
    return await Promise.race([download(), aborted]);
  } finally {
    clearTimeout(timer);
  }
};

export { downloadPublicFile };
