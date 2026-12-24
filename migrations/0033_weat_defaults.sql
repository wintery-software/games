-- What Weat's economy, the alliance's model and the survival guide are by default is in the code from here on (src/weat/economy.json,
-- alliance.json, src/i18n/tips.json): the tables have only what was changed, by a person or by `system`, and none for what is as by
-- default (0013, 0015, 0016, 0020, 0022, 0027, 0029). The audit log (0032) tells what was changed from its default as such, and
-- what is as by default again as restored: whoever changes something says what the defaults are (`audited`, worker/audit.ts).

DROP TRIGGER audit_weat_economy_insert;
DROP TRIGGER audit_weat_economy_update;
DROP TRIGGER audit_weat_economy_delete;
DROP TRIGGER audit_weat_alliance_insert;
DROP TRIGGER audit_weat_alliance_delete;
DROP TRIGGER audit_weat_tips_insert;
DROP TRIGGER audit_weat_tips_update;
DROP TRIGGER audit_weat_tips_delete;
DROP TRIGGER audit_tips_write;

-- (Nothing is another than it was: it is not written down.)
DELETE FROM weat_economy WHERE NOT is_held;
DELETE FROM weat_alliance WHERE model = 'The Commons 0.1';

-- One value of the economy, as it was and is; `is_kept`: whether it was, and is, one kept there, or as by default. The defaults
-- are told by `place/item`.
CREATE VIEW audit_economy AS SELECT '' AS place, '' AS item, 0 AS was_kept, NULL AS was, 0 AS is_kept, NULL AS now;
CREATE TRIGGER audit_economy_write INSTEAD OF INSERT ON audit_economy BEGIN
  INSERT INTO audit (action, type, object, attribute, before, after)
  SELECT iif(has_preset AND after IS preset, 'restore', NULL), iif(NEW.place = '', 'economy', 'shop'), NEW.place, NEW.item, before, after
  FROM (
    SELECT has_preset, preset, iif(NEW.was_kept, NEW.was, preset) AS before, iif(NEW.is_kept, NEW.now, preset) AS after
    FROM (
      SELECT json_type(defaults, path) IS NOT NULL AS has_preset, defaults ->> path AS preset
      FROM (SELECT (SELECT defaults FROM audit_now) AS defaults, '$."' || NEW.place || '/' || NEW.item || '"' AS path)
    )
  );
END;
CREATE TRIGGER audit_weat_economy_insert AFTER INSERT ON weat_economy BEGIN
  INSERT INTO audit_economy VALUES (NEW.place, NEW.item, 0, NULL, 1, NEW.value);
  INSERT INTO audit (type, object, attribute, before, after) VALUES (iif(NEW.place = '', 'economy', 'shop'), NEW.place, 'held/' || NEW.item, 0, NEW.is_held);
END;
CREATE TRIGGER audit_weat_economy_update AFTER UPDATE ON weat_economy BEGIN
  INSERT INTO audit_economy VALUES (NEW.place, NEW.item, 1, OLD.value, 1, NEW.value);
  INSERT INTO audit (type, object, attribute, before, after) VALUES (iif(NEW.place = '', 'economy', 'shop'), NEW.place, 'held/' || NEW.item, OLD.is_held, NEW.is_held);
END;
CREATE TRIGGER audit_weat_economy_delete AFTER DELETE ON weat_economy BEGIN
  INSERT INTO audit_economy VALUES (OLD.place, OLD.item, 1, OLD.value, 0, NULL);
  INSERT INTO audit (type, object, attribute, before, after) VALUES (iif(OLD.place = '', 'economy', 'shop'), OLD.place, 'held/' || OLD.item, OLD.is_held, 0);
END;

CREATE TRIGGER audit_weat_alliance_insert AFTER INSERT ON weat_alliance BEGIN
  INSERT INTO audit (action, type, object, attribute, before, after) VALUES ('update', 'alliance', '', 'model', (SELECT defaults ->> '$.model' FROM audit_now), NEW.model);
END;
CREATE TRIGGER audit_weat_alliance_delete AFTER DELETE ON weat_alliance BEGIN
  INSERT INTO audit (action, type, object, attribute, before, after) VALUES ('restore', 'alliance', '', 'model', OLD.model, (SELECT defaults ->> '$.model' FROM audit_now));
END;

