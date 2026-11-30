import { useState, useEffect, useRef, useMemo } from 'react';
import { Link } from 'react-router-dom';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MapPin, Navigation, Globe, UserPlus, Check, MessageSquare, X, Plus, Minus, Layers } from 'lucide-react';
import { getRoleLabel, getRoleColor } from '../utils/auth.js';

const DEFAULT_ORIGIN = { city: 'MSEC Campus, Chennai', country: 'India', lat: 13.0674, lng: 80.2376 };

const FALLBACK_COORDS = [
  { city: 'Chennai', country: 'India', lat: 13.0827, lng: 80.2707 },
  { city: 'Bengaluru', country: 'India', lat: 12.9716, lng: 77.5946 },
  { city: 'Hyderabad', country: 'India', lat: 17.385, lng: 78.4867 },
  { city: 'Mumbai', country: 'India', lat: 19.076, lng: 72.8777 },
  { city: 'Mountain View, CA', country: 'USA', lat: 37.3861, lng: -122.0839 },
  { city: 'Seattle, WA', country: 'USA', lat: 47.6062, lng: -122.3321 },
  { city: 'London', country: 'UK', lat: 51.5072, lng: -0.1276 },
  { city: 'Singapore', country: 'Singapore', lat: 1.3521, lng: 103.8198 },
];

function getInitials(name) {
  return (name || 'U')
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

// Compute a smooth quadratic Bezier curve of [lat, lng] points between two coordinates
function buildArcPoints(fromLat, fromLng, toLat, toLng, steps = 14) {
  const pts = [];
  const midLat = (fromLat + toLat) / 2;
  const midLng = (fromLng + toLng) / 2;
  const dist = Math.hypot(toLat - fromLat, toLng - fromLng);
  const offset = Math.min(18, dist * 0.22);
  const ctrlLat = midLat + offset;
  const ctrlLng = midLng;

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const inv = 1 - t;
    const lat = inv * inv * fromLat + 2 * inv * t * ctrlLat + t * t * toLat;
    const lng = inv * inv * fromLng + 2 * inv * t * ctrlLng + t * t * toLng;
    pts.push([lat, lng]);
  }
  return pts;
}

