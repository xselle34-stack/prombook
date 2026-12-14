import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer } from "node:http";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { resolve, sep } from "node:path";
import serverEntry from "./dist/server/server.js";

const clientDirectory = resolve("dist/client");
const contentTypes = new Map([
  [".css", "text/css; charset=utf-8"],
  [".html", "text/html; charset=utf-8"],
  [".ico", "image/x-icon"],
  [".jpeg", "image/jpeg"],
  [".jpg", "image/jpeg"],
  [".js", "text/javascript; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".png", "image/png"],
  [".svg", "image/svg+xml"],
  [".txt", "text/plain; charset=utf-8"],
  [".webp", "image/webp"],
  [".woff", "font/woff"],
  [".woff2", "font/woff2"],
]);

async function serveStatic(pathname, response) {
  let decodedPath;
  try {
    decodedPath = decodeURIComponent(pathname);
  } catch {
    response.writeHead(400).end("Bad request");
    return true;
  }

  const filePath = resolve(clientDirectory, `.${decodedPath}`);
  if (filePath !== clientDirectory && !filePath.startsWith(`${clientDirectory}${sep}`)) {
    response.writeHead(400).end("Bad request");
    return true;
  }

  try {
    if (!(await stat(filePath)).isFile()) return false;
  } catch (error) {
    if (error.code === "ENOENT" || error.code === "ENOTDIR") return false;
    throw error;
  }

  const extension = filePath.slice(filePath.lastIndexOf(".")).toLowerCase();
  response.writeHead(200, {
    "Content-Type": contentTypes.get(extension) ?? "application/octet-stream",
    "Cache-Control": pathname.startsWith("/assets/")
      ? "public, max-age=31536000, immutable"
      : "public, max-age=300",
  });
  if (response.req.method === "HEAD") {
    response.end();
  } else {
    await pipeline(createReadStream(filePath), response);
  }
  return true;
}

const port = Number(process.env.PORT ?? 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error(`Invalid PORT value: ${process.env.PORT}`);
}

const server = createServer(async (incoming, outgoing) => {
  try {
    const protocol = incoming.headers["x-forwarded-proto"]?.split(",")[0] ?? "http";
    const host = incoming.headers.host ?? `localhost:${port}`;
    const url = new URL(incoming.url ?? "/", `${protocol}://${host}`);

    if (
      (incoming.method === "GET" || incoming.method === "HEAD") &&
      (await serveStatic(url.pathname, outgoing))
    ) {
      return;
    }

    const headers = new Headers();
    for (const [name, value] of Object.entries(incoming.headers)) {
      if (value !== undefined) {
        headers.set(name, Array.isArray(value) ? value.join(", ") : value);
      }
    }

    const controller = new AbortController();
    incoming.once("aborted", () => controller.abort());
    const hasBody = incoming.method !== "GET" && incoming.method !== "HEAD";
    const request = new Request(url, {
      method: incoming.method,
      headers,
      signal: controller.signal,
      ...(hasBody ? { body: incoming, duplex: "half" } : {}),
    });
    const result = await serverEntry.fetch(request, process.env, {});

    outgoing.statusCode = result.status;
    result.headers.forEach((value, name) => outgoing.setHeader(name, value));
    const cookies = result.headers.getSetCookie?.();
    if (cookies?.length) outgoing.setHeader("set-cookie", cookies);

    if (!result.body) {
      outgoing.end();
    } else {
      Readable.fromWeb(result.body).pipe(outgoing);
    }
  } catch (error) {
    console.error("Request failed:", error);
    if (outgoing.headersSent) {
      outgoing.destroy(error);
    } else {
      outgoing.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
      outgoing.end("Internal server error");
    }
  }
});

server.listen(port, "0.0.0.0", () => {
  console.log(`PromBook listening on 0.0.0.0:${port}`);
});
