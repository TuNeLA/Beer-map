/* PintsNow — ONE list of the names of our links (lane hands, 1 Jan 2027, research T2-structure 8). Loads right after pn.js.
   A push, an invite or a QR code opens the app with one of these names in the address (/?ikvall=1, /?evs=…). calm.js, pnui.js, install1.js and
   firstnight.js had four own lists, and they differed: a push that opened "Ikväll" waited up to 4 s on a closed app, because calm.js
   did not know the name and held the page like a pop-up that nobody asked for.
   PN.fromLink() = the app was opened by a link. PN.fromLink("join", "inv") = by one of these names. Read at load: other modules take the
   names out of the address early. A new link name = add it here (tests/unit/hands.test.mjs reads the names that the server sends). */
(function () {
  "use strict";
  var PN = window.PN = window.PN || {}, at;
  try { at = new URLSearchParams(window.location.search || ""); } catch (e) { at = null; }
  PN.linkNames = ["join", "j", "invite", "inv", "i", "ev", "e", "evs", "chat", "c", "dm", "g", "rally", "r", "bar", "b", "focus", "f", "sos", "status", "film", "skal", "mom", "mgame", "party", "duel", "replay",
    "ikvall", "pickup", "hemfard", "walk", "friend", "friends", "find", "helg", "after", "checkin", "flytt", "acct", "code"];
  PN.fromLink = function () { var l = arguments.length ? [].slice.call(arguments) : PN.linkNames; return !!at && l.some(function (n) { return at.has(n); }); };
})();
