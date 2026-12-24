-- What errands and work pay in Weat, and what is charged for what is done for one (src/weat/economy.ts): as they were in
-- the code until then, and changed from here on as the prices are (0013).
INSERT INTO weat_economy (place, item, value, set_by, set_at)
SELECT '', key, value, '5f0c1e52-7d3a-4b8e-9c46-2a1d8e6b7f30', 1798088400000 FROM json_each('{
  "pay/gather":0.7, "pay/kill":8, "pay/scout":10, "pay/scoutMetre":0.04, "pay/carry":14, "pay/carryMetre":0.01, "pay/level":0.1, "pay/crate":2,
  "fee/bleeding":150, "fee/poison":120, "fee/infection":240, "fee/fracture":250, "fee/trauma":300, "fee/virus":360, "fee/health":2, "fee/surgery":60000, "fee/point":20
}');
