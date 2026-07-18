"use client"

import { useEffect, useMemo, useState } from "react"
import TripMap from "@/components/Map"
import TripAssistant from "@/components/TripAssistant"
import DestinationCard from "@/components/DestinationCard"
import DestinationDetailsDrawer from "@/components/DestinationDetailsDrawer"

type Trip = {
  id: string
  name: string
  destination: string
  date: string
}

type Note = {
  id: string
  text: string
  trip_id: string
  destination_id: string | null
}

type Destination = {
  id: string | number
  name: string
  longitude: number
  latitude: number
  description: string | null
  position: number
  image_url: string | null
  image_attribution: string | null
  image_source_url: string | null
  long_description: string | null
  details_generated_at: string | null
}

type Collaborator = {
  id: string
  trip_id: string
  name: string
  email: string
  role: string
  status: string
}

type MapFocus = {
  longitude: number
  latitude: number
  zoom?: number
}

function formatTripDate(date: string) {
  const parsedDate = new Date(date)
  if (Number.isNaN(parsedDate.getTime())) return "Date not set"

  return parsedDate.toLocaleDateString(undefined, {
    month: "long",
    day: "numeric",
    year: "numeric",
  })
}

export default function TripWorkspace({ tripId }: { tripId: string | number }) {
  const id = String(tripId)
  const [trip, setTrip] = useState<Trip | null>(null)
  const [notes, setNotes] = useState<Note[]>([])
  const [isEditingName, setIsEditingName] = useState(false)
  const [nameDraft, setNameDraft] = useState("")
  const [isSavingName, setIsSavingName] = useState(false)
  const [nameError, setNameError] = useState("")
  const [destinations, setDestinations] = useState<Destination[]>([])
  const [collaborators, setCollaborators] = useState<Collaborator[]>([])
  const [newNote, setNewNote] = useState("")
  const [selectedDestination, setSelectedDestination] = useState<Destination | null>(null)
  const [detailDestination, setDetailDestination] = useState<Destination | null>(null)
  const [collaboratorName, setCollaboratorName] = useState("")
  const [collaboratorEmail, setCollaboratorEmail] = useState("")
  const [collaboratorRole, setCollaboratorRole] = useState("Planner")
  const [isLoading, setIsLoading] = useState(true)
  const [isMapLocating, setIsMapLocating] = useState(true)
  const [mapFocus, setMapFocus] = useState<MapFocus | null>(null)

  useEffect(() => {
    Promise.all([
      fetch(`/api/trips?id=${id}`).then(res => (res.ok ? res.json() : null)),
      fetch(`/api/notes?tripId=${id}`).then(res => (res.ok ? res.json() : [])),
      fetch(`/api/destinations?tripId=${id}`).then(res => (res.ok ? res.json() : [])),
      fetch(`/api/collaborators?tripId=${id}`).then(res => (res.ok ? res.json() : [])),
    ])
      .then(async ([tripData, notesData, destinationsData, collaboratorsData]) => {
        setTrip(tripData)
        setNotes(notesData)
        setDestinations(destinationsData)
        setCollaborators(collaboratorsData)

        if (tripData?.destination) {
          const response = await fetch(`/api/geocode?query=${encodeURIComponent(tripData.destination)}`)
          const location = response.ok ? await response.json() : null

          if (location) {
            setMapFocus({ longitude: location.longitude, latitude: location.latitude, zoom: 11 })
            return
          }
        }

        const firstDestination = destinationsData[0]
        if (firstDestination) {
          setMapFocus({
            longitude: Number(firstDestination.longitude),
            latitude: Number(firstDestination.latitude),
            zoom: 12,
          })
        }
      })
      .finally(() => {
        setIsLoading(false)
        setIsMapLocating(false)
      })
  }, [id])

  const filteredNotes = selectedDestination
    ? notes.filter(note => note.destination_id === selectedDestination.id)
    : notes

  const notesByDestination = useMemo(() => {
    return notes.reduce<Record<string, number>>((counts, note) => {
      if (!note.destination_id) return counts
      counts[note.destination_id] = (counts[note.destination_id] ?? 0) + 1
      return counts
    }, {})
  }, [notes])

  async function addDestination(name: string, longitude: number, latitude: number, description?: string) {
    const res = await fetch("/api/destinations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tripId: id, name, longitude, latitude, description }),
    })
    const destination = await res.json()

    if (!res.ok) {
      throw new Error(destination.error ?? "Could not add destination")
    }

    setDestinations(current => [...current, destination])
  }

  async function saveTripName() {
    const nextName = nameDraft.trim()
    setIsSavingName(true)
    setNameError("")

    if (!trip || !nextName || isSavingName) {
      setNameDraft(trip?.name ?? "")
      setIsEditingName(false)
      return
    }
    try {
      const response = await fetch("/api/trips", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id : trip.id, name: nextName,
         }),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error ?? "Could not update trip name")
      }

      setTrip(current => current ? { ...current, name: nextName } : current,
      )
      setIsEditingName(false)
    } catch (error) {
      setNameError(error instanceof Error ? error.message : "Could not update trip name",)
    } finally{
      setIsSavingName(false)
    }
  }

  async function deleteDestination(destination: Destination) {
    const confirmed = window.confirm(
      `Are you sure you want to delete the destination "${destination.name}"? This action cannot be undone.`,
    )

    if (!confirmed) return

    const res = await fetch(`/api/destinations?id=${destination.id}`, { method: "DELETE" })
    if (!res.ok) {
      window.alert("Failed to delete destination. Please try again.")
      return
    }

    setDestinations(current => current.filter(item => item.id !== destination.id))
    if (selectedDestination?.id === destination.id) {
      setSelectedDestination(null)
    }
    if (detailDestination?.id === destination.id) {
      setDetailDestination(null)
    }
  }

  async function moveDestination(index: number, direction: -1 | 1) {
    const targetIndex = index + direction
    if (targetIndex < 0 || targetIndex >= destinations.length) return

    const previous = destinations
    const reordered = [...destinations]
    ;[reordered[index], reordered[targetIndex]] = [reordered[targetIndex], reordered[index]]
    setDestinations(reordered)

    const response = await fetch("/api/destinations", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tripId: id, destinationIds: reordered.map(destination => destination.id) }),
    })

    if (!response.ok) setDestinations(previous)
  }

  async function saveDestinationDescription(destinationId: string | number, description: string) {
    const response = await fetch("/api/destinations", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: destinationId, description }),
    })

    if (!response.ok) return

    setDestinations(current =>
      current.map(destination =>
        destination.id === destinationId ? { ...destination, description: description.trim() || null } : destination,
      ),
    )
  }

  async function addNote() {
    if (!newNote.trim()) return

    const res = await fetch("/api/notes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        tripId: id,
        text: newNote,
        destinationId: selectedDestination?.id ?? null,
      }),
    })

    const note = await res.json()
    setNotes([...notes, note])
    setNewNote("")
  }

  async function addCollaborator() {
    if (!collaboratorName.trim() || !collaboratorEmail.trim()) return

    const res = await fetch("/api/collaborators", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        tripId: id,
        name: collaboratorName,
        email: collaboratorEmail,
        role: collaboratorRole,
      }),
    })

    const collaborator = await res.json()
    setCollaborators([...collaborators, collaborator])
    setCollaboratorName("")
    setCollaboratorEmail("")
    setCollaboratorRole("Planner")
  }

  async function removeCollaborator(collaboratorId: string) {
    await fetch(`/api/collaborators?id=${collaboratorId}`, { method: "DELETE" })
    setCollaborators(collaborators.filter(collaborator => collaborator.id !== collaboratorId))
  }

  return (
    <div className="min-h-full bg-[#f7f7f2] px-6 py-6 text-slate-950 lg:px-8">
      <div className="mx-auto flex max-w-[1600px] flex-col gap-6">
        <header className="grid gap-5 border-b border-slate-200 pb-6 lg:grid-cols-[1fr_auto] lg:items-end">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-cyan-700">
              {trip?.destination ?? "Trip workspace"}
            </p>
            {isEditingName ? (
              <input
                aria-label="Trip name"
                autoFocus
                className="mt-2 w-full border-b-2 border-cyan-600 bg-transparent text-4xl font-bold outline-none"
                disabled={isSavingName}
                onBlur = {() => void saveTripName()}
                onChange={event => setNameDraft(event.target.value)}
                onKeyDown={event => {
                  if (event.key === "Enter") {
                    event.currentTarget.blur()
                  }
                  if (event.key === "Escape") {
                    setNameDraft(trip?.name ?? "")
                    setIsEditingName(false)
                    setNameError("")
                  }
                }}
                value={nameDraft}
              />
            ) : (
              <h1 className="mt-2 text-4xl font-bold">
                <button
                  className = "text-left hover:text-cyan-700"
                  onClick={() => {
                    setNameDraft(trip?.name ?? "")
                    setIsEditingName(true)
                }}
                title = "Rename trip"
                type = "button"
          >
                  {trip?.name ?? (isLoading ? "Loading..." : "Trip")}
                </button>
              </h1>
            )}
            {nameError && (
              <p className="mt-2 text-sm font-medium text-red-600">{nameError}</p>
            )}
            
            <p className="mt-2 text-slate-600">
              {trip?.date ? formatTripDate(trip.date) : "Date not set"}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-lg border border-slate-200 bg-white px-4 py-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Places</p>
              <p className="mt-1 text-2xl font-bold">{destinations.length}</p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white px-4 py-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Notes</p>
              <p className="mt-1 text-2xl font-bold">{notes.length}</p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white px-4 py-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">People</p>
              <p className="mt-1 text-2xl font-bold">{collaborators.length}</p>
            </div>
          </div>
        </header>

        <section className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
          <div className="grid gap-6">
            <section className="overflow-hidden border-y border-slate-300 bg-white">
              <div className="flex flex-col gap-1 border-b border-slate-200 px-1 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-lg font-bold">Map board</h2>
                  <p className="text-sm text-slate-500">Click the map to add a destination pin.</p>
                </div>
                <button
                  className="w-fit rounded-md border border-slate-300 px-3 py-2 text-sm font-semibold transition hover:border-cyan-600 hover:text-cyan-700"
                  onClick={() => setSelectedDestination(null)}
                >
                  All notes
                </button>
              </div>
              <div className="h-[62vh] min-h-[520px] max-h-[780px] bg-slate-200">
                {isMapLocating ? (
                  <div className="grid h-full place-items-center text-sm font-semibold text-slate-500">
                    Locating {trip?.destination ?? "trip destination"}...
                  </div>
                ) : (
                  <TripMap destinations={destinations} focusLocation={mapFocus} onAddDestination={addDestination} />
                )}
              </div>
            </section>

            <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
              <div className="mb-4 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-lg font-bold">Destinations</h2>
                  <p className="text-sm text-slate-500">Open a place for its photo and trip details.</p>
                </div>
                {selectedDestination && (
                  <p className="text-sm font-semibold text-cyan-700">Focused on {selectedDestination.name}</p>
                )}
              </div>

              {destinations.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-300 p-5 text-center text-sm text-slate-500">
                  Add your first pin from the map.
                </div>
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {destinations.map((destination, index) => (
                    <DestinationCard
                      destination={destination}
                      index={index}
                      isSelected={selectedDestination?.id === destination.id}
                      key={destination.id}
                      noteCount={notesByDestination[String(destination.id)] ?? 0}
                      onFocus={() => {
                        setSelectedDestination(destination)
                        setMapFocus({
                          longitude: Number(destination.longitude),
                          latitude: Number(destination.latitude),
                          zoom: 14,
                        })
                      }}
                      onMove={direction => moveDestination(index, direction)}
                      onOpenDetails={() => setDetailDestination(destination)}
                      onSaveDescription={description => saveDestinationDescription(destination.id, description)}
                      total={destinations.length}
                      onDelete={() => deleteDestination(destination)}
                    />
                  ))}
                </div>
              )}
            </section>
          </div>

          <aside className="grid gap-6">
            {trip?.destination && (
              <TripAssistant
                destination={trip.destination}
                onAddDestination={addDestination}
                onPreview={(longitude, latitude) => setMapFocus({ longitude, latitude, zoom: 14 })}
                tripId={id}
              />
            )}

            <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
              <div className="mb-4">
                <h2 className="text-lg font-bold">Collaborators</h2>
                <p className="text-sm text-slate-500">Invite friends or family into this plan.</p>
              </div>

              <form
                className="grid gap-3"
                onSubmit={e => {
                  e.preventDefault()
                  addCollaborator()
                }}
              >
                <input
                  className="rounded-md border border-slate-300 p-3 outline-none transition focus:border-cyan-600 focus:ring-2 focus:ring-cyan-100"
                  placeholder="Name"
                  value={collaboratorName}
                  onChange={e => setCollaboratorName(e.target.value)}
                />
                <input
                  className="rounded-md border border-slate-300 p-3 outline-none transition focus:border-cyan-600 focus:ring-2 focus:ring-cyan-100"
                  placeholder="Email"
                  type="email"
                  value={collaboratorEmail}
                  onChange={e => setCollaboratorEmail(e.target.value)}
                />
                <select
                  className="rounded-md border border-slate-300 bg-white p-3 outline-none transition focus:border-cyan-600 focus:ring-2 focus:ring-cyan-100"
                  value={collaboratorRole}
                  onChange={e => setCollaboratorRole(e.target.value)}
                >
                  <option>Planner</option>
                  <option>Viewer</option>
                  <option>Owner</option>
                </select>
                <button
                  className="rounded-md bg-slate-950 px-4 py-3 font-semibold text-white transition hover:bg-cyan-700 disabled:cursor-not-allowed disabled:bg-slate-300"
                  disabled={!collaboratorName || !collaboratorEmail}
                  type="submit"
                >
                  Invite collaborator
                </button>
              </form>

              <div className="mt-5 grid gap-3">
                {collaborators.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-slate-300 p-4 text-center text-sm text-slate-500">
                    No collaborators yet.
                  </p>
                ) : (
                  collaborators.map(collaborator => (
                    <div
                      key={collaborator.id}
                      className="flex items-start justify-between gap-3 rounded-lg border border-slate-200 p-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{collaborator.name}</p>
                        <p className="truncate text-sm text-slate-500">{collaborator.email}</p>
                        <p className="mt-1 text-xs font-semibold uppercase tracking-wide text-cyan-700">
                          {collaborator.role} - {collaborator.status}
                        </p>
                      </div>
                      <button
                        aria-label={`Remove ${collaborator.name}`}
                        className="grid h-8 w-8 shrink-0 place-items-center rounded-md border border-slate-200 text-slate-400 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                        onClick={() => removeCollaborator(collaborator.id)}
                      >
                        x
                      </button>
                    </div>
                  ))
                )}
              </div>
            </section>

            <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
              <div className="mb-4">
                <h2 className="text-lg font-bold">Notes</h2>
                <p className="text-sm text-slate-500">
                  {selectedDestination ? `For ${selectedDestination.name}` : "All trip notes"}
                </p>
              </div>

              <form
                className="mb-5 flex gap-2"
                onSubmit={e => {
                  e.preventDefault()
                  addNote()
                }}
              >
                <input
                  className="min-w-0 flex-1 rounded-md border border-slate-300 p-3 outline-none transition focus:border-cyan-600 focus:ring-2 focus:ring-cyan-100"
                  placeholder={selectedDestination ? `Note for ${selectedDestination.name}` : "General note"}
                  value={newNote}
                  onChange={e => setNewNote(e.target.value)}
                />
                <button
                  className="rounded-md bg-cyan-600 px-4 py-3 font-semibold text-white transition hover:bg-cyan-700 disabled:cursor-not-allowed disabled:bg-slate-300"
                  disabled={!newNote.trim()}
                  type="submit"
                >
                  Add
                </button>
              </form>

              <div className="grid max-h-[420px] gap-3 overflow-auto pr-1">
                {filteredNotes.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-slate-300 p-4 text-center text-sm text-slate-500">
                    No notes here yet.
                  </p>
                ) : (
                  filteredNotes.map(note => {
                    const destination = destinations.find(dest => String(dest.id) === String(note.destination_id))

                    return (
                      <article key={note.id} className="rounded-lg border border-slate-200 p-3">
                        {destination && (
                          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-cyan-700">
                            {destination.name}
                          </p>
                        )}
                        <p className="text-sm leading-6 text-slate-700">{note.text}</p>
                      </article>
                    )
                  })
                )}
              </div>
            </section>
          </aside>
        </section>
      </div>

      {detailDestination && (
        <DestinationDetailsDrawer
          destination={detailDestination}
          onClose={() => setDetailDestination(null)}
          onShowMap={() => {
            setSelectedDestination(detailDestination)
            setMapFocus({
              longitude: Number(detailDestination.longitude),
              latitude: Number(detailDestination.latitude),
              zoom: 14,
            })
            setDetailDestination(null)
          }}
        />
      )}
    </div>
  )
}
