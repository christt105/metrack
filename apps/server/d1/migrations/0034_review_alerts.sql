ALTER TABLE user_setting ADD COLUMN review_alerts INTEGER NOT NULL DEFAULT 1 CHECK (review_alerts IN (0, 1));

CREATE TABLE review_reminder (
  user_id INTEGER NOT NULL REFERENCES user (id) ON DELETE CASCADE,
  subject_type TEXT NOT NULL CHECK (subject_type IN ('movie', 'season', 'videogame', 'book')),
  subject_id INTEGER NOT NULL,
  due_at TEXT NOT NULL,
  PRIMARY KEY (user_id, subject_type, subject_id)
);

CREATE INDEX review_reminder_due ON review_reminder (due_at);
