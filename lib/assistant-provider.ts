import { getOpenAIClient } from "@/lib/openai"

export type AssistantChatMessage = {
  role: "user" | "assistant"
  content: string
}

export type AssistantPlan = {
  message: string
  searches: Array<{
    term: string
    reason: string
  }>
}

export type TripIdea = {
  name: string
  destination: string
  startDate: string
  summary: string
  priorities: string[]
}

export type TripIdeasResponse = {
  message: string
  ideas: TripIdea[]
}

type CreatePlanInput = {
  instructions: string
  history: AssistantChatMessage[]
  userMessage: string
}

type DestinationDescriptionInput = {
  name: string
  tripDestination: string
  existingDescription: string | null
  referenceText: string
}

type CreateTripIdeasInput = {
  userMessage: string
}

const planSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    message: { type: "string" },
    searches: {
      type: "array",
      maxItems: 4,
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          term: { type: "string" },
          reason: { type: "string" },
        },
        required: ["term", "reason"],
      },
    },
  },
  required: ["message", "searches"],
} as const

const tripIdeasSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    message: { type: "string" },
    ideas: {
      type: "array",
      minItems: 2,
      maxItems: 2,
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          name: { type: "string" },
          destination: { type: "string" },
          startDate: { type: "string" },
          summary: { type: "string" },
          priorities: {
            type: "array",
            minItems: 2,
            maxItems: 3,
            items: { type: "string" },
          },
        },
        required: ["name", "destination", "startDate", "summary", "priorities"],
      },
    },
  },
  required: ["message", "ideas"],
} as const

export class AssistantProviderError extends Error {}

export function getAssistantProviderName() {
  return (process.env.ASSISTANT_PROVIDER ?? "ollama").toLowerCase()
}

export function getAssistantModelName() {
  return getAssistantProviderName() === "openai"
    ? process.env.OPENAI_MODEL ?? "gpt-5.5"
    : process.env.OLLAMA_MODEL ?? "qwen3:4b"
}

function parsePlan(content: string): AssistantPlan {
  const parsed = JSON.parse(content) as AssistantPlan

  if (typeof parsed.message !== "string" || !Array.isArray(parsed.searches)) {
    throw new AssistantProviderError("The assistant returned an invalid response.")
  }

  return {
    message: parsed.message,
    searches: parsed.searches
      .filter(search => typeof search?.term === "string" && typeof search?.reason === "string")
      .slice(0, 4),
  }
}

function parseTripIdeas(content: string): TripIdeasResponse {
  const parsed = JSON.parse(content) as TripIdeasResponse

  if (typeof parsed.message !== "string" || !Array.isArray(parsed.ideas)) {
    throw new AssistantProviderError("The assistant returned invalid trip ideas.")
  }

  return {
    message: parsed.message,
    ideas: parsed.ideas
      .filter(idea =>
        typeof idea?.name === "string" &&
        typeof idea?.destination === "string" &&
        typeof idea?.startDate === "string" &&
        typeof idea?.summary === "string" &&
        Array.isArray(idea?.priorities),
      )
      .slice(0, 2)
      .map(idea => ({
        name: idea.name,
        destination: idea.destination,
        startDate: idea.startDate,
        summary: idea.summary,
        priorities: idea.priorities.filter(priority => typeof priority === "string").slice(0, 3),
      })),
  }
}

function tripIdeasInstructions() {
  const fallbackDate = new Date()
  fallbackDate.setDate(fallbackDate.getDate() + 30)

  return `You quickly help users choose a first trip to create.
Return exactly two distinct, realistic location ideas based on the user's trip preferences.
Each idea needs a short location name, a specific city or region, an ISO date in YYYY-MM-DD format, a short two-sentence summary, and two or three short priorities.
If the user does not provide dates, use dates around ${fallbackDate.toISOString().slice(0, 10)}.
Keep the top-level message under 16 words. If the user is vague, make the two ideas meaningfully different.
Do not invent prices, hotel names, exact schedules, or claims that require live availability.`
}

