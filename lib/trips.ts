import sql from "@/lib/db"

export async function ensureTripsUserColumn() {
  await sql`
    ALTER TABLE trips
    ADD COLUMN IF NOT EXISTS user_id text
  `

  await sql`
    CREATE INDEX IF NOT EXISTS trips_user_id_created_at_idx
    ON trips (user_id, created_at DESC)
  `
}
