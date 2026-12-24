-- What wounds and sickness take of the most health one can have till they are treated (src/weat/economy.ts `LOSSES`), each
-- a share of it, and the most they take together; and what a doctor asks to stop severe bleeding.
INSERT INTO weat_economy (place, item, value, set_by, set_at)
SELECT '', key, value, '5f0c1e52-7d3a-4b8e-9c46-2a1d8e6b7f30', 1798106400000 FROM json_each('{
  "loss/hemorrhage":0.25, "loss/fracture":0.2, "loss/infection":0.15, "loss/trauma":0.15, "loss/poison":0.1, "loss/nerveDamage":0.1, "loss/most":0.6,
  "fee/hemorrhage":320
}');
