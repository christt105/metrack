CREATE TABLE videogame_playtime_day (
  user_id INTEGER NOT NULL REFERENCES user (id) ON DELETE CASCADE,
  videogame_id INTEGER NOT NULL,
  day TEXT NOT NULL,
  minutes INTEGER NOT NULL CHECK (minutes > 0),
  PRIMARY KEY (user_id, videogame_id, day)
);
