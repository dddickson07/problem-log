# Connecting Claude to Solve Log

The connector is a small server on Cloudflare's free plan. It lets Claude read your attempts, save reviews and add problems. Setup takes about 15 minutes and you only do it once.

You'll handle three things yourself, because they involve your accounts and private keys: creating the Firebase key, signing up for Cloudflare, and pasting the two secrets.

## 1. Create a Firebase key for the connector

1. Open the [Firebase console](https://console.firebase.google.com/project/problem-log-723c8/settings/serviceaccounts/adminsdk) for the problem-log project: **Project settings**, then **Service accounts**.
2. Click **Generate new private key**, then **Generate key**. A JSON file downloads.
3. Keep it private. Anyone with this file can read and change your whole database. Don't commit it or paste it into chats.

## 2. Create the Cloudflare worker

1. Sign up at [dash.cloudflare.com](https://dash.cloudflare.com/sign-up). The free plan is enough.
2. Go to **Workers & Pages**, click **Create**, choose **Start with Hello World**, name it `solve-log`, and click **Deploy**.
3. Click **Edit code**. Delete everything in `worker.js` and paste the contents of [`worker/dist/worker.js`](dist/worker.js) from this repo. Click **Deploy**.

## 3. Add the two secrets

In the worker, open **Settings**, then **Variables and Secrets**, and add two variables of type **Secret**:

| Name | Value |
|---|---|
| `MCP_SECRET` | A long random string, at least 32 characters. A password manager's generator works. It becomes part of the connector link, so treat it like a password. |
| `FIREBASE_SERVICE_ACCOUNT` | The entire contents of the JSON file from step 1. |

Click **Deploy** again if Cloudflare asks.

## 4. Add the connector to Claude

1. Your connector link is `https://solve-log.<your-subdomain>.workers.dev/mcp/<MCP_SECRET>`. The subdomain is shown on the worker's overview page.
2. In Claude, open **Customize**, then **Connectors**. Click **Add**, hover over **Custom**, and choose **Web**. Name it **Solve Log** and paste the link. (On a Team or Enterprise plan, an owner adds it under **Organization settings**, then **Connectors**.)
3. In Solve Log, open **Settings** at the bottom of the sidebar, choose **Connect Claude**, and save the same link there so it's easy to find later.

## 5. Try it

In a new chat with the connector turned on:

- "List my Solve Log attempts."
- "Review my latest Solve Log attempt."
- "Write me a Stripe-style practical problem about refunds and add it to Solve Log."

The connector also offers two prompts, **review_attempt** and **new_problem**, from the + menu in the chat box.

## Updating the connector

When the connector code changes, the repo's `worker/dist/worker.js` is rebuilt. Paste it into the worker's code editor again and deploy. If you'd rather use the command line: `cd worker && npx wrangler deploy`.

## If something goes wrong

- **Claude says the connector failed to connect:** check the link ends in `/mcp/` followed by your exact `MCP_SECRET`.
- **Tools return "FIREBASE_SERVICE_ACCOUNT isn't set":** re-add the secret with the whole JSON file contents.
- **Leaked link:** change `MCP_SECRET` in Cloudflare, then update the link in Claude. The old link stops working immediately.
- **Leaked key file:** in Firebase, delete the key under Service accounts, generate a new one, and update the secret.
