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

export type PlaceSuggestion = {
  id: string
  name: string
  address: string
  category: string
  reason: string
  longitude: number
  latitude: number
}

export type PlaceSearch = {
  term: string
  reason: string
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

function isAccommodationResult(feature: MapboxFeature, searchTerm: string) {
  const lodgingPattern = /\b(hotel|hostel|lodging|resort|apartment|villa|accommodation|guesthouse)\b/i
  if (lodgingPattern.test(searchTerm)) return false

  const searchableText = [
    feature.properties?.name,
    ...(feature.properties?.poi_category ?? []),
  ].join(" ")

  return lodgingPattern.test(searchableText)
}

export async function findNearbyPlaces(destination: string, searches: PlaceSearch[]) {
  const token = process.env.MAPBOX_TOKEN ?? process.env.NEXT_PUBLIC_MAPBOX_TOKEN
  if (!token || searches.length === 0) return []

  const geocodeUrl = new URL(
    `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(destination)}.json`,
  )
  geocodeUrl.searchParams.set("access_token", token)
  geocodeUrl.searchParams.set("limit", "1")

  const geocodeResponse = await fetch(geocodeUrl)
  const geocodeData = geocodeResponse.ok ? await geocodeResponse.json() : null
  const center = geocodeData?.features?.[0]?.center as [number, number] | undefined
  if (!center) return []

  const placeResults = await Promise.all(
    searches.slice(0, 4).map(async search => {
      const searchUrl = new URL("https://api.mapbox.com/search/searchbox/v1/forward")
      searchUrl.searchParams.set("q", search.term)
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
      return ((data.features ?? []) as MapboxFeature[]).map(feature => ({ feature, search }))
    }),
  )

  const seen = new Set<string>()
  const suggestions: PlaceSuggestion[] = []

  for (const { feature, search } of placeResults.flat()) {
    const coordinates = feature.geometry?.coordinates
    const name = feature.properties?.name
    if (
      !coordinates ||
      !name ||
      distanceInKilometers(center, coordinates) > 80 ||
      isAccommodationResult(feature, search.term)
    ) {
      continue
    }

    const mapboxId = feature.properties?.mapbox_id ?? `${coordinates[0]}-${coordinates[1]}`
    if (seen.has(mapboxId)) continue
    seen.add(mapboxId)

    suggestions.push({
      id: mapboxId,
      name,
      address: feature.properties?.full_address ?? feature.properties?.place_formatted ?? destination,
      category: feature.properties?.poi_category?.[0] ?? search.term,
      reason: search.reason,
      longitude: coordinates[0],
      latitude: coordinates[1],
    })
  }

  return suggestions.slice(0, 6)
}
