import * as THREE from "/vendor/three.module.min.js";
import * as L from "/vendor/leaflet-src.esm.js";

window.THREE = THREE;
window.L = L;

const cockpitConfig = window.GESTURE_COCKPIT_CONFIG || {};
let mapboxAccessToken = cockpitConfig.mapboxToken || "";
const MAP_PROVIDER_DEFAULT = cockpitConfig.defaultMapProvider || "nasa";
const MAP_ORIGIN = cockpitConfig.mapOrigin || {
  lat: 36.5323,
  lng: -116.9325,
  label: "LZ-12 Test Range",
};
const MAP_ORIGIN_CODE = cockpitConfig.mapOrigin?.code || "LZ-12";
const NASA_LAYER_DATE = new Date().toISOString().slice(0, 10);
const STAGE_DRONE_MARKER_HTML = `
  <div class="stage-drone-marker">
    <div class="stage-drone-marker-cone"></div>
    <div class="stage-drone-marker-pulse"></div>
    <div class="stage-drone-marker-core"></div>
    <div class="stage-drone-marker-shell">
      <svg viewBox="0 0 72 72" aria-hidden="true">
        <g fill="none" stroke-linecap="round" stroke-linejoin="round">
          <path class="drone-arm" d="M28 30 18 20M44 30 54 20M28 42 18 52M44 42 54 52" />
          <circle class="drone-rotor" cx="16" cy="18" r="6" />
          <circle class="drone-rotor" cx="56" cy="18" r="6" />
          <circle class="drone-rotor" cx="16" cy="54" r="6" />
          <circle class="drone-rotor" cx="56" cy="54" r="6" />
          <rect class="drone-body" x="25" y="23" width="22" height="24" rx="6" />
          <rect class="drone-pack" x="31" y="49" width="10" height="8" rx="3" />
          <circle class="drone-lens" cx="36" cy="40" r="4" />
          <path class="drone-crosshair" d="M36 14v7M36 51v7M14 36h7M51 36h7" />
        </g>
      </svg>
    </div>
    <div class="stage-drone-marker-tag">DRONE-01</div>
  </div>
`;

const els = {
  backendStatus: document.querySelector("#backend-status"),
  cameraStatus: document.querySelector("#camera-status"),
  voiceStatus: document.querySelector("#voice-status"),
  sceneTitle: document.querySelector("#scene-title"),
  modeReadout: document.querySelector("#mode-readout"),
  sourceReadout: document.querySelector("#source-readout"),
  confidenceReadout: document.querySelector("#confidence-readout"),
  vectorReadout: document.querySelector("#vector-readout"),
  liveCommand: document.querySelector("#live-command"),
  dispatchLine: document.querySelector("#dispatch-line"),
  commandBus: document.querySelector("#command-bus"),
  latencyReadout: document.querySelector("#latency-readout"),
  mapboxProviderButton: document.querySelector("#provider-mapbox"),
  nasaProviderButton: document.querySelector("#provider-nasa"),
  worldMap: document.querySelector("#world-map"),
  stageMap: document.querySelector("#stage-map"),
  stageMapCanvas: document.querySelector("#stage-map-canvas"),
  stageTrackGlyph: document.querySelector("#stage-track-glyph"),
  mapLayerNote: document.querySelector("#map-layer-note"),
  mapProviderReadout: document.querySelector("#map-provider-readout"),
  mapModeReadout: document.querySelector("#map-mode-readout"),
  mapCoordsReadout: document.querySelector("#map-coords-readout"),
  gestureReadout: document.querySelector("#gesture-readout"),
  holdReadout: document.querySelector("#hold-readout"),
  renderStatus: document.querySelector("#render-status"),
  transcript: document.querySelector("#transcript"),
  streamList: document.querySelector("#stream-list"),
  manualGrid: document.querySelector("#manual-grid"),
  targetLabel: document.querySelector("#target-label"),
  targetCode: document.querySelector("#target-code"),
  targetRange: document.querySelector("#target-range"),
  linkQuality: document.querySelector("#link-quality"),
  lockStatus: document.querySelector("#lock-status"),
  missionState: document.querySelector("#mission-state"),
  missionReadout: document.querySelector("#mission-readout"),
  hudLatency: document.querySelector("#hud-latency"),
  hudSource: document.querySelector("#hud-source"),
  telemetryLock: document.querySelector("#telemetry-lock"),
  telemetryRange: document.querySelector("#telemetry-range"),
  visionBar: document.querySelector("#vision-bar"),
  confidenceBar: document.querySelector("#confidence-bar"),
  video: document.querySelector("#camera"),
  handCanvas: document.querySelector("#hand-overlay"),
  simHost: document.querySelector("#sim-host"),
  simStage: document.querySelector(".sim-stage"),
  simFallback: document.querySelector("#sim-fallback"),
  fallbackDrone: document.querySelector("#fallback-drone"),
  fallbackRobot: document.querySelector("#fallback-robot"),
  videoPlaceholder: document.querySelector("#video-placeholder"),
  startCamera: document.querySelector("#start-camera"),
  stopCamera: document.querySelector("#stop-camera"),
  startVoice: document.querySelector("#start-voice"),
  stopVoice: document.querySelector("#stop-voice"),
  modeButtons: Array.from(document.querySelectorAll(".mode-button")),
  viewButtons: Array.from(document.querySelectorAll(".view-button")),
};

const handCtx = els.handCanvas.getContext("2d");

const stage3d = {
  renderer: null,
  scene: null,
  camera: null,
  lights: {},
  env: {},
  drone: null,
  robot: null,
  materials: {},
  frameId: 0,
};

const MODE_BRIEF = {
  drone: {
    targetLabel: MAP_ORIGIN.label,
    targetCode: MAP_ORIGIN_CODE,
    range: "0.9 km",
    standby: "Patrol Ready",
  },
  robot: {
    targetLabel: "MECH BAY 07 Corridor",
    targetCode: "BAY-07",
    range: "84 m",
    standby: "Bay Standby",
  },
};

const MODE_META = {
  drone: {
    title: "Drone Cockpit",
    display: "Drone",
    defaultLabel: "Hover",
    dispatchPrefix: "drone",
    commands: [
      ["takeoff", "Takeoff"],
      ["land", "Land"],
      ["hover", "Hover"],
      ["forward", "Forward"],
      ["strafe_left", "Strafe Left"],
      ["strafe_right", "Strafe Right"],
      ["ascend", "Ascend"],
      ["descend", "Descend"],
      ["yaw_left", "Yaw Left"],
      ["yaw_right", "Yaw Right"],
    ],
  },
  robot: {
    title: "Humanoid Robot Bay",
    display: "Humanoid",
    defaultLabel: "Idle",
    dispatchPrefix: "robot",
    commands: [
      ["stand", "Stand"],
      ["kneel", "Kneel"],
      ["idle", "Idle"],
      ["walk_forward", "Walk Forward"],
      ["step_left", "Step Left"],
      ["step_right", "Step Right"],
      ["raise_arms", "Raise Arms"],
      ["crouch", "Crouch"],
      ["turn_left", "Turn Left"],
      ["turn_right", "Turn Right"],
      ["halt", "Halt"],
    ],
  },
};

const VOICE_MAP = {
  drone: [
    { pattern: /\btake ?off\b/i, commandId: "takeoff", label: "Takeoff" },
    { pattern: /\bland\b/i, commandId: "land", label: "Land" },
    { pattern: /\bhover\b/i, commandId: "hover", label: "Hover" },
    { pattern: /\bup\b/i, commandId: "ascend", label: "Ascend" },
    { pattern: /\bdown\b/i, commandId: "descend", label: "Descend" },
    { pattern: /\bleft\b/i, commandId: "strafe_left", label: "Strafe Left" },
    { pattern: /\bright\b/i, commandId: "strafe_right", label: "Strafe Right" },
    { pattern: /\brotate left\b/i, commandId: "yaw_left", label: "Yaw Left" },
    { pattern: /\brotate right\b/i, commandId: "yaw_right", label: "Yaw Right" },
    { pattern: /\bforward\b/i, commandId: "forward", label: "Forward" },
  ],
  robot: [
    { pattern: /\bstand\b/i, commandId: "stand", label: "Stand" },
    { pattern: /\bkneel\b/i, commandId: "kneel", label: "Kneel" },
    { pattern: /\bhalt\b/i, commandId: "halt", label: "Halt" },
    { pattern: /\bidle\b/i, commandId: "idle", label: "Idle" },
    { pattern: /\bwalk forward\b/i, commandId: "walk_forward", label: "Walk Forward" },
    { pattern: /\bstep left\b/i, commandId: "step_left", label: "Step Left" },
    { pattern: /\bstep right\b/i, commandId: "step_right", label: "Step Right" },
    { pattern: /\bturn left\b/i, commandId: "turn_left", label: "Turn Left" },
    { pattern: /\bturn right\b/i, commandId: "turn_right", label: "Turn Right" },
    { pattern: /\braise arms\b/i, commandId: "raise_arms", label: "Raise Arms" },
    { pattern: /\bcrouch\b/i, commandId: "crouch", label: "Crouch" },
  ],
};

const GESTURE_HOLD_FRAMES = 4;
const DRONE_SIM_LIMITS = {
  x: 96,
  yMin: -72,
  yMax: 88,
  altitude: 96,
  takeoffAltitude: 54,
  strafeStep: 30,
  forwardStep: 26,
  verticalStep: 18,
};

const state = {
  mode: "drone",
  viewMode: "nightvision",
  cameraStream: null,
  hands: null,
  cameraActive: false,
  voiceActive: false,
  recognition: null,
  lastSemantic: null,
  holdFrames: 0,
  lastDispatched: "",
  lastDispatchAt: 0,
  cooldownMs: 1400,
  recent: [],
  sim: {
    drone: {
      airborne: false,
      x: 0,
      y: 0,
      targetX: 0,
      targetY: 0,
      altitude: 0,
      targetAltitude: 0,
      heading: 0,
      targetHeading: 0,
      rotorPhase: 0,
      commandLabel: "Hover",
    },
    robot: {
      x: 0,
      targetX: 0,
      crouch: 0,
      targetCrouch: 0,
      armLift: 0.08,
      targetArmLift: 0.08,
      heading: 0,
      targetHeading: 0,
      walkPulse: 0,
      moving: false,
      commandLabel: "Idle",
    },
  },
  map: {
    instance: null,
    provider: MAP_PROVIDER_DEFAULT,
    layers: {},
    vehicleMarker: null,
    homeMarker: null,
    rangeRing: null,
    trail: null,
    trailPoints: [],
    lastTrailSampleAt: 0,
  },
  stageMap: {
    instance: null,
    loaded: false,
    routeLayer: null,
    originRing: null,
    vehicleMarker: null,
    trailPoints: [],
    lastTrailSampleAt: 0,
    lastSyncAt: 0,
    visible: false,
  },
};

