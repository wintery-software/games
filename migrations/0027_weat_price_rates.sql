-- How dear the machine crisis has made things in Weat (src/weat/priceRates.ts): so many times its price each class of them
-- costs, all of them besides (`rate/all`), and so many times what work pays and what shops have to pay with
-- (`rate/income`); changed from here on as the prices are (0013), which stay as they were before the crisis.
INSERT INTO weat_economy (place, item, value, set_by, set_at)
SELECT '', 'rate/' || key, value, '5f0c1e52-7d3a-4b8e-9c46-2a1d8e6b7f30', 1798106400000 FROM json_each('{
  "all":1, "income":3,
  "electronics":50, "drugs":20, "cold":12, "armor":10, "processed":8, "ammo":6, "travel":5, "guns":4, "produce":4, "firstAid":3, "staples":3, "water":2, "tools":2, "clothes":0.5, "sports":0.2
}');
