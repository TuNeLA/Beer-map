// R-48: cinema and children's events are not nightlife. The same two patterns are in docs/js/evsheet.js.
export const FILM = /\((tal|text|txt)\s*:|\b(dubbad|dubbat|sv\.? tal|svenskt tal)\b|\b(bio|biograf|biosalongen|filmstaden|julbio|utebio|sommarbio)\b/i;
export const KIDS = /(^|[^a-zåäö])(barn|barnen|barnens|barnteater|barnföreställning|barndisco|familjeföreställning|familjedag|sagostund|babblarna|bamse|pippi)(?![a-zåäö])/i;
export const notForNight = (title, place) => FILM.test(String(title || "")) || FILM.test(String(place || "")) || KIDS.test(String(title || ""));
