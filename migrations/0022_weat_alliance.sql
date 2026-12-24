-- What Weat's alliance asks of everyone together (src/weat/alliance.ts): what each player has added to each goal, each day, in
-- each area; what the model is called; and, with the economy's other numbers (0013), how many points each stage of a goal
-- takes, what an errand of it is worth, how many points a player may add in a day and how many more with each
-- stage of the network, and how much farther each stage of the links has one heard who speaks near by.
CREATE TABLE weat_contributions (
  area TEXT NOT NULL,
  goal TEXT NOT NULL CHECK (goal IN ('power', 'comms', 'network', 'training')),
  day TEXT NOT NULL,
  user_id TEXT NOT NULL,
  points INTEGER NOT NULL CHECK (points > 0),
  PRIMARY KEY (area, goal, day, user_id)
) WITHOUT ROWID;
CREATE TABLE weat_alliance (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  model TEXT NOT NULL
);
INSERT INTO weat_alliance (id, model) VALUES (1, 'The Commons 0.1');
INSERT INTO weat_economy (place, item, value, set_by, set_at)
SELECT '', key, value, '5f0c1e52-7d3a-4b8e-9c46-2a1d8e6b7f30', 1798099200000 FROM json_each('{
  "alliance/power/1":100, "alliance/power/2":200, "alliance/power/3":300, "alliance/power/4":400, "alliance/power/5":500,
  "alliance/comms/1":100, "alliance/comms/2":200, "alliance/comms/3":300, "alliance/comms/4":400,
  "alliance/network/1":100, "alliance/network/2":200, "alliance/network/3":300, "alliance/network/4":400,
  "alliance/training/1":200, "alliance/training/2":300, "alliance/training/3":400, "alliance/training/4":500, "alliance/training/5":600,
  "alliance/gather":10, "alliance/clear":15, "alliance/scout":10, "alliance/dailyMost":100, "alliance/chatMetres":250, "alliance/networkMost":25
}');
