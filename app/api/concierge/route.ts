import { NextResponse } from "next/server"

type ConciergeRequest = {
  destination?: string
  priority?: string
  group?: string
  pace?: string
  interests?: string[]
}

type MapboxFeature = {
  geometry?: {
    coordinates?: [number, number]
  }
  properties?: {
    mapbox_id?: string
    name?: string
    full_address?: string
    place_formatted?: string
    poi_category?: string[]
  }
}

type Suggestion = {
  id: string
  name: string
  address: string
  category: string
  reason: string
  longitude: number
  latitude: number
}

const prioritySearches: Record<string, string[]> = {
  business: ["coffee shop", "coworking space", "restaurant"],
  exploration: ["museum", "landmark", "restaurant"],
  family: ["playground", "park", "museum"],
  relaxation: ["spa", "park", "cafe"],
}

const interestSearches: Record<string, string> = {
  food: "restaurant",
  culture: "museum",
  outdoors: "park",
  nightlife: "live music",
  shopping: "shopping",
  wellness: "spa",
}

function recommendationReason(priority: string, group: string, pace: string, category: string) {
  const groupText = group === "solo" ? "a solo trip" : `traveling with ${group}`
  return `This ${category.toLowerCase()} fits ${groupText}, with your ${pace.toLowerCase()} pace and ${priority.toLowerCase()} priorities in mind.`
}

function distanceInKilometers(origin: [number, number], destination: [number, number]) {
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180
  const [originLongitude, originLatitude] = origin
  const [destinationLongitude, destinationLatitude] = destination
  const latitudeDelta = toRadians(destinationLatitude - originLatitude)
  const longitudeDelta = toRadians(destinationLongitude - originLongitude)
  const a =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(toRadians(originLatitude)) *
      Math.cos(toRadians(destinationLatitude)) *
      Math.sin(longitudeDelta / 2) ** 2

  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as ConciergeRequest
    const destination = body.destination?.trim()
    const priority = body.priority?.trim().toLowerCase()
    const group = body.group?.trim().toLowerCase()
    const pace = body.pace?.trim().toLowerCase()
    const interests = Array.isArray(body.interests)
      ? body.interests.filter((interest): interest is string => typeof interest === "string")
      : []
    const token = process.env.MAPBOX_TOKEN ?? process.env.NEXT_PUBLIC_MAPBOX_TOKEN

    if (!destination || !priority || !group || !pace) {
      return NextResponse.json({ error: "Complete the trip preferences first" }, { status: 400 })
    }

    if (!token) {
      return NextResponse.json({ error: "Missing Mapbox token" }, { status: 500 })
    }

    const geocodeUrl = new URL(
      `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(destination)}.json`,
    )
    geocodeUrl.searchParams.set("access_token", token)
    geocodeUrl.searchParams.set("limit", "1")

    const geocodeResponse = await fetch(geocodeUrl)
    const geocodeData = geocodeResponse.ok ? await geocodeResponse.json() : null
    const center = geocodeData?.features?.[0]?.center as [number, number] | undefined

    if (!center) {
      return NextResponse.json({ error: "Could not locate this trip destination" }, { status: 404 })
    }

    const searchTerms = [
      ...interests.map(interest => interestSearches[interest.toLowerCase()]).filter(Boolean),
      ...(prioritySearches[priority] ?? prioritySearches.exploration),
    ].filter((term, index, terms) => terms.indexOf(term) === index).slice(0, 4)

    const placeResults = await Promise.all(
      searchTerms.map(async term => {
        const searchUrl = new URL("https://api.mapbox.com/search/searchbox/v1/forward")
        searchUrl.searchParams.set("q", term)
        searchUrl.searchParams.set("access_token", token)
        searchUrl.searchParams.set("proximity", center.join(","))
        searchUrl.searchParams.set(
          "bbox",
          [center[0] - 0.75, center[1] - 0.75, center[0] + 0.75, center[1] + 0.75].join(","),
        )
        searchUrl.searchParams.set("types", "poi")
        searchUrl.searchParams.set("limit", "2")
        searchUrl.searchParams.set("language", "en")

        const response = await fetch(searchUrl)
        if (!response.ok) return []

        const data = await response.json()
        return ((data.features ?? []) as MapboxFeature[]).map(feature => ({ feature, term }))
      }),
    )

    const seen = new Set<string>()
    const suggestions: Suggestion[] = []

    for (const { feature, term } of placeResults.flat()) {
      const coordinates = feature.geometry?.coordinates
      const name = feature.properties?.name
      if (!coordinates || !name || distanceInKilometers(center, coordinates) > 80) continue

      const id = feature.properties?.mapbox_id ?? `${coordinates[0]}-${coordinates[1]}`
      if (seen.has(id)) continue
      seen.add(id)

      const category = feature.properties?.poi_category?.[0] ?? term
      suggestions.push({
        id,
        name,
        address: feature.properties?.full_address ?? feature.properties?.place_formatted ?? destination,
        category,
        reason: recommendationReason(priority, group, pace, category),
        longitude: coordinates[0],
        latitude: coordinates[1],
      })
    }

    return NextResponse.json({
      message:
        suggestions.length > 0
          ? `I found ${suggestions.length} places around ${destination} that match your trip.`
          : `I could not find a strong match yet. Try changing one of your interests.`,
      suggestions: suggestions.slice(0, 6),
    })
  } catch {
    return NextResponse.json({ error: "Could not create recommendations" }, { status: 500 })
  }
}
