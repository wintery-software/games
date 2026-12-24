-- What the old soldiers' guns and their rounds cost in Weat as they come into it (src/weat/economy.ts); changed from here on
-- as all prices are (0013).
INSERT OR IGNORE INTO weat_economy (place, item, value, set_by, set_at)
SELECT '', key, value, '5f0c1e52-7d3a-4b8e-9c46-2a1d8e6b7f30', 1798086199000 FROM json_each('{
  "garand":1600, "mosin":430, "kar98k":950, "sks":580, "m1911":725, "springfieldRounds":28, "mauserRounds":28
}');
-- The gun shop sells them (0016).
INSERT OR IGNORE INTO weat_economy (place, item, value, set_by, set_at)
SELECT 'reeds', 'sells/' || value, 1, '5f0c1e52-7d3a-4b8e-9c46-2a1d8e6b7f30', 1798086000000 FROM json_each('[
  "garand", "mosin", "kar98k", "sks", "m1911", "springfieldRounds", "mauserRounds"
]');
