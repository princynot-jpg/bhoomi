"use client";

import { useEffect, useRef, useState } from "react";
import type * as Leaflet from "leaflet";
import { restoreSession } from "@/lib/auth";
import { listWorkspaceRecords, type WorkspaceRecord } from "@/lib/workspace";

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

type ParcelPopupRecord = Pick<
  WorkspaceRecord,
  "reference" | "ownerName" | "houseNumber" | "areaHectares" | "areaHectaresSpatial"
>;

const illustrativeParcelRecords: ParcelPopupRecord[] = [
  { reference: "LP-DEMO-001", ownerName: "Sample landholder A", houseNumber: "D-11", areaHectares: 0.84 },
  { reference: "LP-DEMO-002", ownerName: "Sample landholder B", houseNumber: "C-07", areaHectares: 1.26 },
  { reference: "LP-DEMO-003", ownerName: "Sample landholder C", houseNumber: "R-03", areaHectares: 0.57 },
];

const INDIA_BOUNDS: Leaflet.LatLngBoundsExpression = [
  [6.4, 68.0],
  [37.2, 97.5],
];

const DEFAULT_MAP_CENTER: Leaflet.LatLngExpression = [21.2514, 81.6296];

function parcelPopupContent(record: ParcelPopupRecord, illustrative = false) {
  const content = document.createElement("div");
  content.className = "gis-parcel-popup";

  if (illustrative) {
    const badge = document.createElement("span");
    badge.className = "gis-parcel-popup-badge";
    badge.textContent = "ILLUSTRATIVE DEMO DATA";
    content.append(badge);
  }

  const title = document.createElement("strong");
  title.textContent = illustrative ? "Sample property details" : "Property details";
  content.append(title);

  const area = record.areaHectaresSpatial ?? record.areaHectares;
  const details: Array<[string, string]> = [
    ["Owner", record.ownerName?.trim() || "Not recorded"],
    ["House number", record.houseNumber?.trim() || "Not recorded"],
    ["Parcel", record.reference],
    ["Area", typeof area === "number" ? `${area.toLocaleString("en-IN", { maximumFractionDigits: 2 })} ha` : "Not recorded"],
  ];
  details.forEach(([label, value]) => {
    const row = document.createElement("div");
    const name = document.createElement("span");
    const detail = document.createElement("span");
    name.textContent = label;
    detail.textContent = value;
    row.append(name, detail);
    content.append(row);
  });

  if (illustrative) {
    const note = document.createElement("p");
    note.textContent = "Sample values only; not linked to this location or a real property record.";
    content.append(note);
  }

  return content;
}

function illustrativeParcelAt(location: Leaflet.LatLng) {
  const index = Math.floor(Math.abs(location.lat * 10_000 + location.lng * 10_000)) %
    illustrativeParcelRecords.length;
  return illustrativeParcelRecords[index];
}

