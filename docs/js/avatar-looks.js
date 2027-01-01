/* PintsNow — PN.looks: whole good looks (lane figure, 1 Jan 2027). Data only.
   PEOPLE  = people to start from ("Vem är mest lik dig?"): all skin tones, ages, hair, with and without glasses and beard. Free items only.
   OUTFITS = whole outfits for the dice: top + colour + hat + neck, and a background that lets the clothes stand out. [id, [sv, en], parts].
             The dice takes only outfits whose parts are open for the person (js/avatar-rooms.js).
   The numbers are the indexes of js/avatar.js (they never change). */
(function () {
  "use strict";
  var PN = window.PN = window.PN || {};
  var PEOPLE = [
    { t: ["ljust långt hår, huvtröja", "long fair hair, hoodie"], a: { v: 2, sk: 9, fs: 1, ey: 9, br: 5, mt: 0, hr: 5, hc: 3, fh: 0, hw: 0, gl: 0, up: 1, uc: 12, bg: 5, ck: 2 } },
    { t: ["kort brunt hår, skäggstubb", "short brown hair, stubble"], a: { v: 2, sk: 10, fs: 2, ey: 0, br: 6, mt: 0, hr: 2, hc: 1, fh: 1, hw: 0, gl: 0, up: 2, uc: 1, bg: 6, ns: 4 } },
    { t: ["flätor, polotröja", "braids, turtleneck"], a: { v: 2, sk: 15, fs: 1, ey: 9, br: 5, mt: 1, hr: 16, hc: 0, fh: 0, hw: 0, gl: 0, up: 19, uc: 3, bg: 5, er: 2 } },
    { t: ["grått hår, glasögon", "grey hair, glasses"], a: { v: 2, sk: 9, fs: 0, ey: 0, br: 4, mt: 0, hr: 2, hc: 5, fh: 2, hw: 0, gl: 1, up: 19, uc: 9, bg: 2, fm: 10 } },
    { t: ["afro, randig tröja", "afro, striped top"], a: { v: 2, sk: 17, fs: 0, ey: 10, br: 2, mt: 7, hr: 15, hc: 0, fh: 0, hw: 0, gl: 0, up: 18, uc: 9, bg: 0 } },
    { t: ["rött hår, mössa och jeansjacka", "red hair, beanie and denim jacket"], a: { v: 2, sk: 8, fs: 3, ey: 7, br: 12, mt: 4, hr: 12, hc: 4, fh: 0, hw: 3, gl: 0, up: 13, uc: 11, bg: 7, fm: 1 } },
    { t: ["helskägg, flanell", "full beard, flannel"], a: { v: 2, sk: 3, fs: 2, ey: 8, br: 6, mt: 0, hr: 1, hc: 0, fh: 5, hw: 0, gl: 0, up: 2, uc: 2, bg: 6 } },
    { t: ["mittbena, piké", "middle part, polo"], a: { v: 2, sk: 11, fs: 7, ey: 7, br: 5, mt: 0, hr: 22, hc: 0, fh: 0, hw: 0, gl: 0, up: 16, uc: 9, bg: 1 } },
    { t: ["vitt vågigt hår, glasögon, pärlor", "white wavy hair, glasses, pearls"], a: { v: 2, sk: 8, fs: 1, ey: 0, br: 5, mt: 0, hr: 23, hc: 6, fh: 0, hw: 0, gl: 1, up: 18, uc: 9, bg: 5, er: 4, fm: 10 } },
    { t: ["rakat huvud, skägg, piké", "shaved head, beard, polo"], a: { v: 2, sk: 16, fs: 2, ey: 0, br: 6, mt: 7, hr: 0, hc: 0, fh: 12, hw: 0, gl: 0, up: 16, uc: 12, bg: 2 } },
    { t: ["brun hästsvans, huvtröja", "brown ponytail, hoodie"], a: { v: 2, sk: 13, fs: 1, ey: 9, br: 5, mt: 1, hr: 8, hc: 1, fh: 0, hw: 0, gl: 0, up: 1, uc: 2, bg: 7, er: 2 } },
    { t: ["rufsigt ljust hår, jeansjacka", "messy fair hair, denim jacket"], a: { v: 2, sk: 9, fs: 2, ey: 5, br: 1, mt: 4, hr: 4, hc: 9, fh: 1, hw: 0, gl: 0, up: 13, uc: 1, bg: 0 } }
  ];
  var OUTFITS = [
    ["fredag", ["Fredag", "Friday"], { up: 15, uc: 9, nk: 0, hw: 0, bg: 0 }], ["skinn", ["Skinn och vitt", "Leather and white"], { up: 14, uc: 7, nk: 0, hw: 0, bg: 3 }], ["afterski", ["After ski", "After ski"], { up: 20, uc: 3, nk: 0, hw: 15, bg: 2 }],
    ["stugan", ["Stugan", "The cabin"], { up: 2, uc: 1, nk: 0, hw: 3, bg: 1 }], ["dala", ["Dalatröja", "Dala sweater"], { up: 11, uc: 1, nk: 0, hw: 0, bg: 5 }], ["polo", ["Svart polo", "Black turtleneck"], { up: 19, uc: 7, nk: 0, hw: 0, bg: 0 }],
    ["marin", ["Marin", "Navy"], { up: 18, uc: 9, nk: 0, hw: 0, bg: 7 }], ["jeans", ["Jeansjacka", "Denim jacket"], { up: 13, uc: 3, nk: 0, hw: 0, bg: 3 }], ["rosa", ["Rosa polo", "Pink turtleneck"], { up: 19, uc: 13, nk: 0, hw: 0, bg: 5 }],
    ["sand", ["Sand och halsduk", "Sand and scarf"], { up: 1, uc: 12, nk: 1, hw: 0, bg: 6 }], ["regn", ["Regn", "Rain"], { up: 12, uc: 8, nk: 0, hw: 0, bg: 2 }], ["rocka", ["Rockigt", "Rock"], { up: 13, uc: 7, nk: 0, hw: 21, bg: 4 }],
    ["pike", ["Piké", "Polo shirt"], { up: 16, uc: 2, nk: 0, hw: 0, bg: 0 }], ["kaptensdag", ["Sommar", "Summer"], { up: 17, uc: 1, nk: 0, hw: 4, bg: 12 }], ["syren", ["Syren", "Lilac"], { up: 1, uc: 4, nk: 0, hw: 0, bg: 0 }],
    ["vinter", ["Vinterkväll", "Winter night"], { up: 20, uc: 1, nk: 0, hw: 3, bg: 5 }], ["vardag", ["Vardag", "Everyday"], { up: 1, uc: 5, nk: 0, hw: 0, bg: 7 }], ["match", ["Matchdag", "Match day"], { up: 3, uc: 1, nk: 0, hw: 1, bg: 2 }],
    ["skog", ["Skogen", "The woods"], { up: 2, uc: 11, nk: 0, hw: 22, bg: 0 }], ["lugn", ["Lugn kväll", "Quiet night"], { up: 0, uc: 9, nk: 0, hw: 0, bg: 1 }], ["bar", ["Bartender", "Bartender"], { up: 29, uc: 1, nk: 0, hw: 0, bg: 3 }],
    ["pilot", ["Pilotjacka", "Flight jacket"], { up: 27, uc: 16, nk: 0, hw: 0, bg: 2 }], ["smoking", ["Smoking", "Tuxedo"], { up: 8, uc: 7, nk: 0, hw: 0, bg: 3 }], ["himmel", ["Himmelsblått", "Sky blue"], { up: 19, uc: 14, nk: 0, hw: 0, bg: 7 }]
  ].map(function (x) { return { id: x[0], t: x[1], w: x[2] }; });
  PN.looks = { PEOPLE: PEOPLE, OUTFITS: OUTFITS };
})();
