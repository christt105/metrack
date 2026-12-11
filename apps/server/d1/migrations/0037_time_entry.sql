CREATE TABLE time_entry (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES user (id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('videogame', 'book')),
  item_id INTEGER NOT NULL,
  date TEXT NOT NULL,
  minutes INTEGER NOT NULL CHECK (minutes > 0),
  UNIQUE (user_id, kind, item_id, date)
);
