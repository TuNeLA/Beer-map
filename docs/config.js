window.OLNU_CONFIG = {
  // 🚚 PintsNow move (CONTRACT "PINTSNOW MOVE"): the new address, and the old-origin bridge page (TuNeLA/tunela.github.io repo).
  APP_ORIGIN: "https://pintsnow.com",
  BRIDGE_URL: "https://tunela.github.io/olnu-flytt.html",
  // 🧪 Betaversion (CONTRACT "BETAKANAL"): the beta build (TuNeLA/pintsnow-beta, made from big-update). The switch in
  // Inställningar makes sw.js load the app code from here. Empty = no switch.
  BETA_URL: "https://tunela.github.io/pintsnow-beta/",
  SUPABASE_URL: "https://wcdskpcevbhouvbytkhv.supabase.co",
  SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndjZHNrcGNldmJob3V2Ynl0a2h2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTIxNjA1NTUsImV4cCI6MjEwNzczNjU1NX0.-47HqgBAL6yobVf-XKmlIw1xzII3KrpIMgX0vo56Pj8",
  // Mapbox PUBLIC token (pk.*): safe in client code. URL-restricted in the Mapbox account to the app's site
  // (https://tunela.github.io/Beer-map). Used only by the opt-in "Mapbox natt (beta)" map style and docs/karta3d.html.
  MAPBOX_TOKEN: "",   // leave empty: basemap.js reads the pk token from the public_config() RPC (GitHub push protection blocks it in git)
  VAPID_PUBLIC_KEY: "BMtX3rVi1PuU-ytEsnt0udIaBKBWAELrLEUdCaWW54ltwFfISOPqqkN7DLVXbXsgMNfNxx6yWo8gnNuin8zRAtc",
  // lane chat (1 Jan 2027): group and event chats get the same nudge, so a line arrives at once. Remove the line = they are read each 7-30 s as before.
  groupLive: true,
  // lane chat: tonight's plan of the group on the group page, with "Skicka i Messenger, Snap …" (js/gplan.js). false = no card.
  groupPlan: true,
  // Fast chat (lane s1speed, SQL 0507 live 13 Nov 16:57): DM chats get a Realtime nudge. true = DMs, "all" = every chat.
  dmLive: true,
  // I-167 R-36 (27 Dec 2026): the right dock button = "Ikväll" (events, games, my night). false = "Exakt plats" as before (js/pnikv.js).
  ikvTab: true,
  // I-127 (16 Nov 2026): address search in Hemzon + the ride destination (js/placesearch.js). "mapbox" = live suggestions
  // while typing (Mapbox Geocoding v6 temporary, the pk token above / public_config) with Nominatim as the fallback.
  // Remove the line (or "nominatim") = search only on Sök, Nominatim only.
  placeSearch: "mapbox"
};
// 🏪 SAFE: store build flag (store-compliance C). The Android TWA starts with ?app=android (and/or has the
// android-app:// referrer of OUR package: a link opened from Gmail or another app is still the web); the iOS shell is Capacitor. Kept for this session so in-app links keep it.
// Store builds hide what is web-only: the "Klassiskt" penalty pack (spel.js) and user drink deals (safety.css).
(function () {
  var s = false;
  try {
    s = !!(/[?&]app=(android|ios)\b/.test(location.search || "") || window.Capacitor || /^android-app:\/\/se\.(tunela\.(pintsnow|olnu)|olnu\.app)(\/|$)/.test(document.referrer || "") ||
      sessionStorage.getItem("olnu.store") === "1" || localStorage.getItem("olnu.store") === "1");
    if (s) sessionStorage.setItem("olnu.store", "1");
  } catch (e) {}
  window.OLNU_STORE = s;
  // storefinal: OLNU_SHELL = the files run inside the native app (android-cap/, Capacitor), not on the web address.
  // OLNU_BASE() = the start address for links that a person sends to others (?join= ?ev= …). In the native app the page's own
  // address (app.pintsnow.com) exists only in that app, so a shared link must use the public address. The web: as before.
  window.OLNU_SHELL = !!window.Capacitor;
  window.OLNU_BASE = function () { return window.OLNU_SHELL ? window.OLNU_CONFIG.APP_ORIGIN + "/" : location.origin + location.pathname; };
  if (s) document.documentElement.classList.add("olnu-store");
})();
