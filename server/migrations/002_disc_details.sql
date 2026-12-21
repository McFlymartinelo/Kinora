-- Champs de la fiche film de la maquette.
ALTER TABLE films ADD COLUMN certification TEXT;     -- âge conseillé en France, selon TMDB
ALTER TABLE copies ADD COLUMN video TEXT;            -- « 2160p · HDR10 · Dolby Vision »
ALTER TABLE copies ADD COLUMN audio_details TEXT;    -- « DTS-HD MA 5.1 (FR, EN) »
ALTER TABLE copies ADD COLUMN contents TEXT;         -- « 1 disque 4K UHD + 1 Blu-ray + livret »
