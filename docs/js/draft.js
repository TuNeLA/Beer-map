/* PintsNow — PN.draft: what you have written stays for 24 h when the box closes by mistake (lane messages, 1 Jan 2027; research T3 rule 12: never
   lose a text because a box closed). Only on this phone, only in four fields: Rapportera fel, Något knas?, Önska, Kontakt,
   and (T4 forms, 1 Jan 2027) in each chat: PN.draft(field, "chat." + id), the quick field of the group page and the big chat share one text.
   PN.draft(field, "bug") = put the last text back into the empty field, and keep what is written from now on.
   PN.draft(null, "bug")  = it was sent: forget it. Older than 24 h: forgotten at the next start. Logout: PN.draft.wipe() (js/x8.js). Test: tests/unit/messages.test.mjs. */
(function () {
  "use strict";
  var PN = window.PN = window.PN || {}, PRE = "olnu.draft.", DAY = 24 * 3600e3;
  function read(key) { try { var d = JSON.parse(localStorage.getItem(PRE + key) || "null"); return d && Date.now() - d.at < DAY ? d.t : (localStorage.removeItem(PRE + key), ""); } catch (e) { return ""; } }
  function keep(key, t) { try { if (t.trim()) localStorage.setItem(PRE + key, JSON.stringify({ t: t, at: Date.now() })); else localStorage.removeItem(PRE + key); } catch (e) {} }
  PN.draft = function (field, key) {
    if (!field) { keep(key, ""); return; }
    var t = read(key);
    field.addEventListener("input", function () { keep(key, String(field.value || "")); });
    if (t && !field.value) { field.value = t; field.dispatchEvent(new Event("input", { bubbles: true })); }   // the field counts its letters again
  };
  var KEYS = ["bug", "knas", "wish", "kontakt"];
  function all() {   // the four fields + every chat with a text on this phone
    var o = KEYS.slice(), i, k; try { for (i = 0; i < localStorage.length; i++) { k = String(localStorage.key(i)); if (k.indexOf(PRE + "chat.") === 0) o.push(k.slice(PRE.length)); } } catch (e) {}
    return o;
  }
  PN.draft.wipe = function () { all().forEach(function (k) { keep(k, ""); }); };   // logout: the next person on this phone never sees it
  all().forEach(read);   // an old text goes at the start
  if (PN.mod) PN.mod("DRAFT");
})();
