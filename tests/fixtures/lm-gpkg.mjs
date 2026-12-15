// Synthetic Lantmäteriet "Byggnad Nedladdning, vektor" GeoPackage for tests/unit/lm-buildings.test.mjs.
// Made with the built-in node:sqlite (no binary in git). SWEREF 99 TM (EPSG:3006), around Ludvika centre.
// Columns follow the product spec v1.8 (byggnad + byggnadspunkt). The extra columns (UUID, names, house number,
// main-building flag) hold marker values, so the test can prove that none of them reach the tiles.
export const E0 = 510473.021, N0 = 6667775.104;   // = 15.1886 E, 60.1468 N (PROJ)
export const SECRET = ["0f1e2d3c-aaaa-bbbb-cccc-111122223333", "Testgarden-Hemlig", "4711", "Ja-marker"];

function header(env) {   // GP, version 0, flags (little-endian; envelope xy when env), srs 3006
  const h = Buffer.alloc(8 + (env ? 32 : 0));
  h.write("GP", 0, "latin1"); h[2] = 0; h[3] = env ? 0x03 : 0x01; h.writeInt32LE(3006, 4);
  if (env) env.forEach((v, i) => h.writeDoubleLE(v, 8 + i * 8));
  return h;
}
function wkbRing(r, z) {
  const b = Buffer.alloc(4 + r.length * (z ? 24 : 16)); b.writeUInt32LE(r.length, 0);
  r.forEach((p, i) => { const o = 4 + i * (z ? 24 : 16); b.writeDoubleLE(p[0], o); b.writeDoubleLE(p[1], o + 8); if (z) b.writeDoubleLE(120, o + 16); });
  return b;
}
function wkbPolygon(ring, z) { const h = Buffer.alloc(9); h[0] = 1; h.writeUInt32LE(z ? 1003 : 3, 1); h.writeUInt32LE(1, 5); return Buffer.concat([h, wkbRing(ring, z)]); }
function wkbMulti(ring, z) { const h = Buffer.alloc(9); h[0] = 1; h.writeUInt32LE(z ? 1006 : 6, 1); h.writeUInt32LE(1, 5); return Buffer.concat([h, wkbPolygon(ring, z)]); }
function wkbPoint(x, y) { const b = Buffer.alloc(21); b[0] = 1; b.writeUInt32LE(1, 1); b.writeDoubleLE(x, 5); b.writeDoubleLE(y, 13); return b; }
export function rect(e, n, w, h) { return [[e, n], [e + w, n], [e + w, n + h], [e, n + h], [e, n]]; }

// The houses (metres east / north of E0, N0). Expected tile output is in the test.
export const HOUSES = [
  { id: "p1", ring: rect(E0, N0, 10, 12), typ: "Bostad", and: "Småhus friliggande" },              // 120 m2 -> 6 m; an OSM house sits on it
  { id: "p2", ring: rect(E0 + 200, N0, 20, 40), typ: "Samhällsfunktion", and: "Kyrka", multiZ: 1 },  // hojd point 31 m inside
  { id: "p3", ring: rect(E0 - 300, N0 + 100, 50, 80), typ: "Industri", and: "Övrig industribyggnad" }, // 4000 m2 -> 12 m
  { id: "p4", ring: rect(E0 + 50, N0 + 50, 3, 4), typ: "Komplementbyggnad", and: "Komplementbyggnad med okänt ändamål" }, // 12 m2 -> dropped
  { id: "p5", ring: rect(E0 + 400, N0 - 200, 15, 30), typ: "Bostad", and: "Flerfamiljshus", env: 1 }, // 450 m2 -> 12 m
];

export async function makeGpkg(file, shift) {   // shift = [dE, dN] metres (moves every object; for the wrong-kommun test)
  const [dE, dN] = shift || [0, 0], mv = (r) => r.map((p) => [p[0] + dE, p[1] + dN]);
  const warn = process.emitWarning;
  process.emitWarning = (w, ...a) => (/SQLite/.test(String(w)) ? undefined : warn.call(process, w, ...a));
  const { DatabaseSync } = await import("node:sqlite");
  process.emitWarning = warn;
  const db = new DatabaseSync(file);
  db.exec(`PRAGMA application_id = 1196444487;
    CREATE TABLE gpkg_spatial_ref_sys (srs_name TEXT NOT NULL, srs_id INTEGER PRIMARY KEY, organization TEXT NOT NULL,
      organization_coordsys_id INTEGER NOT NULL, definition TEXT NOT NULL, description TEXT);
    INSERT INTO gpkg_spatial_ref_sys VALUES ('SWEREF99 TM', 3006, 'EPSG', 3006, 'PROJCS["SWEREF99 TM"]', NULL);
    CREATE TABLE gpkg_contents (table_name TEXT PRIMARY KEY, data_type TEXT NOT NULL, identifier TEXT, description TEXT,
      last_change DATETIME, min_x DOUBLE, min_y DOUBLE, max_x DOUBLE, max_y DOUBLE, srs_id INTEGER);
    CREATE TABLE gpkg_geometry_columns (table_name TEXT, column_name TEXT, geometry_type_name TEXT, srs_id INTEGER, z TINYINT, m TINYINT);
    INSERT INTO gpkg_contents (table_name, data_type, srs_id) VALUES ('byggnad', 'features', 3006), ('byggnadspunkt', 'features', 3006);
    INSERT INTO gpkg_geometry_columns VALUES ('byggnad', 'geom', 'MULTIPOLYGON', 3006, 2, 0), ('byggnadspunkt', 'geom', 'POINT', 3006, 0, 0);
    CREATE TABLE byggnad (fid INTEGER PRIMARY KEY, geom BLOB, objektidentitet TEXT, objekttypnr INTEGER, objekttyp TEXT,
      byggnadsnamn1 TEXT, husnummer INTEGER, huvudbyggnad TEXT, andamal1 TEXT, andamal2 TEXT);
    CREATE TABLE byggnadspunkt (fid INTEGER PRIMARY KEY, geom BLOB, objektidentitet TEXT, objekttyp TEXT, hojd REAL, rotation REAL);`);
  const ins = db.prepare("INSERT INTO byggnad (geom, objektidentitet, objekttypnr, objekttyp, byggnadsnamn1, husnummer, huvudbyggnad, andamal1, andamal2) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)");
  for (const h of HOUSES) {
    const r = mv(h.ring), env = h.env ? [r[0][0], r[2][0], r[0][1], r[2][1]] : null;
    const wkb = h.multiZ ? wkbMulti(r, true) : wkbPolygon(r, false);
    ins.run(Buffer.concat([header(env), wkb]), SECRET[0], 2061, h.typ, SECRET[1], +SECRET[2], SECRET[3], h.and, "x");
  }
  const pt = db.prepare("INSERT INTO byggnadspunkt (geom, objektidentitet, objekttyp, hojd, rotation) VALUES (?, ?, ?, ?, ?)");
  pt.run(Buffer.concat([header(null), wkbPoint(E0 + 210 + dE, N0 + 20 + dN)]), SECRET[0], "Kyrka", 31, 12.5);   // inside p2
  pt.run(Buffer.concat([header(null), wkbPoint(E0 + 5000 + dE, N0 + 5000 + dN)]), SECRET[0], "Torn", 25, 0);    // in no house
  db.close();
}
