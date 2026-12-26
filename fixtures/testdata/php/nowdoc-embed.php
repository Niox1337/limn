<?php
$q = <<<'SQL'
SELECT id, name
FROM users
WHERE active = true;
SQL;

function payload(): string {
    return <<<'JSON'
    {"ok": true, "count": 3}
    JSON;
}

$text = <<<'TEXT'
SELECT 1
TEXT;

$interp = <<<SQL
SELECT id FROM users WHERE id = $id;
SQL;