function setBadge(el, text, tone = "muted") {
  el.textContent = text;
  el.className = `badge ${tone}`;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function offsetLatLng(origin, eastMeters, northMeters) {
  const deltaLat = northMeters / 111320;
  const deltaLng = eastMeters / (111320 * Math.cos((origin.lat * Math.PI) / 180));
  return [origin.lat + deltaLat, origin.lng + deltaLng];
}

function getVehicleGeoPosition() {
  if (state.mode === "drone") {
    const drone = state.sim.drone;
    return offsetLatLng(MAP_ORIGIN, drone.x * 6.8, -drone.y * 5.9);
  }

  const robot = state.sim.robot;
  return offsetLatLng(MAP_ORIGIN, robot.x * 3.4, 0);
}

function updateStageMapVisibility() {
  if (!els.simHost) {
    return;
  }

  const shouldShowStageMap =
    state.mode === "drone" && !!state.stageMap.instance && !!state.stageMap.loaded;
  els.simHost.classList.toggle("drone-map-live", shouldShowStageMap);
  document.body.classList.toggle("stage-map-primary", shouldShowStageMap);
  if (els.stageMap) {
    els.stageMap.setAttribute("aria-hidden", shouldShowStageMap ? "false" : "true");
  }
  if (
    shouldShowStageMap &&
    state.stageMap.instance &&
    state.stageMap.visible !== shouldShowStageMap
  ) {
    requestAnimationFrame(() => state.stageMap.instance.resize());
  }
  state.stageMap.visible = shouldShowStageMap;
  if (els.renderStatus && shouldShowStageMap) {
    els.renderStatus.textContent = "Map Flight";
    els.renderStatus.classList.add("good-chip");
  } else if (els.renderStatus) {
    const ready = els.simHost.classList.contains("stage-ready");
    els.renderStatus.textContent = ready ? "3D Render" : "Fallback View";
    els.renderStatus.classList.toggle("good-chip", ready);
  }
}

function buildStageMapCamera() {
  const [lat, lng] = getVehicleGeoPosition();
  const drone = state.sim.drone;
  const now = performance.now();
  const zoom = clamp(18.35 - drone.altitude * 0.0035, 17.85, 18.5);
  return {
    center: [lng, lat],
    zoom,
  };
}

function syncStageMap(force = false) {
  if (!state.stageMap.instance || state.mode !== "drone" || !state.stageMap.loaded) {
    updateStageMapVisibility();
    return;
  }

  const map = state.stageMap.instance;
  const camera = buildStageMapCamera();
  const centerLatLng = L.latLng(camera.center[1], camera.center[0]);
  const now = performance.now();
  if (force || now - state.stageMap.lastSyncAt > 32) {
    map.setView(centerLatLng, camera.zoom, {
      animate: false,
      reset: false,
    });
    state.stageMap.lastSyncAt = now;
  }

  const currentCoords = [camera.center[1], camera.center[0]];
  if (
    force ||
    state.stageMap.trailPoints.length === 0 ||
    now - state.stageMap.lastTrailSampleAt > 70
  ) {
    state.stageMap.trailPoints.push(currentCoords);
    state.stageMap.trailPoints = state.stageMap.trailPoints.slice(-42);
    state.stageMap.lastTrailSampleAt = now;
  } else {
    state.stageMap.trailPoints[state.stageMap.trailPoints.length - 1] = currentCoords;
  }

  if (state.stageMap.routeLayer) {
    state.stageMap.routeLayer.setLatLngs(state.stageMap.trailPoints);
  }
  if (state.stageMap.originRing) {
    state.stageMap.originRing.setRadius(70 + state.sim.drone.altitude * 0.55);
  }
  if (state.stageMap.vehicleMarker) {
    state.stageMap.vehicleMarker.setLatLng(centerLatLng);
    const markerEl = state.stageMap.vehicleMarker.getElement();
    if (markerEl) {
      markerEl.style.setProperty(
        "--drone-rotation",
        `${((state.sim.drone.heading * 180) / Math.PI).toFixed(1)}deg`
      );
      markerEl.style.setProperty(
        "--drone-scale",
        `${(1 + state.sim.drone.altitude * 0.0011).toFixed(3)}`
      );
    }
  }

  if (els.stageTrackGlyph) {
    const markerRotation = (state.sim.drone.heading * 180) / Math.PI;
    const markerLift = clamp(-state.sim.drone.altitude * 0.08, -8, 0);
    els.stageTrackGlyph.style.transform = `translate(-50%, calc(-50% + ${markerLift.toFixed(1)}px)) rotate(${markerRotation.toFixed(1)}deg) scale(${(0.98 + state.sim.drone.altitude * 0.0012).toFixed(3)})`;
  }

  updateStageMapVisibility();
}

function initStageMap() {
  if (
    !els.stageMap ||
    !els.stageMapCanvas ||
    state.stageMap.instance ||
    !mapboxAccessToken
  ) {
    updateStageMapVisibility();
    return;
  }

  try {
    const map = L.map(els.stageMapCanvas, {
      attributionControl: false,
      zoomControl: false,
      scrollWheelZoom: false,
      dragging: false,
      touchZoom: false,
      keyboard: false,
      boxZoom: false,
      doubleClickZoom: false,
      preferCanvas: true,
      zoomAnimation: true,
      fadeAnimation: false,
      markerZoomAnimation: true,
      inertia: false,
    }).setView([MAP_ORIGIN.lat, MAP_ORIGIN.lng], 18.2);

    L.tileLayer(
      `https://api.mapbox.com/styles/v1/mapbox/satellite-streets-v12/tiles/512/{z}/{x}/{y}?access_token=${mapboxAccessToken}`,
      {
        tileSize: 512,
        zoomOffset: -1,
        maxZoom: 19,
        keepBuffer: 6,
        updateWhenIdle: false,
        updateWhenZooming: false,
      }
    ).addTo(map);

    state.stageMap.routeLayer = L.polyline([], {
      color: "#7cf7d1",
      weight: 3.2,
      opacity: 0.78,
      lineCap: "round",
      lineJoin: "round",
    }).addTo(map);

    state.stageMap.originRing = L.circle([MAP_ORIGIN.lat, MAP_ORIGIN.lng], {
      color: "#4af5c4",
      fillColor: "#4af5c4",
      fillOpacity: 0.08,
      radius: 70,
      weight: 1.2,
    }).addTo(map);

    state.stageMap.vehicleMarker = L.marker([MAP_ORIGIN.lat, MAP_ORIGIN.lng], {
      interactive: false,
      keyboard: false,
      icon: L.divIcon({
        className: "stage-drone-divicon",
        html: STAGE_DRONE_MARKER_HTML,
        iconSize: [160, 160],
        iconAnchor: [80, 80],
      }),
    }).addTo(map);

    state.stageMap.instance = map;
    state.stageMap.loaded = true;
    state.stageMap.trailPoints = [];
    state.stageMap.lastTrailSampleAt = 0;
    state.stageMap.lastSyncAt = 0;
    syncStageMap(true);
    updateStageMapVisibility();
    window.setTimeout(() => map.invalidateSize(), 120);
  } catch (error) {
    console.error("Stage map init failed", error);
  }

  updateStageMapVisibility();
}

function updateMapProviderUi() {
  const isMapbox = state.map.provider === "mapbox";
  if (els.mapboxProviderButton) {
    els.mapboxProviderButton.classList.toggle("active", isMapbox);
    els.mapboxProviderButton.disabled = !mapboxAccessToken;
  }
  if (els.nasaProviderButton) {
    els.nasaProviderButton.classList.toggle("active", !isMapbox);
  }
  if (els.mapProviderReadout) {
    els.mapProviderReadout.textContent = isMapbox ? "Mapbox SAT" : "NASA GIBS";
  }
  if (els.mapLayerNote) {
    els.mapLayerNote.textContent = isMapbox
      ? `${MAP_ORIGIN.label} with live unit follow-camera`
      : `NASA GIBS true-color imagery for ${NASA_LAYER_DATE}`;
  }
}

function setMapProvider(provider) {
  if (!state.map.instance || !state.map.layers[provider]) {
    return;
  }

  Object.entries(state.map.layers).forEach(([key, layer]) => {
    if (layer && state.map.instance.hasLayer(layer)) {
      state.map.instance.removeLayer(layer);
    }
    if (key === provider && layer) {
      layer.addTo(state.map.instance);
    }
  });

  state.map.provider = provider;
  updateMapProviderUi();
}

function resetMapTrail(forceLatLng) {
  if (!state.map.trail) {
    return;
  }
  state.map.trailPoints = [forceLatLng];
  state.map.trail.setLatLngs(state.map.trailPoints);
  state.map.lastTrailSampleAt = performance.now();
}

function syncTacticalMap(force = false) {
  if (!state.map.instance || !state.map.vehicleMarker || !state.map.homeMarker) {
    return;
  }

  const latLng = getVehicleGeoPosition();
  const vehicleLatLng = L.latLng(latLng[0], latLng[1]);
  state.map.vehicleMarker.setLatLng(vehicleLatLng);

  const isDrone = state.mode === "drone";
  const vehicleColor = isDrone ? "#ffb25a" : "#4af5c4";
  const altitude = state.sim.drone.altitude;
  state.map.vehicleMarker.setStyle({
    color: vehicleColor,
    fillColor: vehicleColor,
    radius: isDrone ? 8 + altitude * 0.045 : 9,
    fillOpacity: 0.9,
  });

  if (state.map.rangeRing) {
    state.map.rangeRing.setLatLng(vehicleLatLng);
    state.map.rangeRing.setStyle({
      color: isDrone ? "#4af5c4" : "#7ad6ff",
      fillColor: isDrone ? "#4af5c4" : "#7ad6ff",
    });
    state.map.rangeRing.setRadius(isDrone ? 160 + altitude * 2.4 : 90);
  }

  const now = performance.now();
  if (
    force ||
    state.map.trailPoints.length === 0 ||
    now - state.map.lastTrailSampleAt > 250
  ) {
    state.map.trailPoints.push(vehicleLatLng);
    state.map.trailPoints = state.map.trailPoints.slice(-16);
    state.map.trail.setLatLngs(state.map.trailPoints);
    state.map.lastTrailSampleAt = now;
  }

  if (els.mapModeReadout) {
    els.mapModeReadout.textContent = isDrone ? "Drone Unit" : "Humanoid Unit";
  }
  if (els.mapCoordsReadout) {
    els.mapCoordsReadout.textContent = `${vehicleLatLng.lat.toFixed(4)}, ${vehicleLatLng.lng.toFixed(4)}`;
  }
}

function initTacticalMap() {
  if (!els.worldMap || state.map.instance) {
    return;
  }

  const map = L.map(els.worldMap, {
    attributionControl: false,
    zoomControl: false,
    scrollWheelZoom: false,
    dragging: true,
    doubleClickZoom: false,
    boxZoom: false,
    keyboard: false,
  }).setView([MAP_ORIGIN.lat, MAP_ORIGIN.lng], mapboxAccessToken ? 11 : 8);

  L.control.zoom({ position: "topright" }).addTo(map);

  state.map.layers.mapbox = mapboxAccessToken
    ? L.tileLayer(
        `https://api.mapbox.com/styles/v1/mapbox/satellite-streets-v12/tiles/512/{z}/{x}/{y}?access_token=${mapboxAccessToken}`,
        {
          tileSize: 512,
          zoomOffset: -1,
          maxZoom: 18,
        }
      )
    : null;

  state.map.layers.nasa = L.tileLayer(
    `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MODIS_Terra_CorrectedReflectance_TrueColor/default/${NASA_LAYER_DATE}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg`,
    {
      maxZoom: 9,
    }
  );

  state.map.instance = map;
  setMapProvider(mapboxAccessToken ? state.map.provider : "nasa");

  state.map.homeMarker = L.circle([MAP_ORIGIN.lat, MAP_ORIGIN.lng], {
    color: "#4af5c4",
    fillColor: "#4af5c4",
    fillOpacity: 0.08,
    radius: 420,
    weight: 1.4,
  }).addTo(map);

  state.map.rangeRing = L.circle([MAP_ORIGIN.lat, MAP_ORIGIN.lng], {
    color: "#4af5c4",
    fillColor: "#4af5c4",
    fillOpacity: 0.05,
    radius: 160,
    weight: 1.2,
  }).addTo(map);

  state.map.trail = L.polyline([], {
    color: "#ffb25a",
    weight: 2.4,
    opacity: 0.9,
  }).addTo(map);

  state.map.vehicleMarker = L.circleMarker([MAP_ORIGIN.lat, MAP_ORIGIN.lng], {
    color: "#ffb25a",
    fillColor: "#ffb25a",
    fillOpacity: 0.9,
    radius: 8,
    weight: 1.6,
  }).addTo(map);

  if (els.mapboxProviderButton) {
    els.mapboxProviderButton.addEventListener("click", () => {
      if (mapboxAccessToken) {
        setMapProvider("mapbox");
      }
    });
  }
  if (els.nasaProviderButton) {
    els.nasaProviderButton.addEventListener("click", () => setMapProvider("nasa"));
  }

  updateMapProviderUi();
  syncTacticalMap(true);
  resetMapTrail(L.latLng(MAP_ORIGIN.lat, MAP_ORIGIN.lng));
  window.setTimeout(() => map.invalidateSize(), 120);
}

function updateBars(visionPct, confidencePct) {
  els.visionBar.style.width = `${clamp(visionPct, 0, 100)}%`;
  els.confidenceBar.style.width = `${clamp(confidencePct, 0, 100)}%`;
}

function setMissionState(text) {
  els.missionState.textContent = text;
  els.missionReadout.textContent = text;
}

function setLockState(text) {
  els.lockStatus.textContent = text.toUpperCase();
  els.telemetryLock.textContent = text;
}

function setRangeText(text) {
  els.targetRange.textContent = text;
  els.telemetryRange.textContent = text;
}

function setCommandBus(text) {
  els.commandBus.textContent = text;
  els.dispatchLine.textContent = text;
}

function setViewMode(viewMode) {
  state.viewMode = viewMode;
  els.simStage.dataset.view = viewMode;
  els.viewButtons.forEach((button) => {
    button.classList.toggle("active", button.dataset.view === viewMode);
  });
  applyViewPreset();
}

function setStageReady(ready) {
  if (!els.simHost) {
    return;
  }
  els.simHost.classList.toggle("stage-ready", ready);
  if (els.renderStatus) {
    els.renderStatus.textContent = ready ? "3D Render" : "Fallback View";
    els.renderStatus.classList.toggle("good-chip", ready);
  }
}

function syncFallbackVisual() {
  if (!els.simFallback || !els.fallbackDrone || !els.fallbackRobot) {
    return;
  }

  const isDrone = state.mode === "drone";
  els.simFallback.dataset.mode = state.mode;
  els.fallbackDrone.hidden = !isDrone;
  els.fallbackRobot.hidden = isDrone;
}

function computeRange(mode, meta = {}) {
  if (mode === "drone") {
    const x = typeof meta.x === "number" ? meta.x : 0.5;
    const y = typeof meta.y === "number" ? meta.y : 0.5;
    return `${(1.1 + Math.abs(x - 0.5) * 4.4 + Math.abs(y - 0.5) * 2.8).toFixed(1)} km`;
  }

  const x = typeof meta.x === "number" ? meta.x : 0.5;
  const y = typeof meta.y === "number" ? meta.y : 0.5;
  return `${Math.round(26 + Math.abs(x - 0.5) * 120 + Math.abs(y - 0.5) * 74)} m`;
}

function setMode(mode) {
  state.mode = mode;
  const meta = MODE_META[mode];
  const brief = MODE_BRIEF[mode];

  els.sceneTitle.textContent = meta.title;
  els.modeReadout.textContent = meta.display;
  els.liveCommand.textContent = meta.defaultLabel;
  setCommandBus(`${meta.dispatchPrefix}.${meta.commands[2][0] || "idle"}()`);
  els.modeButtons.forEach((button) => {
    button.classList.toggle("active", button.dataset.mode === mode);
  });

  els.sourceReadout.textContent = "Awaiting input";
  els.hudSource.textContent = "Awaiting";
  els.confidenceReadout.textContent = "0%";
  els.gestureReadout.textContent = "Waiting";
  els.holdReadout.textContent = `0 / ${GESTURE_HOLD_FRAMES}`;
  els.targetLabel.textContent = brief.targetLabel;
  els.targetCode.textContent = brief.targetCode;
  els.linkQuality.textContent = "99%";
  setLockState("Searching");
  setRangeText(brief.range);
  setMissionState(brief.standby);
  els.latencyReadout.textContent = "Latency 0 ms";
  els.hudLatency.textContent = "0 ms";
  updateBars(12, 0);
  if (mode === "drone" && state.viewMode === "thermal") {
    setViewMode("nightvision");
  }
  if (mode === "robot" && state.viewMode === "daylight") {
    setViewMode("thermal");
  }
  if (mode === "drone") {
    initStageMap();
  }
  syncFallbackVisual();
  update3dModeVisibility();
  updateStageMapVisibility();
  buildManualGrid();
  syncTacticalMap(true);
  if (state.map.instance) {
    resetMapTrail(L.latLng(...getVehicleGeoPosition()));
  }
}

function addStreamEntry(command) {
  state.recent.unshift(command);
  state.recent = state.recent.slice(0, 14);

  els.streamList.innerHTML = "";
  state.recent.forEach((entry) => {
    const item = document.createElement("li");
    item.className = "stream-item";

    const topLine = document.createElement("div");
    topLine.className = "stream-topline";

    const label = document.createElement("span");
    label.textContent = `${entry.label}`;

    const source = document.createElement("span");
    source.className = "stream-source";
    source.textContent = entry.source.toUpperCase();

    topLine.append(label, source);

    const meta = document.createElement("div");
    meta.className = "stream-meta";
    meta.textContent = `${entry.mode}.${entry.commandId}  confidence=${Math.round(
      entry.confidence * 100
    )}%  ${new Date(entry.receivedAt).toLocaleTimeString()}`;

    item.append(topLine, meta);
    els.streamList.appendChild(item);
  });
}

function buildManualGrid() {
  els.manualGrid.innerHTML = "";
  MODE_META[state.mode].commands.forEach(([commandId, label]) => {
    const button = document.createElement("button");
    button.className = "manual-button";
    button.textContent = label;
    button.addEventListener("click", () => {
      dispatchCommand({
        mode: state.mode,
        commandId,
        label,
        source: "manual",
        confidence: 1,
        meta: { manual: true },
      });
    });
    els.manualGrid.appendChild(button);
  });
}

async function checkBackend() {
  try {
    const res = await fetch("/api/health");
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    await res.json();
    setBadge(els.backendStatus, "Backend connected", "good");
  } catch (error) {
    setBadge(els.backendStatus, `Backend error: ${error.message}`, "bad");
  }
}

async function loadPublicConfig() {
  try {
    const res = await fetch("/api/public-config");
    if (!res.ok) {
      return;
    }

    const payload = await res.json();
    if (payload?.ok && typeof payload.mapboxToken === "string" && payload.mapboxToken) {
      mapboxAccessToken = payload.mapboxToken;
    }
  } catch {
    // Static/local mode can run without this endpoint.
  }
}

function countFingers(points) {
  const index = points[8].y < points[6].y;
  const middle = points[12].y < points[10].y;
  const ring = points[16].y < points[14].y;
  const pinky = points[20].y < points[18].y;
  const thumbOpen =
    Math.abs(points[4].x - points[2].x) > Math.abs(points[3].x - points[2].x) * 1.3;
  return { thumbOpen, index, middle, ring, pinky };
}

function detectSemantic(landmarks) {
  const fingers = countFingers(landmarks);
  const centerX = landmarks.reduce((sum, point) => sum + point.x, 0) / landmarks.length;
  const centerY = landmarks.reduce((sum, point) => sum + point.y, 0) / landmarks.length;
  const extendedCount = Object.values(fingers).filter(Boolean).length;
  const palmBank = landmarks[5].y - landmarks[17].y;

  let semantic = "idle";
  let gestureLabel = "Open Palm";
  let confidence = 0.68;

  if (extendedCount === 0) {
    semantic = "halt";
    gestureLabel = "Fist";
    confidence = 0.96;
  } else if (
    fingers.index &&
    fingers.middle &&
    !fingers.ring &&
    !fingers.pinky
  ) {
    semantic = "advance";
    gestureLabel = "Peace";
    confidence = 0.92;
  } else if (
    fingers.thumbOpen &&
    !fingers.index &&
    !fingers.middle &&
    !fingers.ring &&
    !fingers.pinky
  ) {
    if (landmarks[4].y < landmarks[2].y) {
      semantic = "boost_up";
      gestureLabel = "Thumbs Up";
      confidence = 0.94;
    } else {
      semantic = "boost_down";
      gestureLabel = "Thumbs Down";
      confidence = 0.94;
    }
  } else if (extendedCount >= 4) {
    if (centerX < 0.34) {
      semantic = "lateral_left";
      gestureLabel = "Palm Left";
      confidence = 0.81;
    } else if (centerX > 0.66) {
      semantic = "lateral_right";
      gestureLabel = "Palm Right";
      confidence = 0.81;
    } else if (centerY < 0.34) {
      semantic = "vertical_up";
      gestureLabel = "Palm High";
      confidence = 0.8;
    } else if (centerY > 0.68) {
      semantic = "vertical_down";
      gestureLabel = "Palm Low";
      confidence = 0.8;
    } else if (palmBank > 0.08) {
      semantic = "bank_left";
      gestureLabel = "Bank Left";
      confidence = 0.77;
    } else if (palmBank < -0.08) {
      semantic = "bank_right";
      gestureLabel = "Bank Right";
      confidence = 0.77;
    }
  } else {
    gestureLabel = "Hand seen";
  }

  return {
    semantic,
    gestureLabel,
    confidence,
    vector: { x: centerX, y: centerY, bank: palmBank },
  };
}

function semanticToCommand(mode, semantic, simState) {
  if (mode === "drone") {
    const map = {
      idle: ["hover", "Hover"],
      lateral_left: ["strafe_left", "Strafe Left"],
      lateral_right: ["strafe_right", "Strafe Right"],
      vertical_up: ["ascend", "Ascend"],
      vertical_down: ["descend", "Descend"],
      bank_left: ["yaw_left", "Yaw Left"],
      bank_right: ["yaw_right", "Yaw Right"],
      advance: ["forward", "Forward"],
      halt: ["land", "Land"],
      boost_down: ["descend", "Descend"],
    };

    if (semantic === "boost_up") {
      return simState.airborne
        ? ["ascend", "Ascend"]
        : ["takeoff", "Takeoff"];
    }

    return map[semantic] || ["hover", "Hover"];
  }

  const map = {
    idle: ["idle", "Idle"],
    lateral_left: ["step_left", "Step Left"],
    lateral_right: ["step_right", "Step Right"],
    vertical_up: ["raise_arms", "Raise Arms"],
    vertical_down: ["crouch", "Crouch"],
    bank_left: ["turn_left", "Turn Left"],
    bank_right: ["turn_right", "Turn Right"],
    advance: ["walk_forward", "Walk Forward"],
    halt: ["halt", "Halt"],
    boost_up: ["stand", "Stand"],
    boost_down: ["kneel", "Kneel"],
  };

  return map[semantic] || ["idle", "Idle"];
}

function drawHandFrame(results) {
  const width = els.video.videoWidth || 960;
  const height = els.video.videoHeight || 540;
  els.handCanvas.width = width;
  els.handCanvas.height = height;

  handCtx.save();
  handCtx.clearRect(0, 0, width, height);
  handCtx.translate(width, 0);
  handCtx.scale(-1, 1);
  handCtx.drawImage(results.image, 0, 0, width, height);

  if (results.multiHandLandmarks?.length) {
    window.drawConnectors(handCtx, results.multiHandLandmarks[0], window.HAND_CONNECTIONS, {
      color: "#4af5c4",
      lineWidth: 4,
    });
    window.drawLandmarks(handCtx, results.multiHandLandmarks[0], {
      color: "#091018",
      fillColor: "#ffaf57",
      radius: 5,
    });
  }

  handCtx.restore();
}

async function dispatchCommand(command) {
  const now = Date.now();
  const dedupeKey = `${command.mode}:${command.commandId}:${command.source}`;
  if (now - state.lastDispatchAt < state.cooldownMs && state.lastDispatched === dedupeKey) {
    return;
  }

  try {
    const startedAt = performance.now();
    const res = await fetch("/api/command", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(command),
    });
    const payload = await res.json();
    if (!res.ok || !payload.ok) {
      throw new Error(payload.error || `HTTP ${res.status}`);
    }

    state.lastDispatchAt = now;
    state.lastDispatched = dedupeKey;

    applyCommandToSim(command);
    const latencyMs = Math.max(8, Math.round(performance.now() - startedAt));
    const linkPct = clamp(Math.round(command.confidence * 100), 52, 99);
    const lockText =
      command.source === "gesture"
        ? "Locked"
        : command.source === "voice"
          ? "Voice Override"
          : "Manual Test";

    addStreamEntry(payload.command);
    els.liveCommand.textContent = command.label;
    setCommandBus(`${MODE_META[command.mode].dispatchPrefix}.${command.commandId}()`);
    els.sourceReadout.textContent = command.source;
    els.hudSource.textContent = command.source.toUpperCase();
    els.confidenceReadout.textContent = `${Math.round(command.confidence * 100)}%`;
    els.latencyReadout.textContent = `Latency ${latencyMs} ms`;
    els.hudLatency.textContent = `${latencyMs} ms`;
    els.linkQuality.textContent = `${linkPct}%`;
    setLockState(lockText);
    setRangeText(computeRange(command.mode, command.meta));
    setMissionState(command.label);
    updateBars(
      command.source === "gesture" ? 86 : command.source === "voice" ? 78 : 68,
      Math.round(command.confidence * 100)
    );
  } catch (error) {
    els.sourceReadout.textContent = `dispatch failed`;
    els.hudSource.textContent = "ERROR";
    els.confidenceReadout.textContent = "0%";
    setCommandBus(`error("${error.message}")`);
    setLockState("Fault");
    updateBars(0, 0);
  }
}

