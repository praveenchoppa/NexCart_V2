BEGIN;

ALTER TABLE product ADD COLUMN IF NOT EXISTS version bigint;
UPDATE product SET version = 0 WHERE version IS NULL;
ALTER TABLE product ALTER COLUMN version SET NOT NULL;

LOCK TABLE cart_item IN ACCESS EXCLUSIVE MODE;

CREATE TEMP TABLE inventory_migration_checks (
    positive_quantities boolean CONSTRAINT cart_quantities_must_be_positive CHECK (positive_quantities),
    quantities_fit_integer boolean CONSTRAINT aggregated_cart_quantities_must_fit_integer CHECK (quantities_fit_integer),
    expected_index boolean CONSTRAINT cart_product_unique_index_definition_must_match CHECK (expected_index)
) ON COMMIT DROP;

CREATE TEMP TABLE duplicate_cart_lines ON COMMIT DROP AS
SELECT cart_id, product_id, min(id) AS retained_id, sum(quantity::bigint) AS total_quantity
FROM cart_item
GROUP BY cart_id, product_id
HAVING count(*) > 1;

INSERT INTO inventory_migration_checks (positive_quantities, quantities_fit_integer)
SELECT NOT EXISTS (SELECT 1 FROM cart_item WHERE quantity IS NULL OR quantity <= 0),
       NOT EXISTS (SELECT 1 FROM duplicate_cart_lines WHERE total_quantity > 2147483647);

UPDATE cart_item AS item
SET quantity = duplicates.total_quantity::integer
FROM duplicate_cart_lines AS duplicates
WHERE item.id = duplicates.retained_id;

DELETE FROM cart_item AS item
USING duplicate_cart_lines AS duplicates
WHERE item.cart_id = duplicates.cart_id
  AND item.product_id = duplicates.product_id
  AND item.id <> duplicates.retained_id;

CREATE UNIQUE INDEX IF NOT EXISTS uk_cart_item_cart_product
ON cart_item (cart_id, product_id);

INSERT INTO inventory_migration_checks (expected_index)
SELECT EXISTS (
    SELECT 1
    FROM pg_index AS i
    JOIN pg_class AS t ON t.oid = i.indrelid
    JOIN pg_class AS idx ON idx.oid = i.indexrelid
    JOIN pg_am AS am ON am.oid = idx.relam
    WHERE t.oid = 'cart_item'::regclass
      AND idx.relname = 'uk_cart_item_cart_product'
      AND am.amname = 'btree'
      AND i.indisunique AND i.indisvalid AND i.indisready AND i.indislive AND i.indimmediate
      AND i.indpred IS NULL AND i.indexprs IS NULL AND i.indnatts = 2
      AND pg_get_indexdef(i.indexrelid, 1, false) = 'cart_id'
      AND pg_get_indexdef(i.indexrelid, 2, false) = 'product_id'
);

COMMIT;
