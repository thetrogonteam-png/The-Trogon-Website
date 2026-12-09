-- Home page box heading no longer suggests other articles cost money.
UPDATE home_layouts SET data = replace(data::text, 'These top stories are free to read.', 'The latest from The Trogon.')::jsonb WHERE data::text LIKE '%These top stories are free to read.%';
