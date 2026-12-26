cat <<'SQL'
SELECT id
FROM users
WHERE active = true;
SQL

cat <<"JSON"
{"host": "localhost", "port": 5432}
JSON

cat <<\YAML
host: localhost
port: 5432
YAML

cat <<-'HTML'
	<div class="box">
	  <span>ok</span>
	</div>
	HTML

cat <<'CMD'
echo stay string
CMD

cat <<SQL
SELECT id FROM users WHERE id = $ID;
SQL
