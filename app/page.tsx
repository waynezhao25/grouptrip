"use client"

import { useEffect, useMemo, useState } from "react"
import AuthMenu from "@/components/AuthMenu"
import CreateTripDialog, { CreatedTrip } from "@/components/CreateTripDialog"
import HomeTripChat, { TripDraft } from "@/components/HomeTripChat"
import TripWorkspace from "@/components/TripWorkspace"

type Trip = {
  id: string | number
  name: string
  destination: string
  date: string
  destinations: Array<{
    id: string | number
    name: string
  }>
}

function formatTripDate(date: string) {
  const parsedDate = new Date(date)
  if (Number.isNaN(parsedDate.getTime())) return "Date not set"

  return parsedDate.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  })
}

export default function Home() {
  const [trips, setTrips] = useState<Trip[]>([])
  const [selectedTripId, setSelectedTripId] = useState<string | number | null>(null)
  const [confirmId, setConfirmId] = useState<string | number | null>(null)
  const [deleteError, setDeleteError] = useState("")
  const [isLoading, setIsLoading] = useState(true)
  const [isCreateOpen, setIsCreateOpen] = useState(false)

  useEffect(() => {
    fetch("/api/trips")
      .then(response => (response.ok ? response.json() : []))
      .then(data => {
        const loadedTrips = Array.isArray(data) ? data : []
        setTrips(loadedTrips)
        setSelectedTripId(current => current ?? loadedTrips[0]?.id ?? null)
      })
      .finally(() => setIsLoading(false))
  }, [])

  const selectedTrip = useMemo(
    () => trips.find(trip => String(trip.id) === String(selectedTripId)) ?? null,
    [selectedTripId, trips],
  )

  async function deleteTrip(id: string | number) {
    setDeleteError("")

    const response = await fetch(`/api/trips?id=${id}`, { method: "DELETE" })
    const data = await response.json()

    if (!response.ok) {
      setDeleteError(data.error ?? "Could not delete this trip.")
      return
    }

    const remainingTrips = trips.filter(trip => String(trip.id) !== String(id))
    setTrips(remainingTrips)
    setConfirmId(null)

    if (String(selectedTripId) === String(id)) {
      setSelectedTripId(remainingTrips[0]?.id ?? null)
    }
  }

  function addCreatedTrip(createdTrip: CreatedTrip) {
    const newTrip: Trip = {
      ...createdTrip,
      destinations: createdTrip.destinations ?? [],
    }

    setTrips(current => [newTrip, ...current])
    setSelectedTripId(newTrip.id)
    setIsCreateOpen(false)
  }

  function openBlankTripDialog() {
    setIsCreateOpen(true)
  }

  async function createTripFromIdea(idea: TripDraft) {
    const response = await fetch("/api/trips", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Untitled trip",
        destination: idea.destination,
        date: idea.date,
        pinDestination: true,
        destinationDescription: idea.summary,
      }),
    })
    const data = await response.json()
    if (!response.ok) throw new Error(data.error ?? "Could not start this trip.")

    addCreatedTrip(data)
  }

  return (
    <main className="grid h-screen min-w-[1100px] grid-cols-[270px_minmax(0,1fr)] overflow-hidden bg-[#191919] text-[#d4d4d4]">
      <aside className="flex min-h-0 flex-col border-r border-white/[0.08] bg-[#202020]">
        <header className="border-b border-white/[0.08] px-3 py-3">
          <AuthMenu />

          <div className="mt-4 flex items-center gap-1.5">
            <button className="rounded-full bg-white/[0.09] px-3 py-1.5 text-[13px] font-semibold text-[#e9e9e7]" type="button">
              Home
            </button>
            <button className="grid h-8 w-8 place-items-center rounded-[4px] text-[#9b9a97] hover:bg-white/[0.06]" type="button">
              ?
            </button>
            <button className="grid h-8 w-8 place-items-center rounded-[4px] text-[#9b9a97] hover:bg-white/[0.06]" onClick={openBlankTripDialog} type="button">
              +
            </button>
          </div>

          <div className="mt-5 px-1">
            <p className="text-[12px] font-medium text-[#9b9a97]">Your plans</p>
            <p className="mt-1 text-[12px] text-[#6f6e69]">
              {isLoading ? "Loading trips..." : `${trips.length} ${trips.length === 1 ? "trip" : "trips"}`}
            </p>
          </div>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
          {!isLoading && trips.length === 0 ? (
            <div className="m-2 rounded-[4px] p-3 text-left">
              <p className="text-[13px] font-medium text-[#e9e9e7]">No trips yet</p>
              <p className="mt-1 text-[12px] leading-5 text-[#9b9a97]">Ask the planner to draft a first trip.</p>
            </div>
          ) : (
            trips.map(trip => {
              const isSelected = String(selectedTripId) === String(trip.id)
              const isConfirming = String(confirmId) === String(trip.id)

              return (
                <article
                  className={`group mb-0.5 rounded-[4px] transition-colors ${
                    isSelected ? "bg-white/[0.08]" : "hover:bg-white/[0.05]"
                  }`}
                  key={trip.id}
                >
                  <div className="flex items-start gap-1 p-2.5">
                    <button
                      className="min-w-0 flex-1 rounded-[3px] px-1 py-0.5 text-left"
                      onClick={() => {
                        setSelectedTripId(trip.id)
                        setConfirmId(null)
                        setDeleteError("")
                      }}
                      type="button"
                    >
                      <p className="truncate text-[13px] font-medium text-[#e9e9e7]">{trip.name}</p>
                      <p className="mt-0.5 truncate text-[12px] text-[#9b9a97]">{trip.destination}</p>
                      <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-[#6f6e69]">
                        <span>{formatTripDate(trip.date)}</span>
                        <span aria-hidden="true">|</span>
                        <span>{trip.destinations.length} places</span>
                      </div>
                      {trip.destinations.length > 0 && (
                        <p className="mt-1.5 truncate text-[11px] text-[#6f6e69]">
                          {trip.destinations
                            .slice(0, 2)
                            .map(destination => destination.name)
                            .join(" | ")}
                        </p>
                      )}
                    </button>

                    {!isConfirming && (
                      <button
                        aria-label={`Delete ${trip.name}`}
                        className="grid h-6 w-6 shrink-0 place-items-center rounded-[3px] text-[15px] text-[#6f6e69] opacity-0 transition-opacity hover:bg-red-500/10 hover:text-red-300 group-hover:opacity-100 focus-visible:opacity-100"
                        onClick={() => {
                          setConfirmId(trip.id)
                          setDeleteError("")
                        }}
                        title="Delete trip"
                        type="button"
                      >
                        {"\u00d7"}
                      </button>
                    )}
                  </div>

                  {isConfirming && (
                    <div className="mx-2 mb-2 rounded-[3px] border border-red-400/20 bg-red-400/[0.08] px-3 py-2.5">
                      <p className="text-[12px] font-medium text-red-300">Delete this trip and its itinerary?</p>
                      {deleteError && <p className="mt-1 text-[11px] text-red-400">{deleteError}</p>}
                      <div className="mt-2 flex gap-1.5">
                        <button
                          className="rounded-[3px] bg-red-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-red-700"
                          onClick={() => deleteTrip(trip.id)}
                          type="button"
                        >
                          Delete
                        </button>
                        <button
                          className="rounded-[3px] border border-white/10 px-2.5 py-1 text-[11px] font-medium text-[#e9e9e7] hover:bg-white/[0.05]"
                          onClick={() => {
                            setConfirmId(null)
                            setDeleteError("")
                          }}
                          type="button"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              )
            })
          )}
        </div>

        <footer className="border-t border-white/[0.08] p-3">
          <button
            className="w-full rounded-full bg-white/[0.08] px-3 py-2 text-[13px] font-medium text-[#e9e9e7] transition-colors hover:bg-white/[0.12]"
            onClick={openBlankTripDialog}
            type="button"
          >
            New trip
          </button>
        </footer>
      </aside>

      <section className="min-w-0 overflow-y-auto bg-[#191919]">
        {isLoading ? (
          <div className="grid h-full place-items-center text-[13px] text-[#9b9a97]">Loading workspace...</div>
        ) : selectedTrip ? (
          <TripWorkspace key={selectedTrip.id} tripId={selectedTrip.id} />
        ) : (
          <HomeTripChat
            onUseIdea={createTripFromIdea}
          />
        )}
      </section>

      {isCreateOpen && (
        <CreateTripDialog
          onClose={() => {
            setIsCreateOpen(false)
          }}
          onCreated={addCreatedTrip}
        />
      )}
    </main>
  )
}
