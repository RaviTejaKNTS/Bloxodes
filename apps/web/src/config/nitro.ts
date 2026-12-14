// Nitro (NitroPay) ad settings. Used only when NEXT_PUBLIC_AD_PROVIDER=nitro.
// Nitro asks that its script is loaded from its own host: never bundle, self-host or proxy it.
export const NITRO_SITE_ID = "2764";
export const NITRO_SCRIPT_SRC = `https://s.nitropay.com/ads-${NITRO_SITE_ID}.js`;

// The queue stub from Nitro's install guide. It lets createAd calls queue up before the
// script has loaded; the script replays the queue once it is ready.
export const NITRO_HEAD_STUB =
  'window.nitroAds=window.nitroAds||{createAd:function(){return new Promise(e=>{window.nitroAds.queue.push(["createAd",arguments,e])})},addUserToken:function(){window.nitroAds.queue.push(["addUserToken",arguments])},queue:[]};';

// Placement IDs are our own element ids. Nitro needs no dashboard registration for them.
export const NITRO_PLACEMENT_IDS = {
  anchor: "bloxodes-anchor",
  video: "bloxodes-video",
  sidebar: "bloxodes-sidebar",
  inContentPrefix: "bloxodes-incontent"
} as const;

// Extra CSP sources a Nitro build adds to the public policy. Production (Mediavine) never adds them.
export const NITRO_CSP_ADDITIONS: Record<string, string[]> = {
  "style-src": ["https:"],
  "font-src": ["https:"]
};