-- The guide's lines as 0032 has them, and besides: who mutters one, and which are as by default again.
CREATE TRIGGER audit_tips_write INSTEAD OF INSERT ON audit_tips BEGIN
  INSERT INTO audit (action, type, object, attribute, before, after)
  SELECT iif(language = 'zh-CN' AND MAX(is_now) AND text IN (SELECT d.value ->> 'text' FROM audit_now, json_each(defaults, '$.source') d), 'restore', NULL),
    'tip', text, language, MAX(iif(is_now, NULL, text)), MAX(iif(is_now, text, NULL))
  FROM (
    SELECT 0 AS is_now, 'zh-CN' AS language, value ->> 'text' AS text FROM json_each(NEW.was, '$.source')
    UNION ALL SELECT 1, 'zh-CN', value ->> 'text' FROM json_each(NEW.now, '$.source')
    UNION ALL SELECT 0, o.key, t.value FROM json_each(NEW.was, '$.own') o, json_each(o.value) t
    UNION ALL SELECT 1, o.key, t.value FROM json_each(NEW.now, '$.own') o, json_each(o.value) t
  ) GROUP BY language, text;
  INSERT INTO audit (action, type, object, attribute, before, after)
  SELECT iif(n.text IS NULL, 'delete', iif(n.value IS d.value, 'restore', iif(w.text IS NULL, 'create', 'update'))), 'tip', COALESCE(n.text, w.text), COALESCE(n.attribute, w.attribute), w.value, n.value
  FROM (SELECT l.value ->> 'text' AS text, a.value AS attribute, l.value ->> a.value AS value FROM json_each(NEW.was, '$.source') l, json_each('["isSynced","by"]') a) w
  FULL JOIN (SELECT l.value ->> 'text' AS text, a.value AS attribute, l.value ->> a.value AS value FROM json_each(NEW.now, '$.source') l, json_each('["isSynced","by"]') a) n ON n.text = w.text AND n.attribute = w.attribute
  LEFT JOIN (SELECT l.value ->> 'text' AS text, a.value AS attribute, l.value ->> a.value AS value FROM audit_now, json_each(defaults, '$.source') l, json_each('["isSynced","by"]') a) d ON d.text = n.text AND d.attribute = n.attribute;
  INSERT INTO audit (action, type, object, attribute, before, after) VALUES ('update', 'tip', '', 'order',
    (SELECT json_group_array(value ->> 'text') FROM json_each(NEW.was, '$.source') WHERE value ->> 'text' IN (SELECT value ->> 'text' FROM json_each(NEW.now, '$.source'))),
    (SELECT json_group_array(value ->> 'text') FROM json_each(NEW.now, '$.source') WHERE value ->> 'text' IN (SELECT value ->> 'text' FROM json_each(NEW.was, '$.source'))));
END;
-- The same of what is kept of them (`TipEdits`, src/weat/tips.ts): what was added, then those by default, each as it was changed to,
-- if it was, and not one taken out (null). What was kept before is all of them, and is as it is.
CREATE VIEW audit_tip_edits AS SELECT '' AS was, '' AS now;
CREATE TRIGGER audit_tip_edits_write INSTEAD OF INSERT ON audit_tip_edits BEGIN
  INSERT INTO audit_tips
  SELECT MAX(iif(is_now, NULL, lines)), MAX(iif(is_now, lines, NULL)) FROM (
    SELECT is_now, iif(json_type(doc, '$.source') IS NOT NULL, doc, iif(json_type(doc, '$.changed') IS NULL, defaults, json_object(
      'source', (
        SELECT json_group_array(json(line)) FROM (
          SELECT 0 AS part, id, value AS line FROM json_each(doc, '$.added')
          UNION ALL
          SELECT 1, d.id, COALESCE(c.value, d.value) FROM json_each(defaults, '$.source') d LEFT JOIN json_each(doc, '$.changed') c ON c.key = d.value ->> 'text' WHERE c.type IS NOT 'null'
          ORDER BY 1, 2
        )
      ),
      'own', json(COALESCE(doc -> '$.own', '{}'))
    ))) AS lines
    FROM (SELECT 0 AS is_now, NEW.was AS doc UNION ALL SELECT 1, NEW.now), (SELECT COALESCE((SELECT defaults FROM audit_now), '{}') AS defaults)
  );
END;
CREATE TRIGGER audit_weat_tips_insert AFTER INSERT ON weat_tips BEGIN INSERT INTO audit_tip_edits VALUES ('{}', NEW.tips); END;
CREATE TRIGGER audit_weat_tips_update AFTER UPDATE ON weat_tips BEGIN INSERT INTO audit_tip_edits VALUES (OLD.tips, NEW.tips); END;
CREATE TRIGGER audit_weat_tips_delete AFTER DELETE ON weat_tips BEGIN INSERT INTO audit_tip_edits VALUES (OLD.tips, '{}'); END;
