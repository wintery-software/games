-- When each of Weat's shops is open, each day of the week from Sunday on (src/weat/hours.ts: 9002100 is from 09:00 to 21:00, 2400
-- the whole day), and whether it trades at all: always, until an admin says otherwise; and what a shop is called, where it
-- was given a name (src/weat/shopNames.ts): in Chinese, and in every other language.
INSERT INTO weat_economy (place, item, value, set_by, set_at)
SELECT s.id, 'hours/' || d.value, 2400, '5f0c1e52-7d3a-4b8e-9c46-2a1d8e6b7f30', 1798092000000 FROM weat_shops s, json_each('[0, 1, 2, 3, 4, 5, 6]') d;
INSERT INTO weat_economy (place, item, value, set_by, set_at)
SELECT s.id, 'shop/isOpen', 1, '5f0c1e52-7d3a-4b8e-9c46-2a1d8e6b7f30', 1798092000000 FROM weat_shops s;
ALTER TABLE weat_shops ADD COLUMN name TEXT;
ALTER TABLE weat_shops ADD COLUMN name_other TEXT;
