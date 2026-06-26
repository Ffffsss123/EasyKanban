import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize, resolve, sep } from "node:path";

const distRoot = resolve("dist");
const indexPath = join(distRoot, "index.html");
const port = Number.parseInt(process.env.PORT ?? "8080", 10);
const host = "0.0.0.0";

const contentTypes = {
  ".css": "text/css; charset=UTF-8",
  ".gif": "image/gif",
  ".html": "text/html; charset=UTF-8",
  ".ico": "image/x-icon",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".js": "text/javascript; charset=UTF-8",
  ".json": "application/json; charset=UTF-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=UTF-8",
  ".webp": "image/webp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

if (!existsSync(indexPath)) {
  console.error("[kompleteflow-web] Missing dist/index.html. Run `bun run build:web` first.");
  process.exit(1);
}

const server = createServer((request, response) => {
  const targetPath = resolveRequestPath(request.url ?? "/");
  const assetPath = resolveAssetPath(targetPath);
  const filePath = assetPath ?? indexPath;
  const extension = extname(filePath);

  response.statusCode = 200;
  response.setHeader(
    "Content-Type",
    contentTypes[extension] ?? "application/octet-stream",
  );
  response.setHeader(
    "Cache-Control",
    filePath === indexPath
      ? "no-cache"
      : "public, max-age=31536000, immutable",
  );

  if (request.method === "HEAD") {
    response.end();
    return;
  }

  createReadStream(filePath).pipe(response);
});

server.listen(port, host, () => {
  console.log(`[kompleteflow-web] Serving ${distRoot} on http://${host}:${port}`);
});

function resolveRequestPath(rawUrl) {
  try {
    const { pathname } = new URL(rawUrl, "http://localhost");
    return decodeURIComponent(pathname);
  } catch {
    return "/";
  }
}

function resolveAssetPath(pathname) {
  const normalizedPath = normalize(pathname).replace(/^(\.\.(\/|\\|$))+/, "");
  const relativePath = normalizedPath === sep ? "" : normalizedPath.replace(/^[/\\]+/, "");
  const candidates = [
    join(distRoot, relativePath),
    join(distRoot, `${relativePath}.html`),
    join(distRoot, relativePath, "index.html"),
  ];

  for (const candidate of candidates) {
    const resolved = resolve(candidate);
    if (!resolved.startsWith(`${distRoot}${sep}`) && resolved !== distRoot) {
      continue;
    }
    if (existsSync(resolved) && statSync(resolved).isFile()) {
      return resolved;
    }
  }

  return null;
}
