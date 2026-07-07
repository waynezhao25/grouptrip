import { NextResponse } from "next/server"

type MapboxFeature = {
  center?: [number, number]
  place_name?: string
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const query = searchParams.get("query")
  const token = process.env.MAPBOX_TOKEN ?? process.env.NEXT_PUBLIC_MAPBOX_TOKEN

  if (!query) {
    return NextResponse.json({ error: "Missing query" }, { status: 400 })
  }

  if (!token) {
    return NextResponse.json({ error: "Missing Mapbox token" }, { status: 500 })
  }

  const url = new URL(`https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(query)}.json`)
  url.searchParams.set("access_token", token)
  url.searchParams.set("limit", "1")

  const response = await fetch(url)

  if (!response.ok) {
    return NextResponse.json({ error: "Could not geocode destination" }, { status: response.status })
  }

  const data = await response.json()
  const feature = data.features?.[0] as MapboxFeature | undefined

  if (!feature?.center) {
    return NextResponse.json({ error: "Destination not found" }, { status: 404 })
  }

  const [longitude, latitude] = feature.center

  return NextResponse.json({
    longitude,
    latitude,
    label: feature.place_name ?? query,
  })
}
