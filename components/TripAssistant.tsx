"use client"

import { FormEvent, useEffect, useState } from "react"

type Suggestion = {
  id: string
  name: string
  address: string
  category: string
  reason: string
  longitude: number
  latitude: number
}

type ChatMessage = {
  id: string
  role: "user" | "assistant"
  content: string
  suggestions: Suggestion[]
}

function normalizeMessage(message: ChatMessage): ChatMessage {
  return {
    ...message,
    suggestions: Array.isArray(message.suggestions) ? message.suggestions : [],
  }
}

type Props = {
  tripId: string
  destination: string
  onAddDestination: (name: string, longitude: number, latitude: number, description?: string) => Promise<void>
  onPreview: (longitude: number, latitude: number) => void
}

const starterPrompts = ["Plan a relaxed family day", "Find local food and culture", "Suggest business-friendly places"]

export default function TripAssistant({ tripId, destination, onAddDestination, onPreview }: Props) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [provider, setProvider] = useState("ollama")
  const [model, setModel] = useState("")
  const [input, setInput] = useState("")
  const [isLoadingHistory, setIsLoadingHistory] = useState(true)
  const [isSending, setIsSending] = useState(false)
  const [addingId, setAddingId] = useState<string | null>(null)
  const [addedIds, setAddedIds] = useState<string[]>([])
  const [error, setError] = useState("")

  useEffect(() => {
    fetch(`/api/assistant?tripId=${tripId}`)
      .then(response => (response.ok ? response.json() : []))
      .then(data => {
        const history = Array.isArray(data) ? data : data.messages ?? []
        setMessages(history.map(normalizeMessage))
        if (!Array.isArray(data)) {
          setProvider(data.provider ?? "ollama")
          setModel(data.model ?? "")
        }
      })
      .finally(() => setIsLoadingHistory(false))
  }, [tripId])

  async function sendMessage(event?: FormEvent, prompt?: string) {
    event?.preventDefault()
    const message = (prompt ?? input).trim()
    if (!message || isSending) return

    const optimisticMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: message,
      suggestions: [],
    }
    setMessages(current => [...current, optimisticMessage])
    setInput("")
    setError("")
    setIsSending(true)

    try {
      const response = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tripId, message }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error ?? "The assistant could not respond")

      setMessages(current => [...current, normalizeMessage(data.assistantMessage)])
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The assistant could not respond")
    } finally {
      setIsSending(false)
    }
  }

  async function addSuggestion(suggestion: Suggestion) {
    setAddingId(suggestion.id)
    setError("")

    try {
      await onAddDestination(suggestion.name, suggestion.longitude, suggestion.latitude, suggestion.reason)
      setAddedIds(current => [...current, suggestion.id])
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not add this place")
    } finally {
      setAddingId(null)
    }
  }

  return (
    <section className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-200 p-5">
        <p className="text-xs font-bold uppercase tracking-wide text-cyan-700">
          {provider === "ollama" ? "Local Ollama assistant" : "GPT trip assistant"}
        </p>
        <h2 className="mt-1 text-lg font-bold">Plan through conversation</h2>
        <p className="mt-1 text-sm text-slate-500">
          Ask for ideas around {destination}.{model ? ` Using ${model}.` : ""}
        </p>
      </div>

      <div className="grid max-h-[620px] gap-4 overflow-auto p-5">
        {isLoadingHistory ? (
          <p className="text-sm text-slate-500">Loading conversation...</p>
        ) : messages.length === 0 ? (
          <>
            <div className="max-w-[92%] rounded-lg rounded-tl-none bg-slate-100 p-3 text-sm leading-6 text-slate-700">
              Tell me who is traveling, what you enjoy, your budget, or how busy you want the trip to feel.
            </div>
            <div className="grid gap-2">
              {starterPrompts.map(prompt => (
                <button
                  className="rounded-md border border-slate-200 px-3 py-2 text-left text-sm font-semibold text-slate-700 transition hover:border-cyan-500 hover:text-cyan-800"
                  key={prompt}
                  onClick={() => sendMessage(undefined, prompt)}
                  type="button"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </>
        ) : (
          messages.map(message => (
            <div className="grid gap-3" key={message.id}>
              <div
                className={`max-w-[92%] rounded-lg p-3 text-sm leading-6 ${
                  message.role === "user"
                    ? "ml-auto rounded-tr-none bg-cyan-600 font-medium text-white"
                    : "rounded-tl-none bg-slate-100 text-slate-700"
                }`}
              >
                {message.content}
              </div>

              {message.suggestions.map(suggestion => {
                const isAdded = addedIds.includes(suggestion.id)

                return (
                  <article className="rounded-lg border border-slate-200 p-3" key={suggestion.id}>
                    <p className="text-xs font-bold uppercase tracking-wide text-cyan-700">{suggestion.category}</p>
                    <h3 className="mt-1 font-bold text-slate-950">{suggestion.name}</h3>
                    <p className="mt-1 text-xs leading-5 text-slate-500">{suggestion.address}</p>
                    <p className="mt-2 text-sm leading-5 text-slate-700">{suggestion.reason}</p>
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <button
                        className="rounded-md border border-slate-300 px-3 py-2 text-sm font-semibold hover:border-cyan-600 hover:text-cyan-700"
                        onClick={() => onPreview(suggestion.longitude, suggestion.latitude)}
                        type="button"
                      >
                        Show on map
                      </button>
                      <button
                        className="rounded-md bg-cyan-600 px-3 py-2 text-sm font-semibold text-white hover:bg-cyan-700 disabled:cursor-not-allowed disabled:bg-slate-300"
                        disabled={isAdded || addingId === suggestion.id}
                        onClick={() => addSuggestion(suggestion)}
                        type="button"
                      >
                        {isAdded ? "Added" : addingId === suggestion.id ? "Adding..." : "Add to trip"}
                      </button>
                    </div>
                  </article>
                )
              })}
            </div>
          ))
        )}

        {isSending && (
          <div className="w-fit rounded-lg rounded-tl-none bg-slate-100 px-3 py-2 text-sm text-slate-500">
            Thinking...
          </div>
        )}
        {error && <p className="rounded-md bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}
      </div>

      <form className="flex gap-2 border-t border-slate-200 p-4" onSubmit={sendMessage}>
        <input
          aria-label="Message the trip assistant"
          className="min-w-0 flex-1 rounded-md border border-slate-300 p-3 text-sm outline-none transition focus:border-cyan-600 focus:ring-2 focus:ring-cyan-100"
          disabled={isSending}
          onChange={event => setInput(event.target.value)}
          placeholder="Ask about your trip..."
          value={input}
        />
        <button
          className="rounded-md bg-slate-950 px-4 py-3 text-sm font-semibold text-white transition hover:bg-cyan-700 disabled:cursor-not-allowed disabled:bg-slate-300"
          disabled={!input.trim() || isSending}
          type="submit"
        >
          Send
        </button>
      </form>
    </section>
  )
}
