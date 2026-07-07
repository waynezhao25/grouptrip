"use client"

import { useEffect, useMemo, useState } from "react"
import AuthMenu from "@/components/AuthMenu"
import CreateTripDialog, { CreatedTrip } from "@/components/CreateTripDialog"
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

  return (
    <main className="grid h-screen min-w-[1100px] grid-cols-[280px_minmax(0,1fr)] overflow-hidden bg-white text-[#37352f] dark:bg-[#191919] dark:text-[#d4d4d4]">
      <aside className="flex min-h-0 flex-col border-r border-black/[0.06] bg-[#fbfbfa] dark:border-white/[0.08] dark:bg-[#202020]">
        <header className="border-b border-black/[0.06] px-4 py-4 dark:border-white/[0.08]">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#9b9a97] dark:text-[#6f6e69]">
            GroupTrip
          </p>
          <div className="mt-1.5 flex items-end justify-between gap-3">
            <div>
              <h1 className="text-[15px] font-semibold text-[#37352f] dark:text-[#e9e9e7]">Your plans</h1>
              <p className="mt-0.5 text-[12px] text-[#9b9a97] dark:text-[#6f6e69]">
                {isLoading ? "Loading trips..." : `${trips.length} ${trips.length === 1 ? "trip" : "trips"}`}
              </p>
            </div>
          </div>
          <div className="mt-3">
            <AuthMenu />
          </div>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
          {!isLoading && trips.length === 0 ? (
            <div className="m-2 rounded-[3px] border border-dashed border-black/[0.1] p-4 text-center dark:border-white/[0.12]">
              <p className="text-[13px] font-medium text-[#37352f] dark:text-[#e9e9e7]">No trips yet</p>
              <p className="mt-1 text-[12px] leading-5 text-[#9b9a97] dark:text-[#6f6e69]">
                Create a trip to start building an itinerary.
              </p>
            </div>
          ) : (
            trips.map(trip => {
              const isSelected = String(selectedTripId) === String(trip.id)
              const isConfirming = String(confirmId) === String(trip.id)

              return (
                <article
                  className={`mb-0.5 rounded-[3px] transition-colors ${
                    isSelected
                      ? "bg-black/[0.06] dark:bg-white/[0.08]"
                      : "hover:bg-black/[0.04] dark:hover:bg-white/[0.05]"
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
                      <p className="truncate text-[13px] font-medium text-[#37352f] dark:text-[#e9e9e7]">
                        {trip.name}
                      </p>
                      <p className="mt-0.5 truncate text-[12px] text-[#6f6e69] dark:text-[#9b9a97]">
                        {trip.destination}
                      </p>
                      <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-[#9b9a97] dark:text-[#6f6e69]">
                        <span>{formatTripDate(trip.date)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{trip.destinations.length} places</span>
                      </div>
                      {trip.destinations.length > 0 && (
                        <p className="mt-1.5 truncate text-[11px] text-[#9b9a97] dark:text-[#6f6e69]">
                          {trip.destinations
                            .slice(0, 2)
                            .map(destination => destination.name)
                            .join(" · ")}
                        </p>
                      )}
                    </button>

                    {!isConfirming && (
                      <button
                        aria-label={`Delete ${trip.name}`}
                        className="grid h-6 w-6 shrink-0 place-items-center rounded-[3px] text-[15px] text-[#9b9a97] opacity-0 transition-opacity 
                          hover:bg-red-500/10 hover:text-red-600 group-hover:opacity-100 focus-visible:opacity-100 dark:text-[#6f6e69] 
                          dark:hover:text-red-400"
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
                    <div className="mx-2 mb-2 rounded-[3px] border border-red-500/15 bg-red-500/[0.06] px-3 py-2.5 dark:border-red-400/20 dark:bg-red-400/[0.08]">
                      <p className="text-[12px] font-medium text-red-700 dark:text-red-300">
                        Delete this trip and its itinerary?
                      </p>
                      {deleteError && (
                        <p className="mt-1 text-[11px] text-red-600 dark:text-red-400">{deleteError}</p>
                      )}
                      <div className="mt-2 flex gap-1.5">
                        <button
                          className="rounded-[3px] bg-red-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-red-700"
                          onClick={() => deleteTrip(trip.id)}
                          type="button"
                        >
                          Delete
                        </button>
                        <button
                          className="rounded-[3px] border border-black/10 bg-white px-2.5 py-1 text-[11px] font-medium text-[#37352f] 
                            hover:bg-black/[0.03] dark:border-white/10 dark:bg-transparent dark:text-[#e9e9e7] dark:hover:bg-white/[0.05]"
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

        <footer className="border-t border-black/[0.06] p-3 dark:border-white/[0.08]">
          <button
            className="w-full rounded-[3px] border border-black/10 bg-transparent px-3 py-2 text-[13px] font-medium text-[#37352f]
             transition-colors hover:bg-black/[0.04] dark:border-white/10 dark:text-[#e9e9e7] dark:hover:bg-white/[0.06]"
            onClick={() => setIsCreateOpen(true)}
            type="button"
          >
            + New trip
          </button>
        </footer>
      </aside>

      <section className="min-w-0 overflow-y-auto bg-white dark:bg-[#191919]">
        {isLoading ? (
          <div className="grid h-full place-items-center text-[13px] text-[#9b9a97] dark:text-[#6f6e69]">
            Loading workspace...
          </div>
        ) : selectedTrip ? (
          <TripWorkspace key={selectedTrip.id} tripId={selectedTrip.id} />
        ) : (
          <div className="grid h-full place-items-center px-8 text-center">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#9b9a97] dark:text-[#6f6e69]">
                No trip selected
              </p>
              <h2 className="mt-2 text-2xl font-semibold text-[#37352f] dark:text-[#e9e9e7]">
                Create a trip to begin planning
              </h2>
              <button
                className="mt-4 rounded-[3px] border border-black/10 bg-transparent px-4 py-2 text-[13px] font-medium text-[#37352f] 
                  transition-colors hover:bg-black/[0.04] dark:border-white/10 dark:text-[#e9e9e7] dark:hover:bg-white/[0.06]"
                onClick={() => setIsCreateOpen(true)}
                type="button"
              >
                + New trip
              </button>
            </div>
          </div>
        )}
      </section>

      {isCreateOpen && <CreateTripDialog onClose={() => setIsCreateOpen(false)} onCreated={addCreatedTrip} />}
    </main>
  )
}