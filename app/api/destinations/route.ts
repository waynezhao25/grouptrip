import sql from "@/lib/db"
import { requireUser } from "@/lib/auth"
import { ensureDestinationFields } from "@/lib/destinations"
import { ensureTripsUserColumn } from "@/lib/trips"
import { NextResponse } from "next/server"

export async function DELETE(request: Request) {
  const { user, response } = await requireUser()
  if (response) return response

  const { searchParams } = new URL(request.url)
  const id = searchParams.get("id")

  await ensureTripsUserColumn()

  await sql`
    DELETE FROM destinations
    USING trips
    WHERE destinations.trip_id = trips.id
      AND destinations.id = ${id}
      AND trips.user_id = ${user.id}
  `
  return NextResponse.json({ success: true })
}

export async function GET(request: Request) {
  const { user, response } = await requireUser()
  if (response) return response

  const { searchParams } = new URL(request.url)
  const tripId = searchParams.get("tripId")

  await ensureTripsUserColumn()
  await ensureDestinationFields()

  const destinations = await sql`
    SELECT destinations.*
    FROM destinations
    JOIN trips ON trips.id = destinations.trip_id
    WHERE destinations.trip_id = ${tripId}
      AND trips.user_id = ${user.id}
    ORDER BY destinations.position ASC, destinations.created_at ASC
  `
  return NextResponse.json(destinations)
}

export async function POST(request: Request) {
  const { user, response } = await requireUser()
  if (response) return response

  const body = await request.json()
  const { tripId, name, longitude, latitude, description } = body

  if (!tripId || !name || longitude === undefined || latitude === undefined) {
    return NextResponse.json({ error: "Missing fields" }, { status: 400 })
  }

  await ensureTripsUserColumn()
  await ensureDestinationFields()

  const [trip] = await sql`
    SELECT id FROM trips WHERE id = ${tripId} AND user_id = ${user.id}
  `

  if (!trip) {
    return NextResponse.json({ error: "Trip not found" }, { status: 404 })
  }

  const [{ nextPosition }] = await sql<{ nextPosition: number }[]>`
    SELECT COALESCE(MAX(position), 0) + 1 AS "nextPosition"
    FROM destinations
    WHERE trip_id = ${tripId}
  `

  const [destination] = await sql`
    INSERT INTO destinations (trip_id, name, longitude, latitude, description, position)
    VALUES (${tripId}, ${name}, ${longitude}, ${latitude}, ${description || null}, ${nextPosition})
    RETURNING *
  `
  return NextResponse.json(destination)
}

export async function PATCH(request: Request) {
  const { user, response } = await requireUser()
  if (response) return response

  const body = await request.json()
  const { tripId, id, description, destinationIds } = body

  await ensureTripsUserColumn()
  await ensureDestinationFields()

  if (tripId && Array.isArray(destinationIds)) {
    await Promise.all(
      destinationIds.map((destinationId, index) => sql`
        UPDATE destinations
        SET position = ${index + 1}
        FROM trips
        WHERE destinations.id = ${destinationId}
          AND destinations.trip_id = trips.id
          AND destinations.trip_id = ${tripId}
          AND trips.user_id = ${user.id}
      `),
    )

    return NextResponse.json({ success: true })
  }

  if (id && typeof description === "string") {
    const [destination] = await sql`
      UPDATE destinations
      SET description = ${description.trim() || null}
      FROM trips
      WHERE destinations.trip_id = trips.id
        AND destinations.id = ${id}
        AND trips.user_id = ${user.id}
      RETURNING *
    `

    return NextResponse.json(destination)
  }

  return NextResponse.json({ error: "Missing update fields" }, { status: 400 })
}
