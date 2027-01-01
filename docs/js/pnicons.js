/* PintsNow — PNI: the app's own icon set (drawn for PintsNow, 2026-11-07; not copied from an icon pack).
   Grid 24 × 24, live area 2…22, stroke 2 px, round caps + round joins, no fill (a few small dots are filled).
   Colour = currentColor (the text colour of the button / row), so every icon follows the theme tokens.
   Each icon is a list of parts: "M…" = a path, "c x y r" = a circle, "C x y r" = a filled dot, "r x y w h rx" = a rect,
   "d x y r" = a dashed circle.
   Public: window.PNI = { svg(name, cls, label), has(name), names(), EMOJI (THE emoji → icon name map, for UI chrome; "" = drop),
   DOT (status-dot emoji → .pn-dot kind), emoji(e) (icon name, "" = drop, null = not in the map) }. */
(function () {
  "use strict";
  var I = {
    // ---- core / navigation ----
    "chev-left": ["M15 5l-7 7 7 7"],
    "chev-right": ["M9 5l7 7-7 7"],
    "chev-down": ["M5 9l7 7 7-7"],
    "chev-up": ["M5 15l7-7 7 7"],
    "x": ["M6 6l12 12", "M18 6L6 18"],
    "plus": ["M12 5v14", "M5 12h14"],
    "check": ["M5 12.5l4.5 4.5L19 7"],
    "dots": ["C5.5 12 1.7", "C12 12 1.7", "C18.5 12 1.7"],
    "swap": ["M4 8h14", "M14.5 4.5L18 8l-3.5 3.5", "M20 16H6", "M9.5 12.5L6 16l3.5 3.5"],
    "refresh": ["M20 12a8 8 0 1 1-2.4-5.7", "M20 4v4.5h-4.5"],
    "share": ["M12 15V3.5", "M8 7.5l4-4 4 4", "M5 11v8.5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V11"],
    "link": ["M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1", "M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"],
    "copy": ["r 8 8 12 12 2", "M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8"],
    "qr": ["r 4 4 6 6 1", "r 14 4 6 6 1", "r 4 14 6 6 1", "M14 14h2.5v2.5", "M17 20h3v-3", "C20.2 14 .9", "C14.2 20 .9"],
    "download": ["M12 4v11", "M7.5 10.5L12 15l4.5-4.5", "M4 17v2a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-2"],
    "info": ["c 12 12 9", "M12 11v5.5", "C12 7.7 1.2"],
    "help": ["c 12 12 9", "M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7v.3", "C12 17 1.2"],
    "search": ["c 11 11 6.5", "M16 16l4.5 4.5"],
    "filter": ["M4 6h16", "M7 12h10", "M10 18h4"],
    "sliders": ["M4 7h9", "M19 7h1", "M4 17h3", "M13 17h7", "c 16 7 2.5", "c 10 17 2.5"],
    // ds50: 8 teeth (flat tops, round base), hole r 3. Drawn on the 24 grid, tips at r 9.3, base r 6.9.
    "gear": ["M13.08 5.18L14.25 2.98A9.3 9.3 0 0 1 16.79 4.03L16.06 6.42A6.9 6.9 0 0 1 17.58 7.94L19.97 7.21A9.3 9.3 0 0 1 21.02 9.75L18.82 10.92A6.9 6.9 0 0 1 18.82 13.08L21.02 14.25A9.3 9.3 0 0 1 19.97 16.79L17.58 16.06A6.9 6.9 0 0 1 16.06 17.58L16.79 19.97A9.3 9.3 0 0 1 14.25 21.02L13.08 18.82A6.9 6.9 0 0 1 10.92 18.82L9.75 21.02A9.3 9.3 0 0 1 7.21 19.97L7.94 17.58A6.9 6.9 0 0 1 6.42 16.06L4.03 16.79A9.3 9.3 0 0 1 2.98 14.25L5.18 13.08A6.9 6.9 0 0 1 5.18 10.92L2.98 9.75A9.3 9.3 0 0 1 4.03 7.21L6.42 7.94A6.9 6.9 0 0 1 7.94 6.42L7.21 4.03A9.3 9.3 0 0 1 9.75 2.98L10.92 5.18A6.9 6.9 0 0 1 13.08 5.18z", "c 12 12 3"],
    "home": ["M4 11l8-7 8 7", "M6 9.5V20h4.5v-5h3v5H18V9.5"],
    "eye": ["M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z", "c 12 12 3"],
    "eye-off": ["M4 4l16 16", "M9.9 5.8A9.6 9.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-2.9 3.7", "M6.4 7.6A17 17 0 0 0 2.5 12S6 18.5 12 18.5a9 9 0 0 0 4.2-1"],
    // ---- people ----
    "user": ["c 12 8 4", "M4.5 20.5a7.5 7.5 0 0 1 15 0"],
    "users": ["c 9 8.5 3.5", "M2.5 20a6.5 6.5 0 0 1 13 0", "M15.5 5.3a3.3 3.3 0 0 1 0 6.4", "M17.5 14.2a6 6 0 0 1 4 5.8"],
    "user-plus": ["c 10 8 4", "M3 20.5a7 7 0 0 1 12.5-4.3", "M19 13v6", "M16 16h6"],
    "crown": ["M4 17.5L3 7.5l5 4 4-6.5 4 6.5 5-4-1 10z", "M4.5 20.5h15"],
    "thumb-up": ["r 3 10 4 10.5 1", "M7 10l3.8-6.6a1.8 1.8 0 0 1 3.3 1.3L13.4 9H19a2 2 0 0 1 2 2.3l-1.2 7.5a2 2 0 0 1-2 1.7H7"],   // ds50
    "thumb-down": ["r 3 3.5 4 10.5 1", "M7 14l3.8 6.6a1.8 1.8 0 0 0 3.3-1.3L13.4 15H19a2 2 0 0 0 2-2.3l-1.2-7.5a2 2 0 0 0-2-1.7H7"],   // ds50
    "hand": ["M8 13V5.5a1.5 1.5 0 0 1 3 0V11", "M11 10V4a1.5 1.5 0 0 1 3 0v6", "M14 10.5V5.5a1.5 1.5 0 0 1 3 0V14a7 7 0 0 1-7 7h-.5a6 6 0 0 1-5-2.7L3 15.5a1.5 1.5 0 0 1 2.4-1.8L8 16"],
    // ---- drinks / night ----
    // ds50: mug + handle + foam + two lines (the chevrons inside were noise at 16-20 px)
    "beer": ["M5 9h10v10a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z", "M15 11h2a2 2 0 0 1 2 2v2.5a2 2 0 0 1-2 2h-2",
      "M5 9a2.5 2.5 0 0 1 1.5-4.4A3 3 0 0 1 12 4a2.5 2.5 0 0 1 3.5 2.2A1.6 1.6 0 0 1 15 9", "M8.5 12.5v5", "M11.5 12.5v5"],
    "drink": ["M5 5h14l-1.6 13.2a2 2 0 0 1-2 1.8H8.6a2 2 0 0 1-2-1.8z", "M6 10.5h12", "M15 2.5l-2.2 8"],   // ds50: tumbler + straw
    "mixed": ["M3.5 3.5h6.5v3a3.25 3.25 0 0 1-6.5 0z", "M6.75 9.75V19.5", "M4.25 19.5h5", "M12.5 7.5h8.5l-4.25 5z", "M16.75 12.5v7", "M14.25 19.5h5", "C20.3 4.6 1.5"],   // ds32: other drinks (wine + cocktail)
    "cheers": ["M4.5 3.5l5 1.3-1.3 5.3a2.3 2.3 0 0 1-4.4-1.2z", "M6 11.5l-1 5.5", "M2.8 16.8l4.3 1.1", "M19.5 3.5l-5 1.3 1.3 5.3a2.3 2.3 0 0 0 4.4-1.2z", "M18 11.5l1 5.5", "M21.2 16.8l-4.3 1.1"],
    "cap": ["M12 3l1.6 1.4 2.1-.4.8 2 2 .8-.4 2.1L19.5 10.5 18.6 12l.9 1.5-1.4 1.6.4 2.1-2 .8-.8 2-2.1-.4L12 21l-1.6-1.4-2.1.4-.8-2-2-.8.4-2.1L4.5 13.5 5.4 12l-.9-1.5 1.4-1.6-.4-2.1 2-.8.8-2 2.1.4z", "c 12 12 4"],
    "moon": ["M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z"],
    "sun": ["c 12 12 4", "M12 2.5v2", "M12 19.5v2", "M2.5 12h2", "M19.5 12h2", "M5.3 5.3l1.4 1.4", "M17.3 17.3l1.4 1.4", "M5.3 18.7l1.4-1.4", "M17.3 6.7l1.4-1.4"],
    "clock": ["c 12 12 9", "M12 7v5l3.5 2"],
    "history": ["M3.5 12a8.5 8.5 0 1 0 2.5-6", "M3 4v4.5h4.5", "M12 7.5V12l3 2"],
    "fire": ["M12 21a7 7 0 0 0 7-7c0-4-3-6.5-4.5-10-1.5 2-2 3.5-2.5 6-1-1-1.8-2-2-3.5C7.5 9 5 11 5 14a7 7 0 0 0 7 7z", "M12 21a3 3 0 0 1-3-3c0-1.8 1.5-2.8 3-4.5 1.5 1.7 3 2.7 3 4.5a3 3 0 0 1-3 3z"],
    "sparkle": ["M11 3.5l1.8 5 5 1.8-5 1.8-1.8 5-1.8-5-5-1.8 5-1.8z", "M18.5 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"],
    "trophy": ["M8 4h8v5a4 4 0 0 1-8 0z", "M8 6H5a3 3 0 0 0 3 4", "M16 6h3a3 3 0 0 1-3 4", "M12 13v4", "M8 20.5h8", "M10 17h4v3.5h-4z"],
    "medal": ["M8.5 11.5L6 3h4l2 5 2-5h4l-2.5 8.5", "c 12 15.5 5", "c 12 15.5 1.8"],
    "star": ["M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"],
    "game": ["r 4 4 16 16 3.5", "C8.5 8.5 1.4", "C15.5 8.5 1.4", "C12 12 1.4", "C8.5 15.5 1.4", "C15.5 15.5 1.4"],
    "ticket": ["M4 7.5V6a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v1.5a2.5 2.5 0 0 0 0 5V18a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-5.5a2.5 2.5 0 0 0 0-5z", "M14.5 5v2", "M14.5 11v2", "M14.5 17v2"],
    "calendar": ["r 3.5 5 17 15.5 2.5", "M3.5 10h17", "M8 3v4", "M16 3v4", "C8 14.5 1.1", "C12 14.5 1.1", "C16 14.5 1.1"],
    "tv": ["r 3 6 18 12 2", "M8 21h8", "M12 18v3", "M9 2.5l3 3.5 3-3.5"],
    "food": ["M7 3v8", "M4.5 3v5a2.5 2.5 0 0 0 5 0V3", "M7 11v10", "M17 21V3c-2.5 1-4 3.5-4 7v4h4"],
    "tag": ["M3.5 12.2V4.5a1 1 0 0 1 1-1h7.7l8.3 8.3a1.4 1.4 0 0 1 0 2l-6.7 6.7a1.4 1.4 0 0 1-2 0z", "c 8 8 1.5"],
    "receipt": ["M6 3v18l2-1.5 2 1.5 2-1.5 2 1.5 2-1.5 2 1.5V3z", "M9 8h6", "M9 12h6", "M9 16h3"],
    "coins": ["c 9 9 6", "M9 6.5v5", "M16.04 9.09A6 6 0 1 1 9.09 16.04"],   // ds50: a coin in front of a coin
    "passport": ["M6 3h11a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z", "c 11.5 10 3", "M8.5 16.5h6"],
    // ---- map ----
    "map": ["M3 6.5l6-2.5 6 2.5 6-2.5v13.5l-6 2.5-6-2.5-6 2.5z", "M9 4v13.5", "M15 6.5V20"],
    "pin": ["M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z", "c 12 9.5 2.5"],
    "area": ["d 12 12 8.5", "C12 12 1.8"],
    "locate": ["c 12 12 7", "c 12 12 2.5", "M12 2v3", "M12 19v3", "M2 12h3", "M19 12h3"],
    "globe": ["c 12 12 9", "M3 12h18", "M12 3a14 14 0 0 1 0 18", "M12 3a14 14 0 0 0 0 18"],
    "layers": ["M12 3l9 5-9 5-9-5z", "M3 13l9 5 9-5"],
    "compass": ["c 12 12 9", "M15.5 8.5l-2 5-5 2 2-5z"],
    "taxi": ["M5 16v-3.5l1.8-4.6A2 2 0 0 1 8.7 6.6h6.6a2 2 0 0 1 1.9 1.3L19 12.5V16", "M3.5 16h17v2.5a1 1 0 0 1-1 1H18a1 1 0 0 1-1-1V17H7v1.5a1 1 0 0 1-1 1H4.5a1 1 0 0 1-1-1z", "M5 12.5h14", "M10 4h4v2.6h-4z"],
    "walk": ["c 13 4.5 1.8", "M9 21l2.5-6 2.5 2.5V21", "M11.5 15l1-5.5-3 1.5-1.5 3", "M12.5 9.5l2.5 2.5 3 .5"],
    "door": ["M14 4H6.5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1H14", "M10 12h10", "M17 9l3 3-3 3"],   // leave / check out / log out ONLY (IC-08)
    // sweepD (13 Dec, review13 IC-02/04/08/13/14): one meaning per icon
    "car": ["M5 16v-3.5l1.8-4.6A2 2 0 0 1 8.7 6.6h6.6a2 2 0 0 1 1.9 1.3L19 12.5V16", "M3.5 16h17v2.5a1 1 0 0 1-1 1H18a1 1 0 0 1-1-1V17H7v1.5a1 1 0 0 1-1 1H4.5a1 1 0 0 1-1-1z", "M5 12.5h14"],   // "Jag kör" (taxi without the roof sign)
    "pickup": ["M4.5 19H3a.5.5 0 0 1-.5-.5v-3l2-1 2-3.5h5l3 3.5h.5a1.5 1.5 0 0 1 1.5 1.5v3a.5.5 0 0 1-.5.5H14.5", "M8.5 19h3", "c 6.5 19 2", "c 13 19 2", "M18.5 12.5s-3.8-3.2-3.8-6.3a3.8 3.8 0 0 1 7.6 0c0 3.1-3.8 6.3-3.8 6.3z", "C18.5 6.3 1.2"],   // "Hämta mig": a car + my pin (never the SOS lifebuoy)
    "check-on": ["M4 5.5h16a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5H10l-4.5 3.5v-3.5H4A1.5 1.5 0 0 1 2.5 16V7A1.5 1.5 0 0 1 4 5.5z",
      "M12 14.5s-3.3-2-3.3-4.3A1.8 1.8 0 0 1 12 9.2a1.8 1.8 0 0 1 3.3 1c0 2.3-3.3 4.3-3.3 4.3z"],   // "Kolla till X": chat bubble + a small heart
    "night-out": ["c 8.5 5 1.8", "M4.5 21l2.5-6 2.5 2.5V21", "M7 15l1-5.5-3 1.5-1.5 3", "M8 9.5l2.5 2.5 3 .5", "M21 7.6A3.6 3.6 0 0 1 16.4 3a3.6 3.6 0 1 0 4.6 4.6z"],   // status "Ute": a walker under a moon (not a beer mug)
    "pin-check": ["M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z", "M9 9.6l2.1 2.1 4-4"],   // checked in here (door = out only)
    "route-home": ["C4.5 19.5 2", "C9 19 1.1", "C12.6 17 1.1", "C14.6 14 1.1", "M12.5 8.5L17 4l4.5 4.5", "M14 7.2V12h6V7.2"],   // "Följ mig hem": a dotted path to a small house
    "candle": ["r 9.5 10.5 5 10.5 1", "M12 3c1.6 1.9 2 3.1 2 4a2 2 0 0 1-4 0c0-.9.4-2.1 2-4z", "M7 21h10"],   // Lucia (holiday badge, replaces an emoji)
    // ---- talk / media ----
    "chat": ["M4 5.5h16a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5H10l-4.5 3.5v-3.5H4A1.5 1.5 0 0 1 2.5 16V7A1.5 1.5 0 0 1 4 5.5z"],
    "send-r": ["M4 4l17 8-17 8 3-8z", "M7 12h8"],   // b1people I-13: the paper plane points right (one send icon for the DM and the group composer)
    "inbox": ["M3 13l2.5-7.5A2 2 0 0 1 7.4 4h9.2a2 2 0 0 1 1.9 1.5L21 13v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z", "M3 13h5l1.5 2.5h5L16 13h5"],
    "bell": ["M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15z", "M10 21h4"],
    "bell-off": ["M4 4l16 16", "M8.2 5.6A6 6 0 0 1 18 11v4", "M6 9.8V16l-1.5 2H17", "M10 21h4"],
    "megaphone": ["M3.5 10v4a1 1 0 0 0 1 1H7l7 4V5L7 9H4.5a1 1 0 0 0-1 1z", "M17.5 9a4 4 0 0 1 0 6", "M7 15l1 5h2.5l-.8-4.6"],   // ds50
    "mail": ["r 3 5.5 18 13 2", "M3.5 7l8.5 6.5L20.5 7"],
    "camera": ["M4 8h3l1.5-2.5h7L17 8h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z", "c 12 13.5 3.5"],
    "film": ["r 4 3 16 18 2", "M8 3v18", "M16 3v18", "C6 7 .9", "C6 12 .9", "C6 17 .9", "C18 7 .9", "C18 12 .9", "C18 17 .9"],   // cm
    "flash": ["M13.5 2.5L5.5 13.5H11l-1.5 8 8-11.5H12z"],   // cm
    "play": ["M8 5.5v13l10.5-6.5z"],   // bold
    "pause": ["M8.5 5.5v13", "M15.5 5.5v13"],   // bold
    "image": ["r 3 4 18 16 2", "c 9 9.5 1.8", "M21 16l-5-5L5 20"],
    "mic": ["r 9 3 6 11 3", "M5.5 11a6.5 6.5 0 0 0 13 0", "M12 17.5V21", "M8.5 21h7"],   // ds12
    "bus": ["r 4.5 3.5 15 14 2.5", "M4.5 11h15", "M7.5 17.5V20", "M16.5 17.5V20", "C8 14.3 1.1", "C16 14.3 1.1", "M9 6.5h6"],   // ds12
    "speaker": ["M4 9.5h3.5L12 5.5v13l-4.5-4H4z", "M15.5 9a4 4 0 0 1 0 6", "M18 6.5a7.5 7.5 0 0 1 0 11"],
    "vibrate": ["r 8 3.5 8 17 2", "M4 8v8", "M20 8v8", "M11 17.5h2"],
    "phone": ["M6.4 2.48h2.91a1.12 1.12 0 0 1 1.12 .9l.78 3.47a1.12 1.12 0 0 1 -.34 1.12L8.98 9.87a12.32 12.32 0 0 0 5.15 5.15l1.9 -1.9a1.12 1.12 0 0 1 1.12 -.34l3.47 .78a1.12 1.12 0 0 1 .9 1.12V17.6a3.36 3.36 0 0 1 -3.58 3.36A17.47 17.47 0 0 1 3.04 6.06 3.36 3.36 0 0 1 6.4 2.48z"],   // a handset = call (T12, 1 Jan 2027). Before, "Ring 112" had the picture of a smartphone
    "mobile": ["r 7 2.5 10 19 2.5", "M11 18.5h2"],   // the phone as a thing: move the app, the whole screen, one phone for all
    "bulb": ["M9 18h6", "M10 21h4", "M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"],
    "bug": ["M8 9a4 4 0 0 1 8 0v6a4 4 0 0 1-8 0z", "M12 9v10", "M4 10l4 1.5", "M20 10l-4 1.5", "M4 18l4-1.5", "M20 18l-4-1.5", "M9.5 5.5L8 3.5", "M14.5 5.5l1.5-2"],
    // ---- safety / account ----
    "shield": ["M12 3l7.5 3v5.5c0 4.8-3.2 8.2-7.5 9.5-4.3-1.3-7.5-4.7-7.5-9.5V6z", "M8.5 12l2.5 2.5 4.5-5"],
    "lock": ["r 5 10.5 14 10 2", "M8 10.5V8a4 4 0 0 1 8 0v2.5", "M12 14.5v2.5"],
    "key": ["c 8 15 4", "M11 12l9-9", "M17 6l2.5 2.5", "M14.5 8.5l2 2"],
    "rules": ["M7 3h7.5L19 7.5V20a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z", "M14 3v5h5", "M9 12h6", "M9 16h6"],
    "block": ["c 12 12 8.5", "M6 6l12 12"],
    "flag": ["M5 21V4", "M5 4h11l-2 4 2 4H5"],
    "trash": ["M4 7h16", "M9.5 7V4.5h5V7", "M6 7l1 13h10l1-13", "M10 11v6", "M14 11v6"],
    "sos": ["c 12 12 8.5", "c 12 12 3.5", "M6 6l3.5 3.5", "M14.5 14.5L18 18", "M18 6l-3.5 3.5", "M9.5 14.5L6 18"],
    "heart": ["M12 20s-8-4.8-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 9c0 6.2-8 11-8 11z"],
    // sweepD T-51 (review13 IC-10, owner O-12): glyphs for the drawn medal badges (medals.js GLYPH)
    "barrel": ["M7.5 3h9c2.2 3.2 2.2 14.8 0 18h-9c-2.2-3.2-2.2-14.8 0-18z", "M5.6 8.2h12.8", "M5.6 15.8h12.8"],
    "columns": ["M3 8.5L12 3.5l9 5z", "M3.5 20.5h17", "M6.5 11v6.5", "M10.2 11v6.5", "M13.8 11v6.5", "M17.5 11v6.5"],
    "chair": ["M7 3.5v17", "M7 12h10.5", "M17.5 12v8.5", "M7 3.5h4v8.5", "M7 16.5h10.5"],
    "owl": ["M6 8.5L7 3.5l3.2 2.8h3.6L17 3.5l1 5v6.5a6 6 0 0 1-12 0z", "c 9.6 10.6 1.9", "c 14.4 10.6 1.9", "M12 13.8v1.6"],
    "helmet": ["M4.5 16C4.5 9.5 7.8 5.5 12 5.5s7.5 4 7.5 10.5", "M2.5 16h19", "M6 11.8h12"],
    "flower": ["c 12 9 2", "c 12 4.6 2.2", "c 16.4 9 2.2", "c 12 13.4 2.2", "c 7.6 9 2.2", "M12 15.6V21", "M12 18.6c1.4-1.5 2.8-2 4.3-2"],
    // social-a (10 Nov): Profil edit badge (G5) + Gängkamp (crossed swords)
    "edit": ["M5 19l1-4.2L15.8 5a2.1 2.1 0 0 1 3 3L9 17.8z", "M14 6.8l3.2 3.2"],
    "swords": ["M5 5l11 11", "M13.5 18.5l5-5", "M17 17l3 3", "M19 5L8 16", "M10.5 18.5l-5-5", "M7 17l-3 3"],
    // a2ui I-26: the drink kinds of the Sidospår sheet. Nine silhouettes that differ at 28 px: bottle / wine glass / apple / martini /
    // narrow shot / wide tumbler with ice / highball + lemon / flute + bubbles / dashed circle with a plus.
    "k-rom": ["M10 2.5h4", "M10.5 2.5v4.3c0 1.2-2.5 1.6-2.5 4.4V20a1.5 1.5 0 0 0 1.5 1.5h5A1.5 1.5 0 0 0 16 20v-8.8c0-2.8-2.5-3.2-2.5-4.4V2.5", "M8 14.5h8", "M8 18h8"],
    "k-vin": ["M7 3h10c0 5.2-1.6 8.2-5 8.2S7 8.2 7 3z", "M7.4 7h9.2", "M12 11.2V20", "M8.5 21h7"],
    "k-cider": ["M12 7.5c-2.2-1.6-7.5-1.2-7.5 4.8 0 4.5 3 9.2 5.7 9.2 1 0 1.1-.6 1.8-.6s.8.6 1.8.6c2.7 0 5.7-4.7 5.7-9.2 0-6-5.3-6.4-7.5-4.8z", "M12 7.5c0-2 .6-3.5 2-4.5", "M14.5 5.2c1.4-.5 2.7-.2 3.5.8"],
    "k-drink": ["M3.5 4h17L12 13z", "M12 13v7", "M8 20.5h8", "M15.5 2l-3 7.5", "C17.5 5 1"],
    "k-shot": ["M8 4h8l-1 15.5a1.5 1.5 0 0 1-1.5 1.5h-3A1.5 1.5 0 0 1 9 19.5z", "M8.4 9.5h7.2"],
    "k-whisky": ["M3.5 7h17l-1.5 11a2 2 0 0 1-2 1.8H7a2 2 0 0 1-2-1.8z", "r 8.5 10.5 4 4 .8"],
    "k-grogg": ["M7 5h10l-1 15.5a1 1 0 0 1-1 .9H9a1 1 0 0 1-1-.9z", "r 9.5 11 3 3 .6", "r 12 15.5 3 3 .6", "c 17.5 4.5 2.3", "M11 2l2.2 7"],
    "k-bubbel": ["M9.2 3h5.6l-.4 9a2.4 2.4 0 0 1-4.8 0z", "M12 14.5V20", "M8.5 21h7", "C18.5 6 .9", "C5.5 8 .9", "C19.5 11 .7"],
    "k-annat": ["d 12 12 9", "M12 8v8", "M8 12h8"],
    // c4drinks I-35: ten beer styles of the "Vilken sort?" picker. Mug / pilsner cone / hop cone / citrus wheel / pint with head /
    // wheat ear / cask / lemon / drop / dashed circle with three dots. All differ at 24-28 px.
    "k-lager": ["r 4.5 7.5 10.5 13 2", "M15 10.5h2.2a2.3 2.3 0 0 1 2.3 2.3v2.4a2.3 2.3 0 0 1-2.3 2.3H15", "M4.5 8a3 3 0 0 1 5-2.2 3 3 0 0 1 5.5 2.2", "M8 12v5", "M11.5 12v5"],
    "k-pilsner": ["M6.5 3.5h11L15 18.5H9z", "M7 7h10", "M12 18.5V21", "M8.5 21h7", "C11 11 .8", "C13.5 13.5 .8"],
    "k-ipa": ["M12 2.8c3 1.5 5.2 4.2 5.2 7.7 0 3.8-2.3 6.7-5.2 8.2-2.9-1.5-5.2-4.4-5.2-8.2 0-3.5 2.2-6.2 5.2-7.7z", "M7.2 9c3 .9 6.6.9 9.6 0", "M7 13c3.2.9 6.8.9 10 0", "M12 18.7V21.5"],
    "k-apa": ["c 12 12 8.5", "c 12 12 2", "M12 3.5V10", "M12 14v6.500", "M3.500 12H10", "M14 12h6.500"],
    "k-stout": ["M6.5 4.5h11l-1.5 15.5a1 1 0 0 1-1 1h-6a1 1 0 0 1-1-1z", "M6.8 8.5c1.5 1.4 3 1.4 5.2 0s3.7-1.4 5.2 0", "C10 14 .9", "C14 16.5 .9", "C11.5 18.5 .7"],
    "k-vete": ["M12 21V9.5", "M12 3c1.5 1.3 1.5 3.2 0 4.5-1.5-1.3-1.5-3.2 0-4.5z", "M12 11c-2.7 0-4-1.7-4-3.8 2.7 0 4 1.7 4 3.8z", "M12 11c2.7 0 4-1.7 4-3.8-2.7 0-4 1.7-4 3.8z", "M12 16c-2.7 0-4-1.7-4-3.8 2.7 0 4 1.7 4 3.8z", "M12 16c2.7 0 4-1.7 4-3.8-2.7 0-4 1.7-4 3.8z"],
    "k-ale": ["M7 4c-2.5 3-2.5 13 0 16h10c2.5-3 2.5-13 0-16z", "M6.3 8.5h11.4", "M6.3 15.5h11.4", "M12 11v1.8", "M7 4h10"],
    "k-sour": ["M3.5 12c0-1 1-1.6 2.2-1.9C7.2 9.7 8.7 6 12 6s4.8 3.7 6.3 4.1c1.2.3 2.2.9 2.2 1.9s-1 1.6-2.2 1.9C16.8 14.3 15.3 18 12 18s-4.8-3.7-6.3-4.1C4.5 13.6 3.5 13 3.5 12z", "M9.5 12h5", "M12 6V3.5", "M12 3.5c1.5 0 2.7.5 3.5 1.5"],
    "k-alkfri": ["M12 3c3.5 4.3 5.8 7.1 5.8 10.3a5.8 5.8 0 0 1-11.6 0C6.2 10.1 8.5 7.3 12 3z", "M9.3 14a2.8 2.8 0 0 0 2.7 2.8"],
    "k-annan": ["d 12 12 9", "C8 12 1", "C12 12 1", "C16 12 1"]
  };
  var KIND = { rom: "k-rom", vin: "k-vin", cider: "k-cider", drink: "k-drink", shot: "k-shot", whisky: "k-whisky", grogg: "k-grogg", bubbel: "k-bubbel", annat: "k-annat",
    lager: "k-lager", pilsner: "k-pilsner", ipa: "k-ipa", apa: "k-apa", stout: "k-stout", vete: "k-vete", ale: "k-ale", sour: "k-sour", alkfri: "k-alkfri", annan: "k-annan", beer: "beer" };
  // Emoji that the older code puts in front of UI labels → our icon (UI chrome only; chat text and fun copy keep emoji).
  var EMOJI = {
    "🍺": "beer", "🍻": "cheers", "🥃": "k-whisky", "🍷": "k-vin", "🥂": "cheers", "🍹": "k-grogg", "🍸": "k-drink", "🍾": "k-bubbel",
    "👥": "users", "👤": "user", "🫂": "users", "🤝": "user-plus", "➕": "plus", "＋": "plus", "👋": "hand",
    "⚙️": "gear", "⚙": "gear", "🔔": "bell", "🔕": "bell-off", "📣": "megaphone", "📢": "megaphone", "📨": "mail", "✉️": "mail", "📧": "mail", "📬": "inbox", "📥": "inbox", "📪": "inbox", "📭": "inbox",
    "💬": "chat", "🗨️": "chat", "📸": "camera", "📷": "camera", "🖼️": "image", "🎙️": "mic", "🎙": "mic", "🚌": "bus", "🔊": "speaker", "🔈": "speaker", "📳": "vibrate", "📲": "mobile", "📱": "mobile",
    "🏆": "trophy", "🎖️": "medal", "🎖": "medal", "🏅": "medal", "🥇": "medal", "⭐": "star", "🌟": "star", "👑": "crown", "🧢": "cap", "🎉": "party", "✨": "sparkle", "🎁": "gift",
    "🎲": "game", "🃏": "cards", "🎮": "game", "🎟️": "ticket", "🎫": "ticket", "📅": "calendar", "🗓️": "calendar", "📆": "calendar", "📺": "tv", "⚽": "ball", "🏒": "tv",
    "🗺️": "map", "🗺": "map", "📍": "pin", "📌": "pin", "🧭": "compass", "🌍": "globe", "🌎": "globe", "🌐": "globe", "🚕": "taxi", "🚖": "taxi", "🚗": "car", "🏃": "walk", "🚶": "walk", "🚪": "door",
    "🔥": "fire", "👻": "ghost", "⏰": "clock", "🕐": "clock", "⏱️": "clock", "🌙": "moon", "🌜": "moon", "☀️": "sun", "🌞": "sun",
    "🍽️": "food", "🍴": "food", "🌭": "food", "🍕": "food", "🌯": "food", "💰": "tag", "🏷️": "tag", "💸": "coins", "💵": "coins", "🧾": "receipt", "🛂": "passport", "📖": "passport",
    "🛡️": "shield", "🛡": "shield", "🔒": "lock", "🔐": "lock", "🔑": "key", "📜": "rules", "📃": "rules", "📄": "rules", "🚫": "block", "⛔": "block", "🚩": "flag", "🗑️": "trash", "🗑": "trash", "🆘": "sos", "❤️": "heart",
    "🏠": "home", "🏡": "home", "⬇️": "download", "📤": "share", "🔗": "link", "📋": "copy", "🔍": "search", "🔎": "search", "ℹ️": "info", "❓": "help", "💡": "bulb", "🐞": "bug", "🐛": "bug",
    "🔄": "refresh", "🔁": "refresh", "✅": "check", "✔️": "check", "❌": "x", "✕": "x", "⇆": "swap", "🏰": "crown", "🏘️": "home", "⬆️": "chev-up",
    "👍": "thumb-up", "👎": "thumb-down", "🪖": "medal", "🎗️": "medal", "🎗": "medal", "🕑": "clock", "🕒": "clock", "🕓": "clock", "🕔": "clock", "🕕": "clock", "🕖": "clock", "🕗": "clock", "🕘": "clock", "🕙": "clock", "🕚": "clock", "🕛": "clock", "⏲️": "clock"   // ds50
  };
  // sweepD T-50 (review13 IC-07): this is the ONE emoji → icon map. pnicons-more.js and the four side maps in pnds.js / pnui.js
  // are merged here (tests/unit/sweepd-icons.test.mjs fails on a new side map). Keys added after 13 Dec are code points
  // (the quality gate counts emoji literals per file). "-" = no icon: the emoji is dropped in UI chrome (the word says it).
  // Conflicts decided 13 Dec: 🚑 = check-on (was sos: SOS is only 🆘), 🚘 = pickup (Hämta mig), 🚗 = car (was taxi), 🎤 = mic, 🥳 = party, 📡 = locate.
  var MORE = "26A0 warn,1F6A8 siren,1F6D1 stop,23F3 hourglass,231B hourglass,21A9 undo,1F4BE save,1F51E age18,1F4F6 signal,1F507 speaker-off," +
    "1F575 spy,1F973 party,1F38A party,1F915 bandage,1FA79 bandage,1F3A8 palette,1F5F3 vote,1F4F0 news,1F4FB radio,2696 scales,1F69A truck," +
    "1F305 sunrise,1F307 sunrise,2601 cloud,1F325 cloud,26C5 cloud,1F324 cloud,1F326 cloud,1F327 cloud,1F32B cloud," +
    "1F3B5 music,1F3B6 music,1F3B8 music,1F3BA music,1F941 music,1F3BB music,1F3C0 ball," +
    "2694 swords,270F edit,1F39E film,26A1 flash,23F8 pause,2716 x,1F49A heart,1F49B heart,1F499 heart,1F496 heart," +
    "1F914 help,1F937 help,1F6CB home,1F4A7 drink,2615 drink,1F3AF locate,1F4E1 locate,1F9EA sparkle,1FAA9 sparkle,1F680 sparkle," +
    "1F519 chev-left,1F449 chev-right,23E9 chev-right,25B6 play,1F64B hand,1FAE1 hand,270B hand,1F446 hand,1F64C hand,1F3C1 flag," +
    "1F3A4 mic,1F4DE phone,260E phone,23F9 x,1F691 check-on,1F5A8 qr,1F5E3 megaphone,1F354 food,1F35F food,1F959 food,1F35C food," +
    "1F363 food,1F957 food,1F9C1 food,1F366 food,1F4CA clock,1F4C8 clock,1F9D1-200D-1F3A8 user,1F60E user,1F4FC history,1F3DF trophy," +
    "1F698 pickup,1F440 eye,1F506 sun,1F4A4 moon,1F5C4 inbox,1F3D9 map,2197 link,2194 swap,2713 check,1F382 -,1F4CF -,1F97E -,1F607 -,1F7E8 -";
  // status dots (not icons): the emoji becomes a .pn-dot of this kind
  var DOT = {};
  function cp(h) { return h.split("-").map(function (x) { return String.fromCodePoint(parseInt(x, 16)); }).join(""); }
  "1F7E2 on,1F534 red,1F7E1 amber,26AA off,26AB off".split(",").forEach(function (x) { var a = x.split(" "); DOT[cp(a[0])] = a[1]; });
  MORE.split(",").forEach(function (x) { var a = x.split(" "); EMOJI[cp(a[0])] = a[1] === "-" ? "" : a[1]; });
  // every key with AND without the variation selector U+FE0F
  Object.keys(EMOJI).forEach(function (k) {
    var b = k.replace(/\uFE0F/g, ""), v = EMOJI[k];
    if (!(b in EMOJI)) EMOJI[b] = v;
    if (b.indexOf("\u200D") < 0 && !((b + "\uFE0F") in EMOJI)) EMOJI[b + "\uFE0F"] = v;
  });
  function emojiIcon(e) { var k = String(e || "").replace(/[\u{1F3FB}-\u{1F3FF}]/gu, ""); return k in EMOJI ? EMOJI[k] : null; }
  function part(p) {
    var a = p.split(" ");
    switch (p.charAt(0)) {
      case "M": return '<path d="' + p + '"/>';
      case "c": return '<circle cx="' + a[1] + '" cy="' + a[2] + '" r="' + a[3] + '"/>';
      case "C": return '<circle cx="' + a[0].slice(1) + '" cy="' + a[1] + '" r="' + a[2] + '" fill="currentColor" stroke="none"/>';
      case "d": return '<circle cx="' + a[1] + '" cy="' + a[2] + '" r="' + a[3] + '" stroke-dasharray="3 3"/>';
      case "r": return '<rect x="' + a[1] + '" y="' + a[2] + '" width="' + a[3] + '" height="' + a[4] + '" rx="' + (a[5] || 0) + '"/>';
    }
    return "";
  }
  // sweepD T-59 (IC-18): one send icon. "send" is a name for "send-r" (the paper plane that points right, I-13), not a 2nd drawing.
  var ALIAS = { send: "send-r" };
  var cache = {};
  function svg(name, cls, label) {
    name = ALIAS[name] || name;
    if (name.slice(0, 2) === "s-") return solid(name.slice(2), cls, label);
    var p = I[name]; if (!p) return "";
    var inner = cache[name] || (cache[name] = p.map(part).join(""));
    return '<svg class="pi pi-' + name + (cls ? " " + cls : "") + '" viewBox="0 0 24 24" width="24" height="24" ' +
      (label ? 'role="img" aria-label="' + String(label).replace(/"/g, "&quot;") + '"' : 'aria-hidden="true" focusable="false"') +
      '><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + inner + "</g></svg>";
  }
  // sweepD T-52 (review13 IC-06): the SECOND (and last) family = PNI-solid, "s-<name>". Its path data is the mapart glyph set
  // (window.PNGLYPHS.G, js/mapart.js: 24 grid, solid, "f" = fill, "b" = cut-out), so a bar looks the same on the DOM path and on
  // the GL sprites. Cut-outs are a mask (they show what is under the icon). Phosphor (js/icons.js) is gone.
  var sn = 0;
  function solid(name, cls, label) {
    var G = window.PNGLYPHS && window.PNGLYPHS.G, ps = G && G[name]; if (!ps) return "";
    var f = "", b = "", id = "pnis" + (++sn);
    ps.forEach(function (x) { if (x.k === "b") b += '<path d="' + x.d + '"/>'; else f += '<path d="' + x.d + '"/>'; });
    return '<svg class="pi pis pis-' + name + (cls ? " " + cls : "") + '" viewBox="0 0 24 24" width="24" height="24" ' +
      (label ? 'role="img" aria-label="' + String(label).replace(/"/g, "&quot;") + '"' : 'aria-hidden="true" focusable="false"') + ">" +
      (b ? '<mask id="' + id + '" maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24"><rect width="24" height="24" fill="#fff"/><g fill="#000">' + b + "</g></mask>" : "") +
      '<g fill="currentColor"' + (b ? ' mask="url(#' + id + ')"' : "") + ">" + f + "</g></svg>";
  }
  function kind(k, cls, label) { return svg(KIND[k] || KIND.annat, cls, label); }
  window.PNI = { kind: kind, KIND: KIND, svg: svg, has: function (n) { n = ALIAS[n] || n; return n.slice(0, 2) === "s-" ? !!(window.PNGLYPHS && window.PNGLYPHS.G[n.slice(2)]) : !!I[n]; }, solid: solid, names: function () { return Object.keys(I); }, EMOJI: EMOJI, DOT: DOT, emoji: emojiIcon, _I: I };
})();
