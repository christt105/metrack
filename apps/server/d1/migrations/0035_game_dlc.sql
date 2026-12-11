ALTER TABLE videogame ADD COLUMN game_type TEXT CHECK (game_type IS NULL OR game_type IN ('dlc', 'expansion'));
ALTER TABLE videogame ADD COLUMN parent_igdb_id INTEGER;
ALTER TABLE videogame_entry ADD COLUMN parent_id INTEGER REFERENCES videogame (id) ON DELETE SET NULL;

CREATE INDEX videogame_parent_igdb ON videogame (parent_igdb_id) WHERE parent_igdb_id IS NOT NULL;
CREATE INDEX videogame_entry_parent ON videogame_entry (parent_id) WHERE parent_id IS NOT NULL;
