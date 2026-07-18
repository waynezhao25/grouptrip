"use client"

import { FormEvent, KeyboardEvent, useEffect, useRef, useState } from "react"

export type TripDraft = {
  name: string
  destination: string
  date: string
  summary?: string
}

type TripIdea = TripDraft & {
  summary: string
  priorities: string[]
  photos: TripPhoto[]
  photosLoading: boolean
}

type TripPhoto = {
  imageUrl: string
  attribution: string
  sourceUrl: string
}

type Props = {
  onUseIdea: (idea: TripDraft) => Promise<void>
}

const starterPrompts = [
  "Plan a relaxed food weekend",
  "Outdoorsy trip with scenic walks",
  "Family trip for summer break",
  "Business trip with good downtime",
]

export default function HomeTripChat({ onUseIdea }: Props) {
  const [prompt, setPrompt] = useState("")
  const [message, setMessage] = useState("Tell me what kind of trip you want and I can draft two starting points.")
  const [ideas, setIdeas] = useState<TripIdea[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState("")
  const [creatingIdeaKey, setCreatingIdeaKey] = useState("")
  const requestController = useRef<AbortController | null>(null)
  const photoController = useRef<AbortController | null>(null)
  const photoRequestId = useRef(0)

  useEffect(() => {
    void fetch("/api/trip-ideas").catch(() => undefined)
  }, [])

  async function askForIdeas(event?: FormEvent, nextPrompt = prompt) {
    event?.preventDefault()
    const trimmedPrompt = nextPrompt.trim()
    if (!trimmedPrompt || isLoading) return

    setPrompt(trimmedPrompt)
    setIsLoading(true)
    setError("")

    const controller = new AbortController()
    requestController.current = controller

    try {
      const response = await fetch("/api/trip-ideas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: trimmedPrompt }),
        signal: controller.signal,
      })
      const data = await response.json()

      if (!response.ok) throw new Error(data.error ?? "Could not generate trip ideas.")

      const nextIdeas: TripIdea[] = (Array.isArray(data.ideas) ? data.ideas : []).map((idea: {
          name: string
          destination: string
          startDate: string
          summary: string
          priorities: string[]
        }) => ({
          name: idea.name,
          destination: idea.destination,
          date: idea.startDate,
          summary: idea.summary,
          priorities: idea.priorities,
          photos: [],
          photosLoading: true,
        }))

      setMessage(data.message ?? "Here are two trip ideas to start with.")
      setIdeas(nextIdeas)

      photoController.current?.abort()
      const galleryController = new AbortController()
      const galleryRequestId = ++photoRequestId.current
      photoController.current = galleryController

      void Promise.all(
        nextIdeas.map(async idea => {
          try {
            const photoResponse = await fetch(
              `/api/trip-photos?destination=${encodeURIComponent(idea.destination)}`,
              { signal: galleryController.signal },
            )
            const photoData = await photoResponse.json()
            if (!photoResponse.ok) throw new Error(photoData.error ?? "Could not find photos.")
            if (galleryRequestId !== photoRequestId.current) return

            setIdeas(current => current.map(currentIdea =>
              currentIdea.name === idea.name && currentIdea.destination === idea.destination
                ? {
                    ...currentIdea,
                    photos: Array.isArray(photoData.photos) ? photoData.photos.slice(0, 3) : [],
                    photosLoading: false,
                  }
                : currentIdea,
            ))
          } catch (photoError) {
            if (galleryController.signal.aborted || galleryRequestId !== photoRequestId.current) return
            console.error("Trip photo loading error", photoError)
            setIdeas(current => current.map(currentIdea =>
              currentIdea.name === idea.name && currentIdea.destination === idea.destination
                ? { ...currentIdea, photosLoading: false }
                : currentIdea,
            ))
          }
        }),
      )
    } catch (reason) {
      if (reason instanceof DOMException && reason.name === "AbortError") return
      setError(reason instanceof Error ? reason.message : "Could not generate trip ideas.")
    } finally {
      requestController.current = null
      setIsLoading(false)
    }
  }

  function handleComposerKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault()
      void askForIdeas()
    }
  }

  async function startIdea(idea: TripIdea) {
    const ideaKey = `${idea.name}-${idea.destination}`
    if (creatingIdeaKey) return

    setCreatingIdeaKey(ideaKey)
    setError("")

    try {
      await onUseIdea(idea)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not start this trip.")
      setCreatingIdeaKey("")
    }
  }

  return (
    <section className="mx-auto flex h-full w-full max-w-[760px] flex-col px-8 py-16">
      <div className="mt-4">
        <p className="text-[13px] font-medium text-[#9b9a97]">GroupTrip AI</p>
        <h2 className="mt-4 max-w-[680px] text-[26px] font-semibold leading-9 text-[#e9e9e7]">
          No trip selected. Describe the kind of trip you want, and I&apos;ll help sketch the first plan.
        </h2>
        <p className="mt-3 max-w-[640px] text-[15px] leading-6 text-[#b8b8b4]">{message}</p>
      </div>

      <div className="mt-6 flex flex-wrap gap-2">
        {starterPrompts.map(starter => (
          <button
            className="rounded-full bg-white/[0.08] px-3 py-1.5 text-[14px] text-[#e9e9e7] hover:bg-white/[0.12] disabled:opacity-50"
            disabled={isLoading}
            key={starter}
            onClick={() => void askForIdeas(undefined, starter)}
            type="button"
          >
            {starter}
          </button>
        ))}
      </div>

      {error && (
        <p className="mt-6 rounded-md border border-red-400/20 bg-red-400/[0.08] p-3 text-[13px] text-red-200">
          {error}
        </p>
      )}

      {ideas.length > 0 && (
        <div className="mt-8 grid gap-3">
          {ideas.map(idea => (
            <article
              className="rounded-lg border border-white/10 bg-white/[0.04] p-4 text-left hover:bg-white/[0.06]"
              key={`${idea.name}-${idea.destination}`}
            >
              {idea.photosLoading ? (
                <div className="mb-4 grid h-48 grid-cols-[2fr_1fr] grid-rows-2 gap-1 overflow-hidden rounded-md" aria-label="Finding destination photos">
                  <div className="row-span-2 animate-pulse bg-white/[0.08]" />
                  <div className="animate-pulse bg-white/[0.08]" />
                  <div className="animate-pulse bg-white/[0.08]" />
                </div>
              ) : idea.photos.length > 0 ? (
                <div className="mb-4 grid h-48 grid-cols-[2fr_1fr] grid-rows-2 gap-1 overflow-hidden rounded-md bg-white/[0.04]">
                  {[0, 1, 2].map(index => {
                    const photo = idea.photos[index]

                    return photo ? (
                      <a
                        aria-label={`View photo ${index + 1} of ${idea.destination} on Wikimedia Commons`}
                        className={`group/photo relative min-h-0 bg-cover bg-center ${index === 0 ? "row-span-2" : ""}`}
                        href={photo.sourceUrl}
                        key={photo.imageUrl}
                        rel="noreferrer"
                        style={{ backgroundImage: `url("${photo.imageUrl}")` }}
                        target="_blank"
                      >
                        <span className="absolute inset-x-0 bottom-0 truncate bg-black/65 px-2 py-1 text-[9px] text-white/80 opacity-0 transition-opacity group-hover/photo:opacity-100">
                          {photo.attribution}
                        </span>
                      </a>
                    ) : (
                      <div className="grid min-h-0 place-items-center bg-white/[0.05] text-[10px] text-[#6f6e69]" key={index}>
                        Photo unavailable
                      </div>
                    )
                  })}
                </div>
              ) : (
                <div className="mb-4 grid h-24 place-items-center rounded-md bg-white/[0.05] text-[12px] text-[#8b8a86]">
                  No Wikimedia photos found
                </div>
              )}

              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-[15px] font-semibold text-[#e9e9e7]">{idea.name}</p>
                  <p className="mt-1 text-[13px] text-[#9b9a97]">
                    {idea.destination} - {idea.date}
                  </p>
                </div>
                <button
                  className="shrink-0 rounded-md bg-[#2383e2] px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-[#0072d4]"
                  disabled={Boolean(creatingIdeaKey)}
                  onClick={() => void startIdea(idea)}
                  type="button"
                >
                  {creatingIdeaKey === `${idea.name}-${idea.destination}` ? "Starting..." : "Start plan"}
                </button>
              </div>
              <p className="mt-3 text-[13px] leading-6 text-[#c9c9c7]">{idea.summary}</p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {idea.priorities.map(priority => (
                  <span className="rounded-full bg-white/[0.08] px-2 py-1 text-[11px] text-[#b8b8b4]" key={priority}>
                    {priority}
                  </span>
                ))}
              </div>
            </article>
          ))}
        </div>
      )}

      <form className="mt-auto pb-4" onSubmit={event => void askForIdeas(event)}>
        <div className="rounded-2xl border border-[#2383e2] bg-[#202020] p-3 shadow-[0_0_0_1px_rgba(35,131,226,0.18)]">
          <textarea
            className="min-h-20 w-full resize-none bg-transparent p-1 text-[15px] text-[#e9e9e7] outline-none placeholder:text-[#8b8a86]"
            maxLength={500}
            onChange={event => setPrompt(event.target.value)}
            onKeyDown={handleComposerKeyDown}
            placeholder="Describe your trip priorities"
            value={prompt}
          />
          <div className="flex items-center justify-between pt-2">
            <p className="text-[12px] text-[#8b8a86]">
              {isLoading ? "Drafting two plans..." : `${prompt.length}/500`}
            </p>
            {isLoading ? (
              <button
                className="rounded-md bg-white/[0.08] px-3 py-1.5 text-[12px] text-[#e9e9e7] hover:bg-white/[0.12]"
                onClick={() => requestController.current?.abort()}
                type="button"
              >
                Stop
              </button>
            ) : (
              <button
                className="grid h-8 w-8 place-items-center rounded-full bg-white/[0.08] text-[15px] text-[#e9e9e7] hover:bg-[#2383e2] disabled:cursor-not-allowed disabled:text-[#6f6e69]"
                disabled={!prompt.trim()}
                title="Generate trip ideas"
                type="submit"
              >
                {"\u2191"}
              </button>
            )}
          </div>
        </div>
      </form>
    </section>
  )
}
