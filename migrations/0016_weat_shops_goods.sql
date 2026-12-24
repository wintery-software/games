-- What each of Weat's shops sells (`sells/<kind>` 1), and whether it takes whatever there is or only that (src/weat/economy.ts):
-- as it was in the code until then, and changed from here on as the prices are (0013).
INSERT INTO weat_economy (place, item, value, set_by, set_at)
SELECT s.id, 'shop/takesAll', s.id IN ('aid', 'aid-downtown'), '5f0c1e52-7d3a-4b8e-9c46-2a1d8e6b7f30', 1798089600000 FROM weat_shops s;
INSERT INTO weat_economy (place, item, value, set_by, set_at)
SELECT s.id, 'sells/' || k.value, 1, '5f0c1e52-7d3a-4b8e-9c46-2a1d8e6b7f30', 1798089600000 FROM weat_shops s, json_each(CASE s.id
  WHEN 'reeds' THEN '[
      "knife", "baton", "bat", "crowbar", "shovel", "machete", "katana", "fireAxe", "sledgehammer", "stabVest",
      "rimfireRifle", "pistol", "revolver", "shotgun", "huntingRifle", "t3x", "ar15", "ak47", "ddm4", "mcx", "mp5",
      "p320", "p365", "pdp", "glock18", "staccato", "vector", "sr25", "m14", "svd", "axmc", "m82", "rimfireRounds",
      "pistolRounds", "magnumRounds", "shells", "rifleRounds", "carbineRounds", "shortRifleRounds", "blackoutRounds",
      "heavyPistolRounds", "longRifleRounds", "sniperRounds", "heavyRounds"
  ]'
  WHEN 'costco-gas' THEN '[
      "water", "soda", "sportsDrink", "energyBar", "chips", "jerky", "cannedBeans", "bread", "apple", "sandwich",
      "bandage", "painkiller", "milk", "orangeJuice", "coldBrew", "banana", "peanutButter", "chocolate", "cookies",
      "tunaCan", "soupCan", "hotDogs", "cap"
  ]'
  ELSE '[
      "water", "soda", "sportsDrink", "energyBar", "chips", "jerky", "cannedBeans", "bread", "apple", "sandwich",
      "bandage", "firstAidKit", "painkiller", "splint", "antibiotics", "milk", "orangeJuice", "coldBrew", "banana",
      "orange", "lettuce", "tomato", "cheese", "peanutButter", "chocolate", "cookies", "cereal", "tunaCan", "soupCan",
      "hotDogs", "duckNeck", "eggs", "potato", "onion", "rice", "pasta", "groundBeef", "steak", "chicken", "salmon",
      "bacon", "frozenPizza", "cap", "beanie", "bikeHelmet", "motorHelmet", "tee", "hoodie", "denimJacket",
      "leatherJacket", "jeans", "joggers", "workPants", "sneakers", "hikingBoots", "workBoots", "daypack",
      "hikingPack"
  ]' END) k;
