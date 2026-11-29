# Inventory concurrency rollout

## Product update contract

Product responses include a numeric `version`. It is mandatory in the JSON
body of `PUT /api/products/{id}`. Send the version from the product
representation originally read to populate the edit form, along with the
existing product fields. Missing or stale versions return HTTP 400 in the
existing error envelope. Reload the product and review its current stock before
retrying. Product creation does not require a version.

## PostgreSQL migration

Stop application writers and back up the database. Inspect duplicate lines in
the application's schema before applying the migration.

```sql
SELECT id, cart_id, product_id, quantity
FROM cart_item
WHERE quantity IS NULL OR quantity <= 0;

SELECT cart_id, product_id, count(*) AS line_count,
       sum(quantity::bigint) AS total_quantity,
       sum(quantity::bigint) > 2147483647 AS exceeds_integer_limit
FROM cart_item
GROUP BY cart_id, product_id
HAVING count(*) > 1;
```

Resolve nonpositive quantities and totals outside the integer column range
before proceeding. Duplicate groups with valid totals are merged by the
script. From the repository root, run the following in PowerShell. Set
`$env:NEXCART_DB_URL` to the target connection URL and replace `public` with
the actual application schema when different.

```powershell
$env:PGOPTIONS = '-c search_path=public'
psql -X -v ON_ERROR_STOP=1 --dbname "$env:NEXCART_DB_URL" -f backend/src/main/resources/db/manual/inventory-concurrency.sql
```

Run this before starting the updated app on an existing database. The script backfills
missing product versions and retains the lowest cart item ID per duplicate
group with the combined quantity. It adds a unique index in the same
transaction. It aborts on invalid quantities, aggregate overflow, or an
incorrect index definition, rolling back the entire migration.
Apply the script after creating the base schema on a fresh database and
before enabling traffic. Hibernate does not apply this script automatically.

Verify the index with the same connection and search path.

```powershell
psql -X -v ON_ERROR_STOP=1 --dbname "$env:NEXCART_DB_URL" -c "SELECT i.indisvalid, i.indisunique, pg_get_indexdef(i.indexrelid) FROM pg_index i JOIN pg_class idx ON idx.oid = i.indexrelid WHERE i.indrelid = 'cart_item'::regclass AND idx.relname = 'uk_cart_item_cart_product';"
```

Expect exactly one row, both flags true, and a unique B-tree index on
`(cart_id, product_id)` with no predicate. Rerun the two preflight queries and
expect zero rows from both.

## PostgreSQL tests

Point `NEXCART_TEST_POSTGRES_URL` and `NEXCART_TEST_POSTGRES_USER` at a
disposable PostgreSQL database. Set `NEXCART_TEST_POSTGRES_PASSWORD` if required.
The account must be able to create and drop the `nexcart_concurrency_test`
schema. Never point these tests at an application database.

```text
mvn -f backend/pom.xml -Dtest=InventoryConcurrencyPostgresTest test
```

The full Maven suite also runs the PostgreSQL tests when the URL is set.
Without it, the PostgreSQL class is skipped and the existing suite uses H2 or
mocks.
