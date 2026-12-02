import * as THREE from 'three';
import { XRControllerModelFactory } from 'three/examples/jsm/webxr/XRControllerModelFactory.js';
import type { MedicalTool, TargetZone, TargetZoneId, ToolId } from '../types';
import { SoundFX } from '../audio/SoundFX';

interface ControllerSlot {
  index: number;
  rayObject: THREE.Group;
  gripObject: THREE.Group;
  rayLine: THREE.Line;
  reticle: THREE.Mesh;
  heldTool: MedicalTool | null;
  heldAtMs: number;
  latched: boolean;
  isButtonDown: boolean;
  rayApplyActive: boolean;
  hoveredTool: ToolId | null;
  hoveredZone: TargetZoneId | null;
  hoveredButton: boolean;
  snapTurnCooldown: number;
}

export interface InteractionCallbacks {
  onMeasureComplete: (toolId: ToolId) => void;
  onNewPatient: () => void;
}

export class XRInteractionManager {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly playerRig: THREE.Group;
  private readonly tools: Record<ToolId, MedicalTool>;
  private readonly zones: Record<TargetZoneId, TargetZone>;
  private readonly newPatientButton: THREE.Mesh;
  private readonly roomBounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  private readonly sound: SoundFX;
  private readonly callbacks: InteractionCallbacks;

  private readonly controllers: ControllerSlot[] = [];
  private readonly raycaster = new THREE.Raycaster();
  private readonly tempMatrix = new THREE.Matrix4();
  private readonly tempVecA = new THREE.Vector3();
  private readonly tempVecB = new THREE.Vector3();
  private readonly tempQuat = new THREE.Quaternion();
  private readonly tempQuatB = new THREE.Quaternion();

  // Desktop preview state
  private desktopHeldTool: MedicalTool | null = null;
  private desktopMeasuringZone: TargetZoneId | null = null;
  private yaw = -0.22;
  private pitch = -0.24;
  private isDragging = false;
  private pointerDownPos = { x: 0, y: 0 };
  private lastPointerPos = { x: 0, y: 0 };
  private readonly keysDown = new Set<string>();

  // Shared measurement state
  public activeMeasuringZone: TargetZoneId | null = null;
  public measureProgress = 0;
  private readonly measureDuration = 1.45; // seconds
  private readonly measuredTools = new Set<ToolId>();

  constructor(params: {
    renderer: THREE.WebGLRenderer;
    camera: THREE.PerspectiveCamera;
    playerRig: THREE.Group;
    tools: Record<ToolId, MedicalTool>;
    zones: Record<TargetZoneId, TargetZone>;
    newPatientButton: THREE.Mesh;
    roomBounds: { minX: number; maxX: number; minZ: number; maxZ: number };
    sound: SoundFX;
    callbacks: InteractionCallbacks;
  }) {
    this.renderer = params.renderer;
    this.camera = params.camera;
    this.playerRig = params.playerRig;
    this.tools = params.tools;
    this.zones = params.zones;
    this.newPatientButton = params.newPatientButton;
    this.roomBounds = params.roomBounds;
    this.sound = params.sound;
    this.callbacks = params.callbacks;

    this.setupVRControllers();
    this.setupDesktopControls();
  }

  public resetMeasured(measured: Set<ToolId>): void {
    this.measuredTools.clear();
    measured.forEach((t) => this.measuredTools.add(t));
    this.activeMeasuringZone = null;
    this.measureProgress = 0;
    this.desktopMeasuringZone = null;
    if (this.desktopHeldTool) {
      this.returnToolToTable(this.desktopHeldTool);
      this.desktopHeldTool = null;
    }
    for (const c of this.controllers) {
      if (c.heldTool) {
        this.returnToolToTable(c.heldTool);
        c.heldTool = null;
        c.latched = false;
        c.rayApplyActive = false;
      }
    }
  }

