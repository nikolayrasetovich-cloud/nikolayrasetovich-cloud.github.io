import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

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
  const ownerUserId = Deno.env.get("BLOG_OWNER_USER_ID") || "";
  if (!supabaseUrl || !serviceKey || !botToken || !ownerUserId) {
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
  const text = rawText.trim();
  const photos = Array.isArray(message.photo) ? message.photo : [];
  const imageDocument = message.document && (message.document.mime_type || "").startsWith("image/") ? message.document : null;
  const textDocument = message.document && ((message.document.mime_type || "").startsWith("text/") || /\\.(txt|md)$/i.test(message.document.file_name || "")) ? message.document : null;
  const file = photos.length ? photos[photos.length - 1] : imageDocument;
  if (!text && !file && !textDocument) return json({ ok: true, skipped: "empty message" });

  let mediaUrl: string | null = null;
  if (file?.file_id) {
    try {
      const fileInfoResponse = await fetch("https://api.telegram.org/bot" + botToken + "/getFile?file_id=" + encodeURIComponent(file.file_id));
      const fileInfo = await fileInfoResponse.json();
      if (!fileInfo.ok || !fileInfo.result?.file_path) throw new Error("Telegram getFile failed");
      const downloadResponse = await fetch("https://api.telegram.org/file/bot" + botToken + "/" + fileInfo.result.file_path);
      if (!downloadResponse.ok) throw new Error("Telegram media download failed");
      const bytes = new Uint8Array(await downloadResponse.arrayBuffer());
      if (bytes.byteLength > 20 * 1024 * 1024) throw new Error("Image exceeds the 20 MB blog upload limit");
      const contentType = downloadResponse.headers.get("content-type") || "image/jpeg";
      if (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(contentType)) {
        throw new Error("Unsupported image format");
      }
      const ext = (fileInfo.result.file_path.split(".").pop() || "jpg").replace(/[^a-z0-9]/gi, "").toLowerCase();
      const objectPath = "telegram/" + chatId.replace(/[^0-9-]/g, "") + "/" + message.message_id + "-" + crypto.randomUUID() + "." + ext;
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
    } catch (error) {
      console.error("Telegram image processing error:", error);
      return json({ ok: false, error: "Could not import Telegram image" }, 502);
    }
  }

  const messageDate = message.date ? new Date(message.date * 1000).toISOString() : new Date().toISOString();
  const lines = text.split("\n").map((line: string) => line.trim()).filter(Boolean);
  const firstLine = lines[0] || "";
  const proposedTitle = (firstLine.length > 90 ? firstLine.slice(0, 87) + "…" : firstLine) || "Новая публикация";
  const mediaGroupId = message.media_group_id || null;

  // Telegram sends each album photo as a separate update. Fold them into one blog post.
  let existing: any = null;
  if (mediaGroupId) {
    const { data } = await supabase.from("ttfbb_blog_posts")
      .select("id,title,body,excerpt,cover_url,media_urls,published_at")
      .eq("telegram_chat_id", chatId).eq("telegram_media_group_id", mediaGroupId).limit(1).maybeSingle();
    existing = data;
  }

  const previousMedia: string[] = Array.isArray(existing?.media_urls) ? existing.media_urls : [];
  const mediaUrls = mediaUrl && !previousMedia.includes(mediaUrl) ? [...previousMedia, mediaUrl] : previousMedia;
  const body = fullText || existing?.body || (mediaUrls.length ? "Фотографии из Telegram." : "");
  const title = fullText ? proposedTitle : (existing?.title || proposedTitle);
  const payload = {
    title,
    body,
    excerpt: body.replace(/\s+/g, " ").slice(0, 220),
    cover_url: existing?.cover_url || mediaUrl || null,
    media_urls: mediaUrls,
    owner_id: ownerUserId || null,
    telegram_chat_id: chatId,
    telegram_message_id: existing?.id ? undefined : message.message_id,
    telegram_media_group_id: mediaGroupId,
    telegram_author: message.from?.username || message.sender_chat?.title || "",
    telegram_message_date: messageDate,
    published_at: existing?.published_at || messageDate,
    is_published: true,
    updated_at: new Date().toISOString()
  };

  let write;
  if (existing?.id) {
    delete payload.telegram_message_id;
    write = await supabase.from("ttfbb_blog_posts").update(payload).eq("id", existing.id);
  } else {
    write = await supabase.from("ttfbb_blog_posts").upsert(payload, {
      onConflict: "telegram_chat_id,telegram_message_id"
    });
  }
  if (write.error) {
    console.error("Blog insert/update failed:", write.error);
    return json({ ok: false, error: "Database write failed" }, 500);
  }
  return json({ ok: true, album: Boolean(mediaGroupId), images: mediaUrls.length });
});
