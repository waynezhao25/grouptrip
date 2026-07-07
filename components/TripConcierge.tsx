"use client"

import { useState } from "react"

type Suggestion = {
  id: string
  name: string
  address: string
  category: string
  reason: string
  longitude: number
  latitude: number
}

type Preferences = {
  priority: string
  group: string
  pace: string
  interests: string[]
}

type Props = {
  destination: string
  onAddDestination: (name: string, longitude: number, latitude: number, description?: string) => Promise<void>
  onPreview: (longitude: number, latitude: number) => void
}

const priorityOptions = ["Business", "Exploration", "Family", "Relaxation"]
const groupOptions = ["Solo", "Partner", "Friends", "Family", "Coworkers"]
const paceOptions = ["Relaxed", "Balanced", "Packed"]
const interestOptions = ["Food", "Culture", "Outdoors", "Nightlife", "Shopping", "Wellness"]

export default function TripConcierge({ destination, onAddDestination, onPreview }: Props) {
  const [step, setStep] = useState(0)
  const [preferences, setPreferences] = useState<Preferences>({
    priority: "",
    group: "",
    pace: "",
    interests: [],
  })
  const [suggestions, setSuggestions] = useState<Suggestion[]>([])
  const [message, setMessage] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [addingId, setAddingId] = useState<string | null>(null)
  const [addedIds, setAddedIds] = useState<string[]>([])
  const [error, setError] = useState("")

  function answer(key: "priority" | "group" | "pace", value: string) {
    setPreferences(current => ({ ...current, [key]: value }))
    setStep(current => current + 1)
  }

  function toggleInterest(interest: string) {
    setPreferences(current => ({
      ...current,
      interests: current.interests.includes(interest)
        ? current.interests.filter(item => item !== interest)
        : [...current.interests, interest],
    }))
  }

  async function getSuggestions() {
    setIsLoading(true)
    setError("")
    setMessage("")

    try {
      const response = await fetch("/api/concierge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ destination, ...preferences }),
      })
      const data = await response.json()

      if (!response.ok) throw new Error(data.error ?? "Could not create suggestions")

      setSuggestions(data.suggestions ?? [])
      setMessage(data.message ?? "Here are a few places to consider.")
      setStep(4)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not create suggestions")
    } finally {
      setIsLoading(false)
    }
  }

  async function addSuggestion(suggestion: Suggestion) {
    setAddingId(suggestion.id)
    setError("")

    try {
      await onAddDestination(suggestion.name, suggestion.longitude, suggestion.latitude, suggestion.reason)
      setAddedIds(current => [...current, suggestion.id])
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not add this destination")
    } finally {
      setAddingId(null)
    }
  }

  function startOver() {
    setStep(0)
    setPreferences({ priority: "", group: "", pace: "", interests: [] })
    setSuggestions([])
    setMessage("")
    setError("")
  }

  const optionButton = (option: string, onClick: () => void, selected = false) => (
    <button
      key={option}
      className={`rounded-md border px-3 py-2 text-left text-sm font-semibold transition ${
        selected
          ? "border-cyan-600 bg-cyan-50 text-cyan-900"
          : "border-slate-200 bg-white text-slate-700 hover:border-cyan-500 hover:text-cyan-800"
      }`}
      onClick={onClick}
      type="button"
    >
      {option}
    </button>
  )

  return (
    <section className="rounded-lg border border-slate-200 bg-white shadow-sm">
      <div className="flex items-start justify-between gap-4 border-b border-slate-200 p-5">
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-cyan-700">Trip concierge</p>
          <h2 className="mt-1 text-lg font-bold">Find your kind of places</h2>
        </div>
        {step > 0 && (
          <button className="text-sm font-semibold text-slate-500 hover:text-cyan-700" onClick={startOver} type="button">
            Reset
          </button>
        )}
      </div>

      <div className="grid max-h-[620px] gap-4 overflow-auto p-5">
        <div className="max-w-[90%] rounded-lg rounded-tl-none bg-slate-100 p-3 text-sm leading-6 text-slate-700">
          I can suggest places around {destination}. First, tell me what matters for this trip.
        </div>

        {preferences.priority && (
          <div className="ml-auto rounded-lg rounded-tr-none bg-cyan-600 px-3 py-2 text-sm font-semibold text-white">
            {preferences.priority}
          </div>
        )}
        {step === 0 && (
          <div className="grid gap-2">
            <p className="text-sm font-semibold">What is the main priority?</p>
            <div className="grid grid-cols-2 gap-2">
              {priorityOptions.map(option => optionButton(option, () => answer("priority", option)))}
            </div>
          </div>
        )}

        {preferences.group && (
          <div className="ml-auto rounded-lg rounded-tr-none bg-cyan-600 px-3 py-2 text-sm font-semibold text-white">
            With {preferences.group.toLowerCase()}
          </div>
        )}
        {step === 1 && (
          <div className="grid gap-2">
            <p className="text-sm font-semibold">Who is traveling?</p>
            <div className="grid grid-cols-2 gap-2">
              {groupOptions.map(option => optionButton(option, () => answer("group", option)))}
            </div>
          </div>
        )}

        {preferences.pace && (
          <div className="ml-auto rounded-lg rounded-tr-none bg-cyan-600 px-3 py-2 text-sm font-semibold text-white">
            {preferences.pace} pace
          </div>
        )}
        {step === 2 && (
          <div className="grid gap-2">
            <p className="text-sm font-semibold">How full should the days feel?</p>
            <div className="grid grid-cols-3 gap-2">
              {paceOptions.map(option => optionButton(option, () => answer("pace", option)))}
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="grid gap-3">
            <p className="text-sm font-semibold">Pick a few interests.</p>
            <div className="grid grid-cols-2 gap-2">
              {interestOptions.map(option =>
                optionButton(option, () => toggleInterest(option), preferences.interests.includes(option)),
              )}
            </div>
            <button
              className="rounded-md bg-slate-950 px-4 py-3 text-sm font-semibold text-white transition hover:bg-cyan-700 disabled:cursor-not-allowed disabled:bg-slate-300"
              disabled={isLoading || preferences.interests.length === 0}
              onClick={getSuggestions}
              type="button"
            >
              {isLoading ? "Finding places..." : "Suggest places"}
            </button>
          </div>
        )}

        {step === 4 && (
          <>
            <div className="max-w-[90%] rounded-lg rounded-tl-none bg-slate-100 p-3 text-sm leading-6 text-slate-700">
              {message}
            </div>
            <div className="grid gap-3">
              {suggestions.map(suggestion => {
                const isAdded = addedIds.includes(suggestion.id)

                return (
                  <article key={suggestion.id} className="rounded-lg border border-slate-200 p-3">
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
            <button
              className="rounded-md border border-slate-300 px-3 py-2 text-sm font-semibold hover:border-cyan-600 hover:text-cyan-700"
              onClick={() => setStep(3)}
              type="button"
            >
              Change interests
            </button>
          </>
        )}

        {error && <p className="rounded-md bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}
      </div>
    </section>
  )
}
