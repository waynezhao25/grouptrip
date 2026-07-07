"use client"

import { useEffect, useRef, useState } from "react"
import Map, { MapMouseEvent, MapRef, Marker, NavigationControl, Popup } from "react-map-gl/mapbox"
import "mapbox-gl/dist/mapbox-gl.css"

type Destination = {
  id: string | number
  name: string
  longitude: number
  latitude: number
}

type Props = {
  destinations: Destination[]
  onAddDestination: (name: string, longitude: number, latitude: number) => void
  focusLocation?: {
    longitude: number
    latitude: number
    zoom?: number
  } | null
}

export default function TripMap({ destinations, onAddDestination, focusLocation }: Props) {
  const mapRef = useRef<MapRef>(null)
  const [pendingPin, setPendingPin] = useState<{ longitude: number; latitude: number } | null>(null)
  const [pinName, setPinName] = useState("")
  const [selectedDestination, setSelectedDestination] = useState<Destination | null>(null)

  useEffect(() => {
    if (!focusLocation) return

    mapRef.current?.flyTo({
      center: [focusLocation.longitude, focusLocation.latitude],
      zoom: focusLocation.zoom ?? 9,
      duration: 900,
    })
  }, [focusLocation])

  function handleMapClick(e: MapMouseEvent) {
    setPendingPin({ longitude: e.lngLat.lng, latitude: e.lngLat.lat })
    setPinName("")
  }

  function confirmPin() {
    if (!pinName || !pendingPin) return
    onAddDestination(pinName, pendingPin.longitude, pendingPin.latitude)
    setPendingPin(null)
    setPinName("")
  }

  return (
    <Map
      ref={mapRef}
      mapboxAccessToken={process.env.NEXT_PUBLIC_MAPBOX_TOKEN}
      initialViewState={
        focusLocation
          ? {
              longitude: focusLocation.longitude,
              latitude: focusLocation.latitude,
              zoom: focusLocation.zoom ?? 11,
            }
          : { longitude: 0, latitude: 20, zoom: 2 }
      }
      projection={{ name: "mercator" }}
      mapStyle="mapbox://styles/mapbox/streets-v12"
      dragRotate={false}
      touchPitch={false}
      maxPitch={0}
      onClick={handleMapClick}
      reuseMaps
      style={{ width: "100%", height: "100%" }}
    >
      <NavigationControl position="top-right" showCompass={false} />

      {destinations.map(dest => (
        <Marker
          key={dest.id}
          longitude={dest.longitude}
          latitude={dest.latitude}
          onClick={e => {
            e.originalEvent.stopPropagation()
            setSelectedDestination(dest)
          }}
        >
          <button
            aria-label={`Open ${dest.name}`}
            className="grid h-8 w-8 cursor-pointer place-items-center rounded-full border-2 border-white bg-cyan-600 text-white shadow-lg transition 
              hover:scale-110"
          >
            <span className="h-2.5 w-2.5 rounded-full bg-white" />
          </button>
        </Marker>
      ))}

      {selectedDestination && (
        <Popup
          longitude={selectedDestination.longitude}
          latitude={selectedDestination.latitude}
          onClose={() => setSelectedDestination(null)}
        >
          <p className="font-semibold text-slate-900">{selectedDestination.name}</p>
        </Popup>
      )}

      {pendingPin && (
        <Popup
          longitude={pendingPin.longitude}
          latitude={pendingPin.latitude}
          onClose={() => setPendingPin(null)}
        >
          <div className="flex min-w-48 flex-col gap-2 p-1">
            <input
              className="rounded-md border border-slate-200 p-2 text-sm text-slate-900 outline-none focus:border-cyan-600"
              placeholder="Destination name"
              value={pinName}
              onChange={e => setPinName(e.target.value)}
            />
            <button
              className="rounded-md bg-cyan-600 px-3 py-2 text-sm font-semibold text-white transition hover:bg-cyan-700"
              onClick={confirmPin}
            >
              Add pin
            </button>
          </div>
        </Popup>
      )}
    </Map>
  )
}