async function createOpenAIPlan({ instructions, history, userMessage }: CreatePlanInput) {
  const client = getOpenAIClient()
  if (!client) {
    throw new AssistantProviderError("Add OPENAI_API_KEY to .env.local to use the OpenAI provider.")
  }

  const response = await client.responses.create({
    model: getAssistantModelName(),
    instructions,
    input: [...history, { role: "user" as const, content: userMessage }],
    max_output_tokens: 500,
    text: {
      verbosity: "low",
      format: {
        type: "json_schema",
        name: "trip_assistant_plan",
        strict: true,
        schema: planSchema,
      },
    },
  })

  return parsePlan(response.output_text)
}

async function createOllamaPlan({ instructions, history, userMessage }: CreatePlanInput) {
  const baseUrl = process.env.OLLAMA_BASE_URL ?? "http://127.0.0.1:11434"
  const model = getAssistantModelName()

  let response: Response
  try {
    response = await fetch(`${baseUrl.replace(/\/$/, "")}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        stream: false,
        think: false,
        format: planSchema,
        messages: [
          { role: "system", content: instructions },
          ...history,
          { role: "user", content: userMessage },
        ],
        options: { temperature: 0.3 },
      }),
    })
  } catch {
    throw new AssistantProviderError(
      "Ollama is not running. Start Ollama, then refresh this page.",
    )
  }

  if (!response.ok) {
    const details = await response.text()
    if (response.status === 404 || details.toLowerCase().includes("model")) {
      throw new AssistantProviderError(`Ollama model ${model} is missing. Run: ollama pull ${model}`)
    }
    throw new AssistantProviderError("Ollama could not generate a response.")
  }

  const data = (await response.json()) as { message?: { content?: string } }
  if (!data.message?.content) {
    throw new AssistantProviderError("Ollama returned an empty response.")
  }

  return parsePlan(data.message.content)
}

async function createOpenAITripIdeas({ userMessage }: CreateTripIdeasInput) {
  const client = getOpenAIClient()
  if (!client) {
    throw new AssistantProviderError("Add OPENAI_API_KEY to .env.local to use the OpenAI provider.")
  }

  const response = await client.responses.create({
    model: getAssistantModelName(),
    instructions: tripIdeasInstructions(),
    input: userMessage,
    max_output_tokens: 400,
    text: {
      verbosity: "low",
      format: {
        type: "json_schema",
        name: "trip_ideas",
        strict: true,
        schema: tripIdeasSchema,
      },
    },
  })

  return parseTripIdeas(response.output_text)
}

async function createOllamaTripIdeas({ userMessage }: CreateTripIdeasInput) {
  const baseUrl = process.env.OLLAMA_BASE_URL ?? "http://127.0.0.1:11434"
  const model = getAssistantModelName()

  let response: Response
  try {
    response = await fetch(`${baseUrl.replace(/\/$/, "")}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        stream: false,
        think: false,
        format: tripIdeasSchema,
        messages: [
          { role: "system", content: tripIdeasInstructions() },
          { role: "user", content: userMessage },
        ],
        keep_alive: "15m",
        options: {
          temperature: 0.35,
          num_ctx: 2048,
          num_predict: 320,
        },
      }),
    })
  } catch {
    throw new AssistantProviderError("Ollama is not running. Start Ollama, then try again.")
  }

  if (!response.ok) {
    const details = await response.text()
    if (response.status === 404 || details.toLowerCase().includes("model")) {
      throw new AssistantProviderError(`Ollama model ${model} is missing. Run: ollama pull ${model}`)
    }
    throw new AssistantProviderError("Ollama could not generate trip ideas.")
  }

  const data = (await response.json()) as { message?: { content?: string } }
  if (!data.message?.content) {
    throw new AssistantProviderError("Ollama returned an empty response.")
  }

  return parseTripIdeas(data.message.content)
}

