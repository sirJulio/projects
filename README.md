# Projects

The source for **projects.jdunne.au**: a landing page that navigates to the apps and experiments hosted on the site. Plain HTML, CSS and JavaScript, with no build step.

## Layout

| Path | What it is |
|---|---|
| `index.html` | The landing page: a card for each live app |
| `framewise/index.html` | Framewise, a video study workspace |
| `condition-report/` | Share Bus Step 3 condition report: autosaves on the phone, works offline, keeps photos locally, then opens the Zoho form prefilled. Not linked from the landing page. Bump `VERSION` in its `sw.js` when you change it |
| `equipment-list/` | Share Bus Step 2 equipment and consumables count (items from the 6 Nov 2026 Susie list): autosaves, works offline, shows short items, opens the Zoho form. Not linked from the landing page. Bump `VERSION` in its `sw.js` when you change it |
| `planit/naming.html` | planit company and product name options (7 Dec 2026). Linked from the planit pages |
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

## planit file library and mock-up

`planit-files.js` is the Worker's main module. It serves four paths from the R2 bucket `planit-files`, then hands everything else to `worker.js`:

- `/planit/`: a list of the project files in the bucket, behind a passcode (secret `PLANIT_PASS_SHA256`, a SHA-256 hash).
- `/planit/files/<name>`: one of those files, behind the same passcode.
- `/planit/mockup/`: the clickable product mock-up, stored in the bucket under `mockup/`. Open to anyone with the link. Its source is in the private repo sirJulio/planit (`mockup/index.html`); to update it, upload that file to the bucket as `mockup/index.html`. No deploy needed.
- `PUT /api/planit-files/<name>`: adds a file to the bucket, checked against the secret `PLANIT_UPLOAD_SHA256`.

The files themselves stay out of this public repo.

## Share Bus photo evidence

`worker.js` serves everything from the static files except two paths. `PUT /api/evidence/...` takes photo uploads from the condition report and equipment list pages; it checks an upload key against `UPLOAD_KEY_SHA256` in `wrangler.jsonc`, and the key itself is not in this repo. `GET /evidence/<yyyymmdd>conditionevidence.html` (or `equipmentevidence`) serves the generated evidence pages and photos from the R2 bucket `sharebus-evidence`. Shared page code is in `shared/sharebus-evidence.js`.

## Notes

- `planit/buildexamples.html` is a deliberately reduced page. It shows only the estimated total cash cost for each example and column. Do not add line items, assumptions or planit prices to this public repo.
