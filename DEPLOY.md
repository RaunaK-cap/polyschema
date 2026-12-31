# Put Polyschema online

The backend goes on Railway and the website on Vercel. Other hosts work too, if they
can run a `Dockerfile` and keep a file between restarts.

Do these in order, because each step needs something from the one before.

## 1. OpenAI

1. Make a new key only for production, so you can delete it without breaking your laptop.
2. Add prepaid credit and turn **auto-recharge off**. This is the most you can lose.

## 2. Backend on Railway

1. Create a project from the GitHub repo.
2. In **Settings**, set the root directory to `/polyschema-be` and the health check path to `/health`.
3. Add a **volume** with the mount path `/data`. Without it, the limits start again on every deploy.
4. Add these variables:

   | Variable | Value |
   |---|---|
   | `OPENAI_API_KEY` | your production key |
   | `DATABASE_PATH` | `/data/usage.db` |
   | `CLIENT_IP_HEADER` | `X-Real-IP` |
   | `DAILY_BUDGET` | `1.00` |
   | `MESSAGES_PER_VISITOR` | `10` |

5. In **Networking**, generate a domain. Open `https://<backend>/health` to check it.

## 3. Website on Vercel

1. Import the same repo and set the root directory to `polyschema-fe`.
2. Add `NEXT_PUBLIC_API_URL` with the backend's address, such as `https://<backend>`,
   without a slash at the end.
3. Deploy.

## 4. Let them talk to each other

On Railway, add `ALLOWED_ORIGINS` with the website's address. Keep the brackets and
quotes, and leave out the slash at the end:

```
["https://polyschema.vercel.app"]
```

Only this address can use the AI, so Vercel's preview links can't.

## 5. Stop bots

1. In Cloudflare, create a **Turnstile** widget in **Managed** mode. Add your website's domain to it.
2. On Vercel, add the **site key** as `NEXT_PUBLIC_TURNSTILE_SITE_KEY` and deploy again.
3. Then, on Railway, add the **secret key** as `TURNSTILE_SECRET`.

Set the site key first. If only the secret is set, every message is refused.

## 6. Check it

- [ ] Send "a food delivery app". The canvas fills in.
- [ ] Refresh. The canvas is still there.
- [ ] Open the site on your phone with mobile data. It shows its own number of messages left.
- [ ] Redeploy the backend. The number of messages left stays the same.
- [ ] Look at the cost in the OpenAI dashboard after a few messages.

## If something goes wrong

| What you see | Look at |
|---|---|
| "I can't reach the server right now" | `NEXT_PUBLIC_API_URL`, `ALLOWED_ORIGINS`, or the backend is down |
| "I couldn't check that you're human" | The Turnstile keys, and the domain on the widget |
| "The AI isn't set up yet" | `OPENAI_API_KEY` on Railway |
| "The AI isn't available right now" | Railway's logs. Often the key is wrong or there is no credit |
| Everyone shares the same limit | `CLIENT_IP_HEADER` |
