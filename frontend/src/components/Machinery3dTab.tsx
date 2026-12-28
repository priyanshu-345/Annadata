import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CloudSun, Gauge, Pause, Play, RotateCcw, Store, Tractor, TrendingUp, Wrench } from 'lucide-react';
import { useUserGps } from './UserGpsPicker';
import { formatInr, SectionCard, StatCard, StatusBadge } from './ui';
import { API_BASE_URL } from '../config/apiBase';

type MachineMode = 'combine' | 'tractor' | 'seed_drill' | 'sprayer';

interface CropHarvestMeta {
  label: string;
  commodityKey: string;
  qPerBighaAvg: number; // UP Pucca Bigha (~0.625 acre) realistic average
  mspInrPerQ: number;
  standingHex: number;
  topHex: number;
  h: number;
}

const HARVEST_CROPS: Record<string, CropHarvestMeta> = {
  Wheat: { label: 'Wheat', commodityKey: 'Wheat', qPerBighaAvg: 11.5, mspInrPerQ: 2425, standingHex: 0xd9a426, topHex: 0xfde047, h: 0.78 },
  'Rice (Paddy)': { label: 'Rice (Paddy)', commodityKey: 'Paddy(Dhan)(Common)', qPerBighaAvg: 13.0, mspInrPerQ: 2300, standingHex: 0xcab035, topHex: 0xfef08a, h: 0.84 },
  Mustard: { label: 'Mustard', commodityKey: 'Mustard', qPerBighaAvg: 4.8, mspInrPerQ: 5950, standingHex: 0x9ca323, topHex: 0xfacc15, h: 0.96 },
  Maize: { label: 'Maize', commodityKey: 'Maize', qPerBighaAvg: 12.2, mspInrPerQ: 2225, standingHex: 0xbfa02b, topHex: 0xf59e0b, h: 1.22 },
  Soybean: { label: 'Soybean', commodityKey: 'Soyabean', qPerBighaAvg: 4.5, mspInrPerQ: 4892, standingHex: 0x9c8b2c, topHex: 0xd97706, h: 0.62 },
};

const PARTS_GUIDE: Record<MachineMode, Array<{ part: string; role: string }>> = {
  combine: [
    { part: 'Spoked 6-Bat Reel & Sickle Header', role: 'Gathers standing mature crop with yellow crop-divider snouts and shears stems cleanly at base.' },
    { part: 'Feeder House Conveyor', role: 'Angled enclosed throat that pulls cut stalks smoothly upward into the threshing cylinder.' },
    { part: 'Threshing Drum & Cooling Engine Hood', role: 'Separates golden grains from straw/stalks; louvered rear hood cools the heavy diesel engine.' },
    { part: 'Straw Spreader & Chaff Blower', role: 'Spreads dry chaff evenly behind the rear grille while cleaning harvested grain.' },
    { part: 'Grain Hopper & Articulated Unloading Auger', role: 'Stores quintals of golden wheat on top and unloads straight into a tractor trolley/bori.' },
  ],
  tractor: [
    { part: 'Sculpted Diesel Engine Hood & Grille', role: 'High-torque 45–55 HP power unit with cooling vents, twin headlamps & vertical exhaust stack.' },
    { part: 'Enclosed Panoramic Cab & Seat', role: 'Protected driver cabin with A/B pillars, steering wheel, mirrors, boarding step & amber beacon.' },
    { part: '3-Point Hitch & Rigid Cultivator', role: 'Heavy hydraulic linkage pulling spring-loaded tines to break compacted soil into dark furrows.' },
    { part: 'Deep-Treaded Rear Lugged Tyres', role: 'Wide yellow-rimmed agricultural tyres giving strong traction on soft soil with minimal wheel slip.' },
  ],
  seed_drill: [
    { part: 'Dual Seed & Fertilizer Hopper', role: 'Holds certified seed + basal DAP/NPK separately above metering mechanism.' },
    { part: 'Fluted Metering Rollers', role: 'Drops exact uniform seed rate per meter of furrow as tractor drives slowly.' },
    { part: 'Delivery Tubes & Openers', role: 'Carves narrow trench and places seed at uniform germination depth.' },
    { part: 'Covering Drag Bar', role: 'Closes trench over dropped seeds for even moisture contact and germination.' },
  ],
  sprayer: [
    { part: 'Pressurized Chemical Tank', role: 'Holds calibrated water + bio/CIBRC pesticide solution mounted on rear hitch.' },
    { part: 'Pump & Pressure Gauge', role: 'Keeps steady bar pressure for fine uniform droplet coverage.' },
    { part: 'Wide Folding Boom Arms', role: 'Sprays wide swaths across standing crop gently in one slow pass.' },
    { part: 'Flat-Fan Mist Nozzles', role: 'Coats dry canopy with fine protective moisture mist.' },
  ],
};

function createLugWheel(radius: number, width: number, isLarge: boolean): THREE.Group {
  const w = new THREE.Group();
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x1a1e24, roughness: 0.92, metalness: 0.04 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.36, metalness: 0.32 });
  const hubMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.5, metalness: 0.45 });

  const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 24), tireMat);
  tire.rotation.z = Math.PI / 2;
  tire.castShadow = true;
  w.add(tire);

  const lugCount = isLarge ? 14 : 10;
  const lugGeo = new THREE.BoxGeometry(width * 0.94, radius * 0.1, radius * 0.13);
  for (let i = 0; i < lugCount; i++) {
    const ang = (i / lugCount) * Math.PI * 2;
    const lug = new THREE.Mesh(lugGeo, tireMat);
    lug.position.set(0, Math.cos(ang) * (radius + 0.015), Math.sin(ang) * (radius + 0.015));
    lug.rotation.x = ang;
    w.add(lug);
  }

  const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.6, radius * 0.6, width + 0.025, 18), rimMat);
  rim.rotation.z = Math.PI / 2;
  w.add(rim);

  const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.22, radius * 0.25, width + 0.06, 12), hubMat);
  hub.rotation.z = Math.PI / 2;
  w.add(hub);

  return w;
}

