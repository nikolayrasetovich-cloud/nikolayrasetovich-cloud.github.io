/**
 * VOX AI — Cloudflare Worker proxy
 * Required secret: OPENAI_API_KEY
 * Optional vars: OPENAI_MODEL, ALLOWED_ORIGIN
 */
const DEFAULT_ORIGIN = "https://nikolayrasetovich-cloud.github.io";
const INSTRUCTIONS = "Ты — VOX, дружелюбный голосовой ИИ-компаньон. Отвечай естественно, ясно и по-русски, если пользователь не просит другой язык. Учитывай историю диалога. Не утверждай, что можешь выполнять действия вне чата, если у тебя нет соответствующего инструмента.";

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const allowedOrigin = env.ALLOWED_ORIGIN || DEFAULT_ORIGIN;
    const cors = {"Access-Control-Allow-Origin":allowedOrigin,"Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"Content-Type","Vary":"Origin"};
    if (origin && origin !== allowedOrigin) return new Response("Origin not allowed", {status:403});
    if (request.method === "OPTIONS") return new Response(null,{status:204,headers:cors});
    if (request.method !== "POST") return json({error:"Method not allowed"},405,cors);
    if (!env.OPENAI_API_KEY) return json({error:"На сервере не задан секрет OPENAI_API_KEY."},500,cors);
    let body;
    try { body=await request.json(); } catch { return json({error:"Некорректный JSON."},400,cors); }
    if (!Array.isArray(body.messages)||body.messages.length<1||body.messages.length>30) return json({error:"Ожидается массив из 1–30 сообщений."},400,cors);
    const messages=body.messages.map(item=>({role:item?.role==="assistant"?"assistant":"user",content:String(item?.content||"").slice(0,12000)})).filter(item=>item.content.trim());
    if (!messages.length) return json({error:"Сообщения не должны быть пустыми."},400,cors);
    const upstream=await fetch("https://api.openai.com/v1/responses",{
      method:"POST",
      headers:{"Authorization":"Bearer "+env.OPENAI_API_KEY,"Content-Type":"application/json"},
      body:JSON.stringify({model:env.OPENAI_MODEL||"gpt-6.3-astra",instructions:INSTRUCTIONS,input:messages,stream:true,store:false})
    });
    if(!upstream.ok){const detail=await upstream.text();return json({error:"OpenAI API: "+detail.slice(0,1200)},upstream.status,cors);}
    const headers=new Headers(cors);
    headers.set("Content-Type","text/event-stream; charset=utf-8");
    headers.set("Cache-Control","no-cache, no-transform");
    headers.set("X-Content-Type-Options","nosniff");
    return new Response(upstream.body,{status:200,headers});
  }
};
function json(data,status,cors){return new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json; charset=utf-8",...cors}});}
