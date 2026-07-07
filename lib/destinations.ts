import sql from "@/lib/db"

export async function ensureDestinationFields() {
  await sql`ALTER TABLE destinations ADD COLUMN IF NOT EXISTS description text`
  await sql`ALTER TABLE destinations ADD COLUMN IF NOT EXISTS position integer`
  await sql`ALTER TABLE destinations ADD COLUMN IF NOT EXISTS image_url text`
  await sql`ALTER TABLE destinations ADD COLUMN IF NOT EXISTS image_attribution text`
  await sql`ALTER TABLE destinations ADD COLUMN IF NOT EXISTS image_source_url text`
  await sql`ALTER TABLE destinations ADD COLUMN IF NOT EXISTS long_description text`
  await sql`ALTER TABLE destinations ADD COLUMN IF NOT EXISTS details_generated_at timestamptz`
  await sql`
    WITH ranked AS (
      SELECT id, ROW_NUMBER() OVER (PARTITION BY trip_id ORDER BY created_at ASC, id ASC) AS position
      FROM destinations
    )
    UPDATE destinations
    SET position = ranked.position
    FROM ranked
    WHERE destinations.id = ranked.id
      AND destinations.position IS NULL
  `
}
