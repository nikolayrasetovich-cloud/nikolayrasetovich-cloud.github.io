import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = { "Content-Type": "application/json" };
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: corsHeaders });

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ ok: false, error: "POST only" }, 405);

  const expectedSecret = Deno.env.get("TELEGRAM_WEBHOOK_SECRET") || "";
  const receivedSecret = req.headers.get("x-telegram-bot-api-secret-token") || "";
  if (!expectedSecret || receivedSecret !== expectedSecret) {
    return json({ ok: false, error: "Unauthorized webhook" }, 401);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  const botToken = Deno.env.get("TELEGRAM_BOT_TOKEN") || "";
  if (!supabaseUrl || !serviceKey || !botToken) {
    console.error("Missing required Edge Function secrets");
    return json({ ok: false, error: "Server is not configured" }, 500);
  }

  const supabase = createClient(supabaseUrl, serviceKey);
  const update = await req.json();
  const message = update.channel_post || update.message || update.edited_channel_post || update.edited_message;
  if (!message?.chat?.id || !message?.message_id) return json({ ok: true, skipped: "not a post" });

  const ownerId = Deno.env.get("TELEGRAM_OWNER_ID") || "";
  const allowedChatId = Deno.env.get("TELEGRAM_CHAT_ID") || "";
  const senderId = message.from?.id ? String(message.from.id) : "";
  const chatId = String(message.chat.id);
  const isOwnerDirectMessage = message.chat.type === "private" && ownerId && senderId === ownerId;
  const isAllowedChannel = allowedChatId && chatId === allowedChatId;
  if (!isOwnerDirectMessage && !isAllowedChannel) {
    return json({ ok: true, skipped: "chat is not allow-listed" });
  }

  const rawText = message.text || message.caption || "";
  let text = rawText.trim();
  const photos = Array.isArray(message.photo) ? message.photo : [];
  const imageDocument = message.document && (message.document.mime_type || "").startsWith("image/") ? message.document : null;
  const textDocument = message.document && (
    message.document.mime_type === "text/plain" ||
    (message.document.file_name || "").toLowerCase().endsWith(".txt")
  ) ? message.document : null;
  const file = photos.length ? photos[photos.length - 1] : (imageDocument || textDocument);
  if (!text && !file) return json({ ok: true, skipped: "empty message" });

  let mediaUrl: string | null = null;
  if (file?.file_id) {
    try {
      const fileInfoResponse = await fetch("https://api.telegram.org/bot" + botToken + "/getFile?file_id=" + encodeURIComponent(file.file_id));
      const fileInfo = await fileInfoResponse.json();
      if (!fileInfo.ok || !fileInfo.result?.file_path) throw new Error("Telegram getFile failed");
      const downloadResponse = await fetch("https://api.telegram.org/file/bot" + botToken + "/" + fileInfo.result.file_path);
      if (!downloadResponse.ok) throw new Error("Telegram media download failed");
      const bytes = new Uint8Array(await downloadResponse.arrayBuffer());
      if (textDocument) {
        text = new TextDecoder("utf-8").decode(bytes).replace(String.fromCharCode(0xfeff), "").trim();
      } else {
        const contentType = downloadResponse.headers.get("content-type") || "application/octet-stream";
        const ext = (fileInfo.result.file_path.split(".").pop() || "jpg").replace(/[^a-z0-9]/gi,"").toLowerCase();
        const objectPath = "telegram/" + chatId.replace(/[^0-9-]/g,"") + "/" + message.message_id + "." + ext;
        const uploadResponse = await fetch(supabaseUrl + "/storage/v1/object/ttfbb-blog-media/" + objectPath, {
          method: "POST",
          headers: {
            "Authorization": "Bearer " + serviceKey,
            "apikey": serviceKey,
            "Content-Type": contentType,
            "x-upsert": "true"
          },
          body: bytes
        });
        if (!uploadResponse.ok) {
          console.error("Storage upload failed:", await uploadResponse.text());
          throw new Error("Supabase media upload failed");
        }
        mediaUrl = supabaseUrl + "/storage/v1/object/public/ttfbb-blog-media/" + objectPath;
      }
    } catch (error) {
      console.error("Telegram media processing error:", error);
      return json({ ok: false, error: "Could not import Telegram media" }, 502);
    }
  }

  if (!text && !mediaUrl) return json({ ok: true, skipped: "empty text document" });

  const lines = text.split("\n").map((line: string) => line.trim()).filter(Boolean);
  const firstLine = lines[0] || "";
  const title = (firstLine.length > 90 ? firstLine.slice(0,87) + "…" : firstLine) || "Новая публикация";
  const body = text || (mediaUrl ? "Фотография из Telegram." : "");
  const excerpt = body.replace(/\s+/g," ").slice(0,220);
  const messageDate = message.date ? new Date(message.date * 1000).toISOString() : new Date().toISOString();
  const payload = {
    title, body, excerpt,
    cover_url: mediaUrl,
    media_urls: mediaUrl ? [mediaUrl] : [],
    telegram_chat_id: chatId,
    telegram_message_id: message.message_id,
    telegram_media_group_id: message.media_group_id || null,
    telegram_author: message.from?.username || message.sender_chat?.title || "",
    telegram_message_date: messageDate,
    published_at: messageDate,
    is_published: true,
    updated_at: new Date().toISOString()
  };

  const { error } = await supabase.from("ttfbb_blog_posts")
    .upsert(payload, { onConflict: "telegram_chat_id,telegram_message_id" });
  if (error) {
    console.error("Blog insert failed:", error);
    return json({ ok: false, error: "Database write failed" }, 500);
  }
  return json({ ok: true });
});