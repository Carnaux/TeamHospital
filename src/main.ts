import * as THREE from 'three';
import { VRButton } from 'three/examples/jsm/webxr/VRButton.js';
import type { PatientCase, ToolId, VitalsReadings } from './types';
import { SoundFX } from './audio/SoundFX';
import { buildHospitalRoom } from './scene/HospitalRoom';
import { buildPatient } from './scene/PatientModel';
import { buildMedicalTools } from './scene/MedicalTools';
import { buildVitalsMonitor } from './scene/VitalsMonitor';
import { XRInteractionManager } from './xr/XRInteractionManager';

const PATIENT_CASES: PatientCase[] = [
  {
    name: 'Lucas Oliveira',
    age: 34,
    ward: '4B',
    temperatureC: 36.8,
    systolic: 118,
    diastolic: 76,
    heartRateBpm: 72,
    note: 'Sinais vitais estáveis e dentro da normalidade.',
    skinColor: 0xe6b58c,
    hairColor: 0x261c15,
    gownColor: 0x7dd3fc,
  },
  {
    name: 'Mariana Santos',
    age: 29,
    ward: '4B',
    temperatureC: 38.3,
    systolic: 124,
    diastolic: 80,
    heartRateBpm: 96,
    note: 'Febre leve detectada. Manter hidratação e antitérmico.',
    skinColor: 0x8d5524,
    hairColor: 0x171412,
    gownColor: 0x6ee7b7,
  },
  {
    name: 'João Pedro Ferreira',
    age: 61,
    ward: '4B',
    temperatureC: 36.6,
    systolic: 146,
    diastolic: 92,
    heartRateBpm: 84,
    note: 'Pressão arterial elevada. Notificar o médico responsável.',
    skinColor: 0xf4cfa8,
    hairColor: 0x94a3b8,
    gownColor: 0x93c5fd,
  },
  {
    name: 'Beatriz Almeida',
    age: 24,
    ward: '4B',
    temperatureC: 37.9,
    systolic: 112,
    diastolic: 70,
    heartRateBpm: 108,
    note: 'Febre leve acompanhada de frequência cardíaca elevada.',
    skinColor: 0xc68652,
    hairColor: 0x3b2314,
    gownColor: 0xa5b4fc,
  },
  {
    name: 'Rafael Souza',
    age: 45,
    ward: '4B',
    temperatureC: 36.5,
    systolic: 120,
    diastolic: 78,
    heartRateBpm: 68,
    note: 'Paciente tranquilo e com parâmetros saudáveis.',
    skinColor: 0x5c331c,
    hairColor: 0x141210,
    gownColor: 0x7dd3fc,
  },
  {
    name: 'Camila Rodrigues',
    age: 38,
    ward: '4B',
    temperatureC: 37.1,
    systolic: 136,
    diastolic: 88,
    heartRateBpm: 88,
    note: 'Pressão levemente elevada; recomenda-se nova aferição.',
    skinColor: 0xf7dcc4,
    hairColor: 0x8a5a2b,
    gownColor: 0x6ee7b7,
  },
  {
    name: 'Thiago Nascimento',
    age: 53,
    ward: '4B',
    temperatureC: 38.6,
    systolic: 128,
    diastolic: 82,
    heartRateBpm: 102,
    note: 'Quadro febril com taquicardia discreta.',
    skinColor: 0xa66b42,
    hairColor: 0x292524,
    gownColor: 0x93c5fd,
  },
  {
    name: 'Juliana Pereira',
    age: 41,
    ward: '4B',
    temperatureC: 36.7,
    systolic: 114,
    diastolic: 72,
    heartRateBpm: 74,
    note: 'Exame normal, liberada para acompanhamento de rotina.',
    skinColor: 0xd99f73,
    hairColor: 0x4a2c18,
    gownColor: 0xa5b4fc,
  },
];

