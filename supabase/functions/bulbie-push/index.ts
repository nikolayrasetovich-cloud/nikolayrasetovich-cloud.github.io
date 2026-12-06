import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {"Access-Control-Allow-Origin":"*", "Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type"};
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", {headers:cors});
  const expected = Deno.env.get("PUSH_WEBHOOK_SECRET");
  if (!expected || req.headers.get("authorization") !== "Bearer " + expected) {
    return new Response("Unauthorized", {status:401,headers:cors});
  }
  try {
    const payload = await req.json();
    const row = payload.record || payload;
    if (!row.recipient_id || !row.notification_type || !row.actor_id) return new Response("Ignored", {status:200,headers:cors});
    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const {data:subs,error} = await supabase.from("bulbie_push_subscriptions").select("id,subscription").eq("user_id",row.recipient_id);
    if (error) throw error;
    if (!subs?.length) return new Response("No subscriptions", {status:200,headers:cors});
    const {data:actor} = await supabase.from("bulbie_profiles").select("display_name").eq("id",row.actor_id).maybeSingle();
    const name = actor?.display_name || "Кто-то";
    const phrases:Record<string,string> = {
      like: name + " оценил(а) твою публикацию",
      comment: name + " оставил(а) комментарий",
      follow: name + " подписался(ась) на тебя",
      message: name + " отправил(а) тебе сообщение"
    };
    webpush.setVapidDetails(
      Deno.env.get("VAPID_SUBJECT") || "mailto:admin@example.com",
      Deno.env.get("VAPID_PUBLIC_KEY")!,
      Deno.env.get("VAPID_PRIVATE_KEY")!
    );
    const message = JSON.stringify({title:"Bulbie",body:phrases[row.notification_type] || "У тебя новое уведомление",url:"/bulbie.html",tag:"bulbie-"+row.id});
    const results = await Promise.allSettled(subs.map(async sub => {
      try { await webpush.sendNotification(sub.subscription, message); }
      catch (err) {
        const status = (err as {statusCode?:number}).statusCode;
        if (status === 404 || status === 410) await supabase.from("bulbie_push_subscriptions").delete().eq("id",sub.id);
        else throw err;
      }
    }));
    const failed = results.filter(x => x.status === "rejected").length;
    return new Response(JSON.stringify({sent:subs.length-failed,failed}), {status:200,headers:{...cors,"Content-Type":"application/json"}});
  } catch (error) {
    console.error("Bulbie push sender:",error);
    return new Response("Push delivery failed", {status:500,headers:cors});
  }
});