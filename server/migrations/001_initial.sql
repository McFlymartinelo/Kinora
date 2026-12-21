-- Films et données TMDB ------------------------------------------------------
CREATE TABLE films (
  id INTEGER PRIMARY KEY,
  tmdb_id INTEGER UNIQUE,               -- NULL : film saisi à la main
  title TEXT NOT NULL CHECK (length(trim(title)) > 0),
  original_title TEXT,
  sort_title TEXT NOT NULL,             -- sans article ni accent, en minuscules
  release_year INTEGER,
  overview TEXT,
  runtime_minutes INTEGER CHECK (runtime_minutes > 0),
  tmdb_rating REAL CHECK (tmdb_rating BETWEEN 0 AND 10),
  poster_path TEXT,
  backdrop_path TEXT,
  trailer_youtube_key TEXT,
  tmdb_refreshed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
) STRICT;
CREATE INDEX films_sort ON films (sort_title);

CREATE TABLE people (
  id INTEGER PRIMARY KEY,
  tmdb_id INTEGER UNIQUE,
  name TEXT NOT NULL,
  profile_path TEXT
) STRICT;

CREATE TABLE film_credits (
  film_id INTEGER NOT NULL REFERENCES films (id) ON DELETE CASCADE,
  person_id INTEGER NOT NULL REFERENCES people (id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('director', 'cast')),
  character TEXT NOT NULL DEFAULT '',
  position INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (film_id, person_id, role, character)
) STRICT, WITHOUT ROWID;
CREATE INDEX film_credits_person ON film_credits (person_id, role);

CREATE TABLE genres (
  id INTEGER PRIMARY KEY,
  tmdb_id INTEGER UNIQUE,
  name TEXT NOT NULL UNIQUE
) STRICT;

CREATE TABLE film_genres (
  film_id INTEGER NOT NULL REFERENCES films (id) ON DELETE CASCADE,
  genre_id INTEGER NOT NULL REFERENCES genres (id) ON DELETE CASCADE,
  PRIMARY KEY (film_id, genre_id)
) STRICT, WITHOUT ROWID;
CREATE INDEX film_genres_genre ON film_genres (genre_id);

-- Étagères -------------------------------------------------------------------
CREATE TABLE rooms (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  position INTEGER NOT NULL DEFAULT 0
) STRICT;

