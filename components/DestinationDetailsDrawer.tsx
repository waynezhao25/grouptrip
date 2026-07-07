"use client"

import Image from "next/image"
import { useEffect, useState } from "react"

type Destination = {
  id: string | number
  name: string
  description: string | null
  image_url: string | null
  image_attribution: string | null
  image_source_url: string | null
  long_description: string | null
  details_generated_at: string | null
}

type DestinationDetails = {
  imageUrl: string | null
  imageAttribution: string | null
  imageSourceUrl: string | null
  longDescription: string | null
  generatedAt: string | null
}

type Props = {
  destination: Destination
  onClose: () => void
  onShowMap: () => void
}

export default function DestinationDetailsDrawer({ destination, onClose, onShowMap }: Props) {
  const [details, setDetails] = useState<DestinationDetails>({
    imageUrl: destination.image_url,
    imageAttribution: destination.image_attribution,
    imageSourceUrl: destination.image_source_url,
    longDescription: destination.long_description,
    generatedAt: destination.details_generated_at,
  })
  const [isLoading, setIsLoading] = useState(!destination.details_generated_at)
  const [error, setError] = useState("")

  useEffect(() => {
    const controller = new AbortController()

    async function loadDetails() {
      setIsLoading(true)
      setError("")

      try {
        const response = await fetch(`/api/destinations/${destination.id}/details`, {
          method: "POST",
          signal: controller.signal,
        })
        const data = await response.json()
        if (!response.ok) throw new Error(data.error ?? "Could not load destination details")
        setDetails(data)
      } catch (reason) {
        if (controller.signal.aborted) return
        setError(reason instanceof Error ? reason.message : "Could not load destination details")
      } finally {
        if (!controller.signal.aborted) setIsLoading(false)
      }
    }

    loadDetails()
    return () => controller.abort()
  }, [destination.id])

  useEffect(() => {
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") onClose()
    }

    document.addEventListener("keydown", closeOnEscape)
    return () => document.removeEventListener("keydown", closeOnEscape)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/35" role="presentation">
      <button aria-label="Close destination details" className="absolute inset-0 cursor-default" onClick={onClose} />
      <aside
        aria-labelledby="destination-details-title"
        aria-modal="true"
        className="relative z-10 flex h-full w-full max-w-xl flex-col overflow-y-auto bg-white shadow-2xl"
        role="dialog"
      >
        <div className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white px-5 py-4">
          <p className="text-sm font-bold uppercase text-cyan-700">Destination details</p>
          <button
            aria-label="Close destination details"
            className="grid h-9 w-9 place-items-center rounded-md border border-slate-200 text-2xl leading-none text-slate-600 hover:border-slate-400 hover:text-slate-950"
            onClick={onClose}
            title="Close"
            type="button"
          >
            {"\u00d7"}
          </button>
        </div>

        <div className="relative aspect-[16/10] w-full bg-slate-200">
          {details.imageUrl ? (
            <Image
              alt={destination.name}
              className="object-cover"
              fill
              priority
              sizes="(max-width: 640px) 100vw, 576px"
              src={details.imageUrl}
            />
          ) : (
            <div className="grid h-full place-items-center px-8 text-center text-sm font-semibold text-slate-500">
              {isLoading ? "Finding a place photo..." : "No Wikimedia photo was found for this destination."}
            </div>
          )}
        </div>

        <div className="grid gap-5 p-5 sm:p-7">
          <div>
            <h2 className="text-2xl font-bold text-slate-950" id="destination-details-title">
              {destination.name}
            </h2>
            {destination.description && <p className="mt-2 text-sm leading-6 text-slate-500">{destination.description}</p>}
          </div>

          {isLoading ? (
            <div className="grid gap-3" aria-live="polite">
              <div className="h-4 w-full animate-pulse rounded bg-slate-200" />
              <div className="h-4 w-11/12 animate-pulse rounded bg-slate-200" />
              <div className="h-4 w-4/5 animate-pulse rounded bg-slate-200" />
              <p className="text-sm text-slate-500">Ollama is preparing a fuller description...</p>
            </div>
          ) : error ? (
            <p className="rounded-md bg-red-50 p-4 text-sm font-semibold text-red-700">{error}</p>
          ) : (
            <div className="whitespace-pre-line text-[15px] leading-7 text-slate-700">
              {details.longDescription ?? "No description is available yet."}
            </div>
          )}

          {details.imageAttribution && (
            <p className="text-xs leading-5 text-slate-500">
              Photo: {details.imageAttribution}
              {details.imageSourceUrl && (
                <>
                  {" - "}
                  <a
                    className="font-semibold text-cyan-700 hover:text-cyan-900"
                    href={details.imageSourceUrl}
                    rel="noreferrer"
                    target="_blank"
                  >
                    Wikimedia Commons
                  </a>
                </>
              )}
            </p>
          )}

          <div className="flex gap-3 border-t border-slate-200 pt-5">
            <button
              className="rounded-md bg-slate-950 px-4 py-3 text-sm font-semibold text-white hover:bg-cyan-700"
              onClick={onShowMap}
              type="button"
            >
              Show on map
            </button>
            <button
              className="rounded-md border border-slate-300 px-4 py-3 text-sm font-semibold text-slate-700 hover:border-slate-500"
              onClick={onClose}
              type="button"
            >
              Close
            </button>
          </div>
        </div>
      </aside>
    </div>
  )
}
