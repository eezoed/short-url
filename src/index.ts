import { handleApi, json } from "./api";
import { ensureSchema, findUrl, recordClick } from "./db";
import { normalizeUrl, withQuery } from "./links";
import { notFoundPage } from "./pages";
import type { Env } from "./types";

// Static files in ./public (the admin page) are served before this Worker
// runs, so everything that reaches here is either the API or a short link.
export default {
  async fetch(request, env, ctx): Promise<Response> {
    const url = new URL(request.url);
    try {
      await ensureSchema(env.DB);
      if (url.pathname.startsWith("/api/")) {
        return await handleApi(request, env, url.pathname);
      }
      return await handleShortLink(request, env, ctx, url);
    } catch (err) {
      console.error(err);
      if (url.pathname.startsWith("/api/")) {
        return json({ error: "internal_error" }, 500);
      }
      return new Response("Internal error", { status: 500 });
    }
  },
} satisfies ExportedHandler<Env>;

async function handleShortLink(
  request: Request,
  env: Env,
  ctx: ExecutionContext,
  url: URL,
): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method not allowed", {
      status: 405,
      headers: { Allow: "GET, HEAD" },
    });
  }

  // Serve the login/admin page directly on the homepage (unless HOME_URL overrides it).
  if (url.pathname === "/") {
    const home = normalizeUrl(env.HOME_URL);
    if (home) {
      return new Response(null, {
        status: 302,
        headers: {
          Location: home,
          "Cache-Control": "no-store",
        },
      });
    }

    expires_at: number | null; // Unix timestamp in seconds, or null for permanent

    const assetUrl = new URL("/admin/", url.origin);
    let response = await env.ASSETS.fetch(new Request(assetUrl, request));
    // Follow internal canonicalization redirect if html_handling drops trailing slashes.
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("Location");
      if (location) {
        response = await env.ASSETS.fetch(
          new Request(new URL(location, url.origin), request),
        );
      }
    }
    return response;
  }

  let slug: string;
  try {
    const rawPath = url.pathname.slice(1);
    const trimmedPath = rawPath.endsWith("/") ? rawPath.slice(0, -1) : rawPath;
    slug = decodeURIComponent(trimmedPath);
  } catch {
    return notFoundPage();
  }
  if (!slug || slug.includes("/")) return notFoundPage();

  const target = await findUrl(env.DB, slug);
  if (!target) return notFoundPage(slug);

  // Count the click after responding so the redirect isn't slowed down.
  // HEAD requests are usually link-preview bots, so they don't count.
  if (request.method === "GET") {
    ctx.waitUntil(
      recordClick(env.DB, slug, Math.floor(Date.now() / 1000)).catch((err) =>
        console.error(err),
      ),
    );
  }

  return new Response(null, {
    status: 302,
    headers: {
      Location: withQuery(target, url.search),
      "Cache-Control": "no-store",
    },
  });
}
