import { useState, useEffect, useRef, useMemo } from 'react';
import { Link } from 'react-router-dom';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MapPin, Navigation, Globe, UserPlus, Check, MessageSquare, ShieldCheck, X, Plus, Minus, Layers } from 'lucide-react';
import { getRoleLabel, getRoleColor } from '../utils/auth.js';

const DEFAULT_ORIGIN = { city: 'MSEC Campus, Chennai', country: 'India', lat: 13.0674, lng: 80.2376 };

const FALLBACK_COORDS = [
  { city: 'Chennai', country: 'India', lat: 13.0827, lng: 80.2707 },
  { city: 'Bengaluru', country: 'India', lat: 12.9716, lng: 77.5946 },
  { city: 'Hyderabad', country: 'India', lat: 17.385, lng: 78.4867 },
  { city: 'Mumbai', country: 'India', lat: 19.076, lng: 72.8777 },
  { city: 'Mountain View, CA', country: 'USA', lat: 37.3861, lng: -122.0839 },
  { city: 'San Francisco', country: 'USA', lat: 37.7749, lng: -122.4194 },
  { city: 'Bay Area', country: 'USA', lat: 37.6, lng: -122.3 },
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

function hasCoordinates(location) {
  if (!location || location.lat === null || location.lat === undefined || location.lng === null || location.lng === undefined) {
    return false;
  }
  if (String(location.lat).trim() === '' || String(location.lng).trim() === '') return false;
  const lat = Number(location.lat);
  const lng = Number(location.lng);
  return Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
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
    if (hasCoordinates(currentUser?.location)) {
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
      const location = u.location || {};
      const hasValidCoords = hasCoordinates(location);
      const city = String(location.city || '').trim();
      const normalizedCity = city.toLowerCase();
      const country = String(location.country || '').trim().toLowerCase();
      const fallbackLocation = city
        ? FALLBACK_COORDS.find((item) => {
          const knownCity = item.city.toLowerCase();
          const knownCountry = item.country.toLowerCase();
          const countryMatches = !country || country === knownCountry
            || (knownCountry === 'usa' && ['us', 'united states', 'united states of america'].includes(country))
            || (knownCountry === 'uk' && ['gb', 'united kingdom'].includes(country));
          return countryMatches && (normalizedCity === knownCity || normalizedCity.startsWith(`${knownCity},`));
        })
        : null;
      const loc = hasValidCoords
        ? {
          city: city || 'Campus Member',
          country: location.country || '',
          lat: Number(location.lat),
          lng: Number(location.lng),
        }
        : fallbackLocation;
      if (!loc) return null;
      const angle = (idx * 137.5 * Math.PI) / 180;
      const jitterLat = Math.sin(angle) * 0.04;
      const jitterLng = Math.cos(angle) * 0.04;
      return {
        ...u,
        resolvedLocation: loc,
        coords: [loc.lat + jitterLat, loc.lng + jitterLng],
      };
    }).filter(Boolean);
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

      const mapTilerKey = import.meta.env.VITE_MAP_API_KEY;
      const baseLayer = L.tileLayer(
        mapTilerKey
          ? `https://api.maptiler.com/maps/streets-v2/256/{z}/{x}/{y}.png?key=${mapTilerKey}`
          : 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{y}/{x}{r}.png',
        { maxZoom: 18, updateWhenIdle: true, updateWhenZooming: false, keepBuffer: 4, ...(mapTilerKey ? {} : { subdomains: 'abcd' }) }
      ).addTo(map);

      const group = L.layerGroup().addTo(map);
      mapRef.current = map;
      layerGroupRef.current = group;
      tileLayerRef.current = baseLayer;
      labelLayerRef.current = null;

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
    const mapTilerKey = import.meta.env.VITE_MAP_API_KEY;
    if (mapStyle === 'satellite') {
      if (mapTilerKey) {
        tileLayerRef.current = L.tileLayer(
          `https://api.maptiler.com/maps/hybrid/256/{z}/{x}/{y}.jpg?key=${mapTilerKey}`,
          { maxZoom: 18, updateWhenIdle: true, keepBuffer: 2 }
        ).addTo(map);
      } else {
        tileLayerRef.current = L.tileLayer(
          'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
          { maxZoom: 18 }
        ).addTo(map);
        labelLayerRef.current = L.tileLayer(
          'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
          { maxZoom: 18 }
        ).addTo(map);
      }
    } else {
      tileLayerRef.current = L.tileLayer(
        mapTilerKey
          ? `https://api.maptiler.com/maps/streets-v2/256/{z}/{x}/{y}.png?key=${mapTilerKey}`
          : 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{y}/{x}{r}.png',
        { maxZoom: 18, updateWhenIdle: true, updateWhenZooming: false, keepBuffer: 4, ...(mapTilerKey ? {} : { subdomains: 'abcd' }) }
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

    const renderTeardropPin = ({ photo, initials, pinColor, innerBg, isSelected = false, isOrigin = false }) => {
      const w = isOrigin ? 44 : isSelected ? 44 : 36;
      const h = Math.round(w * 1.25);
      const avatarSize = Math.round(w * 0.68);
      const avatarTop = Math.round((w - avatarSize) / 2);
      const fontSize = isOrigin || isSelected ? 12 : 10;

      const avatarContent = photo
        ? `<img src="${photo}" alt="" loading="lazy" decoding="async" style="width:100%;height:100%;object-fit:cover;display:block;border-radius:9999px;" />`
        : `<span style="line-height:1;">${initials}</span>`;

      return L.divIcon({
        className: 'msgione-map-marker',
        html: `
          <div style="position:relative;width:${w}px;height:${h}px;cursor:pointer;filter:drop-shadow(0 4px 8px rgba(15,23,42,0.34));">
            <svg viewBox="0 0 40 50" width="${w}" height="${h}" style="display:block;overflow:visible;">
              <path
                d="M20 2 C10.06 2 2 10.06 2 20 C2 31.6 16.4 45.2 20 49.5 C23.6 45.2 38 31.6 38 20 C38 10.06 29.94 2 20 2 Z"
                fill="${pinColor}"
                stroke="#ffffff"
                stroke-width="2.4"
                stroke-linejoin="miter"
              />
            </svg>
            <div style="position:absolute;top:${avatarTop}px;left:50%;transform:translateX(-50%);width:${avatarSize}px;height:${avatarSize}px;border-radius:9999px;background:${innerBg};border:2px solid rgba(255,255,255,0.94);color:#ffffff;font-weight:800;font-size:${fontSize}px;display:flex;align-items:center;justify-content:center;overflow:hidden;">
              ${avatarContent}
            </div>
          </div>
        `,
        iconSize: [w, h],
        iconAnchor: [w / 2, h],
      });
    };

    // Current user origin teardrop pin
    const myInitials = getInitials(currentUser?.name || currentUser?.email || 'Me');
    const originIcon = renderTeardropPin({
      photo: currentUser?.profilePhoto,
      initials: myInitials,
      pinColor: '#26363A',
      innerBg: '#387E89',
      isOrigin: true,
    });
    L.marker([myLocation.lat, myLocation.lng], { icon: originIcon, zIndexOffset: 500 })
      .bindTooltip(`You · ${myLocation.city}`, { direction: 'top', offset: [0, -48] })
      .addTo(group);

    // Member teardrop pins with profile photo or initials + brand role palette
    mappedUsers.forEach((u) => {
      const pinColor =
        u.role === 'alumni' ? '#E88B6B' : u.role === 'faculty' ? '#48B0A8' : '#387E89';
      const innerBg =
        u.role === 'alumni' ? '#D67352' : u.role === 'faculty' ? '#36968E' : '#2A636D';
      const isSelected = selectedUser?._id === u._id;

      const icon = renderTeardropPin({
        photo: u.profilePhoto,
        initials: getInitials(u.name),
        pinColor,
        innerBg,
        isSelected,
      });

      const marker = L.marker(u.coords, { icon, zIndexOffset: isSelected ? 400 : 100 }).addTo(group);
      marker.bindTooltip(`${u.name} · ${u.resolvedLocation.city}`, {
        direction: 'top',
        offset: [0, isSelected ? -48 : -40],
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
    <div className="relative isolate z-0 rounded-3xl overflow-hidden border border-[#E5EAE7] dark:border-slate-800 shadow-sm bg-[#e6f3f3]">
      {/* Real Leaflet Map Container with Floating Overlay Controls */}
      <div data-lenis-prevent className="relative w-full h-[270px] sm:h-[380px] lg:h-[430px]">
        <div ref={mapContainerRef} className="w-full h-full z-0" />

        {/* Top Floating Controls Bar */}
        <div className="pointer-events-none absolute top-3 inset-x-3 z-[800] flex items-center justify-between gap-2">
          {/* Top-Left Community Pill */}
          <div className="pointer-events-auto inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-[#E5EAE7] dark:border-slate-700 shadow-md">
            <span className="w-2 h-2 rounded-full bg-[#387E89] flex-shrink-0" />
            <span className="text-xs font-bold text-[#26363A] dark:text-white">
              Community
            </span>
            <span className="text-[10px] font-black px-1.5 py-0.5 rounded-full bg-[#387E89]/10 text-[#387E89]">
              {mappedUsers.length}
            </span>
          </div>

          {/* Top-Right World | India + Layer Switcher */}
          <div className="pointer-events-auto flex items-center gap-1.5">
            <div className="flex items-center rounded-full bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-[#E5EAE7] dark:border-slate-700 p-0.5 text-[11px] font-bold shadow-md">
              {['world', 'india'].map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => handleSwitchView(mode)}
                  className={`px-3 py-1 rounded-full capitalize transition-colors whitespace-nowrap ${
                    viewMode === mode
                      ? 'bg-[#387E89] text-white shadow-sm'
                      : 'text-[#26363A]/70 hover:text-[#26363A] dark:text-slate-300'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setMapStyle((s) => (s === 'canvas' ? 'satellite' : 'canvas'))}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-[#E5EAE7] dark:border-slate-700 text-xs font-bold text-[#26363A] dark:text-slate-200 hover:bg-white shadow-md"
              title="Switch map layer"
            >
              <Layers className="h-3.5 w-3.5 text-[#387E89]" />
              <span>{mapStyle === 'canvas' ? 'Map' : 'Satellite'}</span>
            </button>
          </div>
        </div>

        {/* Bottom-Right Floating Zoom + Live GPS Crosshair */}
        <div className="absolute bottom-3 right-3 z-[800] flex flex-col items-center gap-2">
          <div className="flex flex-col rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-[#E5EAE7] dark:border-slate-700 shadow-md overflow-hidden">
            <button
              type="button"
              onClick={() => mapRef.current?.zoomIn()}
              className="w-9 h-8 text-[#26363A] dark:text-white hover:bg-[#F7F8F5] flex items-center justify-center border-b border-[#E5EAE7]/70 transition-colors"
              aria-label="Zoom in"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => mapRef.current?.zoomOut()}
              className="w-9 h-8 text-[#26363A] dark:text-white hover:bg-[#F7F8F5] flex items-center justify-center transition-colors"
              aria-label="Zoom out"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleDetectLocation}
            disabled={locating}
            title="Center on your live GPS location"
            aria-label="Center on your live GPS location"
            className="w-10 h-10 rounded-full bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-[#E5EAE7] dark:border-slate-700 text-[#387E89] shadow-lg flex items-center justify-center hover:scale-105 active:scale-95 disabled:opacity-50 transition-all"
          >
            <Navigation className={`h-4 w-4 ${locating ? 'animate-pulse' : ''}`} />
          </button>
        </div>

        {/* Bottom-Left Light Legend Pill */}
        <div className="pointer-events-none absolute bottom-3 left-3 z-[800] flex items-center gap-2.5 px-3 py-1.5 rounded-full bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-[#E5EAE7] dark:border-slate-700 text-[10px] font-semibold text-[#26363A] dark:text-slate-200 shadow-md">
          <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#E88B6B]" /> Alumni</span>
          <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#387E89]" /> Students</span>
          <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#48B0A8]" /> Faculty</span>
        </div>

          {/* Selected Marker Popup Card */}
          {selectedUser && (
              <div className="absolute bottom-3 left-3 right-3 sm:left-auto sm:w-72 z-[1000] bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl p-3.5 animate-slideUp">
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-10 h-10 rounded-full bg-slate-900 text-white text-xs font-bold flex items-center justify-center flex-shrink-0 overflow-hidden">
                      {selectedUser.profilePhoto ? (
                        <img src={selectedUser.profilePhoto} alt={selectedUser.name} loading="lazy" decoding="async" className="w-full h-full object-cover" />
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
                {(selectedUser.facultyEndorsements?.length > 0 || selectedUser.campusBadges?.length > 0) && (
                  <div className="mb-3 flex flex-wrap gap-1">
                    {selectedUser.facultyEndorsements?.slice(0, 2).map((endorsement) => (
                      <span key={endorsement._id} className="inline-flex items-center gap-1 rounded-full bg-[#E8F4F1] px-2 py-1 text-[9px] font-bold text-[#2D6D76] dark:bg-[#387E89]/20 dark:text-[#8DD7CF]">
                        <ShieldCheck className="h-3 w-3" /> {endorsement.skill}
                      </span>
                    ))}
                    {selectedUser.campusBadges?.map((badge) => (
                      <span key={badge.id} className="rounded-full bg-[#FFF1E9] px-2 py-1 text-[9px] font-bold text-[#8A4632] dark:bg-[#E88B6B]/20 dark:text-[#F1A78C]">
                        {badge.label}
                      </span>
                    ))}
                  </div>
                )}
                {selectedUser.role === 'alumni' && selectedUser.campusImpact && (
                  <div className="mb-3 grid grid-cols-3 gap-1 rounded-xl bg-[#F7F8F5] p-2 text-center dark:bg-slate-800">
                    {[
                      ['Helped', selectedUser.campusImpact.studentsHelped],
                      ['Referrals', selectedUser.campusImpact.referralsShared],
                      ['Competitions', selectedUser.campusImpact.competitionsSponsored],
                    ].map(([label, count]) => (
                      <div key={label}>
                        <p className="text-xs font-black tabular-nums text-[#26363A] dark:text-white">{count}</p>
                        <p className="text-[8px] font-semibold text-slate-500 dark:text-slate-400">{label}</p>
                      </div>
                    ))}
                  </div>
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
