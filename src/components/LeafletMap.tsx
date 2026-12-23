import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Crosshair, Navigation } from 'lucide-react';
import type { Report } from '../types.ts';

interface LeafletMapProps {
  mode: 'picker' | 'distribution' | 'navigate';
  center?: [number, number];
  zoom?: number;
  selectedPosition?: { lat: number; lng: number };
  onPickPosition?: (lat: number, lng: number) => void;
  reports?: Report[];
  onSelectReport?: (report: Report) => void;
  focusReport?: Report;
  heightClass?: string;
}

function getMarkerColor(report: Report): string {
  if (report.status === 'Selesai') return '#15803d';
  if (report.status === 'Ditolak' || report.status === 'Duplikat') return '#64748b';
  if (report.priority === 'Darurat' || report.status === 'Kendala') return '#dc2626';
  if (report.status === 'Menunggu Verifikasi') return '#d97706';
  return '#0284c7';
}

export default function LeafletMap({
  mode,
  center = [-7.4478, 112.7183],
  zoom = 12,
  selectedPosition,
  onPickPosition,
  reports = [],
  onSelectReport,
  focusReport,
  heightClass = 'h-80',
}: LeafletMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initialCenter: [number, number] = focusReport
      ? [focusReport.lat, focusReport.lng]
      : selectedPosition
      ? [selectedPosition.lat, selectedPosition.lng]
      : center;

    const map = L.map(containerRef.current, {
      center: initialCenter,
      zoom,
      scrollWheelZoom: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 19,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    if (mode === 'picker' && onPickPosition) {
      map.on('click', (e: L.LeafletMouseEvent) => {
        onPickPosition(
          Number(e.latlng.lat.toFixed(6)),
          Number(e.latlng.lng.toFixed(6))
        );
      });
    }

    setTimeout(() => {
      map.invalidateSize();
    }, 150);

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update markers & view when props change
  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    if (mode === 'picker' && selectedPosition) {
      const marker = L.circleMarker([selectedPosition.lat, selectedPosition.lng], {
        radius: 10,
        color: '#14532d',
        weight: 3,
        fillColor: '#16a34a',
        fillOpacity: 0.85,
      });
      marker.bindTooltip(
        `Titik Lokasi: ${selectedPosition.lat.toFixed(5)}, ${selectedPosition.lng.toFixed(5)}`,
        { direction: 'top', offset: [0, -8] }
      );
      marker.addTo(group);
      map.setView([selectedPosition.lat, selectedPosition.lng], map.getZoom(), {
        animate: true,
      });
    }

    if (mode === 'navigate' && focusReport) {
      const color = getMarkerColor(focusReport);
      const marker = L.circleMarker([focusReport.lat, focusReport.lng], {
        radius: 11,
        color: '#0f172a',
        weight: 2.5,
        fillColor: color,
        fillOpacity: 0.9,
      });
      marker.bindPopup(
        `<div style="min-width:180px">
          <div style="font-weight:700;font-size:12px">${focusReport.ticketNumber}</div>
          <div style="font-size:12px;margin-top:2px">${focusReport.categoryName}</div>
          <div style="font-size:11px;color:#475569;margin-top:2px">${focusReport.addressDetail}</div>
        </div>`
      );
      marker.addTo(group);
      marker.openPopup();
      map.setView([focusReport.lat, focusReport.lng], 15);
    }

    if (mode === 'distribution') {
      reports.forEach((r) => {
        const color = getMarkerColor(r);
        const marker = L.circleMarker([r.lat, r.lng], {
          radius: r.priority === 'Darurat' ? 10 : 8,
          color: '#ffffff',
          weight: 2,
          fillColor: color,
          fillOpacity: 0.9,
        });
        marker.bindTooltip(`${r.ticketNumber} · ${r.status}`, {
          direction: 'top',
          offset: [0, -6],
        });
        marker.on('click', () => {
          if (onSelectReport) onSelectReport(r);
        });
        marker.addTo(group);
      });
    }
  }, [mode, selectedPosition, reports, focusReport, onSelectReport]);

  const handleLocateGps = () => {
    if (!navigator.geolocation) {
      setGpsError('Browser tidak mendukung geolokasi GPS.');
      return;
    }
    setGpsLoading(true);
    setGpsError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsLoading(false);
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        if (onPickPosition) onPickPosition(lat, lng);
        mapRef.current?.setView([lat, lng], 16);
      },
      () => {
        setGpsLoading(false);
        setGpsError(
          'Izin GPS tidak tersedia. Klik langsung pada peta untuk menentukan koordinat.'
        );
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  return (
    <div className="space-y-2">
      <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
        <div ref={containerRef} className={`w-full ${heightClass}`} />

        {mode === 'picker' && (
          <div className="absolute top-3 right-3 z-30 flex items-center gap-2">
            <button
              type="button"
              onClick={handleLocateGps}
              disabled={gpsLoading}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white text-slate-900 border border-slate-300 shadow-sm text-xs font-medium hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Crosshair className="w-3.5 h-3.5 text-emerald-700" />
              {gpsLoading ? 'Mencari GPS...' : 'Gunakan GPS Saya'}
            </button>
          </div>
        )}

        {mode === 'navigate' && focusReport && (
          <div className="absolute bottom-3 right-3 z-30">
            <a
              href={`https://www.google.com/maps/dir/?api=1&destination=${focusReport.lat},${focusReport.lng}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-800 text-white shadow-sm text-xs font-medium hover:bg-emerald-900 transition-colors whitespace-nowrap"
            >
              <Navigation className="w-3.5 h-3.5" />
              Buka Navigasi Rute
            </a>
          </div>
        )}

        {mode === 'distribution' && (
          <div className="absolute bottom-3 left-3 z-30 bg-white/95 backdrop-blur-sm border border-slate-200 rounded-lg px-3 py-2 text-[11px] text-slate-700 flex flex-wrap items-center gap-3 shadow-sm">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-red-600 inline-block" />
              Darurat / Kendala
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-600 inline-block" />
              Menunggu Verifikasi
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-sky-600 inline-block" />
              Diproses
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-700 inline-block" />
              Selesai
            </span>
          </div>
        )}
      </div>

      {gpsError && (
        <p className="text-xs text-amber-700">{gpsError}</p>
      )}
    </div>
  );
}
