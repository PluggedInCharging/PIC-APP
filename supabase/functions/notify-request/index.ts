// Supabase Edge Function: notify-request
// Fired by a Database Webhook when a row is INSERTed into station_requests.
// Sends a Web Push to every registered admin device.
//
// Deploy: Supabase Dashboard > Edge Functions > create "notify-request",
//   paste this, and set verify_jwt = OFF (so the DB webhook can call it).
// Secrets to set (Dashboard > Edge Functions > notify-request > Secrets):
//   VAPID_PUBLIC_KEY   = BCGznBZ_iEc6pnf0adf50agzwWyPQAqnv_TQWHb8KcnNtvLzPWTCqpu_CeLHUCIgS_YcJIX3ECKG4QSmJvOoVxw
//   VAPID_PRIVATE_KEY  = cwjfgBkHgoV6rZ--PB1lrBTN46cs1LXoJfXpwy2cXpw
//   VAPID_SUBJECT      = mailto:stevenhage85@gmail.com
// (SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided automatically.)

import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);

webpush.setVapidDetails(
  Deno.env.get("VAPID_SUBJECT") ?? "mailto:stevenhage85@gmail.com",
  Deno.env.get("VAPID_PUBLIC_KEY")!,
  Deno.env.get("VAPID_PRIVATE_KEY")!,
);

Deno.serve(async (req) => {
  let record: Record<string, unknown> = {};
  try {
    const body = await req.json();
    record = body.record ?? body ?? {};
  } catch (_) {
    // no/invalid body — still send a generic alert
  }

  const name = (record.name as string) || "Someone";
  const payload = JSON.stringify({
    title: "New station request",
    body: `${name} requested a P.I.C. Point. Tap to review.`,
    url: "/admin",
    tag: "station-request",
  });

  const { data: subs, error } = await supabase
    .from("push_subscriptions")
    .select("*");
  if (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
    });
  }

  let sent = 0;
  await Promise.all(
    (subs ?? []).map(async (s) => {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          payload,
        );
        sent++;
      } catch (err: any) {
        // 404/410 = subscription expired -> clean it up
        if (err?.statusCode === 404 || err?.statusCode === 410) {
          await supabase.from("push_subscriptions").delete().eq("endpoint", s.endpoint);
        }
      }
    }),
  );

  return new Response(JSON.stringify({ sent }), {
    headers: { "Content-Type": "application/json" },
  });
});
