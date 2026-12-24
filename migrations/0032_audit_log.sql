-- The audit log (worker/audit.ts): every change of what admins manage, whoever makes it, a row for each attribute: when (ms),
-- by whom, by what way (`source`: 'page', an admin on a page; 'system', a script or the site itself; 'schedule', a timed task;
-- 'direct', the database itself was changed, as by a later migration), and why. `request` is the same for all that was changed
-- at once. `version`, `commit_id`: what the site was running then. It takes the place of admin_log (0012).
--
-- It is written by triggers, in the same transaction as the change: a change that is not written down is not made, however it
-- is made. Whoever changes something says who and why in `audit_now` first, in the same batch (`audited`), and takes it away after.
-- A new table that admins change gets its triggers in the migration that makes it: they put one row for each attribute into
-- the view `audit`, which leaves out what stayed as it was; or, for a table with one value kept whole as JSON, one into `audit_doc`.
CREATE TABLE audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at INTEGER NOT NULL,
  actor TEXT NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('page', 'system', 'schedule', 'direct')),
  request TEXT NOT NULL,
  version TEXT,
  commit_id TEXT,
  action TEXT NOT NULL CHECK (action IN ('create', 'update', 'delete', 'restore', 'run')),
  type TEXT NOT NULL,
  object TEXT NOT NULL,
  attribute TEXT NOT NULL,
  before,
  after,
  reason TEXT NOT NULL CHECK (trim(reason) <> '')
);
CREATE INDEX audit_log_at ON audit_log (at);
CREATE INDEX audit_log_object ON audit_log (type, object, id);
CREATE INDEX audit_log_request ON audit_log (request);

-- What admins and the site did until now, in words, as it was written then.
INSERT INTO audit_log (at, actor, source, request, action, type, object, attribute, after, reason)
SELECT created_at, user_id, iif(user_id = '5f0c1e52-7d3a-4b8e-9c46-2a1d8e6b7f30', 'system', 'page'), 'admin_log/' || id, 'update', 'past', COALESCE(about, ''),
  COALESCE('{
    "adminAdded":"设为管理员", "adminRemoved":"移除管理员", "reportDone":"标为已处理", "reportOpen":"标为未处理", "tips":"编辑提示文案",
    "guns":"编辑枪械", "luck":"设定运气", "luckChange":"运气变化", "economy":"调整经营设置", "shop":"管理商家", "market":"跟随物价",
    "alliance":"调整联盟目标", "allianceStage":"联盟阶段完成", "gift":"发放物品", "take":"收回物品", "coins":"调整金币", "move":"传送角色",
    "kick":"强制下线", "ban":"封禁", "unban":"解除封禁", "mute":"禁言", "unmute":"解除禁言", "asset":"素材任务"
  }' ->> task, task), detail || iif(result = 'ok', '', '（未完成）'), '未记录'
FROM admin_log ORDER BY id;
DROP TABLE admin_log;

-- Rows are only ever added. (One put in the place of another, by INSERT OR REPLACE, would be a change too.)
CREATE TRIGGER audit_log_no_update BEFORE UPDATE ON audit_log BEGIN SELECT RAISE(ABORT, 'audit_log is append-only'); END;
CREATE TRIGGER audit_log_no_delete BEFORE DELETE ON audit_log BEGIN SELECT RAISE(ABORT, 'audit_log is append-only'); END;
CREATE TRIGGER audit_log_no_replace BEFORE INSERT ON audit_log WHEN EXISTS (SELECT 1 FROM audit_log WHERE id = NEW.id) BEGIN SELECT RAISE(ABORT, 'audit_log is append-only'); END;

-- Who is changing something, and why: there only within the batch that does. `defaults`: JSON of what holds where nothing is kept.
CREATE TABLE audit_now (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  at INTEGER NOT NULL,
  actor TEXT NOT NULL,
  source TEXT NOT NULL,
  request TEXT NOT NULL,
  version TEXT,
  commit_id TEXT,
  reason TEXT NOT NULL,
  defaults TEXT
);

