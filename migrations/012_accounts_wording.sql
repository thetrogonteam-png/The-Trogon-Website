-- Site pages talk about accounts and signing up, not subscribing (only exact original sentences are changed).
-- Where a page changes, its saved editor copy is cleared so the page editor reopens it from the updated text.
UPDATE pages SET content_json = NULL, content_html = replace(replace(replace(replace(content_html,
  '<h2>Subscribing</h2>', '<h2>Accounts</h2>'),
  'Subscribing is free. Subscribers receive new articles by email and can read our full archive.', 'Signing up is free. Everyone with an account receives new articles by email and can read our full archive.'),
  'When you subscribe, we store your email address', 'When you sign up, we store your email address'),
  'Subscribers receive new articles by email. Every email includes a one-click unsubscribe link,', 'People with accounts receive new articles by email. Every email includes a one-click link to stop them,')
WHERE content_html LIKE '%Subscrib%' OR content_html LIKE '%When you subscribe%';
