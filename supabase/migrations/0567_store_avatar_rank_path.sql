-- 0567 (lane storefinal, 22 Dec 2026; OWNER-INPUTS A33): the 6 avatar items behind a beer-count medal get ONE MORE way to open: merits, at the
-- rank step of the same number (10 öl = rank 3, 50 = rank 8, 100 = rank 12). Why: the store apps hide those medals (F5, I-100), so
-- there the item must open in a way that does not count drinks. The medal still works (web app: no change; nobody loses an item).
-- The store build shows the rank text (docs/js/unlock-parts.js). RUN BEFORE THE STORE RELEASE: without it the server takes an item that was
-- opened with rank off the avatar when it is saved.
-- The same function as live (schema snapshot, md5 in supabase/schema/functions/olnu_avatar_locks().sql) + "o" on 6 rows. Additive, safe to run twice.
-- Check: select public.olnu_avatar_lock_ok(public.olnu_avatar_locks()->'nk:10', '{"r":3}'), public.olnu_avatar_lock_ok(public.olnu_avatar_locks()->'nk:10', '{"r":2}');   -- t, f
CREATE OR REPLACE FUNCTION public.olnu_avatar_locks()
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select '{
    "sk:7":{"r":6},"ey:6":{"r":8},"mt:6":{"m":"radio"},"hr:9":{"r":5},"hr:10":{"b":5},"hc:7":{"m":"sr10"},"hc:8":{"s":3},
    "fh:7":{"r":7},"fh:8":{"t":2},"hw:5":{"r":3},"hw:6":{"r":4},"hw:7":{"r":6},"hw:8":{"r":9},"hw:9":{"e":1},"hw:10":{"t":3},
    "hw:11":{"r":12},"hw:12":{"m":"lucia"},"hw:13":{"m":"kung"},"gl:5":{"r":7},"gl:6":{"r":5},"gl:7":{"e":1},"gl:8":{"m":"uggla"},
    "gl:9":{"r":14},"gl:10":{"r":17},"up:3":{"m":"sg10"},"up:4":{"r":4},"up:5":{"r":12},"up:6":{"r":20},"up:7":{"r":25},"up:8":{"s":4},
    "bg:8":{"r":3},"bg:9":{"s":2},"bg:10":{"t":2},"bg:11":{"r":15},
    "sk:18":{"r":10},"sk:19":{"g":3},"sk:20":{"d":"10-20:11-08"},"sk:21":{"d":"12-01:01-06","o":[{"m":"lucia"}]},"sk:22":{"r":35},
    "ey:12":{"m":"sr10"},"ey:17":{"m":"krogrunda"},"ey:18":{"d":"10-20:11-08"},"ey:19":{"e":3},"ey:20":{"r":30},"ey:21":{"d":"10-20:11-08","o":[{"r":20}]},
    "ec:8":{"s":2},"ec:9":{"r":8},"ec:10":{"d":"10-20:11-08","o":[{"m":"spoke"}]},"ec:11":{"m":"kung"},"br:10":{"r":6},
    "ns:9":{"e":2},"ns:10":{"d":"12-01:01-06"},"mt:16":{"d":"10-20:11-08"},"mt:19":{"b":15},"mt:20":{"m":"dagsljus"},"mt:21":{"m":"liga"},
    "fp:3":{"r":5},"fp:4":{"r":11},"fp:5":{"e":1},"fp:6":{"d":"10-20:11-08"},"fp:8":{"d":"06-10:06-30","o":[{"m":"midsommar"}]},
    "fp:9":{"d":"12-01:01-06","o":[{"m":"lucia"}]},"fp:11":{"m":"m50","o":[{"r":8}]},"er:5":{"m":"faltresa"},"er:7":{"m":"m100","o":[{"r":12}]},"er:8":{"r":25},
    "er:11":{"d":"10-20:11-08"},"hr:27":{"r":8},"hr:28":{"s":2},"hr:32":{"b":10},"hc:16":{"g":2},"hc:17":{"r":9},"hc:18":{"t":3},
    "hc:19":{"d":"10-20:11-08","o":[{"r":16}]},"hc:21":{"e":2},"fh:13":{"r":22},"fh:18":{"d":"12-01:01-06","o":[{"m":"lucia"}]},
    "fh:21":{"t":5},"fh:24":{"d":"10-20:11-08"},"hw:14":{"d":"05-20:06-20","o":[{"d":"04-25:05-02"},{"r":11}]},"hw:16":{"g":2},
    "hw:17":{"b":3},"hw:18":{"d":"06-10:06-30","o":[{"m":"midsommar"}]},"hw:19":{"d":"12-01:12-20","o":[{"m":"lucia"}]},"hw:23":{"t":4},
    "hw:25":{"s":3},"hw:26":{"r":16},"hw:27":{"r":7},"hw:28":{"r":8},"hw:29":{"d":"11-15:03-15","o":[{"r":13}]},"hw:30":{"r":18},
    "hw:31":{"e":1},"hw:32":{"m":"m100","o":[{"r":12}]},"hw:33":{"d":"10-20:11-08"},"hw:34":{"d":"10-20:11-08"},"hw:35":{"d":"12-27:01-06","o":[{"m":"nyar"}]},
    "hw:36":{"d":"12-01:01-06"},"hw:37":{"e":2},"hw:41":{"m":"komhem"},"hw:42":{"r":15},"hw:43":{"r":30},
    "gl:14":{"m":"sg10"},"gl:15":{"e":3},"gl:20":{"m":"m50","o":[{"r":8}]},"gl:21":{"r":12},"gl:22":{"t":3},"gl:23":{"m":"spion"},
    "gl:24":{"d":"12-27:01-06","o":[{"m":"nyar"}]},"gl:25":{"r":20},"gl:28":{"r":10},"gl:29":{"r":26},
    "nk:5":{"m":"faltresa"},"nk:8":{"g":2},"nk:9":{"r":6},"nk:10":{"m":"m10","o":[{"r":3}]},"nk:12":{"m":"liga"},"nk:13":{"m":"trumslag"},"nk:14":{"d":"12-01:01-06"},"nk:15":{"r":24},
    "up:9":{"e":2},"up:11":{"b":8},"up:14":{"r":9},"up:15":{"s":2},"up:21":{"g":3},"up:22":{"d":"06-10:06-30","o":[{"m":"midsommar"}]},
    "up:23":{"d":"12-01:01-06","o":[{"m":"lucia"}]},"up:24":{"d":"10-20:11-08"},"up:25":{"r":10},"up:26":{"r":8},"up:27":{"r":18},"up:28":{"r":28},
    "up:29":{"b":20},"up:30":{"m":"hemvarn"},
    "bg:19":{"b":2},"bg:20":{"g":1},"bg:22":{"d":"06-10:06-30","o":[{"m":"midsommar"}]},"bg:23":{"t":5},"bg:24":{"m":"n5"},"bg:25":{"b":3},
    "bg:29":{"d":"04-20:05-03","o":[{"m":"valborg"}]},"bg:30":{"d":"10-20:11-08"},"bg:31":{"d":"12-01:01-06","o":[{"m":"lucia"}]},
    "bg:32":{"d":"12-27:01-06","o":[{"m":"nyar"}]},"bg:33":{"t":3},"bg:34":{"e":2},"bg:35":{"m":"n25"},"bg:36":{"b":15},"bg:37":{"r":33},"bg:38":{"m":"m10","o":[{"r":3}]},
    "hi:5":{"e":3},"hi:8":{"b":2},"hi:9":{"m":"signal"},"hi:10":{"k":1},"hi:11":{"d":"06-10:06-30","o":[{"m":"midsommar"},{"d":"12-15:12-26"}]},
    "hi:12":{"d":"10-20:11-08"},"hi:13":{"d":"12-01:01-06"},"hi:14":{"r":12},"hi:15":{"m":"liga"},"hi:16":{"m":"vatten"},
    "fr:2":{"r":11},"fr:3":{"r":21},"fr:4":{"r":31},"fr:5":{"r":40},"fr:6":{"m":"liga"},"fr:8":{"e":3},"fr:9":{"s":5},"fr:10":{"m":"n100"}
  }'::jsonb;
$function$;

select public.olnu_strip_cr();
