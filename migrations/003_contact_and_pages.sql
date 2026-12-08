-- New contact address; Editorial Standards and Corrections pages removed.
UPDATE pages SET
  content_html = replace(content_html, 'contact@thetrogon.com', 'thetrogonteam@gmail.com'),
  content_json = CASE WHEN content_json IS NULL THEN NULL ELSE replace(content_json::text, 'contact@thetrogon.com', 'thetrogonteam@gmail.com')::jsonb END;
DELETE FROM pages WHERE slug IN ('editorial-standards', 'corrections');
UPDATE settings SET value = '"thetrogonteam@gmail.com"' WHERE key = 'contactEmail' AND value = '"contact@thetrogon.com"';