CREATE TABLE shelves (
  id INTEGER PRIMARY KEY,
  room_id INTEGER NOT NULL REFERENCES rooms (id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  UNIQUE (room_id, name)
) STRICT;

CREATE TABLE shelf_rows (
  id INTEGER PRIMARY KEY,
  shelf_id INTEGER NOT NULL REFERENCES shelves (id) ON DELETE CASCADE,
  position INTEGER NOT NULL,            -- 0 = rangée du haut
  capacity INTEGER NOT NULL DEFAULT 40 CHECK (capacity > 0)
) STRICT;
CREATE INDEX shelf_rows_shelf ON shelf_rows (shelf_id, position);

-- Exemplaires ----------------------------------------------------------------
CREATE TABLE copies (
  id INTEGER PRIMARY KEY,
  ean TEXT CHECK (ean IS NULL OR (length(ean) IN (8, 12, 13) AND ean NOT GLOB '*[^0-9]*')),
  title TEXT,                           -- titre du boîtier s'il diffère (coffret)
  format TEXT NOT NULL CHECK (format IN ('dvd', 'bluray', 'uhd4k')),
  is_steelbook INTEGER NOT NULL DEFAULT 0 CHECK (is_steelbook IN (0, 1)),
  edition TEXT,
  region TEXT,                          -- « B », « 2 », « A/B/C »…
  condition TEXT CHECK (condition IN ('new', 'very_good', 'good', 'fair', 'poor')),
  extras TEXT,                          -- bonus
  notes TEXT,
  -- Supprimer une rangée ne supprime jamais les exemplaires : ils sont à ranger.
  row_id INTEGER REFERENCES shelf_rows (id) ON DELETE SET NULL,
  position INTEGER,
  added_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  CHECK (row_id IS NULL OR position IS NOT NULL)
) STRICT;
CREATE INDEX copies_ean ON copies (ean);
CREATE INDEX copies_row ON copies (row_id, position);
CREATE INDEX copies_added ON copies (added_at);

CREATE TABLE copy_films (
  copy_id INTEGER NOT NULL REFERENCES copies (id) ON DELETE CASCADE,
  film_id INTEGER NOT NULL REFERENCES films (id) ON DELETE RESTRICT,
  position INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (copy_id, film_id)
) STRICT, WITHOUT ROWID;
CREATE INDEX copy_films_film ON copy_films (film_id);

CREATE TABLE copy_languages (
  copy_id INTEGER NOT NULL REFERENCES copies (id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('audio', 'subtitle')),
  language TEXT NOT NULL,               -- code BCP 47 : fr, en, fr-CA…
  PRIMARY KEY (copy_id, kind, language)
) STRICT, WITHOUT ROWID;

-- Prêts et envies ------------------------------------------------------------
CREATE TABLE loans (
  id INTEGER PRIMARY KEY,
  copy_id INTEGER NOT NULL REFERENCES copies (id) ON DELETE CASCADE,
  borrower TEXT NOT NULL CHECK (length(trim(borrower)) > 0),
  loaned_on TEXT NOT NULL,              -- AAAA-MM-JJ
  returned_on TEXT,
  notes TEXT,
  CHECK (returned_on IS NULL OR returned_on >= loaned_on)
) STRICT;
CREATE UNIQUE INDEX loans_one_open_per_copy ON loans (copy_id) WHERE returned_on IS NULL;
CREATE INDEX loans_copy ON loans (copy_id);

CREATE TABLE wishlist (
  id INTEGER PRIMARY KEY,
  film_id INTEGER NOT NULL REFERENCES films (id) ON DELETE CASCADE,
  format TEXT CHECK (format IN ('dvd', 'bluray', 'uhd4k')),  -- NULL : peu importe
  priority INTEGER NOT NULL DEFAULT 2 CHECK (priority BETWEEN 1 AND 3),
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
) STRICT;
CREATE UNIQUE INDEX wishlist_film_format ON wishlist (film_id, coalesce(format, ''));

-- Codes-barres validés, cache et quotas ----------------------------------------
CREATE TABLE ean_mappings (
  ean TEXT PRIMARY KEY CHECK (length(ean) IN (8, 12, 13) AND ean NOT GLOB '*[^0-9]*'),
  title TEXT,
  format TEXT CHECK (format IN ('dvd', 'bluray', 'uhd4k')),
  is_steelbook INTEGER NOT NULL DEFAULT 0 CHECK (is_steelbook IN (0, 1)),
  edition TEXT,
  validated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
) STRICT, WITHOUT ROWID;

CREATE TABLE ean_mapping_films (
  ean TEXT NOT NULL REFERENCES ean_mappings (ean) ON DELETE CASCADE,
  film_id INTEGER NOT NULL REFERENCES films (id) ON DELETE CASCADE,
  position INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (ean, film_id)
) STRICT, WITHOUT ROWID;
CREATE INDEX ean_mapping_films_film ON ean_mapping_films (film_id);

CREATE TABLE api_cache (
  provider TEXT NOT NULL,
  key TEXT NOT NULL,
  status INTEGER NOT NULL,
  body TEXT NOT NULL,
  fetched_at INTEGER NOT NULL,          -- secondes Unix
  expires_at INTEGER NOT NULL,
  PRIMARY KEY (provider, key)
) STRICT, WITHOUT ROWID;
CREATE INDEX api_cache_expiry ON api_cache (expires_at);

CREATE TABLE api_quota (
  provider TEXT NOT NULL,
  window_start INTEGER NOT NULL,        -- secondes Unix
  window_seconds INTEGER NOT NULL,
  used INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (provider, window_seconds, window_start)
) STRICT, WITHOUT ROWID;
