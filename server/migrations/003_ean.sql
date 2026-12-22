-- Un UPC-A (12 chiffres) est un EAN-13 commençant par 0 : une seule écriture par produit.
UPDATE copies SET ean = '0' || ean WHERE length(ean) = 12;

-- Les codes déjà saisis comptent comme validés ; le dernier exemplaire fait foi.
INSERT INTO ean_mappings (ean, title, format, is_steelbook, edition)
  SELECT ean, title, format, is_steelbook, edition FROM copies
  WHERE id IN (SELECT max(id) FROM copies WHERE ean IS NOT NULL GROUP BY ean);
INSERT INTO ean_mapping_films (ean, film_id, position)
  SELECT c.ean, cf.film_id, cf.position FROM copies c JOIN copy_films cf ON cf.copy_id = c.id
  WHERE c.id IN (SELECT max(id) FROM copies WHERE ean IS NOT NULL GROUP BY ean);
