"use client";

import dynamic from "next/dynamic";
import type { ReactNode } from "react";

export interface MapMarker {
  id: string;
  position: { lat: number; lng: number };
  color: string;
  label?: string;
  popup?: ReactNode;
  size?: number;
  hollow?: boolean;
}

export interface MapViewProps {
  markers: MapMarker[];
  center?: { lat: number; lng: number };
  path?: { lat: number; lng: number }[];
  height?: number;
  onPick?: (p: { lat: number; lng: number }) => void;
  className?: string;
}

const LeafletMap = dynamic(() => import("./LeafletMap"), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse rounded-2xl bg-surface-2" />,
});

export function MapView(props: MapViewProps) {
  return (
    <div style={{ height: props.height ?? 320 }} className="relative z-0">
      <LeafletMap {...props} />
    </div>
  );
}
