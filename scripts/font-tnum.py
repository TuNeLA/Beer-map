#!/usr/bin/env python3
"""Fixed-width figures for Chakra Petch (docs/fonts/chakra-petch-{400,600,700}-latin.woff2).

Why: the font has no "tnum" feature. A "1" is 382 wide and a "0" is 652 (of 1000, bold). So `font-variant-numeric: tabular-nums` in our
CSS did nothing, and every running clock moved sideways each second. This script adds the feature to the font itself: 10 extra figures, each
one the same drawing in the middle of a cell as wide as the "0". All CSS that already asks for tabular-nums then works, with no CSS change.
Normal text does not change: it still gets the normal figures.

Licence: SIL OFL 1.1 (a change is allowed; the font has no Reserved Font Name). The version text in the font says what we changed.
Run:  pip install fonttools brotli && python3 scripts/font-tnum.py docs/fonts      (a second run changes nothing)
Test: tests/unit/figures.test.mjs reads the files as the browser does.
"""
import sys
from fontTools.ttLib import TTFont
from fontTools.ttLib.tables import otTables as ot
from fontTools.pens.ttGlyphPen import TTGlyphPen

FIGURES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"]


def add(path):
    font = TTFont(path)
    gsub = font["GSUB"].table
    if any(r.FeatureTag == "tnum" for r in gsub.FeatureList.FeatureRecord):
        print(path, "has tnum already")
        return
    hmtx, glyf = font["hmtx"], font["glyf"]
    cell = max(hmtx[g][0] for g in FIGURES)
    order = list(font.getGlyphOrder())
    new = {}
    for g in FIGURES:
        adv, lsb = hmtx[g]
        dx = round((cell - adv) / 2)
        pen = TTGlyphPen(font.getGlyphSet())
        pen.addComponent(g, (1, 0, 0, 1, dx, 0))
        name = g + ".tnum"
        glyf[name] = pen.glyph()
        glyf[name].recalcBounds(glyf)
        hmtx[name] = (cell, lsb + dx)
        new[g] = name
        if name not in order:
            order.append(name)
    font.setGlyphOrder(order)
    if "GDEF" in font and font["GDEF"].table.GlyphClassDef:
        for n in new.values():
            font["GDEF"].table.GlyphClassDef.classDefs[n] = 1

    sub = ot.SingleSubst()
    sub.mapping = dict(new)
    look = ot.Lookup()
    look.LookupType, look.LookupFlag, look.SubTable, look.SubTableCount = 1, 0, [sub], 1
    gsub.LookupList.Lookup.append(look)
    gsub.LookupList.LookupCount = len(gsub.LookupList.Lookup)
    feat = ot.Feature()
    feat.FeatureParams, feat.LookupListIndex, feat.LookupCount = None, [len(gsub.LookupList.Lookup) - 1], 1
    rec = ot.FeatureRecord()
    rec.FeatureTag, rec.Feature = "tnum", feat
    assert gsub.FeatureList.FeatureRecord[-1].FeatureTag < "tnum"  # the list is in alphabetical order
    gsub.FeatureList.FeatureRecord.append(rec)
    gsub.FeatureList.FeatureCount = len(gsub.FeatureList.FeatureRecord)
    at = len(gsub.FeatureList.FeatureRecord) - 1
    for s in gsub.ScriptList.ScriptRecord:
        for ls in [s.Script.DefaultLangSys] + [r.LangSys for r in s.Script.LangSysRecord]:
            if ls is not None:
                ls.FeatureIndex.append(at)
                ls.FeatureCount = len(ls.FeatureIndex)
    for n in font["name"].names:
        if n.nameID == 5 and "tnum" not in str(n):
            n.string = str(n) + "; tnum figures added by PintsNow 2027"
    font.flavor = "woff2"
    font.save(path)
    print(path, "cell", cell)


if __name__ == "__main__":
    folder = sys.argv[1] if len(sys.argv) > 1 else "docs/fonts"
    for w in (400, 600, 700):
        add("%s/chakra-petch-%d-latin.woff2" % (folder, w))
