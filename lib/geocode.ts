export class GeocodeError extends Error {
  constructor(message: string, readonly status = 500) {
    super(message)
  }
}

type MapboxFeature = {
  center?: [number, number]
  place_name?: string
}

export async function geocodeLocation(query: string) {
  const token = process.env.MAPBOX_TOKEN ?? process.env.NEXT_PUBLIC_MAPBOX_TOKEN
  if (!token) throw new GeocodeError("Missing Mapbox token")

  const url = new URL(`https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(query)}.json`)
  url.searchParams.set("access_token", token)
  url.searchParams.set("limit", "1")

  const response = await fetch(url)
  if (!response.ok) {
    throw new GeocodeError("Could not geocode destination", response.status)
  }

  const data = await response.json()
  const feature = data.features?.[0] as MapboxFeature | undefined
  if (!feature?.center) throw new GeocodeError("Destination not found", 404)

  return {
    longitude: feature.center[0],
    latitude: feature.center[1],
    label: feature.place_name ?? query,
  }
}
