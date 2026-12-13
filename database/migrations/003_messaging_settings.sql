-- Run once on your existing `glint` database (phpMyAdmin -> SQL tab -> paste CONTENTS of this file -> Go).
-- New installs get these from schema.sql.
ALTER TABLE messages ADD COLUMN delivered_at DATETIME NULL AFTER is_read;

CREATE TABLE IF NOT EXISTS story_hides (
  user_id BIGINT UNSIGNED NOT NULL,
  hidden_id BIGINT UNSIGNED NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, hidden_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (hidden_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;