function main(): void {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xdde6ee);

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.xr.enabled = true;
  document.body.appendChild(renderer.domElement);

  const camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.05, 30);
  camera.position.set(0, 1.70, 0);

  // Player rig placed beside the hospital bed & instrument table
  const playerRig = new THREE.Group();
  playerRig.position.set(0.10, 0, 0.44);
  playerRig.add(camera);
  scene.add(playerRig);

  let xrHeightCalibrateFrames = -1;

  const splashScreen = document.getElementById('splash-screen')!;
  const startDesktopBtn = document.getElementById('btn-start-desktop')!;
  const openSplashBtn = document.getElementById('btn-open-splash')!;
  const crosshair = document.getElementById('crosshair')!;

  const hideSplash = () => {
    splashScreen.classList.add('hidden');
    openSplashBtn.classList.remove('hidden');
    crosshair.classList.remove('hidden');
  };

  const showSplash = () => {
    splashScreen.classList.remove('hidden');
    openSplashBtn.classList.add('hidden');
    crosshair.classList.add('hidden');
  };

  // Adjust camera height and splash overlay when entering/exiting VR
  renderer.xr.addEventListener('sessionstart', () => {
    camera.position.set(0, 0, 0);
    playerRig.position.y = 0;
    xrHeightCalibrateFrames = 0;
    splashScreen.classList.add('hidden');
    openSplashBtn.classList.add('hidden');
    crosshair.classList.add('hidden');
  });
  renderer.xr.addEventListener('sessionend', () => {
    xrHeightCalibrateFrames = -1;
    playerRig.position.y = 0;
    camera.position.set(0, 1.70, 0);
    showSplash();
  });

  // Mount VRButton cleanly into the splash screen and translate its labels
  const vrSlot = document.getElementById('vr-button-slot');
  const vrButton = VRButton.createButton(renderer);
  const translateVrButton = () => {
    const map: Record<string, string> = {
      'ENTER VR': 'ENTRAR EM VR',
      'EXIT VR': 'SAIR DO VR',
      'VR NOT SUPPORTED': 'VR NÃO SUPORTADO',
      'WEBXR NEEDS HTTPS': 'WEBXR REQUER HTTPS',
    };
    const txt = vrButton.textContent?.trim() ?? '';
    if (map[txt]) {
      vrButton.textContent = map[txt];
    }
  };
  new MutationObserver(translateVrButton).observe(vrButton, { childList: true });
  translateVrButton();

  if (vrSlot) {
    vrSlot.appendChild(vrButton);
  } else {
    document.body.appendChild(vrButton);
  }

  // Build scene modules
  const sound = new SoundFX();
  const room = buildHospitalRoom(scene);
  const patientModel = buildPatient(scene, room.bedCenter);
  const tools = buildMedicalTools(scene, room.tableCenter, room.tableTopY);
  const monitor = buildVitalsMonitor(scene);

  // Game state
  let caseIndex = 0;
  let currentCase: PatientCase = PATIENT_CASES[0];
  patientModel.setAppearance(currentCase.skinColor, currentCase.hairColor, currentCase.gownColor);

  const measuredTools = new Set<ToolId>();
  let readings: VitalsReadings = {
    temperatureC: null,
    systolic: null,
    diastolic: null,
    heartRateBpm: null,
  };

  let interaction: XRInteractionManager;

  const loadNewPatient = () => {
    caseIndex = (caseIndex + 1) % PATIENT_CASES.length;
    currentCase = PATIENT_CASES[caseIndex];
    patientModel.setAppearance(currentCase.skinColor, currentCase.hairColor, currentCase.gownColor);
    measuredTools.clear();
    readings = {
      temperatureC: null,
      systolic: null,
      diastolic: null,
      heartRateBpm: null,
    };
    interaction.resetMeasured(measuredTools);
  };

  interaction = new XRInteractionManager({
    renderer,
    camera,
    playerRig,
    tools,
    zones: patientModel.zones,
    newPatientButton: monitor.newPatientButton,
    roomBounds: room.roomBounds,
    sound,
    callbacks: {
      onMeasureComplete(toolId) {
        measuredTools.add(toolId);
        if (toolId === 'thermometer') {
          readings.temperatureC = currentCase.temperatureC;
        } else if (toolId === 'bp_cuff') {
          readings.systolic = currentCase.systolic;
          readings.diastolic = currentCase.diastolic;
        } else if (toolId === 'heart_monitor') {
          readings.heartRateBpm = currentCase.heartRateBpm;
        }

        if (measuredTools.size === 3) {
          sound.playAllVitalsComplete();
        }
      },
      onNewPatient: loadNewPatient,
    },
  });

  startDesktopBtn.addEventListener('click', () => {
    sound.unlock();
    hideSplash();
  });

  openSplashBtn.addEventListener('click', () => {
    showSplash();
  });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.05);
    const elapsed = clock.elapsedTime;

    interaction.update(dt, elapsed);

    patientModel.update(
      elapsed,
      interaction.getActiveHeldToolId(),
      interaction.activeMeasuringZone,
      interaction.measureProgress,
      measuredTools
    );

    monitor.update(dt, currentCase, readings, measuredTools.size);

    renderer.render(scene, camera);

    // Calibrate VR eye height on initial frames so seated / stationary / local-space users stand at 1.72m
    if (renderer.xr.isPresenting && xrHeightCalibrateFrames >= 0) {
      xrHeightCalibrateFrames += 1;
      if (xrHeightCalibrateFrames >= 4) {
        const trackedEyeY = camera.position.y;
        const targetEyeY = 1.72;
        playerRig.position.y = THREE.MathUtils.clamp(targetEyeY - trackedEyeY, 0, 1.9);
        xrHeightCalibrateFrames = -1;
      }
    }
  });
}

main();
