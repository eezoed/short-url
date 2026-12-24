# Personal URL Shortener (`eezoed.my.id`)

> **Credit & Original Project**  
> This repository is a **personal-use copy** of **[HappyGroupHub/short-url-cfworker](https://github.com/HappyGroupHub/short-url-cfworker)**.  
> All credit for the original code, architecture, and design goes to **[HappyGroupHub](https://github.com/HappyGroupHub)**.
>
> **Looking to deploy your own URL shortener?**  
> Please visit the **[original repository](https://github.com/HappyGroupHub/short-url-cfworker)** to use the official one-click Deploy to Cloudflare button, read the full setup guide, check for updates, report issues, or star the project.

---

## About This Repository

This repo powers my personal URL shortener running on **Cloudflare Workers** and **Cloudflare D1** at `eezoed.my.id`.

It is kept public/copied solely for my own personal deployment and configuration (via Cloudflare's Deploy to Cloudflare integration, which creates a standalone copy instead of a fork). **No original authorship is claimed here.**

If you want to learn how it works or set up your own instance, please refer directly to the upstream project:

- **Source & One-Click Deploy:** https://github.com/HappyGroupHub/short-url-cfworker
- **Releases & Updates:** https://github.com/HappyGroupHub/short-url-cfworker/releases
- **Issues & Support:** https://github.com/HappyGroupHub/short-url-cfworker/issues
- **KV Migration Guide:** https://github.com/HappyGroupHub/short-url-cfworker/blob/main/docs/migrate-from-kv.md

---

## Quick Overview (From Original Project)

- Runs on **Cloudflare Workers** with link storage in **Cloudflare D1** (fits within Cloudflare's free plan).
- Uses **302 redirects** (preserving query strings) so destinations can be updated and clicks remain tracked.
- Password-protected `/admin` dashboard to create, search, edit, and delete short links with optional notes and click counts.
- Auto-generated random slugs (skipping look-alike characters like `0`, `O`, `1`, `l`, and `I`) or custom slugs up to 64 characters.
- Reserved paths: `admin`, `api`, `favicon.svg`, and `robots.txt`.

For full configuration details (`ADMIN_PASSWORD`, `HOME_URL`, custom domains, and manual CLI deployment), please see the **[original README](https://github.com/HappyGroupHub/short-url-cfworker#readme)**.

---

## License

The original project **[short-url-cfworker](https://github.com/HappyGroupHub/short-url-cfworker)** is released under the **MIT License**.  
See the [`LICENSE`](./LICENSE) file in this repository (or the [upstream LICENSE](https://github.com/HappyGroupHub/short-url-cfworker/blob/main/LICENSE)) for full terms and copyright notices.
