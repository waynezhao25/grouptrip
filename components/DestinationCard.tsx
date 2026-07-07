"use client"

type Destination = {
  id: string | number
  name: string
  longitude: number
  latitude: number
  description: string | null
}

type Props = {
  destination: Destination
  index: number
  total: number
  noteCount: number
  isSelected: boolean
  onMove: (direction: -1 | 1) => void
  onFocus: () => void
  onOpenDetails: () => void
  onSaveDescription: (description: string) => void
  onDelete: () => void
}

export default function DestinationCard({
  destination,
  index,
  total,
  noteCount,
  isSelected,
  onMove,
  onFocus,
  onOpenDetails,
  onSaveDescription,
  onDelete,
}: Props) {
  const token = process.env.NEXT_PUBLIC_MAPBOX_TOKEN
  const longitude = Number(destination.longitude)
  const latitude = Number(destination.latitude)
  const thumbnailUrl = token
    ? `https://api.mapbox.com/styles/v1/mapbox/satellite-streets-v12/static/pin-s+0891b2(${longitude},${latitude})/${longitude},${latitude},13,0/640x360@2x?access_token=${token}`
    : null

  return (
    <article
      className={`overflow-hidden rounded-lg border bg-white transition ${
        isSelected ? "border-cyan-600 ring-2 ring-cyan-100" : "border-slate-200 hover:border-slate-300"
      }`}
    >
      <button
        aria-label={`View details for ${destination.name}`}
        className="relative block aspect-[16/7] w-full overflow-hidden bg-slate-200 text-left"
        onClick={onOpenDetails}
        type="button"
      >
        {thumbnailUrl && (
          <span
            aria-hidden="true"
            className="absolute inset-0 bg-cover bg-center transition duration-300 hover:scale-[1.02]"
            style={{ backgroundImage: `url("${thumbnailUrl}")` }}
          />
        )}
        <span className="absolute left-3 top-3 grid h-9 w-9 place-items-center rounded-full border-2 border-white bg-slate-950 text-sm font-bold text-white shadow-md">
          {index + 1}
        </span>
        <span className="absolute bottom-3 right-3 rounded-md bg-white/95 px-2 py-1 text-xs font-bold text-slate-700 shadow-sm">
          {noteCount} {noteCount === 1 ? "note" : "notes"}
        </span>
      </button>

      <div className="grid gap-3 p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-wide text-cyan-700">Stop {index + 1}</p>
            <h3 className="mt-1 break-words text-lg font-bold text-slate-950">{destination.name}</h3>
          </div>
          <div className="flex shrink-0 gap-1">
            <button
              aria-label={`Move ${destination.name} earlier`}
              className="grid h-9 w-9 place-items-center rounded-md border border-slate-200 text-lg font-bold text-slate-600 transition hover:border-cyan-600 hover:text-cyan-700 disabled:cursor-not-allowed disabled:opacity-30"
              disabled={index === 0}
              onClick={() => onMove(-1)}
              title="Move earlier"
              type="button"
            >
              {"\u2191"}
            </button>
            <button
              aria-label={`Move ${destination.name} later`}
              className="grid h-9 w-9 place-items-center rounded-md border border-slate-200 text-lg font-bold text-slate-600 transition hover:border-cyan-600 hover:text-cyan-700 disabled:cursor-not-allowed disabled:opacity-30"
              disabled={index === total - 1}
              onClick={() => onMove(1)}
              title="Move later"
              type="button"
            >
              {"\u2193"}
            </button>
          </div>
        </div>

        <textarea
          className="min-h-20 resize-none rounded-md border border-slate-200 bg-slate-50 p-3 text-sm leading-5 text-slate-700 outline-none transition focus:border-cyan-600 focus:bg-white focus:ring-2 focus:ring-cyan-100"
          defaultValue={destination.description ?? ""}
          onBlur={event => {
            if (event.target.value.trim() !== (destination.description ?? "")) {
              onSaveDescription(event.target.value)
            }
          }}
          placeholder="Add what makes this stop worth visiting..."
        />
        <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-3">
          <div className="flex flex-wrap gap-4">
            <button
              className="w-fit text-sm font-semibold text-cyan-700 hover:text-cyan-900"
              onClick={onOpenDetails}
              type="button"
            >
              View photo and details
            </button>
            <button
              className="w-fit text-sm font-semibold text-slate-600 hover:text-slate-950"
              onClick={onFocus}
              type="button"
            >
              Show on map
            </button>
          </div>
          <button
            aria-label={`Delete ${destination.name}`}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-md border border-slate-200 text-xl text-slate-400 hover:border-red-200 hover:bg-red-50 hover:text-red-700"
            onClick={onDelete}
            title="Delete destination"
            type="button"
          >
            {"\u00d7"}
          </button>
        </div>
      </div>
    </article>
  )
}
