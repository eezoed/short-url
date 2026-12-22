function escapeHtml(value: string): string {
return value
.replace(/&/g, "&")
.replace(/</g, "<")
.replace(/>/g, ">")
.replace(/"/g, """)
.replace(/'/g, "'");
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

return `

const HTML_HEADERS = {
"Content-Type": "text/html; charset=utf-8",
"Cache-Control": "no-store",
};

export function notFoundPage(slug?: string): Response {
const truncated = slug && slug.length > 40 ? ${slug.slice(0, 40)}… : slug;
const badge = truncated ? /${truncated} : "Link not found";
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