function applyCommandToSim(command) {
  if (command.mode === "drone") {
    const drone = state.sim.drone;
    drone.commandLabel = command.label;

    switch (command.commandId) {
      case "takeoff":
        drone.airborne = true;
        drone.targetAltitude = DRONE_SIM_LIMITS.takeoffAltitude;
        break;
      case "land":
        drone.targetAltitude = 0;
        drone.targetX = 0;
        drone.targetY = 0;
        break;
      case "hover":
        drone.targetX = lerp(drone.targetX, drone.x, 0.85);
        drone.targetY = lerp(drone.targetY, drone.y, 0.85);
        break;
      case "forward":
        drone.airborne = true;
        drone.targetY = clamp(
          drone.targetY - DRONE_SIM_LIMITS.forwardStep,
          DRONE_SIM_LIMITS.yMin,
          DRONE_SIM_LIMITS.yMax
        );
        break;
      case "strafe_left":
        drone.airborne = true;
        drone.targetX = clamp(
          drone.targetX - DRONE_SIM_LIMITS.strafeStep,
          -DRONE_SIM_LIMITS.x,
          DRONE_SIM_LIMITS.x
        );
        break;
      case "strafe_right":
        drone.airborne = true;
        drone.targetX = clamp(
          drone.targetX + DRONE_SIM_LIMITS.strafeStep,
          -DRONE_SIM_LIMITS.x,
          DRONE_SIM_LIMITS.x
        );
        break;
      case "ascend":
        drone.airborne = true;
        drone.targetAltitude = clamp(
          drone.targetAltitude + DRONE_SIM_LIMITS.verticalStep,
          0,
          DRONE_SIM_LIMITS.altitude
        );
        break;
      case "descend":
        drone.targetAltitude = clamp(
          drone.targetAltitude - DRONE_SIM_LIMITS.verticalStep,
          0,
          DRONE_SIM_LIMITS.altitude
        );
        break;
      case "yaw_left":
        drone.targetHeading -= Math.PI / 8;
        break;
      case "yaw_right":
        drone.targetHeading += Math.PI / 8;
        break;
    }
    return;
  }

  const robot = state.sim.robot;
  robot.commandLabel = command.label;

  switch (command.commandId) {
    case "stand":
      robot.targetCrouch = 0;
      robot.targetArmLift = 0.08;
      robot.moving = false;
      break;
    case "kneel":
      robot.targetCrouch = 0.62;
      robot.moving = false;
      break;
    case "idle":
    case "halt":
      robot.moving = false;
      robot.targetArmLift = 0.08;
      break;
    case "walk_forward":
      robot.moving = true;
      break;
    case "step_left":
      robot.targetX = clamp(robot.targetX - 42, -220, 220);
      robot.moving = true;
      break;
    case "step_right":
      robot.targetX = clamp(robot.targetX + 42, -220, 220);
      robot.moving = true;
      break;
    case "raise_arms":
      robot.targetArmLift = 1;
      break;
    case "crouch":
      robot.targetCrouch = 0.34;
      robot.moving = false;
      break;
    case "turn_left":
      robot.targetHeading -= Math.PI / 10;
      break;
    case "turn_right":
      robot.targetHeading += Math.PI / 10;
      break;
  }
}

