-- 只保存公开地点、菜单和有来源的参考价。个人实付、收藏和饭局留在原有存储。
CREATE TABLE hall (
  id INTEGER PRIMARY KEY,
  name TEXT UNIQUE NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 28),
  latitude REAL NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude REAL NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  osm_way INTEGER UNIQUE NOT NULL CHECK (osm_way > 0)
) STRICT;

CREATE TABLE source (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL CHECK (length(trim(title)) > 0),
  url TEXT UNIQUE NOT NULL CHECK (url GLOB 'https://?*')
) STRICT;

CREATE TABLE offering (
  id TEXT PRIMARY KEY CHECK (length(id) BETWEEN 1 AND 48 AND id NOT GLOB '*[^a-z0-9-]*'),
  hall_id INTEGER NOT NULL REFERENCES hall(id),
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 28),
  stall TEXT NOT NULL CHECK (length(trim(stall)) BETWEEN 1 AND 28),
  picture INTEGER NOT NULL CHECK (picture BETWEEN -1 AND 25),
  source_id TEXT NOT NULL REFERENCES source(id),
  status TEXT NOT NULL CHECK (status IN ('guide', 'unconfirmed', 'retired')),
  UNIQUE (hall_id, stall, name)
) STRICT;

CREATE TABLE offering_tag (
  offering_id TEXT NOT NULL REFERENCES offering(id),
  tag TEXT NOT NULL CHECK (tag IN ('清淡', '香辣', '高蛋白', '米饭', '面食', '小吃')),
  PRIMARY KEY (offering_id, tag)
) STRICT;

CREATE TABLE quote (
  id INTEGER PRIMARY KEY,
  offering_id TEXT NOT NULL REFERENCES offering(id),
  source_id TEXT NOT NULL REFERENCES source(id),
  fen INTEGER NOT NULL CHECK (fen BETWEEN 1 AND 99900),
  observed_on TEXT NOT NULL CHECK (date(observed_on, '+0 days') IS observed_on),
  approved INTEGER NOT NULL DEFAULT 0 CHECK (approved IN (0, 1))
) STRICT;

CREATE INDEX quote_recent ON quote(offering_id, observed_on DESC, id DESC) WHERE approved = 1;

-- 北京时间今天和之前的 29 个自然日。同日多条以最后录入的已审核记录为准。
CREATE VIEW public_menu AS
SELECT o.id, h.name AS hall, o.stall, o.name, o.picture, o.source_id, o.status,
       q.fen, q.observed_on, q.source_id AS quote_source_id
FROM offering o
JOIN hall h ON h.id = o.hall_id
LEFT JOIN quote q ON q.id = (
  SELECT id FROM quote
  WHERE offering_id = o.id AND approved = 1
    AND observed_on BETWEEN date('now', '+8 hours', '-29 days') AND date('now', '+8 hours')
  ORDER BY observed_on DESC, id DESC
  LIMIT 1
)
WHERE o.status <> 'retired';

PRAGMA user_version = 1;