/** Realistic multi-part Indian agricultural Tractor (Mahindra/Swaraj/Sonalika inspired) */
function buildTractorMesh(color = 0xdc2626): { group: THREE.Group; wheels: THREE.Object3D[]; beaconMat: THREE.MeshBasicMaterial } {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color, roughness: 0.34, metalness: 0.25 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.78, metalness: 0.28 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.75 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x60a5fa, transparent: true, opacity: 0.55, roughness: 0.12, metalness: 0.4 });
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
  const wheels: THREE.Object3D[] = [];

  // Heavy lower engine block & front counterweight bumper
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.42, 2.08), darkMat);
  chassis.position.set(0, 0.54, 0.05);
  chassis.castShadow = true;
  g.add(chassis);
  const bumper = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.28, 0.24), darkMat);
  bumper.position.set(0, 0.48, 1.15);
  g.add(bumper);

  // Sculpted sloped engine hood with silver stripe & front grille
  const hood = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.62, 1.32), bodyMat);
  hood.position.set(0, 0.98, 0.4);
  hood.castShadow = true;
  g.add(hood);
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.58, 0.1), darkMat);
  nose.position.set(0, 0.96, 1.08);
  g.add(nose);
  for (const sx of [-0.465, 0.465]) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.08, 1.24), whiteMat);
    stripe.position.set(sx, 1.02, 0.4);
    g.add(stripe);
    for (let lv = 0; lv < 3; lv++) {
      const vent = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.04, 0.44), darkMat);
      vent.position.set(sx, 0.8 + lv * 0.09, 0.62);
      g.add(vent);
    }
  }
  // Twin glowing front headlamps
  for (const lx of [-0.28, 0.28]) {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.05), lampMat);
    lamp.position.set(lx, 1.04, 1.13);
    g.add(lamp);
  }
  // Air cleaner canister & tall chrome/black exhaust stack
  const airFilter = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.28, 10), darkMat);
  airFilter.position.set(-0.24, 1.38, 0.68);
  g.add(airFilter);
  const exh = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.78, 10), chromeMat);
  exh.position.set(0.32, 1.56, 0.62);
  g.add(exh);
  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.025, 0.14), darkMat);
  cap.position.set(0.32, 1.96, 0.62);
  cap.rotation.x = -0.3;
  g.add(cap);

  // Curved rear fender mudguards over big rear wheels + red tail lamps
  for (const sx of [-0.72, 0.72]) {
    const fender = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.12, 0.92), bodyMat);
    fender.position.set(sx, 1.04, -0.48);
    g.add(fender);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.04), tailMat);
    tail.position.set(sx, 1.04, -0.95);
    g.add(tail);
  }

  // Enclosed panoramic glass cab + driver seat + steering wheel + pillars + beacon
  const cabFloor = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.1, 1.05), darkMat);
  cabFloor.position.set(0, 0.84, -0.46);
  g.add(cabFloor);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.4, 0.4), darkMat);
  seat.position.set(0, 1.12, -0.56);
  g.add(seat);
  const steer = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.022, 6, 12), darkMat);
  steer.rotation.x = Math.PI / 3;
  steer.position.set(0, 1.28, -0.14);
  g.add(steer);

  const cabGlass = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.9, 0.96), glassMat);
  cabGlass.position.set(0, 1.38, -0.46);
  g.add(cabGlass);
  for (const px of [-0.53, 0.53]) {
    for (const pz of [-0.94, 0.02]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.94, 0.06), darkMat);
      pillar.position.set(px, 1.38, pz);
      g.add(pillar);
    }
  }
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.13, 1.14), whiteMat);
  roof.position.set(0, 1.88, -0.46);
  g.add(roof);
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.08, 0.14, 10), beaconMat);
  beacon.position.set(0, 2.0, -0.46);
  g.add(beacon);

  // Side mirrors & boarding footstep
  for (const sx of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.035, 0.035), darkMat);
    arm.position.set(sx * 0.66, 1.56, -0.02);
    g.add(arm);
    const mir = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.19, 0.09), darkMat);
    mir.position.set(sx * 0.78, 1.5, -0.02);
    g.add(mir);
    const step = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.3), darkMat);
    step.position.set(sx * 0.58, 0.56, -0.02);
    g.add(step);
  }

  // Rear 3-point hitch arms connecting implement cleanly
  for (const hx of [-0.34, 0.34]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.08, 0.78), darkMat);
    arm.position.set(hx, 0.52, -1.18);
    g.add(arm);
  }
  const topLink = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.68, 8), chromeMat);
  topLink.rotation.x = Math.PI / 2 - 0.18;
  topLink.position.set(0, 0.72, -1.15);
  g.add(topLink);

  // Heavy deep-treaded agricultural lug wheels with yellow steel rims
  for (const sx of [-0.74, 0.74]) {
    const rear = createLugWheel(0.56, 0.34, true);
    rear.position.set(sx, 0.56, -0.48);
    g.add(rear);
    wheels.push(rear);

    const front = createLugWheel(0.35, 0.24, false);
    front.position.set(sx * 0.88, 0.35, 0.72);
    g.add(front);
    wheels.push(front);
  }
  return { group: g, wheels, beaconMat };
}

