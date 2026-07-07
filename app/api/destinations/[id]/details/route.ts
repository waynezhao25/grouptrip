import { NextResponse } from "next/server"
import { requireUser } from "@/lib/auth"
import sql from "@/lib/db"
import { AssistantProviderError, generateDestinationDescription } from "@/lib/assistant-provider"
import { ensureDestinationFields } from "@/lib/destinations"
import { ensureTripsUserColumn } from "@/lib/trips"
import { findWikimediaPlaceDetails } from "@/lib/wikimedia"

type DestinationRow = {
  id: string | number
  name: string
  description: string | null
  trip_destination: string
  image_url: string | null
  image_attribution: string | null
  image_source_url: string | null
  long_description: string | null
  details_generated_at: string | null
}

function destinationDetails(destination: DestinationRow) {
  return {
    imageUrl: destination.image_url,
    imageAttribution: destination.image_attribution,
    imageSourceUrl: destination.image_source_url,
    longDescription: destination.long_description,
    generatedAt: destination.details_generated_at,
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { user, response } = await requireUser()
    if (response) return response

    const { id } = await params
    await ensureTripsUserColumn()
    await ensureDestinationFields()

    const [destination] = await sql<DestinationRow[]>`
      SELECT
        destinations.id,
        destinations.name,
        destinations.description,
        trips.destination AS trip_destination,
        destinations.image_url,
        destinations.image_attribution,
        destinations.image_source_url,
        destinations.long_description,
        destinations.details_generated_at
      FROM destinations
      JOIN trips ON trips.id = destinations.trip_id
      WHERE destinations.id = ${id}
        AND trips.user_id = ${user.id}
    `

    if (!destination) {
      return NextResponse.json({ error: "Destination not found" }, { status: 404 })
    }

    const shouldRefresh = new URL(request.url).searchParams.get("refresh") === "true"
    if (destination.details_generated_at && !shouldRefresh) {
      return NextResponse.json(destinationDetails(destination))
    }

    const media = await findWikimediaPlaceDetails(destination.name, destination.trip_destination)
    const longDescription = await generateDestinationDescription({
      name: destination.name,
      tripDestination: destination.trip_destination,
      existingDescription: destination.description,
      referenceText: media.referenceText,
    })

    const [updated] = await sql<DestinationRow[]>`
      UPDATE destinations
      SET
        image_url = ${media.imageUrl},
        image_attribution = ${media.imageAttribution},
        image_source_url = ${media.imageSourceUrl},
        long_description = ${longDescription},
        details_generated_at = now()
      WHERE id = ${id}
      RETURNING
        id,
        name,
        description,
        ${destination.trip_destination}::text AS trip_destination,
        image_url,
        image_attribution,
        image_source_url,
        long_description,
        details_generated_at
    `

    return NextResponse.json(destinationDetails(updated))
  } catch (error) {
    console.error("Destination details error", error)
    if (error instanceof AssistantProviderError) {
      return NextResponse.json({ error: error.message }, { status: 503 })
    }
    return NextResponse.json({ error: "Could not load destination details right now." }, { status: 500 })
  }
}
