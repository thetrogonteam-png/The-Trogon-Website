-- Home page buttons and text that still say "Flappy Trogon" (the game's old name).
UPDATE home_layouts SET data = replace(data::text, 'Flappy Trogon', 'Flapping Trogon')::jsonb WHERE data::text LIKE '%Flappy Trogon%';