/** Realistic multi-part Combine Harvester (Claas/Preet/John Deere style) */
function buildCombineMesh(): { group: THREE.Group; reel: THREE.Object3D; wheels: THREE.Object3D[]; beaconMat: THREE.MeshBasicMaterial } {
  const g = new THREE.Group();
  const mainMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.35, metalness: 0.22 });
  const darkGreenMat = new THREE.MeshStandardMaterial({ color: 0x0f3d21, roughness: 0.48, metalness: 0.2 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.38, metalness: 0.1 });
  const yellowMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.38, metalness: 0.24 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.75, metalness: 0.3 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.38, metalness: 0.62 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x60a5fa, transparent: true, opacity: 0.68, roughness: 0.12, metalness: 0.42 });
  const grainMat = new THREE.MeshStandardMaterial({ color: 0xd99b26, roughness: 0.92 });
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
  const wheels: THREE.Object3D[] = [];

  // Undercarriage chassis
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.36, 3.0), darkMat);
  chassis.position.set(0, 0.62, -0.35);
  g.add(chassis);

  // Main body + sloped aerodynamic rear hood
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.68, 1.12, 2.38), mainMat);
  body.position.set(0, 1.24, -0.25);
  body.castShadow = true;
  g.add(body);
  const rearHood = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.92, 0.85), darkGreenMat);
  rearHood.position.set(0, 1.15, -1.62);
  rearHood.rotation.x = 0.22;
  g.add(rearHood);

  // Livery stripes & engine cooling louver vents
  for (const sx of [-0.855, 0.855]) {
    const sw = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.24, 2.34), whiteMat);
    sw.position.set(sx, 1.25, -0.25);
    g.add(sw);
    const sy = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.1, 2.34), yellowMat);
    sy.position.set(sx, 1.07, -0.25);
    g.add(sy);
    for (let lv = 0; lv < 4; lv++) {
      const vent = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.055, 0.62), darkMat);
      vent.position.set(sx, 1.08 + lv * 0.13, -1.04);
      g.add(vent);
    }
  }

  // Rear radiator grille & straw spreader
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.64, 0.08), darkMat);
  grille.position.set(0, 1.18, -2.02);
  g.add(grille);
  const spreader = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 0.22, 12), darkMat);
  spreader.position.set(0, 0.62, -1.96);
  g.add(spreader);

  // Grain tank hopper + golden wheat mound
  const hopper = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.44, 1.56), whiteMat);
  hopper.position.set(0, 2.0, -0.22);
  g.add(hopper);
  const mound = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.82, 0.34, 8), grainMat);
  mound.scale.set(1.0, 1.0, 1.06);
  mound.position.set(0, 2.28, -0.22);
  g.add(mound);

  // Exhaust stack & articulated unloading auger pipe + elbow spout
  const exh = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.068, 0.72, 10), darkMat);
  exh.position.set(0.62, 2.15, -0.95);
  g.add(exh);
  const auger = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 2.45, 12), mainMat);
  auger.rotation.z = 1.24;
  auger.position.set(-1.68, 2.04, -0.18);
  g.add(auger);
  const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.42, 10), yellowMat);
  spout.position.set(-2.82, 1.66, -0.18);
  g.add(spout);
  const collar = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), darkMat);
  collar.position.set(-0.74, 1.72, -0.18);
  g.add(collar);

  // Panoramic cab with pillars, LED lights, beacon, mirrors & boarding ladder
  const cabBase = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.24, 1.15), darkMat);
  cabBase.position.set(0, 1.04, 1.08);
  g.add(cabBase);
  const cabGlass = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.92, 1.02), glassMat);
  cabGlass.position.set(0, 1.62, 1.08);
  g.add(cabGlass);
  for (const px of [-0.63, 0.63]) {
    for (const pz of [0.58, 1.58]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.96, 0.065), darkMat);
      p.position.set(px, 1.62, pz);
      g.add(p);
    }
  }
  const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.15, 1.24), whiteMat);
  cabRoof.position.set(0, 2.13, 1.1);
  g.add(cabRoof);
  for (const lx of [-0.46, -0.16, 0.16, 0.46]) {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.07, 0.06), lampMat);
    lamp.position.set(lx, 2.09, 1.72);
    g.add(lamp);
  }
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.095, 0.16, 10), beaconMat);
  beacon.position.set(0, 2.28, 1.12);
  g.add(beacon);
  for (const sx of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.04), darkMat);
    arm.position.set(sx * 0.86, 1.78, 1.48);
    g.add(arm);
    const mir = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.12), darkMat);
    mir.position.set(sx * 1.02, 1.72, 1.48);
    g.add(mir);
  }
  for (let r = 0; r < 4; r++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.045, 0.36), yellowMat);
    step.position.set(0.95, 0.62 + r * 0.24, 0.96);
    g.add(step);
  }
  const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.02, 6), yellowMat);
  rail.position.set(0.95, 1.12, 1.15);
  g.add(rail);

  // Heavy deep-treaded agricultural wheels with yellow rims
  for (const sx of [-1.02, 1.02]) {
    const wf = createLugWheel(0.58, 0.38, true);
    wf.position.set(sx, 0.58, 0.62);
    g.add(wf);
    wheels.push(wf);
    const wr = createLugWheel(0.38, 0.26, false);
    wr.position.set(sx * 0.86, 0.38, -1.28);
    g.add(wr);
    wheels.push(wr);
  }

  // Feeder house throat + wide cutter-bar header + yellow crop divider snouts
  const feeder = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.48, 1.1), darkGreenMat);
  feeder.position.set(0, 0.62, 1.56);
  feeder.rotation.x = 0.32;
  g.add(feeder);

  const hWidth = 3.55;
  const headerBed = new THREE.Mesh(new THREE.BoxGeometry(hWidth, 0.24, 0.72), darkMat);
  headerBed.position.set(0, 0.24, 2.22);
  g.add(headerBed);
  const headerBack = new THREE.Mesh(new THREE.BoxGeometry(hWidth, 0.52, 0.12), mainMat);
  headerBack.position.set(0, 0.46, 1.88);
  g.add(headerBack);
  const sickleBar = new THREE.Mesh(new THREE.BoxGeometry(hWidth + 0.04, 0.06, 0.16), steelMat);
  sickleBar.position.set(0, 0.14, 2.58);
  g.add(sickleBar);
  for (const sx of [-hWidth / 2 - 0.04, hWidth / 2 + 0.04]) {
    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.54, 0.88), yellowMat);
    shield.position.set(sx, 0.42, 2.26);
    g.add(shield);
    const snout = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.72, 6), yellowMat);
    snout.rotation.x = Math.PI / 2;
    snout.position.set(sx, 0.22, 2.95);
    g.add(snout);
  }

  // Spoked 6-bat rotating pickup reel with 3 spider discs
  const reel = new THREE.Group();
  reel.position.set(0, 0.58, 2.44);
  const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, hWidth - 0.06, 10), yellowMat);
  axle.rotation.z = Math.PI / 2;
  reel.add(axle);
  for (const dx of [-hWidth / 2 + 0.2, 0, hWidth / 2 - 0.2]) {
    const spider = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.03, 14), yellowMat);
    spider.rotation.z = Math.PI / 2;
    spider.position.x = dx;
    reel.add(spider);
  }
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(hWidth - 0.14, 0.045, 0.045), whiteMat);
    bar.position.set(0, Math.cos(ang) * 0.35, Math.sin(ang) * 0.35);
    reel.add(bar);
  }
  g.add(reel);
  return { group: g, reel, wheels, beaconMat };
}

