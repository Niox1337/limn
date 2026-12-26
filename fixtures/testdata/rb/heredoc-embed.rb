q = <<~'SQL'.strip
  /* active users */
  SELECT id, name
  FROM users
  WHERE active = true
SQL

markup = <<-'HTML'
  <div class="card">
    <span>hello</span>
  </div>
HTML

cfg = <<'JSON'
{"ok": true, "n": 42}
JSON

plain_text = <<~'TEXT'
  SELECT 1
TEXT

log_msg = <<~'LOG'
  ERROR 500
LOG

interp = <<~SQL
  SELECT id FROM t WHERE x = #{y}
SQL