export default function WorldNetworkMap({
  currentUser,
  users = [],
  onConnect,
  onMessage,
  sentRequests = {},
}) {
  const [myLocation, setMyLocation] = useState(() => {
    if (currentUser?.location?.lat && currentUser?.location?.lng) {
      return currentUser.location;
    }
    return DEFAULT_ORIGIN;
  });
  const [locating, setLocating] = useState(false);
  const [viewMode, setViewMode] = useState('world');
  const [mapStyle, setMapStyle] = useState('canvas'); // 'canvas' | 'satellite'
  const [selectedUser, setSelectedUser] = useState(null);

  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const layerGroupRef = useRef(null);
  const tileLayerRef = useRef(null);
  const labelLayerRef = useRef(null);

  const mappedUsers = useMemo(() => {
    return users.map((u, idx) => {
      const hasValidCoords =
        u.location &&
        Number.isFinite(Number(u.location.lat)) &&
        Number.isFinite(Number(u.location.lng));
      const loc = hasValidCoords
        ? {
          city: u.location.city || 'Campus Member',
          country: u.location.country || '',
          lat: Number(u.location.lat),
          lng: Number(u.location.lng),
        }
        : FALLBACK_COORDS[idx % FALLBACK_COORDS.length];
      const angle = (idx * 137.5 * Math.PI) / 180;
      const jitterLat = hasValidCoords ? Math.sin(angle) * 0.25 : 0;
      const jitterLng = hasValidCoords ? Math.cos(angle) * 0.25 : 0;
      return {
        ...u,
        resolvedLocation: loc,
        coords: [loc.lat + jitterLat, loc.lng + jitterLng],
      };
    });
  }, [users]);

  // Initialize Leaflet map once
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container || mapRef.current) return;
    if (container._leaflet_id) {
      container._leaflet_id = null;
    }

      const map = L.map(container, {
        center: [22, 20],
        zoom: 2,
        minZoom: 2,
        maxZoom: 16,
        worldCopyJump: true,
        preferCanvas: true,
        zoomAnimation: true,
        fadeAnimation: true,
        zoomControl: false,
        attributionControl: false,
      });

      const baseLayer = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',
        { maxZoom: 16, updateWhenIdle: true, keepBuffer: 2 }
      ).addTo(map);
      const labelsLayer = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
        { maxZoom: 16, updateWhenIdle: true, keepBuffer: 2 }
      ).addTo(map);

      const group = L.layerGroup().addTo(map);
      mapRef.current = map;
      layerGroupRef.current = group;
      tileLayerRef.current = baseLayer;
      labelLayerRef.current = labelsLayer;

      const resizeTimer = setTimeout(() => {
        map.invalidateSize();
      }, 150);

    return () => {
      clearTimeout(resizeTimer);
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
      tileLayerRef.current = null;
      labelLayerRef.current = null;
    };
  }, []);

  // Switch between Satellite and Light Street map tiles
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (tileLayerRef.current) map.removeLayer(tileLayerRef.current);
    if (labelLayerRef.current) {
      map.removeLayer(labelLayerRef.current);
      labelLayerRef.current = null;
    }
    if (mapStyle === 'satellite') {
      tileLayerRef.current = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        { maxZoom: 18 }
      ).addTo(map);
      labelLayerRef.current = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
        { maxZoom: 18 }
      ).addTo(map);
    } else {
      tileLayerRef.current = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',
        { maxZoom: 16 }
      ).addTo(map);
      labelLayerRef.current = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
        { maxZoom: 16 }
      ).addTo(map);
    }
  }, [mapStyle]);

  // Update markers and connection arcs whenever origin or users change
  useEffect(() => {
    const group = layerGroupRef.current;
    if (!group || !mapRef.current) return;
    if (!Number.isFinite(myLocation.lat) || !Number.isFinite(myLocation.lng)) return;
    group.clearLayers();

    // Draw connection arcs first
    mappedUsers.forEach((u) => {
      const isConnected = u.connectionStatus === 'accepted';
      const isSelected = selectedUser?._id === u._id;
      const arcPts = buildArcPoints(myLocation.lat, myLocation.lng, u.coords[0], u.coords[1]);
      L.polyline(arcPts, {
        color: isSelected ? '#f59e0b' : isConnected ? (mapStyle === 'satellite' ? '#38bdf8' : '#0f172a') : '#94a3b8',
        weight: isSelected ? 3.2 : isConnected ? 2.4 : 1.5,
        opacity: isSelected ? 0.95 : isConnected ? 0.85 : 0.55,
        dashArray: isConnected || isSelected ? null : '5 6',
      }).addTo(group);
    });

    // Current user origin beacon
    const myInitials = getInitials(currentUser?.name || currentUser?.email || 'Me');
    const originIcon = L.divIcon({
      className: 'msgione-map-marker',
      html: `
        <div style="position:relative;display:flex;align-items:center;justify-content:center;width:40px;height:40px;">
          <span style="position:absolute;inset:0;border-radius:9999px;background:rgba(245,158,11,0.35);animation:ping 1.8s cubic-bezier(0,0,0.2,1) infinite;"></span>
          <div style="position:relative;width:34px;height:34px;border-radius:9999px;background:#0f172a;border:3px solid #f59e0b;color:#fff;font-weight:800;font-size:11px;display:flex;align-items:center;justify-content:center;box-shadow:0 4px 14px rgba(15,23,42,0.45);">
            ${myInitials}
          </div>
        </div>
      `,
      iconSize: [40, 40],
      iconAnchor: [20, 20],
    });
    L.marker([myLocation.lat, myLocation.lng], { icon: originIcon, zIndexOffset: 500 })
      .bindTooltip(`You · ${myLocation.city}`, { direction: 'top', offset: [0, -18] })
      .addTo(group);

    // Member markers with profile photo or initials + role ring
    mappedUsers.forEach((u) => {
      const borderColor =
        u.role === 'alumni' ? '#f59e0b' : u.role === 'faculty' ? '#7c3aed' : '#0284c7';
      const bgColor =
        u.role === 'alumni' ? '#d97706' : u.role === 'faculty' ? '#6d28d9' : '#0369a1';
      const isSelected = selectedUser?._id === u._id;
      const size = isSelected ? 40 : 34;

      const inner = u.profilePhoto
        ? `<img src="${u.profilePhoto}" alt="${u.name || ''}" style="width:100%;height:100%;object-fit:cover;border-radius:9999px;" />`
        : `<span>${getInitials(u.name)}</span>`;

      const icon = L.divIcon({
        className: 'msgione-map-marker',
        html: `
          <div style="width:${size}px;height:${size}px;border-radius:9999px;border:3px solid ${borderColor};background:${bgColor};color:#fff;font-weight:700;font-size:11px;display:flex;align-items:center;justify-content:center;box-shadow:0 4px 12px rgba(0,0,0,0.28);overflow:hidden;cursor:pointer;">
            ${inner}
          </div>
        `,
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2],
      });

      const marker = L.marker(u.coords, { icon, zIndexOffset: isSelected ? 400 : 100 }).addTo(group);
      marker.bindTooltip(`${u.name} · ${u.resolvedLocation.city}`, {
        direction: 'top',
        offset: [0, -16],
      });
      marker.on('click', () => {
        setSelectedUser(u);
      });
    });
  }, [mappedUsers, myLocation, selectedUser, currentUser, mapStyle]);

  const handleSwitchView = (mode) => {
    setViewMode(mode);
    const map = mapRef.current;
    if (!map) return;
    if (mode === 'india') {
      const zoom = window.innerWidth < 640 ? 4 : 5;
      map.flyTo([18.5, 79.0], zoom, { duration: 0.8 });
    } else {
      map.flyTo([22, 20], 2, { duration: 0.8 });
    }
  };

  const handleDetectLocation = () => {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const next = {
          city: 'Your Live GPS Location',
          country: '',
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        setMyLocation(next);
        mapRef.current?.flyTo([next.lat, next.lng], 10, { duration: 1.2 });
        setLocating(false);
      },
      () => {
        setLocating(false);
      },
      { timeout: 6000 }
    );
  };

  return (
    <div className="glass-panel overflow-hidden shadow-xl">
      {/* Compact Single-Line Map Header */}
      <div className="flex flex-nowrap items-center justify-between gap-1.5 sm:gap-2 px-3 sm:px-5 py-2.5 border-b border-slate-200/80 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <div className="w-6 h-6 sm:w-8 sm:h-8 rounded-lg sm:rounded-xl royal-gradient text-white flex items-center justify-center shadow-sm flex-shrink-0">
            <Globe className="h-3 w-3 sm:h-4 sm:w-4 text-amber-300" />
          </div>
          <div className="min-w-0">
            <h2 className="text-xs sm:text-sm font-black tracking-tight text-slate-900 dark:text-white flex items-center gap-1 sm:gap-1.5 truncate">
              <span className="sm:hidden truncate">Community</span>
              <span className="hidden sm:inline truncate">Campus Community</span>
              <span className="text-[10px] font-bold px-1.5 sm:px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 flex-shrink-0">
                {mappedUsers.length}
                <span className="hidden sm:inline"> {mappedUsers.length === 1 ? 'Member' : 'Members'}</span>
              </span>
            </h2>
            <p className="hidden sm:flex text-[11px] text-slate-500 dark:text-slate-400 items-center gap-1">
              <MapPin className="h-3 w-3 text-rose-500" />
              Based in <span className="font-semibold text-slate-700 dark:text-slate-200">{myLocation.city}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 sm:gap-1.5 flex-shrink-0">
          <div className="flex items-center rounded-xl bg-slate-100 dark:bg-slate-800 p-0.5 text-[10px] sm:text-[11px] font-bold">
            {['world', 'india'].map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => handleSwitchView(mode)}
                className={`px-2 sm:px-2.5 py-1 rounded-lg capitalize transition-colors whitespace-nowrap ${
                  viewMode === mode
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setMapStyle((s) => (s === 'canvas' ? 'satellite' : 'canvas'))}
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100"
            title="Switch map layer"
          >
            <Layers className="h-3.5 w-3.5 text-amber-500" />
            <span>{mapStyle === 'canvas' ? 'Minimal' : 'Satellite'}</span>
          </button>

          <button
            type="button"
            onClick={handleDetectLocation}
            disabled={locating}
            className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-xl bg-slate-900 text-white text-[11px] sm:text-xs font-bold hover:opacity-90 disabled:opacity-50 transition-opacity"
          >
            <Navigation className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-amber-400" />
            <span className="sm:hidden">{locating ? '…' : 'GPS'}</span>
            <span className="hidden sm:inline">{locating ? 'Locating…' : 'Use Live GPS'}</span>
          </button>
        </div>
      </div>

      {/* Real Leaflet Map Container */}
      <div data-lenis-prevent className="relative w-full h-[240px] sm:h-[360px] lg:h-[420px] bg-slate-100">
        <div ref={mapContainerRef} className="w-full h-full z-0" />

        {/* Custom MSGI ONE Zoom Controls */}
        <div className="absolute top-2.5 left-2.5 z-[800] flex flex-col gap-1">
          <button
            type="button"
            onClick={() => mapRef.current?.zoomIn()}
            className="w-8 h-8 rounded-lg bg-white/95 dark:bg-slate-900/95 backdrop-blur border border-slate-200/80 dark:border-slate-700 text-slate-800 dark:text-white shadow-md flex items-center justify-center hover:scale-105 transition-transform"
            aria-label="Zoom in"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => mapRef.current?.zoomOut()}
            className="w-8 h-8 rounded-lg bg-white/95 dark:bg-slate-900/95 backdrop-blur border border-slate-200/80 dark:border-slate-700 text-slate-800 dark:text-white shadow-md flex items-center justify-center hover:scale-105 transition-transform"
            aria-label="Zoom out"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Legend */}
        <div className="pointer-events-none absolute bottom-2.5 left-2.5 z-[800] flex items-center gap-2.5 px-2.5 py-1 rounded-lg bg-slate-950/80 backdrop-blur border border-white/10 text-[10px] font-semibold text-slate-100 shadow-md">
          <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-amber-400" /> You / Alumni</span>
          <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-sky-400" /> Students</span>
          <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-violet-400" /> Faculty</span>
        </div>

          {/* Selected Marker Popup Card */}
          {selectedUser && (
              <div className="absolute bottom-3 left-3 right-3 sm:left-auto sm:w-72 z-[1000] bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl p-3.5 animate-slideUp">
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-10 h-10 rounded-full bg-slate-900 text-white text-xs font-bold flex items-center justify-center flex-shrink-0 overflow-hidden">
                      {selectedUser.profilePhoto ? (
                        <img src={selectedUser.profilePhoto} alt={selectedUser.name} className="w-full h-full object-cover" />
                      ) : (
                        getInitials(selectedUser.name)
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{selectedUser.name}</p>
                      <span className={`inline-block text-[9px] font-semibold border px-1.5 py-0.2 rounded-full ${getRoleColor(selectedUser.role)}`}>
                        {getRoleLabel(selectedUser.role)}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedUser(null)}
                    className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
                    aria-label="Close"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                {selectedUser.profession && (
              <p className="text-[11px] font-semibold text-slate-800 dark:text-slate-200 mb-1 truncate">
                {selectedUser.profession}{selectedUser.company ? ` @ ${selectedUser.company}` : ''}
              </p>
            )}
            <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1 mb-1.5">
                  <MapPin className="h-3 w-3 text-rose-500 flex-shrink-0" />
                  <span className="truncate">
                    {selectedUser.resolvedLocation.city}
                    {selectedUser.resolvedLocation.country ? `, ${selectedUser.resolvedLocation.country}` : ''}
                  </span>
                </p>
                {selectedUser.bio && (
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2 mb-3">{selectedUser.bio}</p>
                )}

                <div className="flex items-center gap-2">
                  {selectedUser.connectionStatus === 'accepted' ? (
                    <button
                      type="button"
                      onClick={() => onMessage?.(selectedUser._id)}
                      className="flex-1 btn-royal text-white py-1.5 text-[11px] font-bold flex items-center justify-center gap-1"
                    >
                      <MessageSquare className="h-3 w-3" /> Message
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={sentRequests[selectedUser._id] === 'sent' || selectedUser.connectionStatus === 'pending'}
                      onClick={() => onConnect?.(selectedUser._id)}
                      className="flex-1 btn-royal text-white py-1.5 text-[11px] font-bold flex items-center justify-center gap-1 disabled:opacity-60"
                    >
                      {sentRequests[selectedUser._id] === 'sent' || selectedUser.connectionStatus === 'pending' ? (
                        <>
                          <Check className="h-3 w-3" /> Pending
                        </>
                      ) : (
                        <>
                          <UserPlus className="h-3 w-3" /> Connect
                        </>
                      )}
                    </button>
                  )}
                  <Link
                    to={`/profile/${selectedUser._id}`}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Profile
                  </Link>
                </div>
              </div>
        )}
            </div>
    </div>
        );
}