const UP_BIGHA_SQM = 2529.285264;

export const Machinery3dTab: React.FC = () => {
  const { userGps } = useUserGps();
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [mode, setMode] = useState<MachineMode>('combine');
  const [cropKey, setCropKey] = useState<string>('Wheat');
  const [bigha, setBigha] = useState<number>(3.0);
  const [stateName, setStateName] = useState<string>('Uttar Pradesh');
  const [localLiveRate, setLocalLiveRate] = useState<number>(2540);
  const [playing, setPlaying] = useState<boolean>(true);
  const [speedMult, setSpeedMult] = useState<number>(0.75); // Calm realistic default speed!
  const [resetTick, setResetTick] = useState<number>(0);

  const [workPct, setWorkPct] = useState<number>(0);
  const playingRef = useRef(true);
  playingRef.current = playing;
  const speedRef = useRef(speedMult);
  speedRef.current = speedMult;

  const [mandiRates, setMandiRates] = useState<Record<string, { predicted: number; median: number | null; min: number | null; max: number | null; date: string }>>({});
  const [wxHarvest, setWxHarvest] = useState<{ tempC: number; rainMm7d: number; humidityPct: number; advice: string } | null>(null);

  useEffect(() => {
    Object.entries(HARVEST_CROPS).forEach(([k, meta]) => {
      fetch(`${API_BASE_URL}/predict/mandi-price`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ state: stateName, district: 'Agra', market: 'Agra', commodity: meta.commodityKey, variety: 'Other' }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d?.predictedModalPriceInr) {
            setMandiRates((prev) => ({
              ...prev,
              [k]: {
                predicted: d.predictedModalPriceInr,
                median: d.commodityReference?.median ?? null,
                min: d.commodityReference?.min ?? null,
                max: d.commodityReference?.max ?? null,
                date: d.arrivalDate || '04/03/2019',
              },
            }));
          }
        })
        .catch(() => {});
    });
  }, [stateName]);

  useEffect(() => {
    if (!userGps) {
      setWxHarvest(null);
      return;
    }
    fetch(`${API_BASE_URL}/api/weather/intelligence?lat=${userGps.lat}&lng=${userGps.lng}&crop=${encodeURIComponent(cropKey)}&soilMoisture=38`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d?.current) return;
        const r7 = Number(d.summary?.rain7dMm ?? 0);
        const advice = r7 >= 5 ? `Rain expected (${r7} mm/7d) — harvest dry windows early!` : `Dry harvest window (${r7} mm/7d) — ideal for combine & bagging.`;
        setWxHarvest({ tempC: d.current.tempC, rainMm7d: r7, humidityPct: d.current.humidityPct, advice });
      })
      .catch(() => {});
  }, [userGps?.lat, userGps?.lng, cropKey]);

  useEffect(() => {
    const base = HARVEST_CROPS[cropKey]?.mspInrPerQ || 2425;
    setLocalLiveRate(Math.round(base * 1.04));
  }, [cropKey]);

  const activeCrop = HARVEST_CROPS[cropKey] || HARVEST_CROPS.Wheat;
  const sqMeters = bigha * UP_BIGHA_SQM;
  const lengthM = Math.sqrt(sqMeters * 1.35);
  const widthM = sqMeters / lengthM;
  const totalExpectedQ = Number((bigha * activeCrop.qPerBighaAvg).toFixed(1));
  const doneQ = Number(((totalExpectedQ * workPct) / 100).toFixed(1));
  const effectiveSellRate = Math.max(500, localLiveRate);
  const estGrossTotal = Math.round(totalExpectedQ * effectiveSellRate);
  const doneValueInr = Math.round(doneQ * effectiveSellRate);

  const channels = [
    { name: 'Local Mandi', rate: effectiveSellRate, costPerQ: 65 },
    { name: 'Direct Wholesale / Mill', rate: Math.round(effectiveSellRate * 1.03), costPerQ: 110 },
    { name: 'FPO Bulk Pool', rate: Math.round(effectiveSellRate * 1.05), costPerQ: 40 },
    { name: 'Store & Sell (60d Hold)', rate: Math.round(effectiveSellRate * 1.09), costPerQ: 135 },
  ]
    .map((ch) => ({ ...ch, netPerQ: ch.rate - ch.costPerQ, netTotal: Math.round((ch.rate - ch.costPerQ) * totalExpectedQ) }))
    .sort((a, b) => b.netTotal - a.netTotal);

  const workLabel = mode === 'combine' ? 'Harvested' : mode === 'tractor' ? 'Soil Tilled' : mode === 'seed_drill' ? 'Seed Sown' : 'Sprayed';

  // THREE.JS REALISTIC SLOW-DRIVE MACHINERY SCENE
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 720;
    const height = container.clientHeight || 420;
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xcce7f6);
    scene.fog = new THREE.Fog(0xdcece5, 38, 98);

    const sizeScale = Math.max(0.76, Math.min(1.85, 0.68 + Math.sqrt(Math.max(0.25, bigha)) * 0.28));
    const fieldL = 11.8 * sizeScale;
    const fieldW = fieldL / 1.35;

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 180);
    camera.position.set(fieldL * 0.56, fieldW * 0.78, fieldW * 1.12);
    const onResize = () => {
      if (!container) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.target.set(0, 0.4, 0);
    controls.maxPolarAngle = Math.PI / 2 - 0.04;

    scene.add(new THREE.HemisphereLight(0xfffbeb, 0x3b4f3a, 1.05));
    const sun = new THREE.DirectionalLight(0xfff4d6, 1.4);
    sun.position.set(14, 24, 12);
    sun.castShadow = true;
    scene.add(sun);

    const baseColor = mode === 'tractor' ? 0x9b7a52 : mode === 'seed_drill' ? 0x5c3e26 : 0x6b4d31;
    const soilSlab = new THREE.Mesh(
      new THREE.BoxGeometry(fieldL, 0.54, fieldW),
      new THREE.MeshStandardMaterial({ color: baseColor, roughness: 0.96 })
    );
    soilSlab.position.y = -0.17;
    soilSlab.receiveShadow = true;
    scene.add(soilSlab);

    const bPts = [
      new THREE.Vector3(-fieldL / 2, 0.16, -fieldW / 2),
      new THREE.Vector3(fieldL / 2, 0.16, -fieldW / 2),
      new THREE.Vector3(fieldL / 2, 0.16, fieldW / 2),
      new THREE.Vector3(-fieldL / 2, 0.16, fieldW / 2),
    ];
    scene.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(bPts), new THREE.LineBasicMaterial({ color: 0xfbbf24 })));

    const lanes = Math.max(3, Math.min(6, Math.round(2.4 + bigha * 0.45)));
    const cols = Math.max(12, Math.min(28, Math.round(9 + bigha * 2.4)));
    const laneW = (fieldW - 0.8) / lanes;
    const minX = -fieldL / 2 + 0.95;
    const maxX = fieldL / 2 - 0.95;

    let frameId = 0;
    let progress = 0;
    let tick = 0;
    let doneCount = 0;
    let lastPct = -1;
    setWorkPct(0);

    const trailCount = 140;
    const trailPos = new Float32Array(trailCount * 3);
    for (let i = 0; i < trailCount; i++) {
      trailPos[i * 3] = 0;
      trailPos[i * 3 + 1] = -10;
      trailPos[i * 3 + 2] = 0;
    }
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
    const trailColor = mode === 'combine' ? 0xfde68a : mode === 'tractor' ? 0x8b6239 : mode === 'seed_drill' ? 0xfacc15 : 0x38bdf8;
    const trailPts = new THREE.Points(trailGeo, new THREE.PointsMaterial({ color: trailColor, size: mode === 'sprayer' ? 0.12 : 0.16, transparent: true, opacity: 0.78 }));
    scene.add(trailPts);

    let rig: THREE.Group;
    let wheels: THREE.Object3D[] = [];
    let reel: THREE.Object3D | null = null;
    let beaconMat: THREE.MeshBasicMaterial;

    interface ImpactCell {
      x: number;
      z: number;
      done: boolean;
      mesh: THREE.Object3D;
      mat?: THREE.MeshStandardMaterial;
    }
    const cells: ImpactCell[] = [];

    if (mode === 'combine') {
      const stalkMat = new THREE.MeshStandardMaterial({ color: activeCrop.standingHex, roughness: 0.78 });
      const headMat = new THREE.MeshStandardMaterial({ color: activeCrop.topHex, roughness: 0.55 });
      for (let r = 0; r < lanes; r++) {
        const cz = -fieldW / 2 + 0.4 + laneW * (r + 0.5);
        for (let c = 0; c < cols; c++) {
          const x = -fieldL / 2 + 0.45 + (c / (cols - 1)) * (fieldL - 0.9);
          for (const zOff of [-laneW * 0.28, 0, laneW * 0.28]) {
            const z = cz + zOff;
            const sg = new THREE.Group();
            const st = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.075, activeCrop.h, 5), stalkMat);
            st.position.y = activeCrop.h / 2;
            sg.add(st);
            const hd = new THREE.Mesh(new THREE.SphereGeometry(0.12, 5, 5), headMat);
            hd.position.y = activeCrop.h + 0.05;
            sg.add(hd);
            sg.position.set(x, 0.1, z);
            scene.add(sg);
            cells.push({ x, z, done: false, mesh: sg });
          }
        }
      }
      const built = buildCombineMesh();
      rig = built.group;
      rig.scale.setScalar(0.76);
      reel = built.reel;
      wheels = built.wheels;
      beaconMat = built.beaconMat;
      scene.add(rig);
    } else if (mode === 'tractor') {
      const ridgeW = (fieldL - 0.7) / cols;
      for (let r = 0; r < lanes; r++) {
        const cz = -fieldW / 2 + 0.4 + laneW * (r + 0.5);
        for (let c = 0; c < cols; c++) {
          const x = -fieldL / 2 + 0.35 + (c + 0.5) * ridgeW;
          const m = new THREE.MeshStandardMaterial({ color: 0xa6855c, roughness: 0.98 });
          const tile = new THREE.Mesh(new THREE.BoxGeometry(ridgeW * 0.96, 0.06, laneW * 0.92), m);
          tile.position.set(x, 0.11, cz);
          scene.add(tile);
          cells.push({ x, z: cz, done: false, mesh: tile, mat: m });
        }
      }
      const built = buildTractorMesh(0xdc2626);
      rig = built.group;
      wheels = built.wheels;
      beaconMat = built.beaconMat;
      const cultBar = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.16, 0.2), new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.42 }));
      cultBar.position.set(0, 0.42, -1.62);
      rig.add(cultBar);
      for (let i = -4; i <= 4; i++) {
        const tine = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.52, 0.12), new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.5 }));
        tine.position.set(i * 0.26, 0.22, -1.62);
        rig.add(tine);
      }
      rig.scale.setScalar(0.86);
      scene.add(rig);
    } else if (mode === 'seed_drill') {
      const ridgeW = (fieldL - 0.7) / cols;
      for (let r = 0; r < lanes; r++) {
        const cz = -fieldW / 2 + 0.4 + laneW * (r + 0.5);
        for (let c = 0; c < cols; c++) {
          const x = -fieldL / 2 + 0.35 + (c + 0.5) * ridgeW;
          const sg = new THREE.Group();
          for (const zOff of [-laneW * 0.28, 0, laneW * 0.28]) {
            const dot = new THREE.Mesh(new THREE.SphereGeometry(0.065, 6, 6), new THREE.MeshStandardMaterial({ color: 0xfde047 }));
            dot.position.set(0, 0.04, zOff);
            sg.add(dot);
            const sprout = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, 0.26, 5), new THREE.MeshStandardMaterial({ color: 0x22c55e }));
            sprout.position.set(0, 0.14, zOff);
            sg.add(sprout);
          }
          sg.position.set(x, 0.1, cz);
          sg.visible = false;
          scene.add(sg);
          cells.push({ x, z: cz, done: false, mesh: sg });
        }
      }
      const built = buildTractorMesh(0x2563eb);
      rig = built.group;
      wheels = built.wheels;
      beaconMat = built.beaconMat;
      const hopper = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.68, 0.64), new THREE.MeshStandardMaterial({ color: 0x16a34a }));
      hopper.position.set(0, 0.85, -1.72);
      rig.add(hopper);
      for (let i = -4; i <= 4; i++) {
        const tube = new THREE.CylinderGeometry(0.04, 0.04, 0.55, 6);
        const tm = new THREE.Mesh(tube, new THREE.MeshStandardMaterial({ color: 0xe2e8f0 }));
        tm.position.set(i * 0.27, 0.35, -1.72);
        rig.add(tm);
      }
      rig.scale.setScalar(0.86);
      scene.add(rig);
    } else {
      for (let r = 0; r < lanes; r++) {
        const cz = -fieldW / 2 + 0.4 + laneW * (r + 0.5);
        for (let c = 0; c < cols; c++) {
          const x = -fieldL / 2 + 0.45 + (c / (cols - 1)) * (fieldL - 0.9);
          const m = new THREE.MeshStandardMaterial({ color: 0x9ab059, roughness: 0.78 });
          const tuft = new THREE.Mesh(new THREE.BoxGeometry(((fieldL - 0.9) / cols) * 0.82, 0.42, laneW * 0.74), m);
          tuft.position.set(x, 0.31, cz);
          scene.add(tuft);
          cells.push({ x, z: cz, done: false, mesh: tuft, mat: m });
        }
      }
      const built = buildTractorMesh(0xd97706);
      rig = built.group;
      wheels = built.wheels;
      beaconMat = built.beaconMat;
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.15, 14), new THREE.MeshStandardMaterial({ color: 0xf8fafc }));
      tank.rotation.z = Math.PI / 2;
      tank.position.set(0, 0.96, -1.58);
      rig.add(tank);
      const boom = new THREE.Mesh(new THREE.BoxGeometry(Math.max(4.0, laneW * 1.6), 0.09, 0.09), new THREE.MeshStandardMaterial({ color: 0x0ea5e9 }));
      boom.position.set(0, 0.92, -2.02);
      rig.add(boom);
      rig.scale.setScalar(0.86);
      scene.add(rig);
    }

    const totalCells = cells.length;
    const animate = () => {
      frameId = requestAnimationFrame(animate);
      controls.update();
      tick += 0.05;

      const sp = speedRef.current;
      if (playingRef.current) {
        // Calm, realistic slow working pace (base 0.00052 instead of rushed 0.0014)
        progress += (0.00052 * sp) / Math.max(0.88, sizeScale * 0.82);
        if (progress > 1.0) progress = 1.0;
        if (reel) reel.rotation.x += 0.09 * sp;
        wheels.forEach((w) => {
          w.rotation.x += 0.065 * sp;
        });
      }

      // Pulsing amber beacon strobe for realistic farm machinery presence
      beaconMat.color.setHex(Math.sin(tick * 2.2) > 0.15 ? 0xfbbf24 : 0xb45309);

      const scaled = progress * lanes;
      const lane = Math.min(lanes - 1, Math.floor(scaled));
      const laneFrac = progress >= 1 ? 1 : scaled - lane;
      const goingRight = lane % 2 === 0;
      const cx = goingRight ? minX + laneFrac * (maxX - minX) : maxX - laneFrac * (maxX - minX);
      const cz = -fieldW / 2 + 0.4 + laneW * (lane + 0.5);

      rig.position.set(cx, 0.1 + (playingRef.current ? Math.sin(tick * 4.5) * 0.008 : 0), cz);
      rig.rotation.y = goingRight ? Math.PI / 2 : -Math.PI / 2;

      const impactX = mode === 'combine' ? (goingRight ? cx + 0.98 : cx - 0.98) : goingRight ? cx - 1.25 : cx + 1.25;
      for (const cell of cells) {
        if (!cell.done && Math.abs(cell.z - cz) < laneW * 0.58 && Math.abs(cell.x - impactX) < 0.78) {
          cell.done = true;
          doneCount += 1;
          if (mode === 'combine') {
            cell.mesh.scale.set(1, 0.13, 1);
          } else if (mode === 'tractor' && cell.mat) {
            cell.mat.color.setHex(0x3f2917);
            cell.mesh.scale.set(1, 2.2, 1);
          } else if (mode === 'seed_drill') {
            cell.mesh.visible = true;
          } else if (mode === 'sprayer' && cell.mat) {
            cell.mat.color.setHex(0x059669);
            cell.mat.emissive.setHex(0x022c22);
          }
        }
      }

      if (playingRef.current && progress < 1) {
        const tp = trailGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < tp.count; i++) {
          let y = tp.getY(i);
          if (y < 0.08 || Math.random() < 0.06) {
            const backX = goingRight ? cx - 1.4 : cx + 1.4;
            tp.setXYZ(
              i,
              backX + (Math.random() - 0.5) * 0.65,
              mode === 'sprayer' ? 0.78 : 0.24 + Math.random() * 0.52,
              cz + (Math.random() - 0.5) * (mode === 'sprayer' ? laneW * 1.15 : 1.1)
            );
          } else {
            tp.setY(i, y + (mode === 'sprayer' ? -0.02 : 0.012));
          }
        }
        tp.needsUpdate = true;
      }

      const pct = Math.min(100, Math.round((doneCount / Math.max(1, totalCells)) * 100));
      if (pct !== lastPct && (pct % 2 === 0 || pct === 100)) {
        lastPct = pct;
        setWorkPct(pct);
      }

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(frameId);
      ro.disconnect();
      controls.dispose();
      renderer.dispose();
    };
  }, [mode, cropKey, bigha, resetTick, activeCrop.h, activeCrop.standingHex, activeCrop.topHex]);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label={`${workLabel} (Live Field)`}
          value={`${workPct}%`}
          hint={`${((bigha * workPct) / 100).toFixed(2)} / ${bigha} Bigha (${Math.round(sqMeters).toLocaleString('en-IN')} m²)`}
          icon={<Tractor className="h-4 w-4" />}
          tone="green"
        />
        <StatCard
          label="Avg Yield / Bigha"
          value={`${activeCrop.qPerBighaAvg} q/bigha`}
          hint={`Total ${bigha} Bigha = ${totalExpectedQ} q (${lengthM.toFixed(0)}×${widthM.toFixed(0)} m)`}
          tone="amber"
        />
        <StatCard
          label="Harvest Value (Live Rate)"
          value={formatInr(estGrossTotal)}
          hint={`Cut so far: ${doneQ} q (${formatInr(doneValueInr)})`}
          icon={<TrendingUp className="h-4 w-4" />}
          tone="sky"
        />
        <StatCard
          label="Best Net Channel"
          value={`${formatInr(channels[0].netPerQ)}/q`}
          hint={`${channels[0].name} → ${formatInr(channels[0].netTotal)}`}
          icon={<Store className="h-4 w-4" />}
          tone="default"
        />
      </div>

      <div className="flex flex-wrap gap-2 rounded-2xl bg-white p-1.5 border border-[#DCE4DC]">
        {[
          { id: 'combine', label: '1. Live Combine Harvester (Auto-Cut)' },
          { id: 'tractor', label: '2. Tractor & Cultivator (Tilling)' },
          { id: 'seed_drill', label: '3. Seed Drill (Live Sowing)' },
          { id: 'sprayer', label: '4. Boom Sprayer (Wet Coverage)' },
        ].map((m) => (
          <button
            key={m.id}
            onClick={() => setMode(m.id as MachineMode)}
            className={`rounded-xl px-3.5 py-2 text-xs font-bold transition-colors ${mode === m.id ? 'bg-[#0A2F1F] text-white' : 'text-[#46574E] hover:bg-[#ECF1EC]'}`}
          >
            {m.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 space-y-4">
          <div className="relative rounded-2xl overflow-hidden border border-[#C7D3C7] shadow-lg bg-[#0D2419]">
            <div ref={mountRef} className="w-full h-[300px] sm:h-[400px] lg:h-[470px]" />
            <div className="absolute top-3 left-3 flex flex-wrap gap-2 pointer-events-none">
              <span className="rounded-full bg-black/70 px-3 py-1 text-[10px] font-bold text-white">
                {bigha} Bigha Scaled Field ({lengthM.toFixed(0)}×{widthM.toFixed(0)} m) · {workLabel}: {workPct}% · Speed {speedMult}×
              </span>
              {wxHarvest && (
                <span className="rounded-full bg-sky-700/85 px-3 py-1 text-[10px] font-bold text-white inline-flex items-center gap-1">
                  <CloudSun className="h-3 w-3" /> {wxHarvest.tempC}°C · 7d Rain {wxHarvest.rainMm7d} mm
                </span>
              )}
            </div>
            <div className="absolute bottom-3 right-3 flex flex-wrap items-center gap-2">
              <button onClick={() => setPlaying((v) => !v)} className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A2F1F] hover:bg-[#14532D] px-3.5 py-2 text-xs font-bold text-white shadow">
                {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                {playing ? 'Pause' : 'Play'}
              </button>
              <button onClick={() => { setWorkPct(0); setResetTick((v) => v + 1); setPlaying(true); }} className="inline-flex items-center gap-1 rounded-xl bg-[#D97706] hover:bg-[#B45309] px-3.5 py-2 text-xs font-bold text-white shadow">
                <RotateCcw className="h-3.5 w-3.5" /> Restart Pass
              </button>
            </div>
          </div>

          <SectionCard
            title="Real-Time Market Analysis & Multi-Crop Bigha Profit"
            subtitle={`Set your local mandi live rate (₹/q) below — compare alongside GoI MSP & Agmarknet ML (${stateName})`}
            right={<StatusBadge variant="info">MSP + Agmarknet ML + Live Rate</StatusBadge>}
          >
            {wxHarvest && (
              <div className="mb-3 rounded-xl bg-[#F0F9FF] border border-[#BAE6FD] px-3 py-2 text-[11px] font-semibold text-[#075985]">
                Harvest Weather Window ({userGps?.label}): {wxHarvest.advice}
              </div>
            )}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs tabular-nums">
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-[#ECF1EC] text-[#3F5146]">
                    <tr>
                      <th className="p-2 text-left">Crop</th>
                      <th className="p-2 text-right">q/Bigha</th>
                      <th className="p-2 text-right">Total q</th>
                      <th className="p-2 text-right">MSP</th>
                      <th className="p-2 text-right">ML (2019*)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECF1EC]">
                    {Object.entries(HARVEST_CROPS).map(([k, m]) => (
                      <tr key={k} onClick={() => setCropKey(k)} className={`cursor-pointer hover:bg-[#F4FAF5] ${k === cropKey ? 'bg-[#ECFDF5] font-bold' : ''}`}>
                        <td className="p-2 font-extrabold text-[#0A2F1F]">{m.label}</td>
                        <td className="p-2 text-right">{m.qPerBighaAvg}</td>
                        <td className="p-2 text-right text-[#059669] font-bold">{(bigha * m.qPerBighaAvg).toFixed(1)}</td>
                        <td className="p-2 text-right">{formatInr(m.mspInrPerQ)}</td>
                        <td className="p-2 text-right">{mandiRates[k] ? formatInr(mandiRates[k].predicted) : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-[#ECF1EC] text-[#3F5146]">
                    <tr>
                      <th className="p-2 text-left">Selling Channel ({cropKey})</th>
                      <th className="p-2 text-right">Net/q</th>
                      <th className="p-2 text-right">Net Return</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECF1EC]">
                    {channels.map((ch, idx) => (
                      <tr key={ch.name} className={idx === 0 ? 'bg-[#ECFDF5] font-extrabold text-[#065F46]' : ''}>
                        <td className="p-2">{ch.name}</td>
                        <td className="p-2 text-right">{formatInr(ch.netPerQ)}</td>
                        <td className="p-2 text-right">{formatInr(ch.netTotal)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <p className="mt-2.5 text-[10px] text-[#5B6D62]">
              *Honest data note: Agmarknet ML rates come from your uploaded snapshot (04/03/2019). No authenticated live e-NAM websocket feed is connected, so enter your today&apos;s local mandi rate on the right for exact real-time revenue.
            </p>
          </SectionCard>
        </div>

        <div className="lg:col-span-4 space-y-4">
          <SectionCard title="Field Scale, Slow Drive Speed & Rate" subtitle="Realistic calm working pace across your Bigha!">
            <div className="space-y-3 text-xs">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-bold inline-flex items-center gap-1"><Gauge className="h-3.5 w-3.5 text-[#059669]" /> Machine Drive Speed</label>
                  <strong className="text-[#059669] tabular-nums">{speedMult}× {speedMult <= 0.6 ? '(Very Slow)' : speedMult <= 1 ? '(Slow Real)' : '(Fast)'}</strong>
                </div>
                <input type="range" min="0.35" max="2.5" step="0.05" value={speedMult} onChange={(e) => setSpeedMult(Number(e.target.value))} className="w-full accent-[#059669]" />
              </div>
              <div>
                <div className="flex justify-between mb-1"><label className="font-bold">Field Size (UP Pucca Bigha)</label><strong>{bigha} Bigha</strong></div>
                <input type="number" step="0.5" min="0.5" max="20" value={bigha} onChange={(e) => setBigha(Math.max(0.5, Math.min(20, Number(e.target.value) || 1)))} className="w-full rounded-lg border border-[#059669] bg-[#ECFDF5] px-3 py-2 font-extrabold tabular-nums" />
                <input type="range" min="0.5" max="12" step="0.5" value={Math.min(12, bigha)} onChange={(e) => setBigha(Number(e.target.value))} className="mt-1.5 w-full accent-[#059669]" />
              </div>
              <div>
                <label className="font-bold">Crop Type</label>
                <select value={cropKey} onChange={(e) => { setCropKey(e.target.value); setWorkPct(0); setResetTick((v) => v + 1); }} className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-white px-3 py-2 font-bold">
                  {Object.keys(HARVEST_CROPS).map((k) => <option key={k}>{k}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold">State (ML Ref)</label>
                  <select value={stateName} onChange={(e) => setStateName(e.target.value)} className="mt-1 w-full rounded-lg border border-[#DCE4DC] bg-white px-2 py-1.5 font-semibold">
                    {['Uttar Pradesh', 'Punjab', 'Haryana', 'Madhya Pradesh', 'Maharashtra', 'Rajasthan', 'Bihar'].map((s) => <option key={s}>{s}</option>)}
                  </select>
                </div>
                <div>
                  <label className="font-bold">Today Mandi ₹/q</label>
                  <input type="number" value={localLiveRate} onChange={(e) => setLocalLiveRate(Math.max(500, Number(e.target.value) || 2400))} className="mt-1 w-full rounded-lg border border-[#D97706] bg-[#FFFBEB] px-2.5 py-1.5 font-extrabold tabular-nums" />
                </div>
              </div>
              <div className="rounded-xl bg-[#0D2419] text-white p-3.5 space-y-1 tabular-nums">
                <div className="flex justify-between"><span>Total Expected Yield</span><strong className="text-[#FBBF24]">{totalExpectedQ} q</strong></div>
                <div className="flex justify-between"><span>Est. Gross Value</span><strong className="text-emerald-300">{formatInr(estGrossTotal)}</strong></div>
              </div>
            </div>
          </SectionCard>

          <SectionCard title="Machinery Parts Explanation" subtitle={mode.replace('_', ' ').toUpperCase()} right={<Wrench className="h-4 w-4 text-[#D97706]" />}>
            <div className="space-y-2 text-xs">
              {PARTS_GUIDE[mode].map((pt) => (
                <div key={pt.part} className="rounded-xl border border-[#DCE4DC] bg-[#F4F7F4] p-2.5">
                  <div className="font-extrabold text-[#0A2F1F]">{pt.part}</div>
                  <div className="text-[11px] text-[#46574E] mt-0.5">{pt.role}</div>
                </div>
              ))}
            </div>
          </SectionCard>
        </div>
      </div>
    </div>
  );
};