function destinationDescriptionPrompt({
  name,
  tripDestination,
  existingDescription,
  referenceText,
}: DestinationDescriptionInput) {
  return `Write a useful 120 to 180 word description of this destination for someone planning a trip.

Destination name: ${name}
Trip location: ${tripDestination}
Planner note: ${existingDescription || "None"}
Verified reference text: ${referenceText || "No reference text was found."}

Use only the supplied information. Explain what makes the stop appealing and how it might fit into a day, but do not invent history, facilities, prices, opening hours, accessibility, or travel times. If reference text is unavailable, keep the description general and clearly avoid factual claims. Return plain text in two short paragraphs.`
}

function cleanDestinationDescription(content: string) {
  const afterThinking = content.includes("</think>") ? content.split("</think>").at(-1) ?? content : content
  return afterThinking.replace(/<think>[\s\S]*?<\/think>/gi, "").trim()
}

export async function generateDestinationDescription(input: DestinationDescriptionInput) {
  const provider = getAssistantProviderName()
  const prompt = destinationDescriptionPrompt(input)

  if (provider === "openai") {
    const client = getOpenAIClient()
    if (!client) {
      throw new AssistantProviderError("Add OPENAI_API_KEY to .env.local to use the OpenAI provider.")
    }

    const response = await client.responses.create({
      model: getAssistantModelName(),
      instructions: "You write concise, grounded destination descriptions for a trip-planning app.",
      input: prompt,
      max_output_tokens: 350,
      text: { verbosity: "low" },
    })

    const description = cleanDestinationDescription(response.output_text)
    if (!description) {
      throw new AssistantProviderError("The assistant returned an empty destination description.")
    }

    return description
  }

  if (provider !== "ollama") {
    throw new AssistantProviderError(`Unknown assistant provider: ${provider}`)
  }

  const baseUrl = process.env.OLLAMA_BASE_URL ?? "http://127.0.0.1:11434"
  const model = getAssistantModelName()
  let response: Response

  try {
    response = await fetch(`${baseUrl.replace(/\/$/, "")}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        stream: false,
        think: false,
        messages: [
          { role: "system", content: "You write concise, grounded destination descriptions for a trip-planning app." },
          { role: "user", content: prompt },
        ],
        options: { temperature: 0.2 },
      }),
    })
  } catch {
    throw new AssistantProviderError("Ollama is not running. Start Ollama, then try again.")
  }

  if (!response.ok) {
    const details = await response.text()
    if (response.status === 404 || details.toLowerCase().includes("model")) {
      throw new AssistantProviderError(`Ollama model ${model} is missing. Run: ollama pull ${model}`)
    }
    throw new AssistantProviderError("Ollama could not describe this destination.")
  }

  const data = (await response.json()) as { message?: { content?: string } }
  const description = cleanDestinationDescription(data.message?.content ?? "")
  if (!description) {
    throw new AssistantProviderError("Ollama returned an empty destination description.")
  }

  return description
}

export async function createAssistantPlan(input: CreatePlanInput) {
  const provider = getAssistantProviderName()

  if (provider === "openai") return createOpenAIPlan(input)
  if (provider === "ollama") return createOllamaPlan(input)

  throw new AssistantProviderError(`Unknown assistant provider: ${provider}`)
}

export async function createTripIdeas(input: CreateTripIdeasInput) {
  const provider = getAssistantProviderName()

  if (provider === "openai") return createOpenAITripIdeas(input)
  if (provider === "ollama") return createOllamaTripIdeas(input)

  throw new AssistantProviderError(`Unknown assistant provider: ${provider}`)
}

export async function warmAssistant() {
  if (getAssistantProviderName() !== "ollama") return

  const baseUrl = process.env.OLLAMA_BASE_URL ?? "http://127.0.0.1:11434"

  try {
    await fetch(`${baseUrl.replace(/\/$/, "")}/api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: getAssistantModelName(),
        prompt: "",
        stream: false,
        keep_alive: "15m",
      }),
    })
  } catch {
    // The regular chat request reports a useful error if Ollama is unavailable.
  }
}
