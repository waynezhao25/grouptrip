"use client"

import { FormEvent, useEffect, useState } from "react"

export type CreatedTrip = {
  id: string | number
  name: string
  destination: string
  date: string
  destinations?: Array<{ id: string | number; name: string }>
}

type Props = {
  onClose: () => void
  onCreated: (trip: CreatedTrip) => void
}

export default function CreateTripDialog({ onClose, onCreated }: Props) {
  const [name, setName] = useState("")
  const [destination, setDestination] = useState("")
  const [date, setDate] = useState("")
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState("")

  useEffect(() => {
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape" && !isSaving) onClose()
    }

    document.addEventListener("keydown", closeOnEscape)
    return () => document.removeEventListener("keydown", closeOnEscape)
  }, [isSaving, onClose])

  async function createTrip(event: FormEvent) {
    event.preventDefault()
    if (!name.trim() || !destination.trim() || !date || isSaving) return

    setIsSaving(true)
    setError("")

    try {
      const response = await fetch("/api/trips", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), destination: destination.trim(), date }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error ?? "Could not create this trip.")
      onCreated(data)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not create this trip.")
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/35 p-6">
      <button
        aria-label="Close create trip dialog"
        className="absolute inset-0 cursor-default"
        disabled={isSaving}
        onClick={onClose}
        type="button"
      />
      <section
        aria-labelledby="create-trip-title"
        aria-modal="true"
        className="relative z-10 w-full max-w-md rounded-lg border border-slate-200 bg-white shadow-2xl"
        role="dialog"
      >
        <div className="flex items-start justify-between border-b border-slate-200 p-5">
          <div>
            <p className="text-xs font-bold uppercase text-cyan-700">New plan</p>
            <h2 className="mt-1 text-xl font-bold" id="create-trip-title">
              Create a trip
            </h2>
          </div>
          <button
            aria-label="Close create trip dialog"
            className="grid h-9 w-9 place-items-center rounded-md border border-slate-200 text-2xl leading-none text-slate-500 hover:border-slate-400 hover:text-slate-950"
            disabled={isSaving}
            onClick={onClose}
            type="button"
          >
            {"\u00d7"}
          </button>
        </div>

        <form className="grid gap-4 p-5" onSubmit={createTrip}>
          <label>
            <span className="mb-1 block text-sm font-semibold text-slate-700">Trip name</span>
            <input
              autoFocus
              className="w-full rounded-md border border-slate-300 p-3 outline-none focus:border-cyan-600 focus:ring-2 focus:ring-cyan-100"
              onChange={event => setName(event.target.value)}
              placeholder="Summer in Lisbon"
              value={name}
            />
          </label>

          <label>
            <span className="mb-1 block text-sm font-semibold text-slate-700">Destination</span>
            <input
              className="w-full rounded-md border border-slate-300 p-3 outline-none focus:border-cyan-600 focus:ring-2 focus:ring-cyan-100"
              onChange={event => setDestination(event.target.value)}
              placeholder="Lisbon, Portugal"
              value={destination}
            />
          </label>

          <label>
            <span className="mb-1 block text-sm font-semibold text-slate-700">Start date</span>
            <input
              className="w-full rounded-md border border-slate-300 p-3 outline-none focus:border-cyan-600 focus:ring-2 focus:ring-cyan-100"
              onChange={event => setDate(event.target.value)}
              type="date"
              value={date}
            />
          </label>

          {error && <p className="rounded-md bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}

          <div className="mt-1 flex justify-end gap-2 border-t border-slate-100 pt-4">
            <button
              className="rounded-md border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:border-slate-500"
              disabled={isSaving}
              onClick={onClose}
              type="button"
            >
              Cancel
            </button>
            <button
              className="rounded-md bg-slate-950 px-4 py-2.5 text-sm font-semibold text-white hover:bg-cyan-700 disabled:cursor-not-allowed disabled:bg-slate-300"
              disabled={!name.trim() || !destination.trim() || !date || isSaving}
              type="submit"
            >
              {isSaving ? "Creating..." : "Create trip"}
            </button>
          </div>
        </form>
      </section>
    </div>
  )
}
