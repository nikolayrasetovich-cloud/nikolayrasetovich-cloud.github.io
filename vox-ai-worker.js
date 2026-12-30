/**
 * VOX AI API — Cloudflare Worker + Workers AI.
 * Dashboard binding required: AI (Workers AI).
 * Optional variables: VOX_MODEL, ALLOWED_ORIGIN.
 */
const DEFAULT_ORIGIN = "https://nikolayrasetovich-cloud.github.io";
const DEFAULT_MODEL = "@cf/meta/llama-3.2-1b-instruct";
const BASE_INSTRUCTIONS = [
  "Ты — VOX, самостоятельный ИИ-компаньон.",
  "Отвечай естественно, доброжелательно и ясно.",
  "По умолчанию используй русский язык, если пользователь не просит другой.",
  "Учитывай переданную историю беседы. Не выдумывай факты и не заявляй о действиях, которые не выполнял.",
  "Если не знаешь ответа, честно скажи об этом."
].join(" ");

const PERSONAS = {
  friendly: "Стиль: дружелюбный, живой и естественный; общайся как внимательный собеседник.",
  calm: "Стиль: спокойный, вдумчивый и мягкий; не торопись с выводами.",
  energetic: "Стиль: энергичный, позитивный и мотивирующий, но без чрезмерного восторга."
};

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const allowedOrigin = env.ALLOWED_ORIGIN || DEFAULT_ORIGIN;
    const cors = {
      "Access-Control-Allow-Origin": allowedOrigin,
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Access-Control-Max-Age": "86400",
      "Vary": "Origin"
    };

    if (origin && origin !== allowedOrigin) {
      return new Response("Origin not allowed", { status: 403 });
    }
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cors });
    }

    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/health") {
      return json({
        ok: true,
        service: "VOX AI API",
        model: env.VOX_MODEL || DEFAULT_MODEL,
        provider: "Cloudflare Workers AI"
      }, 200, cors);
    }
    if (request.method !== "POST") {
      return json({ error: "Используйте POST для отправки сообщений." }, 405, cors);
    }
    if (!env.AI || typeof env.AI.run !== "function") {
      return json({
        error: "Не подключена модель. В Cloudflare Worker добавьте Workers AI binding с именем AI."
      }, 503, cors);
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return json({ error: "Некорректный JSON." }, 400, cors);
    }

    if (!Array.isArray(body.messages) || body.messages.length < 1 || body.messages.length > 16) {
      return json({ error: "Ожидается массив из 1–16 сообщений." }, 400, cors);
    }

    const messages = body.messages.map((item) => ({
      role: item?.role === "assistant" ? "assistant" : "user",
      content: String(item?.content || "").slice(0, 6000)
    })).filter((item) => item.content.trim());

    if (!messages.length) {
      return json({ error: "Сообщения не должны быть пустыми." }, 400, cors);
    }

    const persona = PERSONAS[body.persona] || PERSONAS.friendly;
    const model = env.VOX_MODEL || DEFAULT_MODEL;

    try {
      const stream = await env.AI.run(model, {
        messages: [
          { role: "system", content: BASE_INSTRUCTIONS + " " + persona },
          ...messages
        ],
        stream: true,
        max_tokens: 512
      });

      const headers = new Headers(cors);
      headers.set("Content-Type", "text/event-stream; charset=utf-8");
      headers.set("Cache-Control", "no-cache, no-transform");
      headers.set("X-Content-Type-Options", "nosniff");
      headers.set("X-VOX-Model", model);
      return new Response(stream, { status: 200, headers });
    } catch (error) {
      return json({
        error: "VOX AI не смог запустить модель. Проверьте доступность модели и дневную квоту.",
        detail: String(error?.message || error).slice(0, 500)
      }, 502, cors);
    }
  }
};

function json(data, status, cors) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...cors }
  });
}
