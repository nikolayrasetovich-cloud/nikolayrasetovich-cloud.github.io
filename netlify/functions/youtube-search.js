exports.handler = async function (event) {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "public, max-age=60, s-maxage=60",
    "Access-Control-Allow-Origin": "*"
  };
  if (event.httpMethod !== "GET") {
    return { statusCode: 405, headers, body: JSON.stringify({ error: "Method not allowed" }) };
  }
  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) {
    return { statusCode: 503, headers, body: JSON.stringify({ error: "На Netlify не найдена переменная YOUTUBE_API_KEY. Проверь Environment variables и сделай новый Deploy." }) };
  }
  const query = String(event.queryStringParameters?.q || "music").trim().slice(0, 100);
  if (!query) {
    return { statusCode: 400, headers, body: JSON.stringify({ error: "Укажи поисковый запрос." }) };
  }
  const params = new URLSearchParams({
    part: "snippet",
    type: "video",
    videoCategoryId: "10",
    maxResults: "25",
    q: query,
    key: apiKey
  });
  try {
    const response = await fetch("https://www.googleapis.com/youtube/v3/search?" + params.toString());
    const data = await response.json();
    if (!response.ok) {
      const reason = data?.error?.errors?.[0]?.reason;
      const message = reason === "quotaExceeded"
        ? "Исчерпана дневная квота YouTube API."
        : "YouTube API вернул ошибку: " + (data?.error?.message || response.status);
      return { statusCode: response.status === 403 ? 502 : response.status, headers, body: JSON.stringify({ error: message }) };
    }
    return { statusCode: 200, headers, body: JSON.stringify({ items: data.items || [] }) };
  } catch (error) {
    return { statusCode: 502, headers, body: JSON.stringify({ error: "Не удалось связаться с YouTube API." }) };
  }
};
