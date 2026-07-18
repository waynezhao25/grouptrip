import { NextResponse } from "next/server"
import { GeocodeError, geocodeLocation } from "@/lib/geocode"

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const query = searchParams.get("query")

  if (!query) {
    return NextResponse.json({ error: "Missing query" }, { status: 400 })
  }

  try {
    return NextResponse.json(await geocodeLocation(query))
  } catch (error) {
    if (error instanceof GeocodeError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }

    return NextResponse.json({ error: "Could not geocode destination" }, { status: 500 })
  }
}