function handleGesture(results) {
  drawHandFrame(results);

  if (!results.multiHandLandmarks?.length) {
    state.lastSemantic = null;
    state.holdFrames = 0;
    els.gestureReadout.textContent = "No hand detected";
    els.holdReadout.textContent = `0 / ${GESTURE_HOLD_FRAMES}`;
    setLockState("Searching");
    updateBars(10, 0);
    return;
  }

  const detection = detectSemantic(results.multiHandLandmarks[0]);
  const semanticKey = `${state.mode}:${detection.semantic}`;
  els.gestureReadout.textContent = detection.gestureLabel;
  els.vectorReadout.textContent = `x:${detection.vector.x.toFixed(2)} y:${detection.vector.y.toFixed(
    2
  )} bank:${detection.vector.bank.toFixed(2)}`;

  if (state.lastSemantic === semanticKey) {
    state.holdFrames += 1;
  } else {
    state.lastSemantic = semanticKey;
    state.holdFrames = 1;
  }

  els.holdReadout.textContent = `${Math.min(state.holdFrames, GESTURE_HOLD_FRAMES)} / ${GESTURE_HOLD_FRAMES}`;
  updateBars(
    24 + Math.min(state.holdFrames, GESTURE_HOLD_FRAMES) * 14,
    Math.round(detection.confidence * 100)
  );
  setLockState(state.holdFrames >= GESTURE_HOLD_FRAMES ? "Locked" : "Acquiring");

  if (state.holdFrames === GESTURE_HOLD_FRAMES) {
    const [commandId, label] = semanticToCommand(
      state.mode,
      detection.semantic,
      state.sim[state.mode]
    );
    dispatchCommand({
      mode: state.mode,
      commandId,
      label,
      source: "gesture",
      confidence: detection.confidence,
      meta: detection.vector,
    });
  }
}

async function cameraLoop() {
  if (!state.cameraActive || !state.hands) {
    return;
  }

  if (els.video.readyState >= 2) {
    await state.hands.send({ image: els.video });
  }

  requestAnimationFrame(cameraLoop);
}

