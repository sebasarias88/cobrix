"use client";

import { useEffect } from "react";
import L from "leaflet";
import { CircleMarker, MapContainer, Polyline, Popup, TileLayer, Tooltip, useMap, useMapEvents } from "react-leaflet";
import type { MapMarker, MapViewProps } from "./MapView";

function FitBounds({ markers, center }: { markers: MapMarker[]; center?: { lat: number; lng: number } }) {
  const map = useMap();
  useEffect(() => {
    map.invalidateSize();
    const pts = markers.map((m) => [m.position.lat, m.position.lng] as [number, number]);
    if (pts.length > 1) map.fitBounds(L.latLngBounds(pts), { padding: [28, 28], maxZoom: 16, animate: false });
    else if (pts.length === 1) map.setView(pts[0], 16, { animate: false });
    else if (center) map.setView([center.lat, center.lng], 14);
    const t = setTimeout(() => {
      map.invalidateSize();
      if (pts.length > 1) map.fitBounds(L.latLngBounds(pts), { padding: [28, 28], maxZoom: 16, animate: false });
    }, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [markers.length, map]);
  return null;
}

function PickHandler({ onPick }: { onPick: (p: { lat: number; lng: number }) => void }) {
  useMapEvents({ click: (e) => onPick({ lat: e.latlng.lat, lng: e.latlng.lng }) });
  return null;
}

export default function LeafletMap({ markers, center, path, height = 320, onPick, className }: MapViewProps) {
  const c = center ?? markers[0]?.position ?? { lat: 4.5339, lng: -75.6811 };
  return (
    <div className={className} style={{ height }}>
      <MapContainer center={[c.lat, c.lng]} zoom={14} zoomSnap={0.25} scrollWheelZoom={false} style={{ height: "100%", width: "100%", borderRadius: 16 }} attributionControl>
        <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        <FitBounds markers={markers} center={center} />
        {onPick && <PickHandler onPick={onPick} />}
        {path && path.length > 1 && <Polyline positions={path.map((p) => [p.lat, p.lng])} pathOptions={{ color: "#7cb518", weight: 3, opacity: 0.8, dashArray: "6 6" }} />}
        {markers.map((m) => (
          <CircleMarker
            key={m.id}
            center={[m.position.lat, m.position.lng]}
            radius={m.size ?? 8}
            pathOptions={{ color: "#ffffff", weight: 2, fillColor: m.color, fillOpacity: m.hollow ? 0.15 : 1 }}
          >
            {m.label && (
              <Tooltip direction="top" offset={[0, -6]}>
                {m.label}
              </Tooltip>
            )}
            {m.popup && <Popup>{m.popup}</Popup>}
          </CircleMarker>
        ))}
      </MapContainer>
    </div>
  );
}
