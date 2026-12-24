-- The numbers of Weat's economy (src/weat/economy.ts), one row each: a thing's price, everywhere (`place` '') or in one shop
-- (its id), or one of a shop's terms. From here on they are changed in the game alone (worker/weatEconomy.ts), never by a
-- migration. `value` null: no longer set. `is_held`: set by a person, and not for `system` to change. Who set it, and when.
CREATE TABLE weat_economy (
  place TEXT NOT NULL,
  item TEXT NOT NULL,
  value REAL CHECK (value >= 0),
  is_held INTEGER NOT NULL DEFAULT 0,
  set_by TEXT NOT NULL,
  set_at INTEGER NOT NULL,
  PRIMARY KEY (place, item)
);

-- Whose each shop is: they may set its prices. None is anyone's yet.
CREATE TABLE weat_shops (
  id TEXT PRIMARY KEY,
  owner_id TEXT REFERENCES users(id) ON DELETE SET NULL
);
INSERT INTO weat_shops (id) VALUES ('aid'), ('costco-gas'), ('reeds'), ('aid-downtown');

-- As they were in the code until then.
INSERT INTO weat_economy (place, item, value, set_by, set_at)
SELECT '', key, value, '5f0c1e52-7d3a-4b8e-9c46-2a1d8e6b7f30', 1798086000000 FROM json_each('{
  "water":6, "soda":7, "sportsDrink":14, "orangeJuice":14, "coldBrew":16, "energyBar":8, "chips":6, "cookies":9,
  "chocolate":10, "jerky":14, "bread":12, "sandwich":20, "cereal":14, "peanutButter":20, "cannedBeans":18, "soupCan":20,
  "tunaCan":18, "rice":10, "pasta":9, "apple":6, "banana":6, "orange":7, "lettuce":5, "tomato":5,
  "potato":4, "onion":4, "milk":14, "cheese":18, "eggs":4, "hotDogs":18, "duckNeck":16, "bacon":18,
  "groundBeef":18, "chicken":18, "steak":30, "salmon":32, "frozenPizza":22, "bandage":14, "painkiller":24, "splint":26,
  "antibiotics":60, "firstAidKit":85, "knife":18, "kitchenKnife":30, "fryingPan":45, "wrench":65, "baton":75, "bat":90,
  "golfClub":80, "crowbar":110, "shovel":120, "machete":190, "fireAxe":280, "sledgehammer":340, "katana":520, "cap":15,
  "beanie":18, "bikeHelmet":60, "motorHelmet":170, "tee":15, "hoodie":45, "denimJacket":90, "leatherJacket":220, "stabVest":320,
  "jeans":50, "joggers":45, "workPants":95, "sneakers":110, "hikingBoots":130, "workBoots":120, "daypack":90, "hikingPack":260,
  "rimfireRifle":360, "pistol":600, "revolver":850, "shotgun":530, "huntingRifle":1170, "t3x":800, "ar15":1130, "ak47":1270,
  "ddm4":2010, "mcx":2500, "mp5":3000, "p320":650, "p365":550, "pdp":700, "staccato":2500, "glock18":20000,
  "vector":1600, "sr25":6500, "m14":1900, "svd":8500, "axmc":8200, "m82":9500, "rimfireRounds":14, "pistolRounds":16,
  "magnumRounds":26, "shells":18, "rifleRounds":24, "carbineRounds":20, "shortRifleRounds":22, "blackoutRounds":34, "heavyPistolRounds":24, "longRifleRounds":26,
  "sniperRounds":60, "heavyRounds":75
}');
INSERT INTO weat_economy (place, item, value, set_by, set_at)
SELECT s.key, 'shop/' || t.key, t.value, '5f0c1e52-7d3a-4b8e-9c46-2a1d8e6b7f30', 1798086000000 FROM json_each('{
  "aid": {"priceRate":1, "stockRate":1, "cash":90, "buyRate":0.2},
  "costco-gas": {"priceRate":1.4, "stockRate":0.5, "cash":45, "buyRate":0.25},
  "reeds": {"priceRate":0.85, "stockRate":1.5, "cash":160, "buyRate":0.3},
  "aid-downtown": {"priceRate":1, "stockRate":1, "cash":90, "buyRate":0.2}
}') s, json_each(s.value) t;
