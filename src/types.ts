import type * as THREE from 'three';

export type ToolId = 'thermometer' | 'bp_cuff' | 'heart_monitor';

export type TargetZoneId = 'forehead' | 'left_arm' | 'chest';

export interface PatientCase {
  name: string;
  age: number;
  ward: string;
  temperatureC: number;
  systolic: number;
  diastolic: number;
  heartRateBpm: number;
  note: string;
  skinColor: number;
  hairColor: number;
  gownColor: number;
}

export interface VitalsReadings {
  temperatureC: number | null;
  systolic: number | null;
  diastolic: number | null;
  heartRateBpm: number | null;
}

export interface MedicalTool {
  id: ToolId;
  label: string;
  targetZone: TargetZoneId;
  root: THREE.Group;
  homePosition: THREE.Vector3;
  homeQuaternion: THREE.Quaternion;
  hoverRing: THREE.Mesh;
  grabAnchorOffset: THREE.Vector3;
  grabRotationEuler: THREE.Euler;
}

export interface TargetZone {
  id: TargetZoneId;
  toolId: ToolId;
  anchor: THREE.Object3D;
  ring: THREE.Mesh;
  progressRing: THREE.Mesh;
  hitCollider: THREE.Mesh;
  radius: number;
}
