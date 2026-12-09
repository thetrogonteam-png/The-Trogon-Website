-- Comments were removed from the site: take them out of the saved Privacy and Terms pages too
-- (only the exact original sentences; the old comments stay in the database, unseen).
UPDATE pages SET content_json = NULL, content_html = replace(replace(replace(content_html,
  'Articles you save, sections you follow, your reading history and comments you post.', 'Articles you save, sections you follow and your reading history.'),
  'Deleting your account removes your email address, saved articles, history and comments.', 'Deleting your account removes your email address, saved articles and history.'),
  '<h2>Comments</h2><p>Comments must be civil and on topic. We remove comments that are abusive, hateful, spam, or that threaten or harass anyone, and may ban accounts that post them. You keep ownership of your comments but give us permission to display them on the site.</p>', '')
WHERE content_html LIKE '%comments you post%' OR content_html LIKE '%history and comments%' OR content_html LIKE '%<h2>Comments</h2>%';
UPDATE pages SET content_html = replace(content_html,
  E'<h2>Comments</h2>\n<p>Comments must be civil and on topic. We remove comments that are abusive, hateful, spam, or that threaten or harass anyone, and may ban accounts that post them. You keep ownership of your comments but give us permission to display them on the site.</p>\n', '')
WHERE content_html LIKE '%<h2>Comments</h2>%';
