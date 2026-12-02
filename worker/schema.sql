-- Anonieme teller van Zenderhopper (D1-database zenderhopper-tellers, binding DB in wrangler.toml).
-- Per dag (UTC), land (van Cloudflare) en soort ('bezoek' of 'luister') alleen een aantal: geen IP-adressen of cookies.
CREATE TABLE IF NOT EXISTS tellers (
  dag   TEXT    NOT NULL,
  land  TEXT    NOT NULL,
  soort TEXT    NOT NULL,
  n     INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (dag, land, soort)
);
