-- What Weat's economy is by default is in the code from here on (src/weat/economy.json): the table has only what was changed,
-- by a person or by `system`, one row each, and none for what is as by default (0013, 0015, 0016, 0020, 0022, 0027, 0029).
DELETE FROM weat_economy WHERE NOT is_held;
-- So it is with what the alliance's model is called (src/weat/alliance.json).
DELETE FROM weat_alliance WHERE model = 'The Commons 0.1';
