import * as THREE from 'three';
import type { PatientCase, VitalsReadings } from '../types';

export interface VitalsMonitorController {
  group: THREE.Group;
  newPatientButton: THREE.Mesh;
  update: (dt: number, patient: PatientCase, readings: VitalsReadings, completedCount: number) => void;
}

export function buildVitalsMonitor(scene: THREE.Scene): VitalsMonitorController {
  const group = new THREE.Group();
  // Positioned behind the bed, angled directly toward the player standing at (0.10, 0, 0.44)
  group.position.set(-0.32, 0, -1.38);
  group.rotation.y = 0.22;
  scene.add(group);

  const standMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.4, metalness: 0.55 });
  const casingMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.35 });
  const bezelMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5 });

  // Rolling base
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.05, 16), standMat);
  base.position.y = 0.03;
  group.add(base);

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 1.32, 12), standMat);
  pole.position.y = 0.68;
  group.add(pole);

  // Monitor housing
  const monitorTilt = new THREE.Group();
  monitorTilt.position.set(0, 1.46, 0.04);
  monitorTilt.rotation.x = 0.08;
  group.add(monitorTilt);

  const casing = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.54, 0.08), casingMat);
  monitorTilt.add(casing);

  const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.71, 0.49, 0.02), bezelMat);
  bezel.position.z = 0.036;
  monitorTilt.add(bezel);

  // Dynamic CanvasTexture screen
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const screenTex = new THREE.CanvasTexture(canvas);
  screenTex.colorSpace = THREE.SRGBColorSpace;

  const screenMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.67, 0.45),
    new THREE.MeshBasicMaterial({ map: screenTex })
  );
  screenMesh.position.z = 0.048;
  monitorTilt.add(screenMesh);

  // Clickable 3D "New Patient" button mounted just below the screen
  const btnCanvas = document.createElement('canvas');
  btnCanvas.width = 256;
  btnCanvas.height = 72;
  const bctx = btnCanvas.getContext('2d')!;
  bctx.fillStyle = '#0284c7';
  bctx.beginPath();
  bctx.roundRect(4, 4, 248, 64, 14);
  bctx.fill();
  bctx.strokeStyle = '#7dd3fc';
  bctx.lineWidth = 3;
  bctx.stroke();
  bctx.fillStyle = '#ffffff';
  bctx.font = 'bold 23px sans-serif';
  bctx.textAlign = 'center';
  bctx.textBaseline = 'middle';
  bctx.fillText('PRÓXIMO PACIENTE', 128, 36);

  const btnTex = new THREE.CanvasTexture(btnCanvas);
  btnTex.colorSpace = THREE.SRGBColorSpace;
  const newPatientButton = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.072, 0.035),
    new THREE.MeshBasicMaterial({ map: btnTex })
  );
  newPatientButton.position.set(0, -0.32, 0.04);
  newPatientButton.userData.action = 'new_patient';
  monitorTilt.add(newPatientButton);

  let ecgPhase = 0;
  let lastDrawTime = 0;

  const ecgSample = (phase: number): number => {
    const p = phase % 1;
    // Classic PQRST waveform approximation
    if (p > 0.10 && p < 0.18) return -0.14 * Math.sin(((p - 0.10) / 0.08) * Math.PI);
    if (p >= 0.24 && p < 0.27) return 0.15;
    if (p >= 0.27 && p < 0.31) return -0.95;
    if (p >= 0.31 && p < 0.35) return 0.28;
    if (p >= 0.45 && p < 0.58) return -0.22 * Math.sin(((p - 0.45) / 0.13) * Math.PI);
    return 0;
  };

  return {
    group,
    newPatientButton,
    update(dt, patient, readings, completedCount) {
      const hr = readings.heartRateBpm ?? 0;
      if (hr > 0) {
        ecgPhase += dt * (hr / 60);
      } else {
        ecgPhase += dt * 0.4;
      }

      // Redraw canvas at ~24fps to save Quest 2 texture upload bandwidth while keeping ECG silky
      lastDrawTime += dt;
      if (lastDrawTime < 0.042) return;
      lastDrawTime = 0;

      // Background
      ctx.fillStyle = '#07111d';
      ctx.fillRect(0, 0, 768, 512);

      // Header bar
      ctx.fillStyle = '#0f2338';
      ctx.fillRect(0, 0, 768, 66);
      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 26px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`PACIENTE: ${patient.name}  (${patient.age}a)`, 24, 42);

      ctx.fillStyle = completedCount === 3 ? '#34d399' : '#fbbf24';
      ctx.font = 'bold 24px sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(`SINAIS: ${completedCount} / 3`, 744, 42);

      // Divider grid
      ctx.strokeStyle = '#1e3a5f';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(20, 218);
      ctx.lineTo(748, 218);
      ctx.moveTo(260, 218);
      ctx.lineTo(260, 418);
      ctx.moveTo(516, 218);
      ctx.lineTo(516, 418);
      ctx.stroke();

      // ECG Box (top)
      ctx.fillStyle = '#22c55e';
      ctx.font = 'bold 19px monospace';
      ctx.textAlign = 'left';
      ctx.fillText(hr > 0 ? `ECG DERIVAÇÃO II • AO VIVO ${hr} BPM` : 'ECG DERIVAÇÃO II • ESPERA (USE O MONITOR CARDÍACO)', 26, 98);

      // Draw ECG Waveform
      ctx.strokeStyle = hr > 0 ? '#22c55e' : '#334155';
      ctx.lineWidth = 4;
      ctx.beginPath();
      const baseLineY = 160;
      for (let x = 24; x <= 744; x += 4) {
        const t = (x - 24) / 220;
        const y = hr > 0 ? baseLineY + ecgSample(ecgPhase - t) * 44 : baseLineY;
        if (x === 24) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // Card 1: Temperature
      ctx.textAlign = 'left';
      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText('TEMPERATURA', 28, 255);
      if (readings.temperatureC !== null) {
        const highTemp = readings.temperatureC >= 37.5;
        ctx.fillStyle = highTemp ? '#fb923c' : '#38bdf8';
        ctx.font = 'bold 54px monospace';
        ctx.fillText(`${readings.temperatureC.toFixed(1)}`, 28, 330);
        ctx.font = 'bold 26px sans-serif';
        ctx.fillText('°C', 175, 330);
        ctx.fillStyle = highTemp ? '#fdba74' : '#34d399';
        ctx.font = 'bold 20px sans-serif';
        ctx.fillText(highTemp ? 'FEBRIL' : 'NORMAL', 28, 382);
      } else {
        ctx.fillStyle = '#475569';
        ctx.font = 'bold 48px monospace';
        ctx.fillText('--.- °C', 28, 330);
        ctx.font = '18px sans-serif';
        ctx.fillText('Use o Termômetro', 28, 382);
      }

      // Card 2: Blood Pressure
      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 19px sans-serif';
      ctx.fillText('PRESSÃO ARTERIAL', 282, 255);
      if (readings.systolic !== null && readings.diastolic !== null) {
        const elevated = readings.systolic >= 135 || readings.diastolic >= 88;
        ctx.fillStyle = elevated ? '#facc15' : '#60a5fa';
        ctx.font = 'bold 46px monospace';
        ctx.fillText(`${readings.systolic}/${readings.diastolic}`, 282, 330);
        ctx.font = 'bold 20px sans-serif';
        ctx.fillText('mmHg', 442, 355);
        ctx.fillStyle = elevated ? '#fde047' : '#34d399';
        ctx.fillText(elevated ? 'ELEVADA' : 'NORMAL', 282, 382);
      } else {
        ctx.fillStyle = '#475569';
        ctx.font = 'bold 44px monospace';
        ctx.fillText('---/--', 282, 330);
        ctx.font = '18px sans-serif';
        ctx.fillText('Use o Medidor', 282, 382);
      }

      // Card 3: Heart Rate
      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 19px sans-serif';
      ctx.fillText('FREQ. CARDÍACA', 538, 255);
      if (readings.heartRateBpm !== null) {
        const highHr = readings.heartRateBpm > 100;
        ctx.fillStyle = highHr ? '#fb7185' : '#34d399';
        ctx.font = 'bold 54px monospace';
        ctx.fillText(`${readings.heartRateBpm}`, 538, 330);
        ctx.font = 'bold 24px sans-serif';
        ctx.fillText('BPM', 658, 330);
        ctx.fillStyle = highHr ? '#fda4af' : '#34d399';
        ctx.font = 'bold 20px sans-serif';
        ctx.fillText(highHr ? 'TAQUICARDIA' : 'RITMO SINUSAL', 538, 382);
      } else {
        ctx.fillStyle = '#475569';
        ctx.font = 'bold 48px monospace';
        ctx.fillText('---', 538, 330);
        ctx.font = '18px sans-serif';
        ctx.fillText('Use o Monitor', 538, 382);
      }

      // Footer note bar
      ctx.fillStyle = completedCount === 3 ? '#064e3b' : '#0f172a';
      ctx.fillRect(20, 434, 728, 56);
      ctx.fillStyle = completedCount === 3 ? '#a7f3d0' : '#cbd5e1';
      ctx.font = 'bold 20px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        completedCount === 3
          ? `EXAME CONCLUÍDO: ${patient.note}`
          : `Pegue os instrumentos na mesa e aplique-os no paciente.`,
        384,
        470
      );

      screenTex.needsUpdate = true;
    },
  };
}
