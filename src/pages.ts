function renderCard(
title: string,
badge: string,
heading: string,
message: string,
isNotFound: boolean,
): string {
const badgeClass = isNotFound ? "badge badge-error" : "badge";
const headingClass = isNotFound ? "code-404" : "code-home";
const buttonLabel = isNotFound ? "Back to homepage" : "Open admin login";

return `

<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
        <path d="m12 19-7-7 7-7"></path>
        <path d="M19 12H5"></path>
      </svg>

const HTML_HEADERS = {
"Content-Type": "text/html; charset=utf-8",
"Cache-Control": "no-store",
};

export function notFoundPage(): Response {
return new Response(
renderCard(
"404 Not Found",
"Link not found",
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
