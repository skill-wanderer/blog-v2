# Newsletter Subscription

How the email subscription form on the blog works, and what has to be configured
for it to run.

## The flow

1. A visitor enters an email in the form rendered by
   `src/components/EmailSubscription.astro`.
2. If Turnstile is on, Cloudflare checks that the visitor is not a bot and gives
   the form a token. Most visitors see nothing; some have to tick a box.
3. The browser posts `{ "email": "...", "turnstileToken": "..." }` to
   `POST /api/subscribe` (`src/pages/api/subscribe.ts`), which runs server side on
   the Cloudflare Worker.
4. The route checks the token with Cloudflare, then passes the address on to
   Skill-Wanderer's newsletter service
   ([skill-wanderer-email-and-newsletter-be](https://github.com/skill-wanderer-core/skill-wanderer-email-and-newsletter-be)).
5. The service adds the address to the list and sends **one welcome email**.
6. The form shows a success message.

There is **no confirmation email and no double opt-in**. The subscription is
active the moment the form is submitted.

The newsletter service is the single source of truth for subscribers. The blog
stores nothing.

## Files

| File | Role |
|---|---|
| `src/components/EmailSubscription.astro` | The form and its client-side script |
| `src/lib/turnstile-widget.ts` | Browser side of Turnstile: gets a token when the form is submitted |
| `src/pages/api/subscribe.ts` | Server route: validate, check the token, add the subscriber |
| `src/lib/turnstile.ts` | Server side of Turnstile: checks the token with Cloudflare |
| `src/lib/newsletter.ts` | Client for the newsletter service |

The welcome email lives in the newsletter service's repository, in
`src/email/welcome/blog.ts`.

## Configuration

| Variable | Meaning |
|---|---|
| `NEWSLETTER_SITE_KEY` | Required, secret. The blog's key, the same as `SITE_KEY_BLOG` in the newsletter service's settings. It tells the service which site a subscriber came from |
| `TURNSTILE_SECRET_KEY` | Secret. Turnstile's secret key, used by the route. Without it, the route doesn't check for bots |
| `PUBLIC_TURNSTILE_SITE_KEY` | Optional. Turnstile's site key, used by the form. Default: production's key, in `src/lib/turnstile-widget.ts`, or none in `astro dev` |
| `NEWSLETTER_API_URL` | Optional. The newsletter service's address. Default: `https://newsletter.skill-wanderer.com` |

Both Turnstile keys come from the same widget: *Skill-Wanderer newsletter forms*,
in the Cloudflare dashboard under *Turnstile*. The other Skill-Wanderer sites use
it too. It works on `skill-wanderer.com` and its subdomains, so a form on
`localhost` needs a test key instead (see [Testing](#testing)).

The two secrets are read **when the worker runs**. They are declared in
`env.schema` in `astro.config.mjs` as `context: 'server', access: 'secret'`, so
Astro leaves them out of the build, and only server code can import them from
`astro:env/server`. Never commit real values.

**Production:** they are secrets of the Worker, under *Workers & Pages > blog-v2 >
Settings > Variables and Secrets*, or with `npx wrangler secret put <name>`. A
change takes effect without a new build, and deploys keep them. Build variables
with these names do nothing.

**Local development:** put them in `.env` (git-ignored, see `.env.example`).
`astro dev` and `npm run preview` both read it.

The two optional ones are public. They are read at build time, from `.env` or the
build variables, so changing one needs a new build.

If `NEWSLETTER_SITE_KEY` is missing, the route answers `503`, and the form tells
the visitor that subscriptions are temporarily unavailable.

## API reference

`POST /api/subscribe`

Request body (`turnstileToken` only matters when Turnstile is on):

```json
{ "email": "reader@example.com", "turnstileToken": "..." }
```

Responses:

| Status | Body | When |
|---|---|---|
| `201` | `{ "message": "Subscribed.", "alreadySubscribed": false }` | New subscriber added; the service sends the welcome email |
| `200` | `{ "message": "You are already subscribed.", "alreadySubscribed": true }` | Address was already on the list, no second welcome email |
| `400` | `{ "error": "Please enter a valid email address." }` | Missing or malformed email |
| `403` | `{ "error": "The security check failed. Please try again." }` | Turnstile's token is missing, used or expired |
| `502` | `{ "error": "Something went wrong. Please try again later." }` | The newsletter service or Cloudflare could not be reached, or the service refused the site key. The Worker's logs say which |
| `503` | `{ "error": "Subscriptions are temporarily unavailable. Please try again later." }` | `NEWSLETTER_SITE_KEY` is not set on the Worker |

## Sending the newsletter itself

The blog does not send campaign email. Newsletters go out through the newsletter
service, from its MCP server or the admin panel. Its README describes both. The
HTML in `newsletter/` works as it is: the service replaces the unsubscribe
placeholder with each reader's own link.

## Testing

To try the form without adding anyone to the real list, run the newsletter service
locally (its README explains how; by default it only logs emails) and point the
blog at it in `.env`:

```bash
NEWSLETTER_API_URL="http://localhost:8080"
NEWSLETTER_SITE_KEY="<SITE_KEY_BLOG from the service's .env>"
PUBLIC_TURNSTILE_SITE_KEY="1x00000000000000000000AA"
TURNSTILE_SECRET_KEY="1x0000000000000000000000000000000AA"
```

The Turnstile keys above are
[Cloudflare's test keys](https://developers.cloudflare.com/turnstile/troubleshooting/testing/),
which always pass. Then run `npm run dev` and use the form on any page, or leave
the Turnstile keys out and call the route directly:

```bash
curl -X POST http://localhost:4321/api/subscribe \
  -H "Content-Type: application/json" \
  -d '{"email":"you@example.com"}'
```

`npm run preview` runs the built worker under `wrangler dev`, which is the
closest match to production.

## Worth knowing

- The route has no rate limiting of its own. Turnstile needs a fresh token for
  every submission; if the form still attracts abuse, put a Cloudflare
  rate-limiting rule in front of `/api/subscribe`.
- Every email has a personal unsubscribe link, plus the headers behind Gmail's
  one-click unsubscribe button. Both are handled by the newsletter service.
