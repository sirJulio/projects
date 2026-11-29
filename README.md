# Projects

The source for **projects.jdunne.au**: a landing page that navigates to the apps and experiments hosted on the site. Plain HTML, CSS and JavaScript, with no build step.

## Layout

| Path | What it is |
|---|---|
| `index.html` | The landing page: a card for each live app |
| `framewise/index.html` | Framewise, a video study workspace |
| `condition-report/` | Share Bus Step 3 condition report: autosaves on the phone, works offline, keeps photos locally, then opens the Zoho form prefilled. Not linked from the landing page. Bump `VERSION` in its `sw.js` when you change it |
| `equipment-list/` | Share Bus Step 2 equipment and consumables count (items from the 6 Nov 2026 Susie list): autosaves, works offline, shows short items, opens the Zoho form. Not linked from the landing page. Bump `VERSION` in its `sw.js` when you change it |
| `planit/buildexamples.html` | planit build cost examples (estimated totals only). Not linked from the landing page |
| `soulpunk.html` | Design pillars for the cyberpunk-meets-magic MMO, exported from the project's Claude Doc. Single self-contained page, `noindex`. Linked from the landing page's In progress section |

Each app lives in its own folder and is served at `projects.jdunne.au/<folder>/`.

## Adding a project

1. Create a folder with an `index.html` for the app.
2. Copy an existing `<li>` card in `index.html`, then change the link, name, description and address.
3. Update the "live" count in the section header.
4. Commit and push to `main`.

## Publishing

A Cloudflare Workers project (static assets) named `projects`, connected to this repo's `main` branch. Every push to `main` redeploys. There is no build step. The preview address is `projects.sirjulio.workers.dev`, and the production address is `projects.jdunne.au`, declared in `wrangler.jsonc` (`routes` with `custom_domain`), so each deploy keeps it attached. `.assetsignore` keeps this README and the config files off the public site.

## Share Bus photo evidence

`worker.js` serves everything from the static files except two paths. `PUT /api/evidence/...` takes photo uploads from the condition report and equipment list pages; it checks an upload key against `UPLOAD_KEY_SHA256` in `wrangler.jsonc`, and the key itself is not in this repo. `GET /evidence/<yyyymmdd>conditionevidence.html` (or `equipmentevidence`) serves the generated evidence pages and photos from the R2 bucket `sharebus-evidence`. Shared page code is in `shared/sharebus-evidence.js`.

## Notes

- `planit/buildexamples.html` is a deliberately reduced page. It shows only the estimated total cash cost for each example and column. Do not add line items, assumptions or planit prices to this public repo.
