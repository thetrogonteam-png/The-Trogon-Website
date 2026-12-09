-- Flappy Trogon was renamed Flapping Trogon: keep everyone's best scores, and fix any home page links.
UPDATE game_scores SET game = 'flapping-trogon' WHERE game = 'flappy-trogon';
UPDATE home_layouts SET data = replace(replace(data::text, '/games/flappy-trogon', '/games/flapping-trogon'), 'flappy-card', 'flapping-card')::jsonb
  WHERE data::text LIKE '%flappy%';
