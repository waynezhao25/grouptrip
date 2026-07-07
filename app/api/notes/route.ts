import sql from "@/lib/db"
import { requireUser } from "@/lib/auth"
import { ensureTripsUserColumn } from "@/lib/trips"
import { NextResponse } from "next/server"

export async function GET(request: Request) {
  const { user, response } = await requireUser()
  if (response) return response

  const { searchParams } = new URL(request.url)
  const tripId = searchParams.get("tripId")

  await ensureTripsUserColumn()

  const notes = await sql`
    SELECT notes.*
    FROM notes
    JOIN trips ON trips.id = notes.trip_id
    WHERE notes.trip_id = ${tripId}
      AND trips.user_id = ${user.id}
    ORDER BY notes.created_at ASC
  `
  return NextResponse.json(notes)
}

export async function POST(request: Request) {
  const { user, response } = await requireUser()
  if (response) return response

  const body = await request.json()
  const { tripId, text, destinationId } = body

  if (!tripId || !text) {
    return NextResponse.json({ error: "Missing fields" }, { status: 400 })
  }

  await ensureTripsUserColumn()

  const [trip] = await sql`
    SELECT id FROM trips WHERE id = ${tripId} AND user_id = ${user.id}
  `

  if (!trip) {
    return NextResponse.json({ error: "Trip not found" }, { status: 404 })
  }

  const [note] = await sql`
    INSERT INTO notes (trip_id, text, destination_id)
    VALUES (${tripId}, ${text}, ${destinationId ?? null})
    RETURNING *
  `
  return NextResponse.json(note)
}
