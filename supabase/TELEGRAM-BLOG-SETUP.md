# Telegram → TTFBB Blog setup

The public page is \`/blog.html\`. It reads published rows from \`public.ttfbb_blog_posts\`.
Telegram posts are imported by the Supabase Edge Function \`telegram-blog\`. The bot token and service-role key stay server-side.

## 1. Create the table and media bucket

Open the Supabase project SQL Editor and run \`supabase/ttfbb-blog.sql\`.

## 2. Create a Telegram bot

In Telegram, open @BotFather, run \`/newbot\`, and copy the bot token. Do not put this token in site files or send it in a public chat.

To publish from a private chat, find your numeric Telegram user ID (for example with @userinfobot). Set that as \`TELEGRAM_OWNER_ID\`. Then send a message to your bot and press Start.

Alternatively, add the bot as an administrator to a Telegram channel and set that channel's numeric ID as \`TELEGRAM_CHAT_ID\`. For channels, the bot needs permission to post/read channel updates.

## 3. Deploy the Edge Function

Install Supabase CLI and sign in, then from the repository root run:

\`\`\`bash
supabase link --project-ref ceyqhlhiuispqewtzxot
supabase secrets set TELEGRAM_BOT_TOKEN="YOUR_BOT_TOKEN" TELEGRAM_WEBHOOK_SECRET="A_LONG_RANDOM_SECRET" TELEGRAM_OWNER_ID="YOUR_NUMERIC_TELEGRAM_USER_ID"
supabase functions deploy telegram-blog --no-verify-jwt
\`\`\`

If using a channel instead of a private chat, set \`TELEGRAM_CHAT_ID\` instead of \`TELEGRAM_OWNER_ID\`. Do not set both unless both sources should be allowed. Secrets can also be added in Supabase Dashboard → Edge Functions → Secrets.

## 4. Register the Telegram webhook

Set the webhook URL to:

\`https://ceyqhlhiuispqewtzxot.supabase.co/functions/v1/telegram-blog\`

Call Telegram's setWebhook API once, using the same secret value as \`TELEGRAM_WEBHOOK_SECRET\`:

\`\`\`bash
curl -X POST "https://api.telegram.org/botYOUR_BOT_TOKEN/setWebhook" ^
  -d "url=https://ceyqhlhiuispqewtzxot.supabase.co/functions/v1/telegram-blog" ^
  -d "secret_token=YOUR_LONG_RANDOM_SECRET"
\`\`\`

PowerShell alternative:

\`\`\`powershell
$token = "YOUR_BOT_TOKEN"
$secret = "YOUR_LONG_RANDOM_SECRET"
$url = "https://ceyqhlhiuispqewtzxot.supabase.co/functions/v1/telegram-blog"
Invoke-RestMethod -Method Post -Uri "https://api.telegram.org/bot$token/setWebhook" -Body @{ url = $url; secret_token = $secret }
\`\`\`

## 5. Publish

Send a text message or a photo with a caption to the bot (private-chat mode), or publish in the connected channel. The first non-empty line becomes the title; the full text/caption becomes the post body. Telegram photos are copied to the public Supabase Storage bucket. Updates are upserted by chat ID + message ID to avoid duplicates.

## Security notes

- Never expose \`TELEGRAM_BOT_TOKEN\`, \`TELEGRAM_WEBHOOK_SECRET\`, or \`SUPABASE_SERVICE_ROLE_KEY\` in browser JavaScript.
- The Edge Function checks Telegram's webhook secret header and allow-lists either the configured owner ID or channel ID.
- The public site can only read rows where \`is_published = true\`; browser clients cannot insert, update, or delete posts.
- Current implementation imports text and photos/photo captions. It does not import Telegram video, documents, polls, or album grouping as a single post.


## 6. Enable the website author panel

The author panel is available at `/blog-admin.html`. It uses Supabase Auth email/password and Row Level Security; the browser never receives the service-role key.

1. In Supabase Dashboard open **Authentication → Users → Add user** and create the blog owner's account. Confirm the email if your Auth settings require it.
2. Copy that user's UUID from the Users list.
3. Open SQL Editor and run `supabase/ttfbb-blog-owner.sql`.
4. In `supabase/ttfbb-blog-owner.sql`, replace `REPLACE_WITH_AUTH_USER_UUID` with the UUID in the INSERT statement, then run the entire file. It assigns earlier Telegram posts to this one owner and restricts editing to that account.
5. In **Edge Functions → Secrets**, add `BLOG_OWNER_USER_ID` with the same UUID.
6. Redeploy the `telegram-blog` Edge Function so future Telegram posts are assigned to the owner.
7. Open `/blog-admin.html` and sign in with the account you created.

Only the single account saved in `ttfbb_blog_settings` can create, edit, and delete blog posts. Other signed-in users cannot create posts or upload blog images. Public readers can still see published posts. The editor supports long text and multiple images (JPEG, PNG, WEBP, GIF up to 20 MB each). The Telegram importer also accepts `.txt` and `.md` files up to 1 MB as long-form posts; the first non-empty line becomes the title.

Telegram albums containing multiple photos are combined into one blog entry. Telegram itself limits a single text message to 4096 characters. For longer articles, paste the complete text into the website editor; it does not impose a short-message limit.