export default function GisMap({ className }: GisMapProps) {
  const mapElement = useRef<HTMLDivElement>(null);
  const map = useRef<Leaflet.Map | null>(null);
  const drawnItems = useRef<Leaflet.FeatureGroup | null>(null);
  const baseLayers = useRef<Record<string, Leaflet.TileLayer>>({});
  const satelliteOverlays = useRef<Leaflet.TileLayer[]>([]);
  const satelliteOverlaysAdded = useRef(false);
  const searchLayer = useRef<Leaflet.Layer | null>(null);
  const locationMarker = useRef<Leaflet.CircleMarker | null>(null);
  const locationAccuracy = useRef<Leaflet.Circle | null>(null);
  const workspaceSession = useRef<"checking" | "signed-in" | "anonymous">("checking");
  const [query, setQuery] = useState("");
  const [baseMap, setBaseMap] = useState("Satellite");
  const [mapReady, setMapReady] = useState(false);
  const [parcelRecords, setParcelRecords] = useState<WorkspaceRecord[]>([]);
  const [hasLocation, setHasLocation] = useState(false);
  const [status, setStatus] = useState("Click the map or use the drawing tools.");
  const [coordinates, setCoordinates] = useState("");
  const [drawnGeometry, setDrawnGeometry] = useState<GeoJSON.Geometry | null>(null);

  useEffect(() => {
    let disposed = false;
    let removeSatelliteLoadListener: (() => void) | null = null;

    void (async () => {
      const L = await import("leaflet");
      if (disposed || !mapElement.current) return;

      const leaflet = L.default;
      const gis = leaflet.map(mapElement.current, {
        center: DEFAULT_MAP_CENTER,
        zoom: 12,
        minZoom: 4,
        maxZoom: 19,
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
        wheelPxPerZoomLevel: 180,
      });
      map.current = gis;

      baseLayers.current = {
        Street: leaflet.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
          attribution: "&copy; OpenStreetMap contributors",
          maxNativeZoom: 19,
          maxZoom: 19,
          keepBuffer: 1,
          updateWhenZooming: false,
        }),
        Topographic: leaflet.tileLayer("https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png", {
          attribution: "&copy; OpenStreetMap contributors &copy; OpenTopoMap",
          maxNativeZoom: 17,
          maxZoom: 19,
          keepBuffer: 1,
          updateWhenZooming: false,
        }),
        Satellite: leaflet.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", {
          attribution: "Imagery &copy; Esri, Maxar, Earthstar Geographics, and the GIS User Community",
          maxNativeZoom: 19,
          maxZoom: 19,
          keepBuffer: 1,
          updateWhenZooming: false,
        }),
      };
      satelliteOverlays.current = [
        leaflet.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}", {
          attribution: "Transportation &copy; Esri and contributors",
          maxNativeZoom: 19,
          maxZoom: 19,
          opacity: 0.8,
          keepBuffer: 1,
          updateWhenZooming: false,
        }),
        leaflet.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}", {
          attribution: "Place labels &copy; Esri and contributors",
          maxNativeZoom: 19,
          maxZoom: 19,
          keepBuffer: 1,
          updateWhenZooming: false,
        }),
      ];
      satelliteOverlaysAdded.current = false;
      const satellite = baseLayers.current.Satellite;
      const addSatelliteOverlays = () => {
        if (disposed || !gis.hasLayer(satellite) || satelliteOverlaysAdded.current) return;
        satelliteOverlaysAdded.current = true;
        satelliteOverlays.current[1].addTo(gis);
        if (gis.getZoom() >= 14) satelliteOverlays.current[0].addTo(gis);
      };
      satellite.on("load", addSatelliteOverlays);
      removeSatelliteLoadListener = () => satellite.off("load", addSatelliteOverlays);
      satellite.addTo(gis);
      setMapReady(true);
      gis.on("zoomend", () => {
        const roads = satelliteOverlays.current[0];
        if (!satelliteOverlaysAdded.current || !gis.hasLayer(satellite) || !roads) return;
        if (gis.getZoom() >= 14 && !gis.hasLayer(roads)) roads.addTo(gis);
        if (gis.getZoom() < 14 && gis.hasLayer(roads)) gis.removeLayer(roads);
      });
      const updateIndiaZoomLimit = () => {
        const fitZoom = Math.max(4, gis.getBoundsZoom(INDIA_BOUNDS, false, leaflet.point(24, 24)));
        gis.setMinZoom(fitZoom);
        if (gis.getZoom() < fitZoom) gis.setZoom(fitZoom, { animate: true });
      };
      gis.on("resize", () => requestAnimationFrame(updateIndiaZoomLimit));
      requestAnimationFrame(() => {
        gis.invalidateSize({ pan: false });
        updateIndiaZoomLimit();
      });
      leaflet.control.scale({ imperial: false }).addTo(gis);

      const placeLabels: Array<[string, number, number, number, number]> = [
        ["Chhattisgarh", 21.25, 81.63, 4, 6],
        ["Raipur", 21.2514, 81.6296, 6, 10],
        ["Bilaspur", 22.0797, 82.1409, 6, 10],
        ["Surguja", 23.0990, 83.1950, 6, 10],
        ["Korba", 22.3592, 82.7500, 6, 10],
        ["Dhamtari", 20.7071, 81.5481, 6, 10],
      ];
      const labeledPlaces = placeLabels.map(([name, latitude, longitude, minZoom, maxZoom]) => {
        const marker = leaflet.circleMarker([latitude, longitude], {
          radius: name === "Chhattisgarh" ? 3 : 4,
          color: "#ffffff",
          weight: 1,
          fillColor: name === "Chhattisgarh" ? "#bc7743" : "#557b65",
          fillOpacity: 0.9,
        }).addTo(gis);
        return { marker, name, minZoom, maxZoom };
      });
      const updatePlaceLabels = () => {
        labeledPlaces.forEach(({ marker, name, minZoom, maxZoom }) => {
          const visible = gis.getZoom() >= minZoom && gis.getZoom() <= maxZoom;
          if (visible) {
            if (!gis.hasLayer(marker)) marker.addTo(gis);
            if (!marker.getTooltip()) {
              marker.bindTooltip(name, {
                permanent: true,
                direction: "top",
                offset: [0, -3],
                className: "gis-place-label",
              });
            }
          } else {
            if (marker.getTooltip()) marker.unbindTooltip();
            if (gis.hasLayer(marker)) marker.remove();
          }
        });
      };
      updatePlaceLabels();
      gis.on("zoomend", updatePlaceLabels);

      const features = new leaflet.FeatureGroup();
      features.addTo(gis);
      drawnItems.current = features;

      await import("leaflet-draw");
      if (disposed || map.current !== gis) return;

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
        setDrawnGeometry(geoJson.geometry);
        setStatus("Feature drawn. Use the edit tools to refine it.");
      });
      gis.on("draw:edited", () => {
        const collection = features.toGeoJSON();
        const firstFeature = "features" in collection ? collection.features[0] : undefined;
        setDrawnGeometry(firstFeature?.geometry ?? null);
        setStatus("Drawn feature updated.");
      });
      gis.on("draw:deleted", () => {
        setDrawnGeometry(null);
        setStatus("Drawn feature removed.");
      });
      gis.on("mousemove", (event: Leaflet.LeafletMouseEvent) => {
        setCoordinates(`${event.latlng.lat.toFixed(6)}, ${event.latlng.lng.toFixed(6)}`);
      });
      gis.on("click", (event: Leaflet.LeafletMouseEvent) => {
        if (workspaceSession.current === "checking") {
          setStatus("Checking workspace access. Try again in a moment.");
          return;
        }
        if (workspaceSession.current === "signed-in") {
          setStatus("No saved parcel boundary matches this location.");
          return;
        }
        const sampleRecord = illustrativeParcelAt(event.latlng);
        setStatus("Illustrative sample details shown; not linked to this location.");
        leaflet.popup({ maxWidth: 280 })
          .setLatLng(event.latlng)
          .setContent(parcelPopupContent(sampleRecord, true))
          .openOn(gis);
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
      removeSatelliteLoadListener?.();
      map.current?.remove();
      map.current = null;
      drawnItems.current = null;
      satelliteOverlays.current = [];
      satelliteOverlaysAdded.current = false;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void restoreSession().then((user) => {
      if (cancelled) return;
      workspaceSession.current = user ? "signed-in" : "anonymous";
      if (!user) {
        setStatus("Sample map view. Sign in to view saved parcel boundaries.");
        return;
      }
      return listWorkspaceRecords("land-parcels").then((records) => {
      if (cancelled) return;
      const mappedRecords = records.filter((record) => record.geometry?.coordinates.length);
      setParcelRecords(mappedRecords);
      if (mappedRecords.length === 0) {
        setStatus("No mapped parcel boundaries are available in this workspace.");
      }
      });
    }).catch((cause: unknown) => {
      if (cancelled) return;
      const message = cause instanceof Error ? cause.message : "Unable to load saved parcel records.";
      setStatus(`Saved parcel data unavailable: ${message}`);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const gis = map.current;
    if (!mapReady || !gis || parcelRecords.length === 0) return;
    let cancelled = false;
    const layers: Leaflet.GeoJSON[] = [];

    void (async () => {
      const leafletModule = await import("leaflet");
      if (cancelled || map.current !== gis) return;
      const leaflet = leafletModule.default;
      parcelRecords.forEach((record) => {
        if (!record.geometry) return;
        const layer = leaflet.geoJSON(record.geometry, {
          bubblingMouseEvents: false,
          style: {
            color: "#f2c56b",
            weight: 2,
            opacity: 0.9,
            fillColor: "#f2c56b",
            fillOpacity: 0.035,
          },
        });
        layer.on("click", (event: Leaflet.LeafletMouseEvent) => {
          leaflet.DomEvent.stopPropagation(event.originalEvent);
          leaflet.popup({ maxWidth: 260 })
            .setLatLng(event.latlng)
            .setContent(parcelPopupContent(record))
            .openOn(gis);
          setStatus(`${record.reference} · ${record.houseNumber || "House number not recorded"}`);
        });
        layer.on("mouseover", () => layer.setStyle({ weight: 3, fillOpacity: 0.16 }));
        layer.on("mouseout", () => layer.setStyle({ weight: 2, fillOpacity: 0.035 }));
        layers.push(layer.addTo(gis));
      });
    })().catch((cause: unknown) => {
      if (cancelled) return;
      const message = cause instanceof Error ? cause.message : "Unable to display saved parcel boundaries.";
      setStatus(`Saved parcel display failed: ${message}`);
    });

    return () => {
      cancelled = true;
      layers.forEach((layer) => gis.removeLayer(layer));
    };
  }, [mapReady, parcelRecords]);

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
    const gis = map.current;
    if (!gis) return;
    const current = baseLayers.current[baseMap];
    const next = baseLayers.current[name];
    if (next && next !== current) {
      next.setOpacity(0);
      next.addTo(gis);
      if (name === "Satellite") {
        satelliteOverlaysAdded.current = true;
        satelliteOverlays.current.forEach((layer, index) => {
          if (index === 0 && gis.getZoom() < 14) return;
          layer.setOpacity(0);
          layer.addTo(gis);
        });
      }
      let opacity = 0;
      const fade = window.setInterval(() => {
        const activeMap = map.current;
        if (!activeMap) {
          window.clearInterval(fade);
          return;
        }
        opacity = Math.min(1, opacity + 0.12);
        next.setOpacity(opacity);
        if (name === "Satellite") {
          satelliteOverlays.current.forEach((layer, index) => {
            layer.setOpacity(opacity * (index === 0 ? 0.8 : 1));
          });
        }
        if (opacity >= 1) {
          window.clearInterval(fade);
          if (current) activeMap.removeLayer(current);
          if (baseMap === "Satellite" && name !== "Satellite") {
            satelliteOverlays.current.forEach((layer) => activeMap.removeLayer(layer));
          }
          satelliteOverlays.current.forEach((layer, index) => layer.setOpacity(index === 0 ? 0.8 : 1));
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
        { padding: [24, 24], maxZoom: 18, animate: true, duration: 1.1, easeLinearity: 0.25 },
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
    map.current.locate({ setView: false, maxZoom: 18, enableHighAccuracy: true, timeout: 12000, maximumAge: 10000 });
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
    if (!drawnGeometry) {
      setStatus("Draw a polygon or marker before exporting.");
      return;
    }
    const blob = new Blob([JSON.stringify(drawnGeometry)], { type: "application/geo+json" });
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
        {["Satellite", "Street", "Topographic"].map((name) => (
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
