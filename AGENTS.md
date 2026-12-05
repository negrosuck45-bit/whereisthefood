<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Roamly app
- Map uses maplibre-gl v5 (not v6) with OpenFreeMap tiles: v6's ESM worker fails to load under this bundler; v5 inlines its worker and needs no API key.
- Map component is lazy-loaded behind ClientOnly: maplibre touches window at import.
- Friends are sample data in src/lib/roamly-data.ts, offset around the user's location.
- Nearby places come live from OpenStreetMap Overpass (mirrors, browser fetch), hours parsed with `opening_hours`; street routes from routing.openstreetmap.de (OSRM). Both keyless; sample places only as a fallback when Overpass is unreachable.
- Motion uses a foreground geolocation watch with accuracy and freshness checks; speed-based activity estimates require sustained evidence and allow manual override because GPS alone cannot identify transport reliably.
- Refresh nearby data only after meaningful location displacement and do not recenter the map on each GPS fix, to avoid request churn and interrupting map exploration.
- Movement analysis uses a validated, coordinate-free rolling sample window and an explicit share action through a server function; no scheduled AI calls or stored movement history, to preserve consent and limit inference spending.
- Consume structured AI Gateway Responses streams entirely on the server and return validated DTOs; ignore outdated results after pause or location loss, to prevent stale status updates.
