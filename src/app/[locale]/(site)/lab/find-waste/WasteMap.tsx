'use client';

import 'leaflet/dist/leaflet.css';
import { MapContainer, TileLayer, CircleMarker, Circle, Tooltip } from 'react-leaflet';
import type { Offer } from './MarketClient';

/** Hassi Messaoud, used when the lab hasn't set its plant position yet. */
const FALLBACK: [number, number] = [31.68, 6.07];

/**
 * Leaflet + OpenStreetMap map for "Find waste". Tiles are muted with a CSS filter to match the
 * prototype; green/amber pins, a black plant dot and dashed 25/50/100 km rings.
 * Batch positions come pre-rounded (~5 km) from the database: exact wells never reach the browser.
 */
export default function WasteMap({ offers, plant, hot, labels }: { offers: Offer[]; plant: [number, number] | null; hot: string | null; labels: { aria: string; plant: string } }) {
  const center = plant ?? FALLBACK;
  return (
    <div role="img" aria-label={labels.aria} className="clay-map">
      <MapContainer center={center} zoom={8} scrollWheelZoom={false} style={{ width: '100%', height: 'min(64vh,560px)' }}>
        <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        {plant ? (
          <>
            {[25, 50, 100].map((km) => (
              <Circle key={km} center={plant} radius={km * 1000} pathOptions={{ color: '#0E6B57', weight: 1, dashArray: '4 6', fill: false, opacity: 0.55 }}>
                <Tooltip direction="bottom" permanent className="clay-ring">{km} km</Tooltip>
              </Circle>
            ))}
            <CircleMarker center={plant} radius={7} pathOptions={{ color: '#fff', weight: 2, fillColor: '#111', fillOpacity: 1 }}>
              <Tooltip direction="bottom" permanent offset={[0, 10]}>{labels.plant}</Tooltip>
            </CircleMarker>
          </>
        ) : null}
        {offers.filter((o) => o.lat != null && o.lng != null).map((o) => (
          <CircleMarker key={o.id} center={[o.lat as number, o.lng as number]} radius={hot === o.id ? 9 : 6}
            pathOptions={{ color: '#fff', weight: 2, fillColor: o.cert ? '#0E6B57' : '#c97a2b', fillOpacity: 1 }}>
            <Tooltip direction="top" permanent offset={[0, -8]}>{`${o.code} · ${o.qty} t`}</Tooltip>
          </CircleMarker>
        ))}
      </MapContainer>
    </div>
  );
}
