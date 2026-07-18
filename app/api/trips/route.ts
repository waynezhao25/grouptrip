import sql from "@/lib/db"
import { requireUser } from "@/lib/auth"
import { ensureTripsUserColumn } from "@/lib/trips"
import { ensureDestinationFields } from "@/lib/destinations"
import { GeocodeError, geocodeLocation } from "@/lib/geocode"
import { NextResponse } from "next/server"

export async function GET(request: Request) {
  const { user, response } = await requireUser()
  if (response) return response

  const { searchParams } = new URL(request.url)
  const id = searchParams.get("id")
  await ensureTripsUserColumn()

  if (id) {
    const [trip] = await sql`
      SELECT trips.*, COALESCE(json_agg(json_build_object('id', destinations.id, 'name', destinations.name) 
      ORDER BY destinations.position, destinations.created_at) 
      FILTER (WHERE destinations.id IS NOT NULL), '[]') AS destinations
      FROM trips
      LEFT JOIN destinations ON destinations.trip_id = trips.id
      WHERE trips.id = ${id} AND trips.user_id = ${user.id}
      GROUP BY trips.id
    `

    if (!trip) {
      return NextResponse.json({ error: "Trip not found" }, { status: 404 })
    }

    return NextResponse.json(trip)
  }

  const trips = await sql`
      SELECT trips.*, COALESCE(json_agg(json_build_object('id', destinations.id, 'name', destinations.name) 
      ORDER BY destinations.position, destinations.created_at) 
      FILTER (WHERE destinations.id IS NOT NULL), '[]'::json) AS destinations
      FROM trips
      LEFT JOIN destinations ON destinations.trip_id = trips.id
      WHERE trips.user_id = ${user.id}
      GROUP BY trips.id
      ORDER BY trips.created_at DESC
  `
  return NextResponse.json(trips)
}

export async function POST(request: Request) {
  const { user, response } = await requireUser()
  if (response) return response

  const body = await request.json()
  const name = typeof body.name === "string" ? body.name.trim() : ""
  const destination = typeof body.destination === "string" ? body.destination.trim() : ""
  const date = typeof body.date === "string" ? body.date : ""
  const pinDestination = body.pinDestination === true
  const destinationDescription = typeof body.destinationDescription === "string"
    ? body.destinationDescription.trim()
    : ""

  if (!name || !destination || !date) {
    return NextResponse.json({ error: "Missing required fields" }, { status: 400 })
  }

  await ensureTripsUserColumn()

  if (pinDestination) {
    try {
      const location = await geocodeLocation(destination)
      await ensureDestinationFields()

      const created = await sql.begin(async transaction => {
        const [trip] = await transaction`
          INSERT INTO trips (name, destination, date, user_id)
          VALUES (${name}, ${destination}, ${date}, ${user.id})
          RETURNING *
        `
        const [firstDestination] = await transaction`
          INSERT INTO destinations (trip_id, name, longitude, latitude, description, position)
          VALUES (
            ${trip.id},
            ${destination},
            ${location.longitude},
            ${location.latitude},
            ${destinationDescription || null},
            1
          )
          RETURNING id, name
        `

        return { ...trip, destinations: [firstDestination] }
      })

      return NextResponse.json(created)
    } catch (error) {
      if (error instanceof GeocodeError) {
        return NextResponse.json({ error: error.message }, { status: error.status })
      }

      console.error("Suggested trip creation error", error)
      return NextResponse.json({ error: "Could not create this suggested trip." }, { status: 500 })
    }
  }

  const [trip] = await sql`
    INSERT INTO trips (name, destination, date, user_id)
    VALUES (${name}, ${destination}, ${date}, ${user.id})
    RETURNING *
  `
  return NextResponse.json(trip)
}

export async function PATCH(request: Request) {
  const { user, response } = await requireUser()
  if (response) return response

  const body = await request.json()
  const id = body.id
  const name = typeof body.name === "string" ? body.name.trim() : ""

  if (!id || !name){
    return NextResponse.json({ error: "Trip ID and Name are required" }, { status: 400 })
  }

  await ensureTripsUserColumn()

  const [updatedTrip] = await sql`
    UPDATE trips
    SET name = ${name}
    WHERE id = ${id} AND user_id = ${user.id}
    RETURNING *
  `

  if (!updatedTrip) {
    return NextResponse.json(
      { error: "Trip is not found"},
      { status: 404},
    )
  }

  return NextResponse.json(updatedTrip)
}

export async function DELETE(request: Request) {
  const { user, response } = await requireUser()
  if (response) return response

  const { searchParams } = new URL(request.url)
  const id = searchParams.get("id")

  if (!id) {
    return NextResponse.json({ error: "Missing trip ID" }, { status: 400 })
  }

  try {
    await ensureTripsUserColumn()

    const deletedTrip = await sql.begin(async transaction => {
      // Remove dependent rows first because the original schema does not cascade them.
      await transaction`
        DELETE FROM notes
        WHERE trip_id IN (
          SELECT trips.id FROM trips WHERE trips.id = ${id} AND trips.user_id = ${user.id}
        )
      `
      await transaction`
        DELETE FROM destinations
        WHERE trip_id IN (
          SELECT trips.id FROM trips WHERE trips.id = ${id} AND trips.user_id = ${user.id}
        )
      `

      const [deleted] = await transaction`
        DELETE FROM trips
        WHERE id = ${id} AND user_id = ${user.id}
        RETURNING id
      `

      return deleted
    })

    if (!deletedTrip) {
      return NextResponse.json({ error: "Trip not found" }, { status: 404 })
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Trip deletion error", error)
    return NextResponse.json({ error: "Could not delete this trip." }, { status: 500 })
  }
}