  public getActiveHeldToolId(): ToolId | null {
    for (const c of this.controllers) {
      if (c.heldTool) return c.heldTool.id;
    }
    return this.desktopHeldTool?.id ?? null;
  }

  private setupVRControllers(): void {
    const modelFactory = new XRControllerModelFactory();

    for (let i = 0; i < 2; i++) {
      const rayObject = this.renderer.xr.getController(i);
      const gripObject = this.renderer.xr.getControllerGrip(i);
      gripObject.add(modelFactory.createControllerModel(gripObject));

      // Crisp laser pointer ray
      const rayGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, 0, -2.5),
      ]);
      const rayMat = new THREE.LineBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.72,
      });
      const rayLine = new THREE.Line(rayGeo, rayMat);
      rayObject.add(rayLine);

      const reticle = new THREE.Mesh(
        new THREE.SphereGeometry(0.012, 10, 10),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
      );
      reticle.visible = false;
      rayObject.add(reticle);

      this.playerRig.add(rayObject);
      this.playerRig.add(gripObject);

      const slot: ControllerSlot = {
        index: i,
        rayObject,
        gripObject,
        rayLine,
        reticle,
        heldTool: null,
        heldAtMs: 0,
        latched: false,
        isButtonDown: false,
        rayApplyActive: false,
        hoveredTool: null,
        hoveredZone: null,
        hoveredButton: false,
        snapTurnCooldown: 0,
      };

      const onPressStart = () => {
        this.sound.unlock();
        slot.isButtonDown = true;

        if (slot.hoveredButton && !slot.heldTool) {
          this.pulseHaptic(i, 0.5, 60);
          this.callbacks.onNewPatient();
          return;
        }

        if (!slot.heldTool) {
          const targetTool = this.findGrabCandidate(slot);
          if (targetTool) {
            this.grabToolVR(slot, targetTool);
          }
          return;
        }

        // Already holding a tool
        if (slot.hoveredZone === slot.heldTool.targetZone) {
          slot.rayApplyActive = true;
        } else if (slot.latched) {
          // Pressing again outside target releases latched tool back to table
          this.releaseToolVR(slot);
        }
      };

      const onPressEnd = () => {
        slot.isButtonDown = false;
        slot.rayApplyActive = false;

        if (!slot.heldTool) return;
        const heldDuration = performance.now() - slot.heldAtMs;
        if (!slot.latched && heldDuration < 260) {
          // Quick tap -> latch in hand for ergonomic comfort
          slot.latched = true;
        } else if (!slot.latched) {
          this.releaseToolVR(slot);
        }
      };

      rayObject.addEventListener('selectstart', onPressStart);
      rayObject.addEventListener('selectend', onPressEnd);
      rayObject.addEventListener('squeezestart', onPressStart);
      rayObject.addEventListener('squeezeend', onPressEnd);

      this.controllers.push(slot);
    }
  }

  private setupDesktopControls(): void {
    const dom = this.renderer.domElement;

    const applyLook = () => {
      if (this.renderer.xr.isPresenting) return;
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.y = this.yaw;
      this.camera.rotation.x = this.pitch;
    };
    applyLook();

    dom.addEventListener('pointerdown', (e) => {
      if (this.renderer.xr.isPresenting) return;
      this.sound.unlock();
      this.isDragging = true;
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
      this.lastPointerPos = { x: e.clientX, y: e.clientY };
    });

    window.addEventListener('pointermove', (e) => {
      if (!this.isDragging || this.renderer.xr.isPresenting) return;
      const dx = e.clientX - this.lastPointerPos.x;
      const dy = e.clientY - this.lastPointerPos.y;
      this.lastPointerPos = { x: e.clientX, y: e.clientY };

      this.yaw -= dx * 0.0032;
      this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.0032, -1.25, 1.1);
      applyLook();
    });

    window.addEventListener('pointerup', (e) => {
      if (this.renderer.xr.isPresenting) return;
      const wasClick =
        this.isDragging &&
        Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y) < 6;
      this.isDragging = false;

      if (wasClick) {
        this.handleDesktopClick(e.clientX, e.clientY);
      }
    });

    window.addEventListener('keydown', (e) => {
      const code = e.code;
      this.keysDown.add(code);
      if (code === 'KeyR' && this.desktopHeldTool) {
        this.returnToolToTable(this.desktopHeldTool);
        this.desktopHeldTool = null;
        this.desktopMeasuringZone = null;
        this.activeMeasuringZone = null;
        this.measureProgress = 0;
        this.sound.playRelease();
      } else if (code === 'KeyN') {
        this.callbacks.onNewPatient();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keysDown.delete(e.code);
    });
  }

  private handleDesktopClick(clientX: number, clientY: number): void {
    const ndc = new THREE.Vector2(
      (clientX / window.innerWidth) * 2 - 1,
      -(clientY / window.innerHeight) * 2 + 1
    );
    this.raycaster.setFromCamera(ndc, this.camera);

    // Check 3D New Patient button
    const btnHits = this.raycaster.intersectObject(this.newPatientButton, false);
    if (btnHits.length > 0) {
      this.callbacks.onNewPatient();
      return;
    }

    // If holding a tool on desktop, check if user clicked its target zone
    if (this.desktopHeldTool) {
      const zone = this.zones[this.desktopHeldTool.targetZone];
      const zoneHits = this.raycaster.intersectObject(zone.hitCollider, false);
      if (zoneHits.length > 0) {
        this.desktopMeasuringZone = zone.id;
        this.activeMeasuringZone = zone.id;
        this.measureProgress = 0;
        return;
      }

      // Clicking another tool switches to it
      const clickedTool = this.raycastTools();
      if (clickedTool && clickedTool.id !== this.desktopHeldTool.id) {
        this.returnToolToTable(this.desktopHeldTool);
        this.desktopHeldTool = clickedTool;
        this.desktopMeasuringZone = null;
        this.sound.playGrab();
      }
      return;
    }

    // Otherwise pick up clicked tool
    const tool = this.raycastTools();
    if (tool) {
      this.desktopHeldTool = tool;
      this.sound.playGrab();
    }
  }

  private raycastTools(): MedicalTool | null {
    const roots = Object.values(this.tools).map((t) => t.root);
    const hits = this.raycaster.intersectObjects(roots, true);
    for (const hit of hits) {
      let curr: THREE.Object3D | null = hit.object;
      while (curr) {
        if (curr.userData.toolId) {
          return this.tools[curr.userData.toolId as ToolId];
        }
        curr = curr.parent;
      }
    }
    return null;
  }

  private findGrabCandidate(slot: ControllerSlot): MedicalTool | null {
    // 1) Direct hand proximity check first (within 0.24m)
    slot.rayObject.getWorldPosition(this.tempVecA);
    let closest: MedicalTool | null = null;
    let bestDist = 0.24;

    for (const tool of Object.values(this.tools)) {
      if (this.isToolHeld(tool)) continue;
      tool.root.getWorldPosition(this.tempVecB);
      const dist = this.tempVecA.distanceTo(this.tempVecB);
      if (dist < bestDist) {
        bestDist = dist;
        closest = tool;
      }
    }
    if (closest) return closest;

    // 2) Raycast fallback
    if (slot.hoveredTool) {
      const t = this.tools[slot.hoveredTool];
      if (!this.isToolHeld(t)) return t;
    }
    return null;
  }

  private isToolHeld(tool: MedicalTool): boolean {
    if (this.desktopHeldTool === tool) return true;
    return this.controllers.some((c) => c.heldTool === tool);
  }

  private grabToolVR(slot: ControllerSlot, tool: MedicalTool): void {
    slot.heldTool = tool;
    slot.heldAtMs = performance.now();
    slot.latched = false;
    slot.rayApplyActive = false;
    this.sound.playGrab();
    this.pulseHaptic(slot.index, 0.45, 45);
  }

  private releaseToolVR(slot: ControllerSlot): void {
    if (!slot.heldTool) return;
    const tool = slot.heldTool;
    slot.heldTool = null;
    slot.latched = false;
    slot.rayApplyActive = false;
    this.returnToolToTable(tool);
    if (this.activeMeasuringZone === tool.targetZone) {
      this.activeMeasuringZone = null;
      this.measureProgress = 0;
    }
    this.sound.playRelease();
    this.pulseHaptic(slot.index, 0.25, 30);
  }

  private returnToolToTable(tool: MedicalTool): void {
    tool.root.position.copy(tool.homePosition);
    tool.root.quaternion.copy(tool.homeQuaternion);
  }

  private pulseHaptic(controllerIndex: number, intensity: number, durationMs: number): void {
    const session = this.renderer.xr.getSession();
    if (!session) return;
    const src = session.inputSources[controllerIndex];
    const actuator = src?.gamepad?.hapticActuators?.[0];
    if (actuator && typeof actuator.pulse === 'function') {
      void actuator.pulse(intensity, durationMs);
    }
  }

  public update(dt: number, elapsed: number): void {
    const inVR = this.renderer.xr.isPresenting;

    if (inVR) {
      this.updateVRLocomotion(dt);
      this.updateVRControllers(dt);
    } else {
      this.updateDesktopMovement(dt);
      this.updateDesktopHeldTool(dt, elapsed);
    }

    // Update table pad rings for each tool
    for (const tool of Object.values(this.tools)) {
      const mat = tool.hoverRing.material as THREE.MeshBasicMaterial;
      const isHeld = this.isToolHeld(tool);
      const isHovered = this.controllers.some((c) => c.hoveredTool === tool.id);
      const isDone = this.measuredTools.has(tool.id);

      if (isHeld) {
        mat.opacity = 0.12;
        mat.color.setHex(0x64748b);
      } else if (isHovered) {
        mat.opacity = 0.9;
        mat.color.setHex(0xfbbf24);
      } else if (isDone) {
        mat.opacity = 0.55;
        mat.color.setHex(0x10b981);
      } else {
        mat.opacity = 0.35 + 0.15 * Math.sin(elapsed * 3.0);
        mat.color.setHex(0x38bdf8);
      }
    }
  }

  private updateVRLocomotion(dt: number): void {
    const session = this.renderer.xr.getSession();
    if (!session) return;

    for (let i = 0; i < session.inputSources.length; i++) {
      const src = session.inputSources[i];
      const axes = src.gamepad?.axes;
      if (!axes || axes.length < 4) continue;

      const xAxis = axes[2];
      const yAxis = axes[3];

      if (src.handedness === 'left') {
        if (Math.abs(xAxis) > 0.16 || Math.abs(yAxis) > 0.16) {
          this.camera.getWorldDirection(this.tempVecA);
          this.tempVecA.y = 0;
          this.tempVecA.normalize();
          this.tempVecB.crossVectors(this.tempVecA, new THREE.Vector3(0, 1, 0)).normalize();

          const speed = 1.35 * dt;
          this.playerRig.position.addScaledVector(this.tempVecA, -yAxis * speed);
          this.playerRig.position.addScaledVector(this.tempVecB, xAxis * speed);
          this.clampPlayerToRoom();
        }
      } else if (src.handedness === 'right') {
        const slot = this.controllers[i];
        if (slot) {
          slot.snapTurnCooldown = Math.max(0, slot.snapTurnCooldown - dt);
          if (Math.abs(xAxis) > 0.65 && slot.snapTurnCooldown <= 0) {
            const angle = xAxis > 0 ? -Math.PI / 6 : Math.PI / 6;
            this.playerRig.rotation.y += angle;
            slot.snapTurnCooldown = 0.32;
          }
        }
        if (Math.abs(yAxis) > 0.25) {
          this.playerRig.position.y = THREE.MathUtils.clamp(
            this.playerRig.position.y - yAxis * 0.9 * dt,
            0,
            1.9
          );
        }
      }
    }
  }

  private updateVRControllers(dt: number): void {
    let anyMeasuringZone: TargetZoneId | null = null;
    let activeSlotForMeasure: ControllerSlot | null = null;

    for (const slot of this.controllers) {
      // Update raycast
      this.tempMatrix.identity().extractRotation(slot.rayObject.matrixWorld);
      this.raycaster.ray.origin.setFromMatrixPosition(slot.rayObject.matrixWorld);
      this.raycaster.ray.direction.set(0, 0, -1).applyMatrix4(this.tempMatrix);

      slot.hoveredTool = null;
      slot.hoveredZone = null;
      slot.hoveredButton = false;

      let hitDist = 2.5;
      let hitColor = 0x38bdf8;

      if (!slot.heldTool) {
        // Check New Patient Button
        const btnHit = this.raycaster.intersectObject(this.newPatientButton, false);
        if (btnHit.length > 0 && btnHit[0].distance < 3.0) {
          slot.hoveredButton = true;
          hitDist = btnHit[0].distance;
          hitColor = 0x34d399;
        } else {
          const tool = this.raycastTools();
          if (tool && !this.isToolHeld(tool)) {
            const hits = this.raycaster.intersectObject(tool.root, true);
            if (hits.length > 0 && hits[0].distance < 2.6) {
              slot.hoveredTool = tool.id;
              hitDist = hits[0].distance;
              hitColor = 0xfbbf24;
            }
          }
        }
      } else {
        // Position held tool smoothly at controller hand
        slot.rayObject.getWorldPosition(this.tempVecA);
        slot.rayObject.getWorldQuaternion(this.tempQuat);

        const offset = slot.heldTool.grabAnchorOffset.clone().applyQuaternion(this.tempQuat);
        slot.heldTool.root.position.copy(this.tempVecA).add(offset);

        this.tempQuatB.setFromEuler(slot.heldTool.grabRotationEuler);
        slot.heldTool.root.quaternion.copy(this.tempQuat).multiply(this.tempQuatB);

        const targetZone = this.zones[slot.heldTool.targetZone];
        targetZone.anchor.getWorldPosition(this.tempVecB);

        // Check proximity OR raycast onto target zone
        const distToZone = slot.heldTool.root.position.distanceTo(this.tempVecB);
        const zoneHit = this.raycaster.intersectObject(targetZone.hitCollider, false);
        if (zoneHit.length > 0 && zoneHit[0].distance < 2.6) {
          slot.hoveredZone = targetZone.id;
          hitDist = zoneHit[0].distance;
          hitColor = 0x10b981;
        }

        const isProximityApplying = distToZone < 0.27;
        const isRayApplying = slot.rayApplyActive && slot.hoveredZone === targetZone.id;

        if (isProximityApplying || isRayApplying) {
          anyMeasuringZone = targetZone.id;
          activeSlotForMeasure = slot;
        }
      }

      // Update laser visual length & reticle
      const positions = slot.rayLine.geometry.attributes.position as THREE.BufferAttribute;
      positions.setXYZ(1, 0, 0, -hitDist);
      positions.needsUpdate = true;
      (slot.rayLine.material as THREE.LineBasicMaterial).color.setHex(hitColor);

      if (hitDist < 2.49) {
        slot.reticle.visible = true;
        slot.reticle.position.set(0, 0, -hitDist);
        (slot.reticle.material as THREE.MeshBasicMaterial).color.setHex(hitColor);
      } else {
        slot.reticle.visible = false;
      }
    }

    if (anyMeasuringZone && activeSlotForMeasure?.heldTool) {
      if (this.activeMeasuringZone !== anyMeasuringZone) {
        this.activeMeasuringZone = anyMeasuringZone;
        this.measureProgress = 0;
      }
      this.measureProgress = Math.min(1, this.measureProgress + dt / this.measureDuration);
      this.sound.playMeasureTick(activeSlotForMeasure.heldTool.id, this.measureProgress);
      this.pulseHaptic(activeSlotForMeasure.index, 0.18 + this.measureProgress * 0.22, 35);

      if (this.measureProgress >= 1) {
        const finishedTool = activeSlotForMeasure.heldTool;
        this.completeMeasurement(finishedTool);
        this.pulseHaptic(activeSlotForMeasure.index, 0.85, 140);
        this.releaseToolVR(activeSlotForMeasure);
      }
    } else {
      this.activeMeasuringZone = null;
      this.measureProgress = 0;
    }
  }

  private updateDesktopMovement(dt: number): void {
    const moveSpeed = 1.65 * dt;
    const forward = new THREE.Vector3(0, 0, -1).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw);
    const right = new THREE.Vector3(1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw);

    if (this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp')) {
      this.playerRig.position.addScaledVector(forward, moveSpeed);
    }
    if (this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown')) {
      this.playerRig.position.addScaledVector(forward, -moveSpeed);
    }
    if (this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft')) {
      this.playerRig.position.addScaledVector(right, -moveSpeed);
    }
    if (this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight')) {
      this.playerRig.position.addScaledVector(right, moveSpeed);
    }
    this.clampPlayerToRoom();
  }

  private updateDesktopHeldTool(dt: number, elapsed: number): void {
    if (!this.desktopHeldTool) return;

    if (this.desktopMeasuringZone) {
      const zone = this.zones[this.desktopMeasuringZone];
      zone.anchor.getWorldPosition(this.tempVecA);
      // Hover tool neatly just above target zone while measuring
      this.desktopHeldTool.root.position.lerp(
        this.tempVecA.clone().add(new THREE.Vector3(0, 0.08 + Math.sin(elapsed * 8) * 0.01, 0)),
        Math.min(1, dt * 10)
      );

      this.measureProgress = Math.min(1, this.measureProgress + dt / this.measureDuration);
      this.sound.playMeasureTick(this.desktopHeldTool.id, this.measureProgress);

      if (this.measureProgress >= 1) {
        const finishedTool = this.desktopHeldTool;
        this.completeMeasurement(finishedTool);
        this.returnToolToTable(finishedTool);
        this.desktopHeldTool = null;
        this.desktopMeasuringZone = null;
        this.activeMeasuringZone = null;
        this.measureProgress = 0;
      }
    } else {
      // Float held tool comfortably in lower-right camera view
      const camPos = new THREE.Vector3();
      const camQuat = new THREE.Quaternion();
      this.camera.getWorldPosition(camPos);
      this.camera.getWorldQuaternion(camQuat);

      const holdOffset = new THREE.Vector3(0.24, -0.18, -0.46).applyQuaternion(camQuat);
      this.desktopHeldTool.root.position.lerp(camPos.add(holdOffset), Math.min(1, dt * 14));
      this.desktopHeldTool.root.quaternion.slerp(
        camQuat.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.3, -0.25, 0))),
        Math.min(1, dt * 14)
      );
    }
  }

  private completeMeasurement(tool: MedicalTool): void {
    this.measuredTools.add(tool.id);
    this.sound.playMeasureComplete();
    this.callbacks.onMeasureComplete(tool.id);
  }

  private clampPlayerToRoom(): void {
    this.playerRig.position.x = THREE.MathUtils.clamp(
      this.playerRig.position.x,
      this.roomBounds.minX,
      this.roomBounds.maxX
    );
    this.playerRig.position.z = THREE.MathUtils.clamp(
      this.playerRig.position.z,
      this.roomBounds.minZ,
      this.roomBounds.maxZ
    );
  }
}
