import sql from "@/lib/db"
import { requireUser } from "@/lib/auth"
import { ensureTripsUserColumn } from "@/lib/trips"
import { NextResponse } from "next/server"

async function ensureCollaboratorsTable() {
  await sql`
    CREATE TABLE IF NOT EXISTS trip_collaborators (
      id uuid PRIMARY KEY,
      trip_id integer NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
      name text NOT NULL,
      email text NOT NULL,
      role text NOT NULL DEFAULT 'Planner',
      status text NOT NULL DEFAULT 'Invited',
      created_at timestamptz NOT NULL DEFAULT now()
    )
  `
}

export async function GET(request: Request) {
  const { user, response } = await requireUser()
  if (response) return response

  const { searchParams } = new URL(request.url)
  const tripId = searchParams.get("tripId")

  if (!tripId) {
    return NextResponse.json({ error: "Missing tripId" }, { status: 400 })
  }

  await ensureTripsUserColumn()
  await ensureCollaboratorsTable()

  const collaborators = await sql`
    SELECT trip_collaborators.*
    FROM trip_collaborators
    JOIN trips ON trips.id = trip_collaborators.trip_id
    WHERE trip_collaborators.trip_id = ${tripId}
      AND trips.user_id = ${user.id}
    ORDER BY trip_collaborators.created_at ASC
  `

  return NextResponse.json(collaborators)
}

export async function POST(request: Request) {
  const { user, response } = await requireUser()
  if (response) return response

  const body = await request.json()
  const { tripId, name, email, role } = body

  if (!tripId || !name || !email) {
    return NextResponse.json({ error: "Missing fields" }, { status: 400 })
  }

  await ensureTripsUserColumn()
  await ensureCollaboratorsTable()

  const [trip] = await sql`
    SELECT id FROM trips WHERE id = ${tripId} AND user_id = ${user.id}
  `

  if (!trip) {
    return NextResponse.json({ error: "Trip not found" }, { status: 404 })
  }

  const [collaborator] = await sql`
    INSERT INTO trip_collaborators (id, trip_id, name, email, role)
    VALUES (${crypto.randomUUID()}, ${tripId}, ${name}, ${email}, ${role || "Planner"})
    RETURNING *
  `

  return NextResponse.json(collaborator)
}

export async function DELETE(request: Request) {
  const { user, response } = await requireUser()
  if (response) return response

  const { searchParams } = new URL(request.url)
  const id = searchParams.get("id")

  if (!id) {
    return NextResponse.json({ error: "Missing id" }, { status: 400 })
  }

  await ensureTripsUserColumn()
  await ensureCollaboratorsTable()

  await sql`
    DELETE FROM trip_collaborators
    USING trips
    WHERE trip_collaborators.trip_id = trips.id
      AND trip_collaborators.id = ${id}
      AND trips.user_id = ${user.id}
  `

  return NextResponse.json({ success: true })
}
