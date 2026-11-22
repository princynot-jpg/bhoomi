"use client";

import { useEffect, useRef, useState } from "react";
import type * as Leaflet from "leaflet";

type GisMapProps = {
  className?: string;
};

type SearchResult = {
  display_name: string;
  lat: string;
  lon: string;
  type: string;
  geojson?: GeoJSON.Geometry;
  boundingbox: [string, string, string, string];
};

const INDIA_BOUNDS: Leaflet.LatLngBoundsExpression = [
  [6.4, 68.0],
  [37.2, 97.5],
];

export default function GisMap({ className }: GisMapProps) {
  const mapElement = useRef<HTMLDivElement>(null);
  const map = useRef<Leaflet.Map | null>(null);
  const drawnItems = useRef<Leaflet.FeatureGroup | null>(null);
  const baseLayers = useRef<Record<string, Leaflet.TileLayer>>({});
  const searchLayer = useRef<Leaflet.Layer | null>(null);
  const locationMarker = useRef<Leaflet.CircleMarker | null>(null);
  const locationAccuracy = useRef<Leaflet.Circle | null>(null);
  const [query, setQuery] = useState("");
  const [baseMap, setBaseMap] = useState("Colorful");
  const [hasLocation, setHasLocation] = useState(false);
  const [status, setStatus] = useState("Click the map or use the drawing tools.");
  const [coordinates, setCoordinates] = useState("");

  useEffect(() => {
    let disposed = false;

    void (async () => {
      const L = await import("leaflet");
      await import("leaflet-draw");
      if (disposed || !mapElement.current) return;

      const leaflet = L.default;
      const gis = leaflet.map(mapElement.current, {
        center: [21.8, 82.7],
        zoom: 5,
        minZoom: 4,
        maxBounds: INDIA_BOUNDS,
        maxBoundsViscosity: 1,
        zoomControl: true,
        zoomAnimation: true,
        fadeAnimation: true,
        markerZoomAnimation: true,
        inertia: true,
        inertiaDeceleration: 2800,
        inertiaMaxSpeed: 1200,
        wheelDebounceTime: 45,
        wheelPxPerZoomLevel: 90,
      });
      map.current = gis;

      baseLayers.current = {
        Street: leaflet.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
          attribution: "&copy; OpenStreetMap contributors",
          maxZoom: 19,
        }),
        Colorful: leaflet.tileLayer("https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png", {
          attribution: "&copy; OpenStreetMap contributors &copy; OpenTopoMap",
          maxZoom: 19,
        }),
      };
      baseLayers.current.Colorful.addTo(gis);
      const updateIndiaZoomLimit = () => {
        const fitZoom = Math.max(4, gis.getBoundsZoom(INDIA_BOUNDS, false, leaflet.point(24, 24)));
        gis.setMinZoom(fitZoom);
        if (gis.getZoom() < fitZoom) gis.setZoom(fitZoom, { animate: true });
      };
      gis.on("resize", () => requestAnimationFrame(updateIndiaZoomLimit));
      requestAnimationFrame(() => {
        gis.invalidateSize({ pan: false });
        gis.fitBounds(INDIA_BOUNDS, { padding: [24, 24], maxZoom: 7 });
        updateIndiaZoomLimit();
      });
      leaflet.control.scale({ imperial: false }).addTo(gis);

      const placeLabels: Array<[string, number, number, number]> = [
        ["Chhattisgarh", 21.25, 81.63, 4],
        ["Raipur", 21.2514, 81.6296, 6],
        ["Bilaspur", 22.0797, 82.1409, 6],
        ["Surguja", 23.0990, 83.1950, 6],
        ["Korba", 22.3592, 82.7500, 6],
        ["Dhamtari", 20.7071, 81.5481, 6],
      ];
      const labeledPlaces = placeLabels.map(([name, latitude, longitude, minZoom]) => {
        const marker = leaflet.circleMarker([latitude, longitude], {
          radius: name === "Chhattisgarh" ? 3 : 4,
          color: "#ffffff",
          weight: 1,
          fillColor: name === "Chhattisgarh" ? "#bc7743" : "#557b65",
          fillOpacity: 0.9,
        }).addTo(gis);
        return { marker, name, minZoom };
      });
      const updatePlaceLabels = () => {
        labeledPlaces.forEach(({ marker, name, minZoom }) => {
          if (gis.getZoom() >= minZoom) {
            if (!marker.getTooltip()) {
              marker.bindTooltip(name, {
                permanent: true,
                direction: "top",
                offset: [0, -3],
                className: "gis-place-label",
              });
            }
          } else if (marker.getTooltip()) {
            marker.unbindTooltip();
          }
        });
      };
      updatePlaceLabels();
      gis.on("zoomend", updatePlaceLabels);

      const features = new leaflet.FeatureGroup();
      features.addTo(gis);
      drawnItems.current = features;

      const drawControl = new leaflet.Control.Draw({
        position: "topright",
        edit: { featureGroup: features },
        draw: {
          polyline: { shapeOptions: { color: "#5d7e67" } },
          polygon: { allowIntersection: false, showArea: true, shapeOptions: { color: "#b79b58" } },
          rectangle: { shapeOptions: { color: "#b79b58" } },
          circle: false,
          circlemarker: false,
          marker: { icon: leaflet.divIcon({ className: "gis-marker", html: "<span></span>", iconSize: [18, 18] }) },
        },
      });
      gis.addControl(drawControl);

      gis.on("draw:created", (event: Leaflet.LeafletEvent & { layer: Leaflet.Layer }) => {
        features.clearLayers();
        features.addLayer(event.layer);
        const geoJson = (event.layer as Leaflet.Polygon | Leaflet.Marker | Leaflet.Polyline).toGeoJSON();
        setCoordinates(JSON.stringify(geoJson.geometry ?? geoJson, null, 2));
        setStatus("Feature drawn. Use the edit tools to refine it.");
      });
      gis.on("draw:edited", () => setStatus("Drawn feature updated."));
      gis.on("draw:deleted", () => {
        setCoordinates("");
        setStatus("Drawn feature removed.");
      });
      gis.on("mousemove", (event: Leaflet.LeafletMouseEvent) => {
        setCoordinates(`${event.latlng.lat.toFixed(6)}, ${event.latlng.lng.toFixed(6)}`);
      });
      gis.on("locationfound", (event: Leaflet.LocationEvent) => {
        locationMarker.current?.remove();
        locationAccuracy.current?.remove();
        locationAccuracy.current = leaflet.circle(event.latlng, {
          radius: Math.max(event.accuracy, 25),
          color: "#557b65",
          weight: 1,
          opacity: 0.32,
          fillColor: "#557b65",
          fillOpacity: 0.08,
          interactive: false,
        }).addTo(gis);
        locationMarker.current = leaflet.circleMarker(event.latlng, {
          radius: 7,
          color: "#ffffff",
          weight: 2,
          fillColor: "#557b65",
          fillOpacity: 1,
          className: "gis-location-pulse",
        }).addTo(gis);
        setHasLocation(true);
        gis.flyTo(event.latlng, 15, { animate: true, duration: 1.35, easeLinearity: 0.25 });
        setStatus(`Device location: ${event.latlng.lat.toFixed(6)}, ${event.latlng.lng.toFixed(6)}`);
      });
      gis.on("locationerror", () => setStatus("Device location permission was denied or unavailable."));
    })();

    return () => {
      disposed = true;
      map.current?.remove();
      map.current = null;
      drawnItems.current = null;
    };
  }, []);

  useEffect(() => {
    const handleFullscreenChange = () => {
      window.setTimeout(() => {
        const gis = map.current;
        if (!gis) return;
        gis.invalidateSize();
      }, 80);
    };
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", handleFullscreenChange);
  }, []);

  function switchBaseMap(name: string) {
    if (!map.current) return;
    const current = baseLayers.current[baseMap];
    const next = baseLayers.current[name];
    if (next && next !== current) {
      next.setOpacity(0);
      next.addTo(map.current);
      let opacity = 0;
      const fade = window.setInterval(() => {
        opacity = Math.min(1, opacity + 0.12);
        next.setOpacity(opacity);
        if (opacity >= 1) {
          window.clearInterval(fade);
          if (current) map.current?.removeLayer(current);
        }
      }, 20);
    }
    setBaseMap(name);
  }

  async function searchLocation(event: React.FormEvent) {
    event.preventDefault();
    if (!map.current || !query.trim()) return;
    setStatus("Searching OpenStreetMap...");
    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&polygon_geojson=1&addressdetails=1&limit=6&q=${encodeURIComponent(`${query.trim()}, India`)}`,
        { headers: { Accept: "application/json" } },
      );
      if (!response.ok) throw new Error("Search is currently unavailable.");
      const results = await response.json() as SearchResult[];
      if (results.length === 0) {
        setStatus("No matching place or district found.");
        return;
      }
      const result = results[0];
      const latitude = Number(result.lat);
      const longitude = Number(result.lon);
      const module = await import("leaflet");
      const leaflet = module.default;
      searchLayer.current?.remove();
      const boundary = result.geojson
        ? leaflet.geoJSON(result.geojson, {
            style: { color: "#557b65", weight: 2, fillColor: "#557b65", fillOpacity: 0.12 },
          }).addTo(map.current)
        : leaflet.marker([latitude, longitude], {
            icon: leaflet.divIcon({
              className: "gis-search-marker",
              html: "<span></span>",
              iconSize: [22, 22],
              iconAnchor: [11, 11],
            }),
          }).addTo(map.current);
      searchLayer.current = boundary;
      const [south, north, west, east] = result.boundingbox.map(Number) as [number, number, number, number];
      map.current.flyToBounds(
        leaflet.latLngBounds([south, west], [north, east]),
        { padding: [24, 24], maxZoom: 12, animate: true, duration: 1.1, easeLinearity: 0.25 },
      );
      setCoordinates(`${latitude.toFixed(6)}, ${longitude.toFixed(6)}`);
      setStatus(result.display_name);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Search failed.");
    }
  }

  async function locateUser() {
    if (!map.current) return;
    setStatus("Finding your device location...");
    map.current.locate({ setView: false, maxZoom: 15, enableHighAccuracy: true, timeout: 12000, maximumAge: 10000 });
  }

  function clearLocation() {
    locationMarker.current?.remove();
    locationAccuracy.current?.remove();
    locationMarker.current = null;
    locationAccuracy.current = null;
    setHasLocation(false);
    setCoordinates("");
    setStatus("Device location cleared.");
  }

  function exportGeometry() {
    if (!coordinates) {
      setStatus("Draw a polygon or marker before exporting.");
      return;
    }
    const blob = new Blob([coordinates], { type: "application/geo+json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "bhoomi-setu-gis-feature.geojson";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className={`gis-map-shell ${className ?? ""}`}>
      <form className="gis-search" onSubmit={searchLocation}>
        <input
          aria-label="Search location"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search district, state or place..."
        />
        <button type="submit">Search</button>
      </form>
      <div className="gis-toolbar" aria-label="Map controls">
        {["Colorful", "Street"].map((name) => (
          <button className={baseMap === name ? "active" : ""} key={name} onClick={() => switchBaseMap(name)} type="button">
            {name}
          </button>
        ))}
        <button type="button" onClick={hasLocation ? clearLocation : locateUser}>{hasLocation ? "Clear location" : "Locate"}</button>
        <button type="button" onClick={exportGeometry}>Export GeoJSON</button>
      </div>
      <div ref={mapElement} className="gis-leaflet" aria-label="Interactive GIS map" />
      <div className="gis-status">
        <span>{status}</span>
        <code>{coordinates}</code>
      </div>
    </div>
  );
}
