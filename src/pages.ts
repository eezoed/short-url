function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderCard(
  title: string,
  badge: string,
  heading: string,
  message: string,
  isNotFound: boolean,
): string {
  const safeTitle = escapeHtml(title);
  const safeBadge = escapeHtml(badge);
  const safeHeading = escapeHtml(heading);
  const safeMessage = escapeHtml(message);
  const badgeClass = isNotFound ? "badge badge-error" : "badge";
  const headingClass = isNotFound ? "code-404" : "code-home";
  const buttonHref = isNotFound ? "/" : "/admin";
  const buttonLabel = isNotFound ? "Back to homepage" : "Open admin login";

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex">
  <meta name="theme-color" content="#09090B">
  <title>${safeTitle}</title>
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet">
  <style>
    :root {
      color-scheme: dark;
      --bg: #09090b;
      --surface: rgba(17, 17, 20, 0.94);
      --border: rgba(255, 255, 255, 0.1);
      --fg: #f4f4f5;
      --muted: #a1a1aa;
      --accent-soft: rgba(99, 102, 241, 0.14);
      --accent-border: rgba(99, 102, 241, 0.3);
      --accent-text: #a5b4fc;
      --danger-soft: rgba(244, 63, 94, 0.13);
      --danger-border: rgba(244, 63, 94, 0.28);
      --danger-text: #fb7185;
    }
    *, *::before, *::after { box-sizing: border-box; }
    html, body {
      margin: 0;
      min-height: 100vh;
      background: var(--bg);
      color: var(--fg);
      font-family: "Inter", system-ui, -apple-system, "Segoe UI", sans-serif;
      -webkit-font-smoothing: antialiased;
    }
    body {
      position: relative;
      display: grid;
      place-items: center;
      padding: 32px 16px;
      background-image: radial-gradient(rgba(255, 255, 255, 0.1) 1px, transparent 1px);
      background-size: 24px 24px;
    }
    .ambient-glow {
      pointer-events: none;
      position: fixed;
      inset: 0 0 auto 0;
      height: 320px;
      background: linear-gradient(to bottom, rgba(99, 102, 241, 0.11), transparent);
      z-index: 0;
    }
    .card {
      position: relative;
      z-index: 1;
      width: min(420px, 100%);
      padding: 40px 32px;
      border-radius: 24px;
      border: 1px solid var(--border);
      background: var(--surface);
      backdrop-filter: blur(20px);
      -webkit-backdrop-filter: blur(20px);
      box-shadow: 0 24px 60px -20px rgba(0, 0, 0, 0.8);
      text-align: center;
    }
    .badge {
      display: inline-flex;
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      padding: 4px 12px;
      border-radius: 999px;
      border: 1px solid var(--accent-border);
      background: var(--accent-soft);
      color: var(--accent-text);
      font-family: "JetBrains Mono", ui-monospace, "SF Mono", Consolas, monospace;
      font-size: 12px;
      font-weight: 500;
    }
    .badge-error {
      border-color: var(--danger-border);
      background: var(--danger-soft);
      color: var(--danger-text);
    }
    .code-404 {
      margin: 16px 0 0;
      font-size: 72px;
      line-height: 1;
      font-weight: 700;
      letter-spacing: -0.05em;
      background: linear-gradient(to bottom, #ffffff, #52525b);
      -webkit-background-clip: text;
      background-clip: text;
      color: transparent;
    }
    .code-home {
      margin: 16px 0 0;
      font-size: 32px;
      line-height: 1.2;
      font-weight: 700;
      letter-spacing: -0.03em;
      color: #ffffff;
    }
    h2 {
      margin: 14px 0 0;
      font-size: 18px;
      font-weight: 600;
      color: #f4f4f5;
    }
    p {
      margin: 10px auto 0;
      max-width: 300px;
      font-size: 14px;
      line-height: 1.55;
      color: var(--muted);
    }
    .btn {
      margin-top: 26px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 7px;
      height: 40px;
      padding: 0 16px;
      border: 1px solid rgba(255, 255, 255, 0.1);
      border-radius: 12px;
      background: #18181b;
      color: #d4d4d8;
      font-size: 13px;
      font-weight: 600;
      text-decoration: none;
      transition: border-color 0.15s ease, background 0.15s ease, color 0.15s ease;
    }
    .btn:hover {
      border-color: rgba(255, 255, 255, 0.2);
      background: #27272a;
      color: #ffffff;
    }
    .btn svg {
      width: 15px;
      height: 15px;
      flex-shrink: 0;
    }
  </style>
</head>
<body>
  <div class="ambient-glow" aria-hidden="true"></div>
  <main class="card">
    <span class="${badgeClass}">${safeBadge}</span>
    <h1 class="${headingClass}">${safeHeading}</h1>
    ${isNotFound ? "<h2>Short link not found</h2>" : ""}
    <p>${safeMessage}</p>
    <a class="btn" href="${buttonHref}">
      ${
        isNotFound
          ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 19-7-7 7-7"></path><path d="M19 12H5"></path></svg>`
          : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"></path><path d="m12 5 7 7-7 7"></path></svg>`
      }
      <span>${buttonLabel}</span>
    </a>
  </main>
</body>
</html>`;
}

const HTML_HEADERS = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "no-store",
};

export function notFoundPage(slug?: string): Response {
  const truncated = slug && slug.length > 40 ? `${slug.slice(0, 40)}…` : slug;
  const badge = truncated ? `/${truncated}` : "Link not found";
  return new Response(
    renderCard(
      "404 Not Found",
      badge,
      "404",
      "Double-check the spelling of this link — it may have been removed or renamed by the owner.",
      true,
    ),
    {
      status: 404,
      headers: HTML_HEADERS,
    },
  );
}
export interface Env {
  DB: D1Database;
  ASSETS: Fetcher; // <-- make sure this line exists
  ADMIN_PASSWORD?: string;
  HOME_URL?: string;
  LEGACY_KV?: KVNamespace;
}
export function homePage(): Response {
  return new Response(
    renderCard(
      "Short Links",
      "Private service",
      "Short Links",
      "A private URL shortener powered by Cloudflare Workers.",
      false,
    ),
    {
      headers: HTML_HEADERS,
    },
  );
}