async function startCamera() {
  if (!window.Hands) {
    setBadge(els.cameraStatus, "MediaPipe not loaded", "bad");
    return;
  }

  try {
    state.cameraStream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: "user",
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
      audio: false,
    });
  } catch (error) {
    setBadge(els.cameraStatus, "Camera denied", "bad");
    return;
  }

  if (!state.hands) {
    state.hands = new window.Hands({
      locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`,
    });
    state.hands.setOptions({
      maxNumHands: 1,
      modelComplexity: 1,
      minDetectionConfidence: 0.75,
      minTrackingConfidence: 0.7,
    });
    state.hands.onResults(handleGesture);
  }

  els.video.srcObject = state.cameraStream;
  await els.video.play();
  els.videoPlaceholder.hidden = true;
  state.cameraActive = true;
  els.startCamera.disabled = true;
  els.stopCamera.disabled = false;
  setBadge(els.cameraStatus, "Camera live", "good");
  cameraLoop();
}

function stopCamera() {
  state.cameraActive = false;
  if (state.cameraStream) {
    state.cameraStream.getTracks().forEach((track) => track.stop());
    state.cameraStream = null;
  }

  els.video.srcObject = null;
  els.videoPlaceholder.hidden = false;
  handCtx.clearRect(0, 0, els.handCanvas.width, els.handCanvas.height);
  els.startCamera.disabled = false;
  els.stopCamera.disabled = true;
  setBadge(els.cameraStatus, "Camera off", "muted");
  updateBars(0, 0);
  setLockState("Offline");
}

function voiceCommandForTranscript(transcript) {
  return (
    VOICE_MAP[state.mode].find((entry) => entry.pattern.test(transcript)) || null
  );
}

function startVoice() {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Recognition) {
    setBadge(els.voiceStatus, "Voice unsupported", "bad");
    els.transcript.textContent = "Chrome is the safest browser for speech recognition.";
    return;
  }

  if (!state.recognition) {
    const recognition = new Recognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = "en-US";

    recognition.onresult = (event) => {
      const transcript = Array.from(event.results)
        .slice(event.resultIndex)
        .map((result) => result[0].transcript)
        .join(" ")
        .trim();

      if (!transcript) {
        return;
      }

      els.transcript.textContent = transcript;
      const command = voiceCommandForTranscript(transcript);
      if (command && event.results[event.results.length - 1].isFinal) {
        dispatchCommand({
          mode: state.mode,
          commandId: command.commandId,
          label: command.label,
          source: "voice",
          confidence: 0.99,
          meta: { transcript },
        });
      }
    };

    recognition.onerror = (event) => {
      setBadge(els.voiceStatus, `Voice error: ${event.error}`, "bad");
    };

    recognition.onend = () => {
      if (state.voiceActive) {
        recognition.start();
      }
    };

    state.recognition = recognition;
  }

  state.voiceActive = true;
  els.startVoice.disabled = true;
  els.stopVoice.disabled = false;
  setBadge(els.voiceStatus, "Voice listening", "good");
  els.transcript.textContent = "Listening...";
  els.hudSource.textContent = "VOICE";
  state.recognition.start();
}

function stopVoice() {
  state.voiceActive = false;
  if (state.recognition) {
    state.recognition.onend = null;
    state.recognition.stop();
  }
  els.startVoice.disabled = false;
  els.stopVoice.disabled = true;
  setBadge(els.voiceStatus, "Voice off", "muted");
  els.transcript.textContent = "Voice recognition stopped.";
  els.hudSource.textContent = "Awaiting";
}

function init3dScene() {
  if (!els.simHost) {
    return;
  }

  syncFallbackVisual();

  if (!window.THREE) {
    console.warn("Three.js unavailable, using fallback stage");
    setStageReady(false);
    if (!stage3d.frameId) {
      animate3dScene();
    }
    return;
  }

  try {
    const { THREE } = window;

    els.simHost.querySelectorAll("canvas").forEach((canvas) => canvas.remove());

    stage3d.scene = new THREE.Scene();
    stage3d.camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.1, 120);
    stage3d.camera.position.set(0, 5.1, 10.8);

    stage3d.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
    stage3d.renderer.domElement.className = "sim-canvas";
    stage3d.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    stage3d.renderer.shadowMap.enabled = true;
    stage3d.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    stage3d.renderer.outputColorSpace = THREE.SRGBColorSpace;
    els.simHost.appendChild(stage3d.renderer.domElement);

    stage3d.lights.hemisphere = new THREE.HemisphereLight(0xaed8ff, 0x17210f, 1.1);
    stage3d.scene.add(stage3d.lights.hemisphere);

    stage3d.lights.key = new THREE.DirectionalLight(0xffffff, 1.25);
    stage3d.lights.key.position.set(5, 11, 7);
    stage3d.lights.key.castShadow = true;
    stage3d.lights.key.shadow.mapSize.width = 1024;
    stage3d.lights.key.shadow.mapSize.height = 1024;
    stage3d.scene.add(stage3d.lights.key);

    stage3d.lights.rim = new THREE.DirectionalLight(0x63c8ff, 0.45);
    stage3d.lights.rim.position.set(-7, 4, -6);
    stage3d.scene.add(stage3d.lights.rim);

    build3dWorld();
    resize3dScene();
    window.addEventListener("resize", resize3dScene);
    setViewMode("nightvision");
    update3dModeVisibility();
    setStageReady(true);
    animate3dScene();
  } catch (error) {
    console.error("3D stage init failed, using fallback stage", error);
    setStageReady(false);
    if (!stage3d.frameId) {
      animate3dScene();
    }
  }
}

function makeMaterial(color, options = {}) {
  const { THREE } = window;
  const material = new THREE.MeshStandardMaterial({
    color,
    metalness: options.metalness ?? 0.55,
    roughness: options.roughness ?? 0.48,
    emissive: options.emissive ?? 0x000000,
    emissiveIntensity: options.emissiveIntensity ?? 0,
    transparent: options.transparent ?? false,
    opacity: options.opacity ?? 1,
    side: options.side,
  });
  return material;
}

function makeRoundedBox(width, height, depth, radius = 0.08) {
  const { THREE } = window;
  const shape = new THREE.Shape();
  const x = -width / 2;
  const y = -height / 2;
  shape.moveTo(x + radius, y);
  shape.lineTo(x + width - radius, y);
  shape.quadraticCurveTo(x + width, y, x + width, y + radius);
  shape.lineTo(x + width, y + height - radius);
  shape.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  shape.lineTo(x + radius, y + height);
  shape.quadraticCurveTo(x, y + height, x, y + height - radius);
  shape.lineTo(x, y + radius);
  shape.quadraticCurveTo(x, y, x + radius, y);
  return new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: false,
  });
}

function buildDroneRig() {
  const { THREE } = window;
  const group = new THREE.Group();
  const mats = stage3d.materials;

  const shell = new THREE.Mesh(makeRoundedBox(1.4, 0.42, 0.7), mats.droneBody);
  shell.rotation.x = Math.PI / 2;
  shell.position.y = 0.02;
  shell.castShadow = true;
  group.add(shell);

  const topShell = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.16, 0.46), mats.droneTop);
  topShell.position.set(0, 0.2, -0.02);
  topShell.castShadow = true;
  group.add(topShell);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.24), mats.droneAccent);
  stripe.position.set(0.05, 0.23, -0.18);
  group.add(stripe);

  const armOffsets = [
    { x: -0.82, z: -0.48, yaw: 0.22 },
    { x: 0.82, z: -0.48, yaw: -0.22 },
    { x: -0.72, z: 0.46, yaw: -0.1 },
    { x: 0.72, z: 0.46, yaw: 0.1 },
  ];

  const rotors = [];
  armOffsets.forEach((offset, index) => {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.1, 0.16), mats.droneArm);
    arm.position.set(offset.x * 0.47, 0.08, offset.z * 0.47);
    arm.rotation.y = offset.yaw;
    arm.castShadow = true;
    group.add(arm);

    const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.13, 0.18, 24), mats.droneMotor);
    motor.position.set(offset.x, 0.13, offset.z);
    motor.castShadow = true;
    group.add(motor);

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.04, 24), mats.droneCap);
    cap.position.set(offset.x, 0.23, offset.z);
    group.add(cap);

    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(0.38, 40),
      new THREE.MeshBasicMaterial({
        color: 0xdff8ff,
        transparent: true,
        opacity: 0.17,
        side: THREE.DoubleSide,
      })
    );
    disc.rotation.x = -Math.PI / 2;
    disc.position.set(offset.x, 0.25, offset.z);
    group.add(disc);
    rotors.push(disc);

    const led = new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 12), index < 2 ? mats.droneLedHot : mats.droneLedCool);
    led.position.set(offset.x, 0.13, offset.z + (index < 2 ? -0.09 : 0.09));
    group.add(led);
  });

  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.32, 0.06), mats.droneLeg);
  legL.position.set(-0.22, -0.2, 0.24);
  legL.rotation.z = 0.16;
  const legR = legL.clone();
  legR.position.x = 0.22;
  legR.rotation.z = -0.16;
  const footL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, 0.05), mats.droneLeg);
  footL.position.set(-0.22, -0.36, 0.24);
  const footR = footL.clone();
  footR.position.x = 0.22;
  group.add(legL, legR, footL, footR);

  const gimbalMount = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 0.14), mats.droneMount);
  gimbalMount.position.set(0, -0.15, 0.24);
  group.add(gimbalMount);

  const gimbalRing = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.03, 10, 24), mats.droneMount);
  gimbalRing.rotation.x = Math.PI / 2;
  gimbalRing.position.set(0, -0.16, 0.36);
  group.add(gimbalRing);

  const camera = new THREE.Mesh(new THREE.SphereGeometry(0.11, 18, 18), mats.droneCamera);
  camera.position.set(0, -0.17, 0.37);
  group.add(camera);

  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 0.07, 20), mats.droneLens);
  lens.rotation.x = Math.PI / 2;
  lens.position.set(0, -0.17, 0.47);
  group.add(lens);

  return { group, rotors, camera };
}

function buildRobotRig() {
  const { THREE } = window;
  const mats = stage3d.materials;
  const group = new THREE.Group();

  const pelvis = new THREE.Group();
  group.add(pelvis);

  const pelvisMesh = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.38, 0.48), mats.robotBody);
  pelvisMesh.castShadow = true;
  pelvisMesh.position.y = 0.15;
  pelvis.add(pelvisMesh);

  const torso = new THREE.Group();
  torso.position.y = 0.38;
  pelvis.add(torso);

  const chest = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.25, 0.6), mats.robotBody);
  chest.castShadow = true;
  chest.position.y = 0.72;
  torso.add(chest);

  const chestPanel = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.08), mats.robotAccent);
  chestPanel.position.set(0, 0.7, 0.34);
  torso.add(chestPanel);

  const shoulderBar = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.16, 0.28), mats.robotDark);
  shoulderBar.position.y = 1.26;
  torso.add(shoulderBar);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.18, 16), mats.robotDark);
  neck.position.y = 1.56;
  torso.add(neck);

  const head = new THREE.Group();
  head.position.y = 1.74;
  torso.add(head);

  const helmet = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.5, 0.48), mats.robotHead);
  helmet.castShadow = true;
  head.add(helmet);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.1, 0.06), mats.robotAccent);
  visor.position.set(0, 0.04, 0.25);
  head.add(visor);

  function makeLimb(segmentLength, thickness, material) {
    const pivot = new THREE.Group();
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(thickness, segmentLength, thickness), material);
    mesh.castShadow = true;
    mesh.position.y = -segmentLength / 2;
    pivot.add(mesh);
    return { pivot, mesh };
  }

  function makeJoint(radius, material) {
    const joint = new THREE.Mesh(new THREE.SphereGeometry(radius, 16, 16), material);
    joint.castShadow = true;
    return joint;
  }

  const leftShoulder = new THREE.Group();
  leftShoulder.position.set(-0.62, 1.22, 0);
  const rightShoulder = leftShoulder.clone();
  rightShoulder.position.x = 0.62;
  torso.add(leftShoulder, rightShoulder);

  const upperArmL = makeLimb(0.82, 0.22, mats.robotLimb);
  const lowerArmL = makeLimb(0.72, 0.18, mats.robotLimb);
  upperArmL.pivot.add(makeJoint(0.12, mats.robotJoint));
  lowerArmL.pivot.position.y = -0.82;
  upperArmL.pivot.add(lowerArmL.pivot);
  leftShoulder.add(upperArmL.pivot);

  const upperArmR = makeLimb(0.82, 0.22, mats.robotLimb);
  const lowerArmR = makeLimb(0.72, 0.18, mats.robotLimb);
  upperArmR.pivot.add(makeJoint(0.12, mats.robotJoint));
  lowerArmR.pivot.position.y = -0.82;
  upperArmR.pivot.add(lowerArmR.pivot);
  rightShoulder.add(upperArmR.pivot);

  const leftHip = new THREE.Group();
  leftHip.position.set(-0.22, 0.02, 0);
  const rightHip = leftHip.clone();
  rightHip.position.x = 0.22;
  pelvis.add(leftHip, rightHip);

  const upperLegL = makeLimb(0.98, 0.26, mats.robotLimb);
  const lowerLegL = makeLimb(0.9, 0.22, mats.robotLimb);
  upperLegL.pivot.add(makeJoint(0.14, mats.robotJoint));
  lowerLegL.pivot.position.y = -0.98;
  upperLegL.pivot.add(lowerLegL.pivot);
  leftHip.add(upperLegL.pivot);

  const upperLegR = makeLimb(0.98, 0.26, mats.robotLimb);
  const lowerLegR = makeLimb(0.9, 0.22, mats.robotLimb);
  upperLegR.pivot.add(makeJoint(0.14, mats.robotJoint));
  lowerLegR.pivot.position.y = -0.98;
  upperLegR.pivot.add(lowerLegR.pivot);
  rightHip.add(upperLegR.pivot);

  const footL = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.1, 0.58), mats.robotFoot);
  footL.position.set(0, -1.86, 0.12);
  upperLegL.pivot.add(footL);
  const footR = footL.clone();
  upperLegR.pivot.add(footR);

  return {
    group,
    pelvis,
    torso,
    head,
    leftShoulder,
    rightShoulder,
    leftElbow: lowerArmL.pivot,
    rightElbow: lowerArmR.pivot,
    leftHip,
    rightHip,
    leftKnee: lowerLegL.pivot,
    rightKnee: lowerLegR.pivot,
  };
}

function build3dWorld() {
  const { THREE } = window;

  stage3d.materials.droneBody = makeMaterial(0x242a31, { metalness: 0.72, roughness: 0.42 });
  stage3d.materials.droneTop = makeMaterial(0x313840, { metalness: 0.68, roughness: 0.4 });
  stage3d.materials.droneAccent = makeMaterial(0xd1a94f, { metalness: 0.3, roughness: 0.38, emissive: 0x694d00, emissiveIntensity: 0.22 });
  stage3d.materials.droneArm = makeMaterial(0x2f3740, { metalness: 0.65, roughness: 0.38 });
  stage3d.materials.droneMotor = makeMaterial(0x4a535e, { metalness: 0.85, roughness: 0.28 });
  stage3d.materials.droneCap = makeMaterial(0xe6edf7, { metalness: 0.4, roughness: 0.3 });
  stage3d.materials.droneLedHot = makeMaterial(0xff8c5d, { emissive: 0xff6f36, emissiveIntensity: 1.8, metalness: 0.2, roughness: 0.5 });
  stage3d.materials.droneLedCool = makeMaterial(0xe1e7ef, { emissive: 0x7edfff, emissiveIntensity: 0.5, metalness: 0.2, roughness: 0.5 });
  stage3d.materials.droneLeg = makeMaterial(0x232a31, { metalness: 0.45, roughness: 0.45 });
  stage3d.materials.droneMount = makeMaterial(0x11161b, { metalness: 0.7, roughness: 0.36 });
  stage3d.materials.droneCamera = makeMaterial(0x1a1f27, { metalness: 0.6, roughness: 0.24 });
  stage3d.materials.droneLens = makeMaterial(0x0a0d10, { metalness: 0.12, roughness: 0.18, emissive: 0x223a4f, emissiveIntensity: 0.18 });

  stage3d.materials.robotBody = makeMaterial(0x505c66, { metalness: 0.78, roughness: 0.32 });
  stage3d.materials.robotDark = makeMaterial(0x29333d, { metalness: 0.7, roughness: 0.36 });
  stage3d.materials.robotAccent = makeMaterial(0x7ae4ff, { emissive: 0x26c6ff, emissiveIntensity: 0.72, metalness: 0.2, roughness: 0.45 });
  stage3d.materials.robotHead = makeMaterial(0x404c56, { metalness: 0.74, roughness: 0.3 });
  stage3d.materials.robotLimb = makeMaterial(0x707c86, { metalness: 0.75, roughness: 0.34 });
  stage3d.materials.robotJoint = makeMaterial(0xe2a053, { emissive: 0x7c4c10, emissiveIntensity: 0.32, metalness: 0.24, roughness: 0.42 });
  stage3d.materials.robotFoot = makeMaterial(0x1c2229, { metalness: 0.54, roughness: 0.42 });

  stage3d.env.root = new THREE.Group();
  stage3d.scene.add(stage3d.env.root);

  stage3d.env.drone = new THREE.Group();
  stage3d.env.robot = new THREE.Group();
  stage3d.env.root.add(stage3d.env.drone, stage3d.env.robot);

  const droneGround = new THREE.Mesh(
    new THREE.PlaneGeometry(48, 48),
    makeMaterial(0x2f4538, { metalness: 0.02, roughness: 0.96 })
  );
  droneGround.rotation.x = -Math.PI / 2;
  droneGround.receiveShadow = true;
  stage3d.env.drone.add(droneGround);
  stage3d.env.droneGround = droneGround;

  const runway = new THREE.Mesh(
    new THREE.PlaneGeometry(8, 26),
    makeMaterial(0x1d242a, { metalness: 0.05, roughness: 0.88 })
  );
  runway.rotation.x = -Math.PI / 2;
  runway.position.set(0, 0.01, 3);
  stage3d.env.drone.add(runway);
  stage3d.env.runway = runway;

  for (let i = 0; i < 12; i += 1) {
    const mark = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.02, 1.2),
      makeMaterial(0xd9e3ec, { metalness: 0.02, roughness: 0.8 })
    );
    mark.position.set(0, 0.02, -8 + i * 2);
    stage3d.env.drone.add(mark);
  }

  const pad = new THREE.Mesh(
    new THREE.RingGeometry(0.82, 1.12, 48),
    makeMaterial(0x33e5bf, { metalness: 0.1, roughness: 0.5, emissive: 0x16a98a, emissiveIntensity: 0.4 })
  );
  pad.rotation.x = -Math.PI / 2;
  pad.position.set(0, 0.02, 8);
  stage3d.env.drone.add(pad);
  stage3d.env.pad = pad;

  for (let i = 0; i < 8; i += 1) {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.2, 12), makeMaterial(0x4a3321, { metalness: 0.05, roughness: 0.9 }));
    const crown = new THREE.Mesh(new THREE.SphereGeometry(0.58, 18, 18), makeMaterial(0x284232, { metalness: 0.02, roughness: 0.92 }));
    const x = -13 + i * 3.7;
    const z = -9 - (i % 3) * 1.8;
    trunk.position.set(x, 0.6, z);
    crown.position.set(x, 1.55, z);
    stage3d.env.drone.add(trunk, crown);
  }

  for (let i = 0; i < 5; i += 1) {
    const block = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.8 + i * 0.16, 1.2), makeMaterial(0x617b87, { metalness: 0.25, roughness: 0.76 }));
    block.position.set(-10 + i * 2.2, block.geometry.parameters.height / 2, -11.5);
    stage3d.env.drone.add(block);
  }

  const robotGround = new THREE.Mesh(
    new THREE.PlaneGeometry(44, 44),
    makeMaterial(0x514840, { metalness: 0.04, roughness: 0.94 })
  );
  robotGround.rotation.x = -Math.PI / 2;
  robotGround.receiveShadow = true;
  stage3d.env.robot.add(robotGround);
  stage3d.env.robotGround = robotGround;

  const lane = new THREE.Mesh(
    new THREE.PlaneGeometry(9.4, 28),
    makeMaterial(0x202329, { metalness: 0.06, roughness: 0.84 })
  );
  lane.rotation.x = -Math.PI / 2;
  lane.position.set(0, 0.01, 1.5);
  stage3d.env.robot.add(lane);
  stage3d.env.robotLane = lane;

  for (let i = 0; i < 10; i += 1) {
    const dash = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.02, 1.4),
      makeMaterial(0x5cf7cc, { metalness: 0.08, roughness: 0.7, emissive: 0x0da67d, emissiveIntensity: 0.48 })
    );
    dash.position.set(0, 0.03, -10 + i * 2.2);
    stage3d.env.robot.add(dash);
  }

  for (let i = 0; i < 4; i += 1) {
    const hangar = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 2 + i * 0.3, 2.8),
      makeMaterial(0x2c2932, { metalness: 0.16, roughness: 0.82 })
    );
    hangar.position.set(-10 + i * 6.2, hangar.geometry.parameters.height / 2, -10.5);
    stage3d.env.robot.add(hangar);
  }

  for (let i = 0; i < 8; i += 1) {
    const crate = new THREE.Mesh(
      new THREE.BoxGeometry(0.8, 0.55, 0.8),
      makeMaterial(0xb26b3e, { metalness: 0.04, roughness: 0.82 })
    );
    crate.position.set(-8 + i * 2, 0.28, 10 + (i % 2) * 0.8);
    stage3d.env.robot.add(crate);
  }

  stage3d.drone = buildDroneRig();
  stage3d.drone.group.position.set(0, 2.5, 0.6);
  stage3d.scene.add(stage3d.drone.group);

  stage3d.robot = buildRobotRig();
  stage3d.robot.group.position.set(0, 1.92, 1.8);
  stage3d.scene.add(stage3d.robot.group);
}

function advanceSimulation() {
  const drone = state.sim.drone;
  drone.x = lerp(drone.x, drone.targetX, 0.08);
  drone.y = lerp(drone.y, drone.targetY, 0.08);
  drone.altitude = lerp(drone.altitude, drone.targetAltitude, 0.08);
  drone.heading = lerp(drone.heading, drone.targetHeading, 0.08);
  drone.rotorPhase += 0.24 + drone.altitude * 0.0008;

  if (drone.altitude < 2 && drone.targetAltitude === 0) {
    drone.airborne = false;
  }

  const robot = state.sim.robot;
  robot.x = lerp(robot.x, robot.targetX, 0.08);
  robot.crouch = lerp(robot.crouch, robot.targetCrouch, 0.08);
  robot.armLift = lerp(robot.armLift, robot.targetArmLift, 0.12);
  robot.heading = lerp(robot.heading, robot.targetHeading, 0.08);
  robot.walkPulse += robot.moving ? 0.18 : 0.04;
}

function syncFallbackAnimation(t) {
  if (els.fallbackDrone) {
    const drone = state.sim.drone;
    const x = clamp(drone.x * 0.44, -54, 54);
    const y = clamp(drone.y * 0.12 - drone.altitude * 0.28 - 18, -44, 22);
    const scale = 0.9 + drone.altitude * 0.0015;
    const rotate = (drone.heading * 180) / Math.PI;
    const glow = 18 + drone.altitude * 0.12;
    els.fallbackDrone.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) rotate(${rotate.toFixed(1)}deg) scale(${scale.toFixed(3)})`;
    els.fallbackDrone.style.boxShadow = `inset 0 0 0 1px rgba(74, 245, 196, 0.08), 0 0 ${glow.toFixed(0)}px rgba(74, 245, 196, 0.08)`;
    const svg = els.fallbackDrone.querySelector("svg");
    if (svg) {
      svg.style.transform = `rotate(${(t * 2 + drone.heading * 0.5).toFixed(2)}deg)`;
      svg.style.transformOrigin = "50% 54%";
    }
  }

  if (els.fallbackRobot) {
    const robot = state.sim.robot;
    const x = robot.x * 0.42;
    const y = robot.crouch * 22;
    const rotate = (robot.heading * 180) / Math.PI;
    const bob = robot.moving ? Math.sin(robot.walkPulse) * 10 : 0;
    els.fallbackRobot.style.transform = `translate3d(${x.toFixed(1)}px, ${(y + bob).toFixed(1)}px, 0) rotate(${(rotate * 0.45).toFixed(1)}deg)`;
  }
}

function applyViewPreset() {
  if (!stage3d.scene) {
    return;
  }

  const { THREE } = window;
  const mode = state.viewMode;
  let bg = 0x06110d;
  let fog = 0x06110d;
  let hemiSky = 0x91f7be;
  let hemiGround = 0x111a12;
  let keyColor = 0xb7ffd7;
  let rimColor = 0x57ffc4;
  let envBoost = 0.35;
  let accentBoost = 0.8;

  if (mode === "thermal") {
    bg = 0x12040a;
    fog = 0x12040a;
    hemiSky = 0xff924a;
    hemiGround = 0x190510;
    keyColor = 0xffd56b;
    rimColor = 0xff5d77;
    envBoost = 0.15;
    accentBoost = 1.35;
  } else if (mode === "daylight") {
    bg = 0xa6cad8;
    fog = 0x9fc8d7;
    hemiSky = 0xffffff;
    hemiGround = 0x5a6a54;
    keyColor = 0xffffff;
    rimColor = 0x7ad6ff;
    envBoost = 0.05;
    accentBoost = 0.3;
  }

  stage3d.scene.background = new THREE.Color(bg);
  stage3d.scene.fog = new THREE.Fog(fog, 8, 42);
  stage3d.lights.hemisphere.color.setHex(hemiSky);
  stage3d.lights.hemisphere.groundColor.setHex(hemiGround);
  stage3d.lights.key.color.setHex(keyColor);
  stage3d.lights.rim.color.setHex(rimColor);

  stage3d.materials.droneAccent.emissiveIntensity = accentBoost * 0.35;
  stage3d.materials.robotAccent.emissiveIntensity = accentBoost;
  stage3d.materials.droneLedHot.emissiveIntensity = mode === "thermal" ? 2.4 : 1.5;
  stage3d.materials.droneLedCool.emissiveIntensity = mode === "daylight" ? 0.18 : 0.62;

  if (stage3d.env.droneGround) {
    stage3d.env.droneGround.material.color.setHex(mode === "daylight" ? 0x5b7d64 : mode === "thermal" ? 0x2d1814 : 0x132017);
    stage3d.env.robotGround.material.color.setHex(mode === "daylight" ? 0x72665a : mode === "thermal" ? 0x281118 : 0x272a29);
    stage3d.env.runway.material.color.setHex(mode === "daylight" ? 0x353b40 : mode === "thermal" ? 0x2a1117 : 0x18211a);
    stage3d.env.robotLane.material.color.setHex(mode === "daylight" ? 0x33363a : mode === "thermal" ? 0x1b0d14 : 0x131915);
    stage3d.env.pad.material.emissiveIntensity = envBoost + 0.22;
  }
}

function update3dModeVisibility() {
  syncFallbackVisual();

  if (!stage3d.drone || !stage3d.robot) {
    return;
  }

  const isDrone = state.mode === "drone";
  stage3d.drone.group.visible = isDrone;
  stage3d.env.drone.visible = isDrone;
  stage3d.robot.group.visible = !isDrone;
  stage3d.env.robot.visible = !isDrone;
}

function resize3dScene() {
  if (state.stageMap.instance && state.stageMap.loaded) {
    state.stageMap.instance.invalidateSize(false);
  }

  if (!stage3d.renderer || !stage3d.camera || !els.simHost) {
    return;
  }

  const width = Math.max(els.simHost.clientWidth, 300);
  const height = Math.max(els.simHost.clientHeight, 420);
  stage3d.renderer.setSize(width, height, false);
  stage3d.camera.aspect = width / height;
  stage3d.camera.updateProjectionMatrix();
}

function update3dDrone(t) {
  if (!stage3d.drone) {
    return;
  }
  const drone = state.sim.drone;
  const rig = stage3d.drone;
  const hoverBob = Math.sin(t * 2.2) * 0.05;
  const stageX = drone.x * 0.014;
  const stageY = 1.35 + drone.altitude * 0.024 + hoverBob;
  const stageZ = 2.4 - drone.y * 0.018;

  rig.group.position.set(stageX, stageY, stageZ);
  rig.group.rotation.y = drone.heading;
  rig.group.rotation.z = Math.sin(t * 1.7) * 0.02;
  rig.group.rotation.x = -Math.sin(t * 1.1) * 0.015;
  rig.camera.rotation.y = Math.sin(t * 0.7) * 0.08;

  rig.rotors.forEach((disc, index) => {
    disc.rotation.z = t * 22 + index * 0.5;
    disc.scale.setScalar(1 + Math.sin(t * 16 + index) * 0.03);
    disc.material.opacity = state.viewMode === "thermal" ? 0.11 : 0.18;
  });

  const cameraX = stageX * 0.42;
  const cameraY = 4.65 + drone.altitude * 0.009;
  const cameraZ = (state.viewMode === "daylight" ? 10.9 : 10.1) + clamp(-drone.y * 0.008, -0.35, 0.55);
  stage3d.camera.position.lerp(
    new window.THREE.Vector3(cameraX, cameraY, cameraZ),
    0.06
  );
  stage3d.camera.lookAt(stageX * 0.6, 2.0 + drone.altitude * 0.015, stageZ - 0.9);
}

function update3dRobot(t) {
  if (!stage3d.robot) {
    return;
  }
  const robot = state.sim.robot;
  const rig = stage3d.robot;
  const pulse = robot.walkPulse;
  const walk = robot.moving ? Math.sin(pulse) : 0;
  const armRaise = robot.armLift * 0.9;
  const crouchOffset = robot.crouch * 0.62;

  rig.group.position.set(robot.x * 0.016, 1.92 - crouchOffset, 1.8);
  rig.group.rotation.y = robot.heading * 0.82;
  rig.torso.rotation.x = robot.crouch * 0.18;
  rig.head.rotation.y = Math.sin(t * 0.6) * 0.08;

  rig.leftShoulder.rotation.z = 0.14 + armRaise + walk * 0.3;
  rig.rightShoulder.rotation.z = -0.14 - armRaise - walk * 0.3;
  rig.leftElbow.rotation.z = -0.4 - armRaise * 0.35;
  rig.rightElbow.rotation.z = 0.4 + armRaise * 0.35;
  rig.leftHip.rotation.x = -walk * 0.45 - robot.crouch * 0.12;
  rig.rightHip.rotation.x = walk * 0.45 - robot.crouch * 0.12;
  rig.leftKnee.rotation.x = Math.max(0, walk) * 0.5 + robot.crouch * 0.32;
  rig.rightKnee.rotation.x = Math.max(0, -walk) * 0.5 + robot.crouch * 0.32;

  stage3d.camera.position.lerp(
    new window.THREE.Vector3(0, 4.6, state.viewMode === "thermal" ? 9.2 : 9.8),
    0.04
  );
  stage3d.camera.lookAt(0, 2.3 - crouchOffset * 0.4, 1.8);
}

function animate3dScene() {
  const t = performance.now() * 0.001;
  advanceSimulation();
  syncStageMap();
  syncTacticalMap();
  if (stage3d.renderer && stage3d.scene && stage3d.camera) {
    if (state.mode === "drone") {
      update3dDrone(t);
    } else {
      update3dRobot(t);
    }
    stage3d.renderer.render(stage3d.scene, stage3d.camera);
  }
  syncFallbackAnimation(t);
  stage3d.frameId = requestAnimationFrame(animate3dScene);
}

function drawCloud(x, y, scale, alpha) {
  simCtx.save();
  simCtx.globalAlpha = alpha;
  simCtx.fillStyle = "#ffffff";
  simCtx.beginPath();
  simCtx.ellipse(x, y, 42 * scale, 18 * scale, 0, 0, Math.PI * 2);
  simCtx.ellipse(x - 34 * scale, y + 4 * scale, 28 * scale, 14 * scale, 0, 0, Math.PI * 2);
  simCtx.ellipse(x + 32 * scale, y + 6 * scale, 32 * scale, 15 * scale, 0, 0, Math.PI * 2);
  simCtx.fill();
  simCtx.restore();
}

function drawSceneSign(x, y, title, subtitle, accent) {
  simCtx.save();
  simCtx.translate(x, y);
  simCtx.fillStyle = "rgba(8, 13, 20, 0.7)";
  simCtx.strokeStyle = "rgba(255, 255, 255, 0.12)";
  simCtx.lineWidth = 1;
  simCtx.beginPath();
  simCtx.roundRect(-78, -22, 156, 52, 14);
  simCtx.fill();
  simCtx.stroke();

  simCtx.fillStyle = accent;
  simCtx.font = '700 12px "JetBrains Mono"';
  simCtx.fillText(title, -60, -2);
  simCtx.fillStyle = "rgba(237, 246, 255, 0.7)";
  simCtx.font = '500 11px "JetBrains Mono"';
  simCtx.fillText(subtitle, -60, 15);

  simCtx.strokeStyle = "rgba(255, 255, 255, 0.18)";
  simCtx.lineWidth = 4;
  simCtx.beginPath();
  simCtx.moveTo(0, 30);
  simCtx.lineTo(0, 92);
  simCtx.stroke();
  simCtx.restore();
}

function drawReticle(width, height) {
  simCtx.save();
  simCtx.strokeStyle = "rgba(126, 214, 255, 0.1)";
  simCtx.lineWidth = 1;
  for (let x = 80; x < width; x += 80) {
    simCtx.beginPath();
    simCtx.moveTo(x, 0);
    simCtx.lineTo(x, height);
    simCtx.stroke();
  }
  for (let y = 80; y < height; y += 80) {
    simCtx.beginPath();
    simCtx.moveTo(0, y);
    simCtx.lineTo(width, y);
    simCtx.stroke();
  }

  simCtx.strokeStyle = "rgba(74, 245, 196, 0.22)";
  simCtx.beginPath();
  simCtx.arc(width / 2, height / 2, 148, 0, Math.PI * 2);
  simCtx.stroke();
  simCtx.beginPath();
  simCtx.arc(width / 2, height / 2, 240, 0, Math.PI * 2);
  simCtx.stroke();
  simCtx.restore();
}

function drawDroneEnvironment(width, height, t, drone) {
  const horizonY = height * 0.57;
  const sky = simCtx.createLinearGradient(0, 0, 0, horizonY);
  sky.addColorStop(0, "#112338");
  sky.addColorStop(0.45, "#2e5672");
  sky.addColorStop(1, "#b8d8e7");
  simCtx.fillStyle = sky;
  simCtx.fillRect(0, 0, width, horizonY);

  const glow = simCtx.createRadialGradient(width * 0.78, 95, 10, width * 0.78, 95, 220);
  glow.addColorStop(0, "rgba(255, 226, 163, 0.95)");
  glow.addColorStop(0.25, "rgba(255, 196, 102, 0.45)");
  glow.addColorStop(1, "rgba(255, 196, 102, 0)");
  simCtx.fillStyle = glow;
  simCtx.fillRect(0, 0, width, horizonY);

  drawCloud((t * 18) % (width + 120) - 60, 88, 1, 0.16);
  drawCloud(width - ((t * 12) % (width + 140)) + 20, 138, 1.15, 0.12);
  drawCloud(width * 0.36 + Math.sin(t * 0.1) * 50, 112, 0.9, 0.09);

  simCtx.fillStyle = "rgba(40, 67, 54, 0.34)";
  for (let i = 0; i < 6; i += 1) {
    const px = 70 + i * 150 + Math.sin(t * 0.05 + i) * 8;
    const py = horizonY + 20;
    simCtx.beginPath();
    simCtx.ellipse(px, py, 28, 78, 0, 0, Math.PI * 2);
    simCtx.fill();
  }

  simCtx.fillStyle = "#45657a";
  simCtx.beginPath();
  simCtx.moveTo(0, horizonY);
  for (let x = 0; x <= width; x += 80) {
    const y = horizonY - 40 - Math.sin(x * 0.013 + 0.4) * 22 - Math.cos(x * 0.007) * 18;
    simCtx.lineTo(x, y);
  }
  simCtx.lineTo(width, horizonY + 60);
  simCtx.lineTo(0, horizonY + 60);
  simCtx.closePath();
  simCtx.fill();

  simCtx.fillStyle = "#2f4456";
  simCtx.beginPath();
  simCtx.moveTo(0, horizonY + 20);
  for (let x = 0; x <= width; x += 60) {
    const y = horizonY - 10 - Math.sin(x * 0.017 + 1.2) * 14;
    simCtx.lineTo(x, y);
  }
  simCtx.lineTo(width, horizonY + 80);
  simCtx.lineTo(0, horizonY + 80);
  simCtx.closePath();
  simCtx.fill();

  const ground = simCtx.createLinearGradient(0, horizonY, 0, height);
  ground.addColorStop(0, "#4f6c59");
  ground.addColorStop(0.45, "#3d5846");
  ground.addColorStop(1, "#1a231d");
  simCtx.fillStyle = ground;
  simCtx.fillRect(0, horizonY, width, height - horizonY);

  simCtx.fillStyle = "rgba(7, 12, 18, 0.62)";
  simCtx.beginPath();
  simCtx.moveTo(width * 0.42, horizonY + 6);
  simCtx.lineTo(width * 0.58, horizonY + 6);
  simCtx.lineTo(width * 0.74, height);
  simCtx.lineTo(width * 0.26, height);
  simCtx.closePath();
  simCtx.fill();

  simCtx.strokeStyle = "rgba(255, 255, 255, 0.18)";
  simCtx.lineWidth = 2;
  for (let i = 0; i < 7; i += 1) {
    const y = horizonY + 28 + i * 42;
    const inset = 120 - i * 12;
    simCtx.beginPath();
    simCtx.moveTo(width * 0.5 - inset * 0.2, y);
    simCtx.lineTo(width * 0.5 + inset * 0.2, y);
    simCtx.stroke();
  }

  const padX = width / 2 + drone.x * 0.35;
  const padY = height - 96 + drone.y * 0.08;
  simCtx.strokeStyle = "rgba(74, 245, 196, 0.58)";
  simCtx.lineWidth = 4;
  simCtx.beginPath();
  simCtx.ellipse(padX, padY, 98, 34, 0, 0, Math.PI * 2);
  simCtx.stroke();
  simCtx.beginPath();
  simCtx.moveTo(padX - 24, padY);
  simCtx.lineTo(padX + 24, padY);
  simCtx.moveTo(padX, padY - 14);
  simCtx.lineTo(padX, padY + 14);
  simCtx.stroke();

  drawSceneSign(136, horizonY + 46, "SECTOR LZ-12", "AUTHORIZED FLIGHT", "#4af5c4");
  drawSceneSign(width - 136, horizonY + 68, "WIND 04 KTS", "RANGE CLEAR", "#ffaf57");

  simCtx.fillStyle = "rgba(255, 255, 255, 0.08)";
  for (let i = 0; i < 8; i += 1) {
    const bx = 90 + i * 96;
    const bh = 30 + (i % 4) * 16;
    simCtx.fillRect(bx, horizonY - bh, 28, bh);
  }
}

function drawRobotEnvironment(width, height, t, robot) {
  const horizonY = height * 0.54;
  const laneOffset = robot.moving ? (robot.walkPulse * 42) % 34 : 0;
  const sky = simCtx.createLinearGradient(0, 0, 0, horizonY);
  sky.addColorStop(0, "#170f1f");
  sky.addColorStop(0.42, "#40324f");
  sky.addColorStop(1, "#8a6f5b");
  simCtx.fillStyle = sky;
  simCtx.fillRect(0, 0, width, horizonY);

  const haze = simCtx.createRadialGradient(width * 0.22, 120, 18, width * 0.22, 120, 240);
  haze.addColorStop(0, "rgba(255, 180, 116, 0.55)");
  haze.addColorStop(1, "rgba(255, 180, 116, 0)");
  simCtx.fillStyle = haze;
  simCtx.fillRect(0, 0, width, height);

  simCtx.fillStyle = "#251f2d";
  simCtx.fillRect(0, horizonY - 32, width, 32);

  simCtx.fillStyle = "#2e2535";
  const hangars = [
    [0.12, 0.18, 86],
    [0.32, 0.16, 74],
    [0.58, 0.2, 96],
    [0.8, 0.14, 62],
  ];
  hangars.forEach(([xRatio, wRatio, h]) => {
    const x = width * xRatio;
    const w = width * wRatio;
    simCtx.beginPath();
    simCtx.moveTo(x, horizonY);
    simCtx.lineTo(x + w * 0.14, horizonY - h);
    simCtx.lineTo(x + w * 0.86, horizonY - h);
    simCtx.lineTo(x + w, horizonY);
    simCtx.closePath();
    simCtx.fill();
  });

  const ground = simCtx.createLinearGradient(0, horizonY, 0, height);
  ground.addColorStop(0, "#6a6156");
  ground.addColorStop(0.42, "#4b453f");
  ground.addColorStop(1, "#231f1d");
  simCtx.fillStyle = ground;
  simCtx.fillRect(0, horizonY, width, height - horizonY);

  simCtx.fillStyle = "#25282c";
  simCtx.beginPath();
  simCtx.moveTo(width * 0.18, height);
  simCtx.lineTo(width * 0.34, horizonY + 12);
  simCtx.lineTo(width * 0.66, horizonY + 12);
  simCtx.lineTo(width * 0.82, height);
  simCtx.closePath();
  simCtx.fill();

  simCtx.strokeStyle = "rgba(255, 255, 255, 0.18)";
  simCtx.lineWidth = 2;
  for (let i = 0; i < 9; i += 1) {
    const y = horizonY + 34 + i * 34 + laneOffset;
    const spread = 150 - i * 12;
    simCtx.beginPath();
    simCtx.moveTo(width * 0.5 - spread, y);
    simCtx.lineTo(width * 0.5 + spread, y);
    simCtx.stroke();
  }

  simCtx.strokeStyle = "rgba(74, 245, 196, 0.26)";
  simCtx.lineWidth = 4;
  for (let i = 0; i < 7; i += 1) {
    const y = horizonY + 22 + i * 52 + laneOffset * 1.2;
    simCtx.beginPath();
    simCtx.moveTo(width * 0.5 - 12, y);
    simCtx.lineTo(width * 0.5 + 12, y + 10);
    simCtx.stroke();
  }

  simCtx.fillStyle = "#c56f34";
  for (let i = 0; i < 8; i += 1) {
    const x = width * 0.2 + i * 78;
    const y = height - 82 - ((i + 1) % 2) * 16;
    simCtx.fillRect(x, y, 42, 22);
    simCtx.fillStyle = "#f5d6a6";
    simCtx.fillRect(x + 6, y + 8, 30, 3);
    simCtx.fillStyle = "#c56f34";
  }

  drawSceneSign(140, horizonY + 72, "MECH BAY 07", "TRIAL CORRIDOR", "#ffaf57");
  drawSceneSign(width - 150, horizonY + 58, "SAFE ZONE", "HALT ON RED", "#4af5c4");

  simCtx.fillStyle = "rgba(255, 82, 95, 0.18)";
  simCtx.fillRect(width * 0.5 - 120 + robot.x * 0.4, height - 102, 240, 6);
}

function drawDroneScene(width, height, t) {
  const drone = state.sim.drone;

  drone.x = lerp(drone.x, drone.targetX, 0.08);
  drone.y = lerp(drone.y, drone.targetY, 0.08);
  drone.altitude = lerp(drone.altitude, drone.targetAltitude, 0.08);
  drone.heading = lerp(drone.heading, drone.targetHeading, 0.08);
  drone.rotorPhase += 0.24 + drone.altitude * 0.0008;

  if (drone.altitude < 2 && drone.targetAltitude === 0) {
    drone.airborne = false;
  }

  const cx = width / 2 + drone.x;
  const cy = height * 0.55 + drone.y + (170 - drone.altitude) * 0.34;
  const bodyScale = 0.9 + drone.altitude * 0.0015;
  const rotorSpin = drone.rotorPhase;
  const shadowScale = 1.12 - clamp(drone.altitude / 220, 0, 0.72);

  drawDroneEnvironment(width, height, t, drone);

  simCtx.save();
  simCtx.fillStyle = "rgba(5, 8, 10, 0.26)";
  simCtx.beginPath();
  simCtx.ellipse(width / 2 + drone.x * 0.4, height - 98 + drone.y * 0.08, 82 * shadowScale, 26 * shadowScale, 0, 0, Math.PI * 2);
  simCtx.fill();
  simCtx.restore();

  simCtx.save();
  simCtx.strokeStyle = "rgba(74, 245, 196, 0.18)";
  simCtx.lineWidth = 2;
  simCtx.beginPath();
  simCtx.moveTo(width / 2, height - 96);
  simCtx.lineTo(cx, cy + 34);
  simCtx.stroke();
  simCtx.restore();

  simCtx.save();
  simCtx.translate(cx, cy);
  simCtx.rotate(drone.heading);
  simCtx.scale(bodyScale, bodyScale);

  const rotorOffsets = [
    [-90, -66],
    [90, -66],
    [-82, 64],
    [82, 64],
  ];

  rotorOffsets.forEach(([x, y], index) => {
    simCtx.fillStyle = "rgba(74, 245, 196, 0.08)";
    simCtx.beginPath();
    simCtx.ellipse(x, y, 34, 12, rotorSpin * 0.6 + index, 0, Math.PI * 2);
    simCtx.fill();
  });

  simCtx.strokeStyle = "#7de8ff";
  simCtx.lineCap = "round";
  simCtx.lineWidth = 8;
  simCtx.shadowBlur = 18;
  simCtx.shadowColor = "rgba(74, 245, 196, 0.34)";
  rotorOffsets.forEach(([x, y]) => {
    simCtx.beginPath();
    simCtx.moveTo(0, 0);
    simCtx.lineTo(x * 0.78, y * 0.78);
    simCtx.stroke();
  });

  simCtx.fillStyle = "#1b2129";
  simCtx.strokeStyle = "rgba(196, 218, 234, 0.24)";
  simCtx.lineWidth = 2;
  simCtx.beginPath();
  simCtx.moveTo(-46, -20);
  simCtx.lineTo(-10, -34);
  simCtx.lineTo(22, -30);
  simCtx.lineTo(46, -16);
  simCtx.lineTo(42, 18);
  simCtx.lineTo(10, 28);
  simCtx.lineTo(-26, 24);
  simCtx.lineTo(-46, 12);
  simCtx.closePath();
  simCtx.fill();
  simCtx.stroke();

  simCtx.fillStyle = "#2b3138";
  simCtx.fillRect(-26, -10, 50, 24);
  simCtx.fillStyle = "#d3b04e";
  simCtx.fillRect(-4, -26, 10, 18);
  simCtx.fillStyle = "#7f8b95";
  simCtx.fillRect(-14, -6, 28, 6);

  simCtx.strokeStyle = "#c1f5ff";
  simCtx.lineWidth = 5.5;
  simCtx.beginPath();
  simCtx.moveTo(-30, 18);
  simCtx.lineTo(-38, 46);
  simCtx.lineTo(-12, 46);
  simCtx.moveTo(26, 16);
  simCtx.lineTo(34, 44);
  simCtx.lineTo(10, 44);
  simCtx.stroke();

  simCtx.fillStyle = "#0f141b";
  simCtx.beginPath();
  simCtx.roundRect(-10, 18, 22, 18, 6);
  simCtx.fill();
  simCtx.strokeStyle = "#9ca8b5";
  simCtx.lineWidth = 2;
  simCtx.beginPath();
  simCtx.moveTo(0, 18);
  simCtx.lineTo(0, 44);
  simCtx.stroke();
  simCtx.fillStyle = "#171f28";
  simCtx.beginPath();
  simCtx.arc(0, 38, 12, 0, Math.PI * 2);
  simCtx.fill();
  simCtx.fillStyle = "#5d6978";
  simCtx.beginPath();
  simCtx.arc(0, 38, 8, 0, Math.PI * 2);
  simCtx.fill();
  simCtx.fillStyle = "#0c0f12";
  simCtx.beginPath();
  simCtx.arc(0, 38, 5, 0, Math.PI * 2);
  simCtx.fill();

  rotorOffsets.forEach(([x, y], index) => {
    simCtx.strokeStyle = "rgba(74, 245, 196, 0.88)";
    simCtx.lineWidth = 4;
    simCtx.beginPath();
    simCtx.arc(x, y, 26, rotorSpin + index, rotorSpin + index + Math.PI * 1.25);
    simCtx.stroke();

    simCtx.fillStyle = index < 2 ? "#ff8e68" : "#d6dce2";
    simCtx.beginPath();
    simCtx.arc(x, y, 5, 0, Math.PI * 2);
    simCtx.fill();
  });

  simCtx.restore();

  simCtx.fillStyle = "rgba(74, 245, 196, 0.14)";
  simCtx.fillRect(width - 78, height - 250, 18, 180);
  simCtx.fillStyle = "#4af5c4";
  simCtx.fillRect(width - 78, height - 70 - drone.altitude * 0.78, 18, drone.altitude * 0.78);

  simCtx.fillStyle = "#edf6ff";
  simCtx.font = '600 15px "JetBrains Mono"';
  simCtx.fillText(`ALT ${Math.round(drone.altitude)}m`, width - 128, height - 266);
  simCtx.fillText(`HDG ${Math.round((drone.heading * 180) / Math.PI)}deg`, width - 168, 42);
  simCtx.fillText(drone.commandLabel.toUpperCase(), 30, height - 34);
}

function drawRobotScene(width, height, t) {
  const robot = state.sim.robot;

  robot.x = lerp(robot.x, robot.targetX, 0.08);
  robot.crouch = lerp(robot.crouch, robot.targetCrouch, 0.08);
  robot.armLift = lerp(robot.armLift, robot.targetArmLift, 0.12);
  robot.heading = lerp(robot.heading, robot.targetHeading, 0.08);
  robot.walkPulse += robot.moving ? 0.18 : 0.04;

  const cx = width / 2 + robot.x;
  const groundY = height - 112;
  const torsoHeight = 150 - robot.crouch * 52;
  const hipY = groundY - 100 + robot.crouch * 28;
  const shoulderY = hipY - torsoHeight;
  const headY = shoulderY - 42;
  const legSwing = robot.moving ? Math.sin(robot.walkPulse) * 18 : 0;
  const armSwing = robot.moving ? Math.sin(robot.walkPulse + Math.PI) * 12 : 0;
  const armLift = robot.armLift * 52;
  const bob = robot.moving ? Math.abs(Math.sin(robot.walkPulse)) * 6 : 0;

  drawRobotEnvironment(width, height, t, robot);

  simCtx.save();
  simCtx.fillStyle = "rgba(5, 8, 10, 0.32)";
  simCtx.beginPath();
  simCtx.ellipse(cx, groundY + 4, 74, 18, 0, 0, Math.PI * 2);
  simCtx.fill();
  simCtx.restore();

  simCtx.save();
  simCtx.translate(cx, -bob);
  simCtx.rotate(robot.heading * 0.18);

  simCtx.fillStyle = "#1d2634";
  simCtx.strokeStyle = "rgba(173, 230, 255, 0.28)";
  simCtx.lineWidth = 2;
  simCtx.shadowBlur = 24;
  simCtx.shadowColor = "rgba(74, 245, 196, 0.22)";

  simCtx.beginPath();
  simCtx.moveTo(-30, shoulderY + 8);
  simCtx.lineTo(-42, hipY - 10);
  simCtx.lineTo(-24, hipY + 22);
  simCtx.lineTo(24, hipY + 22);
  simCtx.lineTo(42, hipY - 10);
  simCtx.lineTo(30, shoulderY + 8);
  simCtx.closePath();
  simCtx.fill();
  simCtx.stroke();

  simCtx.fillStyle = "#33495d";
  simCtx.fillRect(-18, shoulderY + 16, 36, 18);
  simCtx.fillStyle = "#91f0ff";
  simCtx.fillRect(-12, shoulderY + 20, 24, 6);

  simCtx.fillStyle = "#1b2330";
  simCtx.beginPath();
  simCtx.roundRect(-22, headY - 16, 44, 34, 10);
  simCtx.fill();
  simCtx.stroke();
  simCtx.fillStyle = "#ffaf57";
  simCtx.fillRect(-14, headY - 5, 28, 8);

  const leftShoulder = { x: -34, y: shoulderY + 18 };
  const rightShoulder = { x: 34, y: shoulderY + 18 };
  const leftElbow = { x: -56, y: shoulderY + 52 - armSwing - armLift };
  const rightElbow = { x: 56, y: shoulderY + 52 + armSwing - armLift };
  const leftHand = { x: -48, y: leftElbow.y + 38 };
  const rightHand = { x: 48, y: rightElbow.y + 38 };

  const leftHip = { x: -18, y: hipY + 20 };
  const rightHip = { x: 18, y: hipY + 20 };
  const leftKnee = { x: -28, y: groundY - 44 };
  const rightKnee = { x: 28, y: groundY - 44 };
  const leftFoot = { x: -26 - legSwing, y: groundY };
  const rightFoot = { x: 26 + legSwing, y: groundY };

  function drawLimb(start, joint, end, color) {
    simCtx.strokeStyle = color;
    simCtx.lineWidth = 12;
    simCtx.lineCap = "round";
    simCtx.beginPath();
    simCtx.moveTo(start.x, start.y);
    simCtx.lineTo(joint.x, joint.y);
    simCtx.lineTo(end.x, end.y);
    simCtx.stroke();
    simCtx.fillStyle = "#f7a44f";
    [start, joint, end].forEach((point) => {
      simCtx.beginPath();
      simCtx.arc(point.x, point.y, 6, 0, Math.PI * 2);
      simCtx.fill();
    });
  }

  drawLimb(leftShoulder, leftElbow, leftHand, "#8be9ff");
  drawLimb(rightShoulder, rightElbow, rightHand, "#8be9ff");
  drawLimb(leftHip, leftKnee, leftFoot, "#a4c7d8");
  drawLimb(rightHip, rightKnee, rightFoot, "#a4c7d8");

  simCtx.fillStyle = "#1b2330";
  simCtx.fillRect(-34, shoulderY + 34, 68, 24);
  simCtx.fillStyle = "#4af5c4";
  simCtx.fillRect(-22, shoulderY + 42, 44, 6);

  simCtx.fillStyle = "#141b24";
  simCtx.beginPath();
  simCtx.moveTo(-38, groundY + 2);
  simCtx.lineTo(-8, groundY + 2);
  simCtx.lineTo(-2, groundY + 12);
  simCtx.lineTo(-34, groundY + 12);
  simCtx.closePath();
  simCtx.fill();
  simCtx.beginPath();
  simCtx.moveTo(8, groundY + 2);
  simCtx.lineTo(38, groundY + 2);
  simCtx.lineTo(34, groundY + 12);
  simCtx.lineTo(2, groundY + 12);
  simCtx.closePath();
  simCtx.fill();

  simCtx.restore();

  simCtx.strokeStyle = "rgba(126, 214, 255, 0.18)";
  simCtx.lineWidth = 2;
  simCtx.beginPath();
  simCtx.moveTo(0, groundY + 4);
  simCtx.lineTo(width, groundY + 4);
  simCtx.stroke();

  simCtx.fillStyle = "#edf6ff";
  simCtx.font = '600 15px "JetBrains Mono"';
  simCtx.fillText(`POSE ${robot.commandLabel.toUpperCase()}`, 30, height - 34);
  simCtx.fillText(
    `STANCE ${Math.round((1 - robot.crouch) * 100)}%`,
    width - 164,
    42
  );
}

function renderSim() {
  const width = els.simCanvas.width;
  const height = els.simCanvas.height;
  const t = performance.now() * 0.001;

  simCtx.clearRect(0, 0, width, height);

  if (state.mode === "drone") {
    drawDroneScene(width, height, t);
  } else {
    drawRobotScene(width, height, t);
  }

  drawReticle(width, height);

  requestAnimationFrame(renderSim);
}

els.modeButtons.forEach((button) => {
  button.addEventListener("click", () => setMode(button.dataset.mode));
});

els.viewButtons.forEach((button) => {
  button.addEventListener("click", () => setViewMode(button.dataset.view));
});

els.startCamera.addEventListener("click", startCamera);
els.stopCamera.addEventListener("click", stopCamera);
els.startVoice.addEventListener("click", startVoice);
els.stopVoice.addEventListener("click", stopVoice);

window.addEventListener("beforeunload", () => {
  stopCamera();
  if (state.voiceActive) {
    stopVoice();
  }
});
window.addEventListener("load", initStageMap);

async function bootstrap() {
  await loadPublicConfig();
  setMode("drone");
  checkBackend();
  initStageMap();
  initTacticalMap();
  init3dScene();
}

bootstrap();
