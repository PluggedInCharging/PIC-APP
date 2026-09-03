import { supabase, isSupabaseConfigured } from "../supabase/client";

const VAPID_PUBLIC = import.meta.env.VITE_VAPID_PUBLIC_KEY;

function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const arr = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) arr[i] = raw.charCodeAt(i);
  return arr;
}

export function pushSupported() {
  return (
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

// Current state on THIS device: unsupported | denied | enabled | off
export async function pushStatus() {
  if (!pushSupported()) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    return sub ? "enabled" : "off";
  } catch {
    return "off";
  }
}

// Ask permission, subscribe, and store the subscription for the backend.
export async function enablePush(label) {
  if (!pushSupported()) throw new Error("Push isn't supported on this device.");
  if (!VAPID_PUBLIC) throw new Error("Push key missing (VITE_VAPID_PUBLIC_KEY).");

  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error("Notifications weren't allowed.");

  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC),
    });
  }

  const json = sub.toJSON();
  if (isSupabaseConfigured) {
    const { error } = await supabase.from("push_subscriptions").upsert(
      {
        endpoint: sub.endpoint,
        p256dh: json.keys.p256dh,
        auth: json.keys.auth,
        label: label || navigator.userAgent.slice(0, 80),
      },
      { onConflict: "endpoint" },
    );
    if (error) throw error;
  }
  return sub;
}

export async function disablePush() {
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription();
  if (!sub) return;
  if (isSupabaseConfigured) {
    await supabase.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
  }
  await sub.unsubscribe();
}