-- The one way into the log.
CREATE VIEW audit AS SELECT action, type, object, attribute, before, after FROM audit_log;
CREATE TRIGGER audit_write INSTEAD OF INSERT ON audit WHEN NEW.before IS NOT NEW.after BEGIN
  INSERT INTO audit_log (at, actor, source, request, version, commit_id, action, type, object, attribute, before, after, reason)
  SELECT COALESCE(n.at, unixepoch() * 1000), COALESCE(n.actor, '5f0c1e52-7d3a-4b8e-9c46-2a1d8e6b7f30'), COALESCE(n.source, 'direct'), COALESCE(n.request, lower(hex(randomblob(16)))), n.version, n.commit_id,
    COALESCE(NEW.action, iif(NEW.before IS NULL, 'create', iif(NEW.after IS NULL, 'delete', 'update'))), NEW.type, NEW.object, NEW.attribute, NEW.before, NEW.after, COALESCE(n.reason, '直接更改数据库')
  FROM (SELECT 1) LEFT JOIN audit_now n;
END;

-- One value kept whole as JSON, as it was and is: its first keys are the objects, all under each its attributes.
CREATE VIEW audit_doc AS SELECT '' AS type, '' AS was, '' AS now;
CREATE TRIGGER audit_doc_write INSTEAD OF INSERT ON audit_doc BEGIN
  INSERT INTO audit (action, type, object, attribute, before, after)
  SELECT iif(a IS NULL AND preset IS NOT NULL, 'restore', NULL), NEW.type, object, COALESCE(NULLIF(attribute, ''), 'value'), COALESCE(b, preset), COALESCE(a, preset)
  FROM (
    SELECT object, attribute, MAX(b) AS b, MAX(a) AS a, (SELECT defaults ->> path FROM audit_now) AS preset
    FROM (
      SELECT o.key AS object, ltrim(substr(t.fullkey, length(o.fullkey) + 1), '.') AS attribute, t.fullkey AS path, t.atom AS b, NULL AS a FROM json_each(NEW.was) o, json_tree(NEW.was, o.fullkey) t WHERE t.type NOT IN ('object', 'array')
      UNION ALL
      SELECT o.key, ltrim(substr(t.fullkey, length(o.fullkey) + 1), '.'), t.fullkey, NULL, t.atom FROM json_each(NEW.now) o, json_tree(NEW.now, o.fullkey) t WHERE t.type NOT IN ('object', 'array')
    )
    GROUP BY path
  );
END;

-- ── The site ──

CREATE TRIGGER audit_admins_insert AFTER INSERT ON admins BEGIN INSERT INTO audit (type, object, attribute, before, after) VALUES ('user', NEW.user_id, 'isAdmin', 0, 1); END;
CREATE TRIGGER audit_admins_delete AFTER DELETE ON admins BEGIN INSERT INTO audit (type, object, attribute, before, after) VALUES ('user', OLD.user_id, 'isAdmin', 1, 0); END;

