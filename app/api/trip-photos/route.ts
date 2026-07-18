import { NextResponse } from "next/server"
import { requireUser } from "@/lib/auth"
import { findWikimediaPlacePhotos } from "@/lib/wikimedia"

export async function GET(request: Request) {
  try {
    const { response } = await requireUser()
    if (response) return response

    const destination = new URL(request.url).searchParams.get("destination")?.trim() ?? ""
    if (!destination) {
      return NextResponse.json({ error: "A destination is required." }, { status: 400 })
    }

    if (destination.length > 120) {
      return NextResponse.json({ error: "The destination is too long." }, { status: 400 })
    }

    const photos = await findWikimediaPlacePhotos(destination)
    return NextResponse.json({ photos })
  } catch (error) {
    console.error("Trip photo search error", error)
    return NextResponse.json({ error: "Could not find destination photos right now." }, { status: 500 })
  }
}
