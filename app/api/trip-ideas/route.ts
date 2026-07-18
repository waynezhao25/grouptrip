import { NextResponse } from "next/server"
import { requireUser } from "@/lib/auth"
import {
  AssistantProviderError,
  createTripIdeas,
  getAssistantModelName,
  getAssistantProviderName,
  warmAssistant,
} from "@/lib/assistant-provider"

const CACHE_TTL_MS = 10 * 60 * 1000
const MAX_CACHE_ENTRIES = 40

type CachedIdeas = {
  expiresAt: number
  result: Awaited<ReturnType<typeof createTripIdeas>>
}

const ideasCache = new Map<string, CachedIdeas>()

function getCacheKey(prompt: string) {
  return prompt.toLocaleLowerCase().replace(/\s+/g, " ").trim()
}

export async function GET() {
  const { response } = await requireUser()
  if (response) return response

  await warmAssistant()
  return new Response(null, { status: 204 })
}

export async function POST(request: Request) {
  try {
    const { response } = await requireUser()
    if (response) return response

    const body = await request.json()
    const prompt = typeof body.prompt === "string" ? body.prompt.trim() : ""

    if (!prompt) {
      return NextResponse.json({ error: "Tell the assistant what kind of trip you want." }, { status: 400 })
    }

    if (prompt.length > 500) {
      return NextResponse.json({ error: "Keep the trip request under 500 characters." }, { status: 400 })
    }

    const cacheKey = getCacheKey(prompt)
    const cached = ideasCache.get(cacheKey)
    const now = Date.now()
    let result = cached && cached.expiresAt > now ? cached.result : null

    if (!result) {
      ideasCache.delete(cacheKey)
      result = await createTripIdeas({ userMessage: prompt })

      if (ideasCache.size >= MAX_CACHE_ENTRIES) {
        const oldestKey = ideasCache.keys().next().value
        if (oldestKey) ideasCache.delete(oldestKey)
      }

      ideasCache.set(cacheKey, { result, expiresAt: now + CACHE_TTL_MS })
    }

    return NextResponse.json({
      ...result,
      provider: getAssistantProviderName(),
      model: getAssistantModelName(),
      cached: Boolean(cached && cached.expiresAt > now),
    })
  } catch (error) {
    console.error("Trip ideas error", error)
    if (error instanceof AssistantProviderError) {
      return NextResponse.json({ error: error.message }, { status: 503 })
    }

    return NextResponse.json({ error: "Could not generate trip ideas right now." }, { status: 500 })
  }
}