-- (A report itself is a player's.)
CREATE TRIGGER audit_reports_update AFTER UPDATE ON reports BEGIN INSERT INTO audit (type, object, attribute, before, after) VALUES ('report', OLD.id, 'isDone', OLD.is_done, NEW.is_done); END;
CREATE TRIGGER audit_reports_delete AFTER DELETE ON reports BEGIN INSERT INTO audit (type, object, attribute, before, after) VALUES ('report', OLD.id, 'text', OLD.text, NULL); END;

-- ── What Weat costs ──

CREATE TRIGGER audit_weat_economy_insert AFTER INSERT ON weat_economy BEGIN
  INSERT INTO audit (type, object, attribute, before, after) VALUES
    (iif(NEW.place = '', 'economy', 'shop'), NEW.place, NEW.item, NULL, NEW.value),
    (iif(NEW.place = '', 'economy', 'shop'), NEW.place, 'held/' || NEW.item, 0, NEW.is_held);
END;
CREATE TRIGGER audit_weat_economy_update AFTER UPDATE ON weat_economy BEGIN
  INSERT INTO audit (type, object, attribute, before, after) VALUES
    (iif(NEW.place = '', 'economy', 'shop'), NEW.place, NEW.item, OLD.value, NEW.value),
    (iif(NEW.place = '', 'economy', 'shop'), NEW.place, 'held/' || NEW.item, OLD.is_held, NEW.is_held);
END;
CREATE TRIGGER audit_weat_economy_delete AFTER DELETE ON weat_economy BEGIN
  INSERT INTO audit (type, object, attribute, before, after) VALUES (iif(OLD.place = '', 'economy', 'shop'), OLD.place, OLD.item, OLD.value, NULL);
END;

CREATE TRIGGER audit_weat_market_insert AFTER INSERT ON weat_market BEGIN
  INSERT INTO audit (type, object, attribute, before, after) VALUES
    ('market', NEW.item, 'series', NULL, NEW.series),
    ('market', NEW.item, 'level', NULL, NEW.month || ' ' || NEW.level),
    ('market', NEW.item, 'nextLevel', NULL, NEW.next_month || ' ' || NEW.next_level);
END;
CREATE TRIGGER audit_weat_market_update AFTER UPDATE ON weat_market BEGIN
  INSERT INTO audit (type, object, attribute, before, after) VALUES
    ('market', NEW.item, 'series', OLD.series, NEW.series),
    ('market', NEW.item, 'level', OLD.month || ' ' || OLD.level, NEW.month || ' ' || NEW.level),
    ('market', NEW.item, 'nextLevel', OLD.next_month || ' ' || OLD.next_level, NEW.next_month || ' ' || NEW.next_level);
END;
CREATE TRIGGER audit_weat_market_delete AFTER DELETE ON weat_market BEGIN
  INSERT INTO audit (type, object, attribute, before, after) VALUES ('market', OLD.item, 'level', OLD.month || ' ' || OLD.level, NULL);
END;

-- (No name of its own: it goes by the game's.)
CREATE TRIGGER audit_weat_shops_insert AFTER INSERT ON weat_shops BEGIN
  INSERT INTO audit (type, object, attribute, before, after) VALUES ('shop', NEW.id, 'id', NULL, NEW.id), ('shop', NEW.id, 'name', NULL, NEW.name), ('shop', NEW.id, 'nameOther', NULL, NEW.name_other), ('shop', NEW.id, 'owner', NULL, NEW.owner_id);
END;
CREATE TRIGGER audit_weat_shops_update AFTER UPDATE ON weat_shops BEGIN
  INSERT INTO audit (action, type, object, attribute, before, after) VALUES
    (iif(NEW.name IS NULL, 'restore', 'update'), 'shop', NEW.id, 'name', OLD.name, NEW.name),
    (iif(NEW.name_other IS NULL, 'restore', 'update'), 'shop', NEW.id, 'nameOther', OLD.name_other, NEW.name_other),
    ('update', 'shop', NEW.id, 'owner', OLD.owner_id, NEW.owner_id);
END;
CREATE TRIGGER audit_weat_shops_delete AFTER DELETE ON weat_shops BEGIN
  INSERT INTO audit (type, object, attribute, before, after) VALUES ('shop', OLD.id, 'id', OLD.id, NULL), ('shop', OLD.id, 'name', OLD.name, NULL), ('shop', OLD.id, 'nameOther', OLD.name_other, NULL), ('shop', OLD.id, 'owner', OLD.owner_id, NULL);
END;

-- ── What Weat holds and tells ──

CREATE TRIGGER audit_weat_guns_insert AFTER INSERT ON weat_guns BEGIN INSERT INTO audit_doc VALUES ('gun', '{}', NEW.guns); END;
CREATE TRIGGER audit_weat_guns_update AFTER UPDATE ON weat_guns BEGIN INSERT INTO audit_doc VALUES ('gun', OLD.guns, NEW.guns); END;
CREATE TRIGGER audit_weat_guns_delete AFTER DELETE ON weat_guns BEGIN INSERT INTO audit_doc VALUES ('gun', OLD.guns, '{}'); END;

CREATE TRIGGER audit_weat_functions_insert AFTER INSERT ON weat_functions BEGIN INSERT INTO audit_doc VALUES ('function', '{}', NEW.functions); END;
CREATE TRIGGER audit_weat_functions_update AFTER UPDATE ON weat_functions BEGIN INSERT INTO audit_doc VALUES ('function', OLD.functions, NEW.functions); END;
CREATE TRIGGER audit_weat_functions_delete AFTER DELETE ON weat_functions BEGIN INSERT INTO audit_doc VALUES ('function', OLD.functions, '{}'); END;

CREATE TRIGGER audit_weat_alliance_insert AFTER INSERT ON weat_alliance BEGIN INSERT INTO audit (type, object, attribute, before, after) VALUES ('alliance', '', 'model', NULL, NEW.model); END;
CREATE TRIGGER audit_weat_alliance_update AFTER UPDATE ON weat_alliance BEGIN INSERT INTO audit (type, object, attribute, before, after) VALUES ('alliance', '', 'model', OLD.model, NEW.model); END;
CREATE TRIGGER audit_weat_alliance_delete AFTER DELETE ON weat_alliance BEGIN INSERT INTO audit (type, object, attribute, before, after) VALUES ('alliance', '', 'model', OLD.model, NULL); END;

-- The survival guide's lines, each by its text: in which language it is there, whether it is synced, and what order they are in.
CREATE VIEW audit_tips AS SELECT '' AS was, '' AS now;
CREATE TRIGGER audit_tips_write INSTEAD OF INSERT ON audit_tips BEGIN
  INSERT INTO audit (type, object, attribute, before, after)
  SELECT 'tip', text, language, MAX(iif(is_now, NULL, text)), MAX(iif(is_now, text, NULL)) FROM (
    SELECT 0 AS is_now, 'zh-CN' AS language, value ->> 'text' AS text FROM json_each(NEW.was, '$.source')
    UNION ALL SELECT 1, 'zh-CN', value ->> 'text' FROM json_each(NEW.now, '$.source')
    UNION ALL SELECT 0, o.key, t.value FROM json_each(NEW.was, '$.own') o, json_each(o.value) t
    UNION ALL SELECT 1, o.key, t.value FROM json_each(NEW.now, '$.own') o, json_each(o.value) t
  ) GROUP BY language, text;
  INSERT INTO audit (action, type, object, attribute, before, after)
  SELECT iif(n.text IS NULL, 'delete', iif(w.text IS NULL, 'create', 'update')), 'tip', COALESCE(n.text, w.text), 'isSynced', w.is_synced, n.is_synced
  FROM (SELECT value ->> 'text' AS text, value ->> 'isSynced' AS is_synced FROM json_each(NEW.was, '$.source')) w
  FULL JOIN (SELECT value ->> 'text' AS text, value ->> 'isSynced' AS is_synced FROM json_each(NEW.now, '$.source')) n ON n.text = w.text;
  INSERT INTO audit (type, object, attribute, before, after) VALUES ('tip', '', 'order',
    (SELECT json_group_array(value ->> 'text') FROM json_each(NEW.was, '$.source') WHERE value ->> 'text' IN (SELECT value ->> 'text' FROM json_each(NEW.now, '$.source'))),
    (SELECT json_group_array(value ->> 'text') FROM json_each(NEW.now, '$.source') WHERE value ->> 'text' IN (SELECT value ->> 'text' FROM json_each(NEW.was, '$.source'))));
END;
CREATE TRIGGER audit_weat_tips_insert AFTER INSERT ON weat_tips BEGIN INSERT INTO audit_tips VALUES (COALESCE((SELECT defaults FROM audit_now), '{}'), NEW.tips); END;
CREATE TRIGGER audit_weat_tips_update AFTER UPDATE ON weat_tips BEGIN INSERT INTO audit_tips VALUES (OLD.tips, NEW.tips); END;
CREATE TRIGGER audit_weat_tips_delete AFTER DELETE ON weat_tips BEGIN INSERT INTO audit_tips VALUES (OLD.tips, '{}'); END;

CREATE VIEW audit_said AS SELECT '' AS text, '' AS was, '' AS now;
CREATE TRIGGER audit_said_write INSTEAD OF INSERT ON audit_said BEGIN
  INSERT INTO audit (type, object, attribute, before, after)
  SELECT 'tip', NEW.text, 'said/' || language, MAX(b), MAX(a) FROM (
    SELECT key AS language, value AS b, NULL AS a FROM json_each(COALESCE(NEW.was, '{}')) UNION ALL SELECT key, NULL, value FROM json_each(COALESCE(NEW.now, '{}'))
  ) GROUP BY language;
END;
CREATE TRIGGER audit_weat_translations_insert AFTER INSERT ON weat_translations BEGIN
  INSERT INTO audit_said VALUES (NEW.text, NULL, NEW.said);
  INSERT INTO audit (type, object, attribute, before, after) VALUES ('tip', NEW.text, 'trouble', NULL, NEW.trouble);
END;
CREATE TRIGGER audit_weat_translations_update AFTER UPDATE ON weat_translations BEGIN
  INSERT INTO audit_said VALUES (NEW.text, OLD.said, NEW.said);
  INSERT INTO audit (type, object, attribute, before, after) VALUES ('tip', NEW.text, 'trouble', OLD.trouble, NEW.trouble);
END;
CREATE TRIGGER audit_weat_translations_delete AFTER DELETE ON weat_translations BEGIN
  INSERT INTO audit_said VALUES (OLD.text, OLD.said, NULL);
  INSERT INTO audit (type, object, attribute, before, after) VALUES ('tip', OLD.text, 'trouble', OLD.trouble, NULL);
END;

-- ── What a player may not do ──

CREATE TRIGGER audit_weat_sanctions_insert AFTER INSERT ON weat_sanctions BEGIN
  INSERT INTO audit (type, object, attribute, before, after) VALUES ('user', NEW.user_id, NEW.kind || '/until', NULL, COALESCE(NEW.until, 'forever')), ('user', NEW.user_id, NEW.kind || '/reason', NULL, NEW.reason);
END;
CREATE TRIGGER audit_weat_sanctions_update AFTER UPDATE ON weat_sanctions BEGIN
  INSERT INTO audit (type, object, attribute, before, after) VALUES ('user', NEW.user_id, NEW.kind || '/until', COALESCE(OLD.until, 'forever'), COALESCE(NEW.until, 'forever')), ('user', NEW.user_id, NEW.kind || '/reason', OLD.reason, NEW.reason);
END;
CREATE TRIGGER audit_weat_sanctions_delete AFTER DELETE ON weat_sanctions BEGIN
  INSERT INTO audit (type, object, attribute, before, after) VALUES ('user', OLD.user_id, OLD.kind || '/until', COALESCE(OLD.until, 'forever'), NULL), ('user', OLD.user_id, OLD.kind || '/reason', OLD.reason, NULL);
END;

-- ── What is to be made anew by hand ──

CREATE TRIGGER audit_weat_asset_tasks_insert AFTER INSERT ON weat_asset_tasks BEGIN
  INSERT INTO audit (type, object, attribute, before, after) VALUES ('asset', NEW.asset, 'state', NULL, NEW.state), ('asset', NEW.asset, 'wish', NULL, NEW.wish), ('asset', NEW.asset, 'cause', NULL, NEW.cause);
END;
CREATE TRIGGER audit_weat_asset_tasks_update AFTER UPDATE ON weat_asset_tasks BEGIN
  INSERT INTO audit (type, object, attribute, before, after) VALUES
    ('asset', NEW.asset, 'state', OLD.state, NEW.state), ('asset', NEW.asset, 'wish', OLD.wish, NEW.wish), ('asset', NEW.asset, 'cause', OLD.cause, NEW.cause),
    ('asset', NEW.asset, 'notes', NULLIF(OLD.notes, '[]'), NULLIF(NEW.notes, '[]')), ('asset', NEW.asset, 'told', OLD.told, NEW.told), ('asset', NEW.asset, 'rev', OLD.rev, NEW.rev);
END;
CREATE TRIGGER audit_weat_asset_tasks_delete AFTER DELETE ON weat_asset_tasks BEGIN
  INSERT INTO audit (type, object, attribute, before, after) VALUES ('asset', OLD.asset, 'state', OLD.state, NULL), ('asset', OLD.asset, 'wish', OLD.wish, NULL);
END;
-- (Of a picture, how many bytes it has.)
CREATE TRIGGER audit_weat_asset_pictures_insert AFTER INSERT ON weat_asset_pictures BEGIN
  INSERT INTO audit (type, object, attribute, before, after) SELECT 'asset', asset, 'picture/' || NEW.side, NULL, length(NEW.body) FROM weat_asset_tasks WHERE id = NEW.task;
END;
CREATE TRIGGER audit_weat_asset_pictures_update AFTER UPDATE ON weat_asset_pictures WHEN OLD.body IS NOT NEW.body BEGIN
  INSERT INTO audit (action, type, object, attribute, before, after) SELECT 'update', 'asset', asset, 'picture/' || NEW.side, NULL, length(NEW.body) FROM weat_asset_tasks WHERE id = NEW.task;
END;
CREATE TRIGGER audit_weat_asset_pictures_delete AFTER DELETE ON weat_asset_pictures BEGIN
  INSERT INTO audit (type, object, attribute, before, after) SELECT 'asset', asset, 'picture/' || OLD.side, length(OLD.body), NULL FROM weat_asset_tasks WHERE id = OLD.task;
END;
CREATE TRIGGER audit_weat_asset_making_update AFTER UPDATE ON weat_asset_making BEGIN
  INSERT INTO audit (type, object, attribute, before, after) VALUES ('asset', '', 'isOn', OLD.is_on, NEW.is_on), ('asset', '', 'aDay', OLD.a_day, NEW.a_day);
END;
