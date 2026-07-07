import { NextResponse } from "next/server"
import { requireUser } from "@/lib/auth"
import sql from "@/lib/db"
import { findNearbyPlaces, PlaceSuggestion } from "@/lib/mapbox-places"
import { ensureTripsUserColumn } from "@/lib/trips"
import {
  AssistantProviderError,
  createAssistantPlan,
  getAssistantModelName,
  getAssistantProviderName,
} from "@/lib/assistant-provider"

type ChatRole = "user" | "assistant"

type ChatMessage = {
  id: string
  role: ChatRole
  content: string
  suggestions: unknown
  created_at: string
}

const outdoorsPattern =
  /\b(outdoor|outdoorsy|nature|natural|hike|hiking|trail|scenic|park|garden|viewpoint)\b/i

function applyReliableThemeSearches(plan: Awaited<ReturnType<typeof createAssistantPlan>>, userMessage: string) {
  if (!outdoorsPattern.test(userMessage)) return plan

  return {
    message: "Here are some outdoorsy places near your trip destination.",
    searches: [
      { term: "park", reason: "A flexible green space for walking, relaxing, or a picnic." },
      { term: "hiking trail", reason: "A nearby route for a more active outdoor stop." },
      { term: "nature reserve", reason: "A protected natural area away from the busiest streets." },
      { term: "scenic viewpoint", reason: "An outdoor stop with a memorable view of the area." },
    ],
  }
}

function normalizeSuggestions(value: unknown): PlaceSuggestion[] {
  if (Array.isArray(value)) return value as PlaceSuggestion[]

  if (typeof value === "string") {
    try {
      return normalizeSuggestions(JSON.parse(value))
    } catch {
      return []
    }
  }

  return []
}

async function ensureChatTable() {
  await sql`
    CREATE TABLE IF NOT EXISTS trip_chat_messages (
      id uuid PRIMARY KEY,
      trip_id integer NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
      role text NOT NULL CHECK (role IN ('user', 'assistant')),
      content text NOT NULL,
      suggestions jsonb NOT NULL DEFAULT '[]'::jsonb,
      created_at timestamptz NOT NULL DEFAULT now()
    )
  `
}

export async function GET(request: Request) {
  const { user, response } = await requireUser()
  if (response) return response

  const { searchParams } = new URL(request.url)
  const tripId = searchParams.get("tripId")

  if (!tripId) {
    return NextResponse.json({ error: "Missing tripId" }, { status: 400 })
  }

  await ensureTripsUserColumn()
  await ensureChatTable()
  const rows = await sql<ChatMessage[]>`
    SELECT trip_chat_messages.id, role, content, suggestions, trip_chat_messages.created_at
    FROM trip_chat_messages
    JOIN trips ON trips.id = trip_chat_messages.trip_id
    WHERE trip_chat_messages.trip_id = ${tripId}
      AND trips.user_id = ${user.id}
    ORDER BY trip_chat_messages.created_at ASC
  `
  const messages = rows.map(message => ({
    ...message,
    suggestions: normalizeSuggestions(message.suggestions),
  }))

  return NextResponse.json({
    messages,
    provider: getAssistantProviderName(),
    model: getAssistantModelName(),
  })
}

export async function POST(request: Request) {
  try {
    const { user, response } = await requireUser()
    if (response) return response

    const body = await request.json()
    const tripId = body.tripId
    const userMessage = typeof body.message === "string" ? body.message.trim() : ""

    if (!tripId || !userMessage) {
      return NextResponse.json({ error: "Missing trip or message" }, { status: 400 })
    }

    await ensureTripsUserColumn()
    await ensureChatTable()

    const [trip] = await sql<{ destination: string; name: string }[]>`
      SELECT name, destination FROM trips WHERE id = ${tripId} AND user_id = ${user.id}
    `
    if (!trip) {
      return NextResponse.json({ error: "Trip not found" }, { status: 404 })
    }

    const existingDestinations = await sql<{ name: string }[]>`
      SELECT destinations.name
      FROM destinations
      JOIN trips ON trips.id = destinations.trip_id
      WHERE destinations.trip_id = ${tripId}
        AND trips.user_id = ${user.id}
      ORDER BY destinations.created_at ASC
    `
    const history = await sql<{ role: ChatRole; content: string }[]>`
      SELECT trip_chat_messages.role, trip_chat_messages.content
      FROM trip_chat_messages
      JOIN trips ON trips.id = trip_chat_messages.trip_id
      WHERE trip_chat_messages.trip_id = ${tripId}
        AND trips.user_id = ${user.id}
      ORDER BY trip_chat_messages.created_at DESC
      LIMIT 12
    `

    const generatedPlan = await createAssistantPlan({
      instructions: `You are a concise, friendly trip-planning assistant for a trip named "${trip.name}" to ${trip.destination}.
Treat any stated interest or theme, including outdoors, food, culture, nightlife, family, or business, as a request for place suggestions. Do not ask a follow-up question when a theme is already provided. For suggestions, produce up to four Mapbox category search terms of one to three words, such as "park", "hiking trail", "museum", or "coffee shop". Do not include the city name or subjective phrases such as "family-friendly" in a search term. Explain briefly why each category fits. Do not invent place names, addresses, opening hours, prices, or coordinates. The server will verify places through Mapbox. Existing itinerary: ${existingDestinations.map(item => item.name).join(", ") || "No places yet"}.`,
      history: history.reverse(),
      userMessage,
    })
    const plan = applyReliableThemeSearches(generatedPlan, userMessage)

    const userMessageId = crypto.randomUUID()
    await sql`
      INSERT INTO trip_chat_messages (id, trip_id, role, content)
      VALUES (${userMessageId}, ${tripId}, 'user', ${userMessage})
    `

    const suggestions = await findNearbyPlaces(trip.destination, plan.searches)
    const assistantMessageId = crypto.randomUUID()

    await sql`
      INSERT INTO trip_chat_messages (id, trip_id, role, content, suggestions)
      VALUES (
        ${assistantMessageId},
        ${tripId},
        'assistant',
        ${plan.message},
        ${sql.json(suggestions)}
      )
    `

    return NextResponse.json({
      userMessage: {
        id: userMessageId,
        role: "user",
        content: userMessage,
        suggestions: [],
      },
      assistantMessage: {
        id: assistantMessageId,
        role: "assistant",
        content: plan.message,
        suggestions,
      },
    })
  } catch (error) {
    console.error("Trip assistant error", error)
    if (error instanceof AssistantProviderError) {
      return NextResponse.json({ error: error.message }, { status: 503 })
    }
    return NextResponse.json({ error: "The trip assistant could not respond right now." }, { status: 500 })
  }
}
