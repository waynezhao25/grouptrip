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
