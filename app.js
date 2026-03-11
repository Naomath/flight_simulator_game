// App state
let isPlaying = false;
let currentPlaneType = 'jet';

// Physics state
let planeSpeed = 0;
let maxSpeed = 300; // km/h
let minSpeed = 50;  // km/h (stall speed)
let planePitch = 0; // Up/Down rotation
let planeRoll = 0;  // Left/Right bank

// Three.js variables
let scene, camera, renderer;
let planeMesh;
let tokyoCity;
let clock = new THREE.Clock();

// Constants
const SPEED_FACTOR = 10; // Convert km/h to three.js units

// Plane properties configurations
const PLANE_CONFIGS = {
    jet: {
        maxSpeed: 800,
        minSpeed: 150,
        acceleration: 5,
        turnRate: 0.02,
        pitchRate: 0.015,
        color: 0x888888,
        scale: 1.5
    },
    propeller: {
        maxSpeed: 300,
        minSpeed: 60,
        acceleration: 2,
        turnRate: 0.03,
        pitchRate: 0.02,
        color: 0xcc4444,
        scale: 1.0
    },
    glider: {
        maxSpeed: 150,
        minSpeed: 30,
        acceleration: 0.5,
        turnRate: 0.015,
        pitchRate: 0.01,
        color: 0xeeeeee,
        scale: 2.0
    }
};

// UI Elements
const menuEl = document.getElementById('menu');
const hudEl = document.getElementById('hud');
const startBtn = document.getElementById('start-btn');
const planeBtns = document.querySelectorAll('.plane-btn');
const speedDisplay = document.getElementById('speed-display');
const altitudeDisplay = document.getElementById('altitude-display');
const throttleDisplay = document.getElementById('throttle-display');

// Trackpad/Mouse inputs
let targetPitch = 0;
let targetRoll = 0;
let targetSpeed = 0;

// Setup UI Events
planeBtns.forEach(btn => {
    btn.addEventListener('click', (e) => {
        planeBtns.forEach(b => b.classList.remove('selected'));
        e.target.classList.add('selected');
        currentPlaneType = e.target.getAttribute('data-type');
    });
});

startBtn.addEventListener('click', () => {
    menuEl.classList.add('hidden');
    hudEl.classList.remove('hidden');

    // Apply plane configuration
    const config = PLANE_CONFIGS[currentPlaneType];
    maxSpeed = config.maxSpeed;
    minSpeed = config.minSpeed;

    // Initialize speed
    planeSpeed = config.minSpeed * 1.5;
    targetSpeed = planeSpeed;

    createPlaneModel(currentPlaneType);

    // Position plane slightly above Tokyo
    if (planeMesh) {
        planeMesh.position.set(0, 1500, 0);
        planeMesh.rotation.set(0, 0, 0);
    }

    isPlaying = true;

    // Request pointer lock for better trackpad control (optional, disabled here for simplicity)
    // document.body.requestPointerLock();
});

// Input handling (Trackpad / Mouse)
document.addEventListener('mousemove', (e) => {
    if (!isPlaying) return;

    // Calculate mouse position relative to center of screen (-1 to 1)
    const mouseX = (e.clientX / window.innerWidth) * 2 - 1;
    const mouseY = (e.clientY / window.innerHeight) * 2 - 1;

    // Map mouse position to target pitch and roll
    targetRoll = mouseX * Math.PI / 3; // Max bank angle
    targetPitch = mouseY * Math.PI / 4; // Max pitch angle
});

// Handle trackpad scroll (wheel) for throttle
document.addEventListener('wheel', (e) => {
    if (!isPlaying) return;

    // Adjust target speed based on scroll delta
    // Scroll up (negative deltaY) -> increase throttle
    // Scroll down (positive deltaY) -> decrease throttle
    const throttleChange = -e.deltaY * 0.1;

    targetSpeed = Math.max(minSpeed, Math.min(maxSpeed, targetSpeed + throttleChange));

    // Prevent default scrolling behavior
    e.preventDefault();
}, { passive: false });

function initThreeJS() {
    // Scene setup
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x87CEEB); // Sky blue
    scene.fog = new THREE.FogExp2(0x87CEEB, 0.00015);

    // Camera setup
    camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 1, 20000);

    // Renderer setup
    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    document.getElementById('canvas-container').appendChild(renderer.domElement);

    // Lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
    dirLight.position.set(1000, 2000, 1000);
    dirLight.castShadow = true;
    dirLight.shadow.camera.top = 2000;
    dirLight.shadow.camera.bottom = -2000;
    dirLight.shadow.camera.left = -2000;
    dirLight.shadow.camera.right = 2000;
    dirLight.shadow.camera.near = 100;
    dirLight.shadow.camera.far = 5000;
    dirLight.shadow.mapSize.width = 2048;
    dirLight.shadow.mapSize.height = 2048;
    scene.add(dirLight);

    createTokyoEnvironment();

    // Handle window resize
    window.addEventListener('resize', () => {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
    });
}

function createTokyoEnvironment() {
    tokyoCity = new THREE.Group();

    // Ground
    const groundGeo = new THREE.PlaneGeometry(20000, 20000);
    const groundMat = new THREE.MeshLambertMaterial({ color: 0x224422 }); // Dark green/urban ground
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    tokyoCity.add(ground);

    // Water (Tokyo Bay / Sumida River)
    const waterGeo = new THREE.PlaneGeometry(5000, 20000);
    const waterMat = new THREE.MeshLambertMaterial({ color: 0x1e3f5a });
    const water = new THREE.Mesh(waterGeo, waterMat);
    water.rotation.x = -Math.PI / 2;
    water.position.set(3000, 1, 0);
    water.receiveShadow = true;
    tokyoCity.add(water);

    // Create random city blocks
    const buildingGeo = new THREE.BoxGeometry(1, 1, 1);
    const buildingMat1 = new THREE.MeshLambertMaterial({ color: 0x888888 });
    const buildingMat2 = new THREE.MeshLambertMaterial({ color: 0x666666 });
    const buildingMat3 = new THREE.MeshLambertMaterial({ color: 0xaaaaaa });
    const mats = [buildingMat1, buildingMat2, buildingMat3];

    // Generate thousands of simplified buildings
    for (let i = 0; i < 3000; i++) {
        // Keep away from water
        let x = (Math.random() - 0.5) * 15000;
        let z = (Math.random() - 0.5) * 15000;

        if (x > 500 && x < 5500) continue; // Skip water area

        // Closer to center = taller buildings (Shinjuku/Marunouchi style)
        const distFromCenter = Math.sqrt(x*x + z*z);
        let maxHeight = 100;

        if (distFromCenter < 2000) {
            maxHeight = 400 + Math.random() * 200; // Skyscrapers
        } else if (distFromCenter < 5000) {
            maxHeight = 150 + Math.random() * 100; // Mid-rise
        } else {
            maxHeight = 30 + Math.random() * 50;   // Residential
        }

        const width = 20 + Math.random() * 30;
        const depth = 20 + Math.random() * 30;
        const height = maxHeight * Math.random() + 20;

        const mat = mats[Math.floor(Math.random() * mats.length)];
        const building = new THREE.Mesh(buildingGeo, mat);

        building.scale.set(width, height, depth);
        building.position.set(x, height / 2, z);
        building.castShadow = true;
        building.receiveShadow = true;

        // Add rudimentary windows to taller buildings (just simple material variations)

        tokyoCity.add(building);
    }

    // Stylized Tokyo Tower
    createTokyoTower(1500, 0, -1000);

    // Stylized Skytree
    createSkytree(4000, 0, -3000);

    scene.add(tokyoCity);
}

function createTokyoTower(x, y, z) {
    const towerGroup = new THREE.Group();
    const redMat = new THREE.MeshLambertMaterial({ color: 0xdd2222 });
    const whiteMat = new THREE.MeshLambertMaterial({ color: 0xeeeeee });

    // Base
    const baseGeo = new THREE.CylinderGeometry(40, 80, 150, 4);
    const base = new THREE.Mesh(baseGeo, whiteMat);
    base.position.y = 75;
    towerGroup.add(base);

    // Mid section
    const midGeo = new THREE.CylinderGeometry(20, 40, 100, 4);
    const mid = new THREE.Mesh(midGeo, redMat);
    mid.position.y = 200;
    towerGroup.add(mid);

    // Upper section
    const upGeo = new THREE.CylinderGeometry(5, 20, 80, 4);
    const up = new THREE.Mesh(upGeo, whiteMat);
    up.position.y = 290;
    towerGroup.add(up);

    // Spire
    const spireGeo = new THREE.CylinderGeometry(1, 5, 60, 4);
    const spire = new THREE.Mesh(spireGeo, redMat);
    spire.position.y = 360;
    towerGroup.add(spire);

    // Main Observation Deck
    const deckGeo = new THREE.BoxGeometry(60, 15, 60);
    const deck = new THREE.Mesh(deckGeo, whiteMat);
    deck.position.y = 150;
    towerGroup.add(deck);

    towerGroup.position.set(x, y, z);
    tokyoCity.add(towerGroup);
}

function createSkytree(x, y, z) {
    const towerGroup = new THREE.Group();
    const whiteMat = new THREE.MeshLambertMaterial({ color: 0xeef1f2 }); // Skytree white
    const deckMat = new THREE.MeshLambertMaterial({ color: 0x88aacc });

    // Main shaft
    const shaftGeo = new THREE.CylinderGeometry(10, 40, 500, 16);
    const shaft = new THREE.Mesh(shaftGeo, whiteMat);
    shaft.position.y = 250;
    towerGroup.add(shaft);

    // Lower Deck
    const deck1Geo = new THREE.TorusGeometry(25, 5, 8, 16);
    const deck1 = new THREE.Mesh(deck1Geo, deckMat);
    deck1.rotation.x = Math.PI / 2;
    deck1.position.y = 350;
    towerGroup.add(deck1);

    // Upper Deck
    const deck2Geo = new THREE.TorusGeometry(15, 4, 8, 16);
    const deck2 = new THREE.Mesh(deck2Geo, deckMat);
    deck2.rotation.x = Math.PI / 2;
    deck2.position.y = 450;
    towerGroup.add(deck2);

    // Antenna
    const antGeo = new THREE.CylinderGeometry(2, 5, 134, 8);
    const ant = new THREE.Mesh(antGeo, whiteMat);
    ant.position.y = 567; // 500 + 134/2
    towerGroup.add(ant);

    towerGroup.position.set(x, y, z);
    tokyoCity.add(towerGroup);
}

function createPlaneModel(type) {
    if (planeMesh) {
        scene.remove(planeMesh);
    }

    planeMesh = new THREE.Group();
    const config = PLANE_CONFIGS[type];

    // Materials
    const bodyMat = new THREE.MeshLambertMaterial({ color: config.color });
    const darkMat = new THREE.MeshLambertMaterial({ color: 0x333333 });
    const glassMat = new THREE.MeshLambertMaterial({ color: 0x88ccff, transparent: true, opacity: 0.7 });

    if (type === 'jet') {
        // Fuselage
        const bodyGeo = new THREE.CylinderGeometry(2, 2, 20, 8);
        bodyGeo.rotateX(Math.PI / 2);
        const body = new THREE.Mesh(bodyGeo, bodyMat);
        planeMesh.add(body);

        // Nose
        const noseGeo = new THREE.ConeGeometry(2, 6, 8);
        noseGeo.rotateX(Math.PI / 2);
        const nose = new THREE.Mesh(noseGeo, bodyMat);
        nose.position.z = -13;
        planeMesh.add(nose);

        // Cockpit
        const cockpitGeo = new THREE.BoxGeometry(3, 2, 4);
        const cockpit = new THREE.Mesh(cockpitGeo, glassMat);
        cockpit.position.set(0, 1.5, -8);
        planeMesh.add(cockpit);

        // Wings (swept back)
        const wingGeo = new THREE.BoxGeometry(16, 0.5, 6);
        const wing = new THREE.Mesh(wingGeo, bodyMat);
        wing.position.set(0, 0, 0);
        planeMesh.add(wing);

        // Tail
        const tailGeo = new THREE.BoxGeometry(1, 4, 3);
        const tail = new THREE.Mesh(tailGeo, bodyMat);
        tail.position.set(0, 2, 8);
        planeMesh.add(tail);

        // Horizontal stabilizers
        const stabGeo = new THREE.BoxGeometry(6, 0.5, 2);
        const stab = new THREE.Mesh(stabGeo, bodyMat);
        stab.position.set(0, 0, 8);
        planeMesh.add(stab);

        // Engines
        const engGeo = new THREE.CylinderGeometry(1.5, 1.5, 4, 8);
        engGeo.rotateX(Math.PI / 2);
        const eng1 = new THREE.Mesh(engGeo, darkMat);
        eng1.position.set(3, -1, 2);
        const eng2 = new THREE.Mesh(engGeo, darkMat);
        eng2.position.set(-3, -1, 2);
        planeMesh.add(eng1);
        planeMesh.add(eng2);

    } else if (type === 'propeller') {
        // Fuselage
        const bodyGeo = new THREE.BoxGeometry(3, 3, 12);
        const body = new THREE.Mesh(bodyGeo, bodyMat);
        planeMesh.add(body);

        // Nose
        const noseGeo = new THREE.ConeGeometry(1.5, 3, 8);
        noseGeo.rotateX(Math.PI / 2);
        const nose = new THREE.Mesh(noseGeo, darkMat);
        nose.position.z = -7.5;
        planeMesh.add(nose);

        // Propeller blades
        const propGeo = new THREE.BoxGeometry(8, 0.2, 0.2);
        const prop = new THREE.Mesh(propGeo, darkMat);
        prop.position.z = -9;
        // Store reference to animate propeller
        prop.name = "propeller";
        planeMesh.add(prop);

        // Cockpit
        const cockpitGeo = new THREE.BoxGeometry(2, 2, 3);
        const cockpit = new THREE.Mesh(cockpitGeo, glassMat);
        cockpit.position.set(0, 2, -2);
        planeMesh.add(cockpit);

        // Main Wing (straight)
        const wingGeo = new THREE.BoxGeometry(18, 0.5, 3);
        const wing = new THREE.Mesh(wingGeo, bodyMat);
        wing.position.set(0, 1.5, -1);
        planeMesh.add(wing);

        // Tail
        const tailGeo = new THREE.BoxGeometry(0.5, 3, 2);
        const tail = new THREE.Mesh(tailGeo, bodyMat);
        tail.position.set(0, 2.5, 5);
        planeMesh.add(tail);

        // Horizontal stabilizers
        const stabGeo = new THREE.BoxGeometry(6, 0.5, 2);
        const stab = new THREE.Mesh(stabGeo, bodyMat);
        stab.position.set(0, 0.5, 5);
        planeMesh.add(stab);

    } else if (type === 'glider') {
        // Slim fuselage
        const bodyGeo = new THREE.CylinderGeometry(0.8, 0.2, 15, 8);
        bodyGeo.rotateX(Math.PI / 2);
        const body = new THREE.Mesh(bodyGeo, bodyMat);
        planeMesh.add(body);

        // Cockpit
        const cockpitGeo = new THREE.CylinderGeometry(0.9, 0.9, 3, 8);
        cockpitGeo.rotateX(Math.PI / 2);
        const cockpit = new THREE.Mesh(cockpitGeo, glassMat);
        cockpit.position.set(0, 0.2, -4);
        planeMesh.add(cockpit);

        // Very long, thin wings
        const wingGeo = new THREE.BoxGeometry(28, 0.2, 1.5);
        const wing = new THREE.Mesh(wingGeo, bodyMat);
        wing.position.set(0, 0.5, -2);
        planeMesh.add(wing);

        // T-Tail
        const tailVGeo = new THREE.BoxGeometry(0.2, 2.5, 1);
        const tailV = new THREE.Mesh(tailVGeo, bodyMat);
        tailV.position.set(0, 1.5, 7);
        planeMesh.add(tailV);

        const tailHGeo = new THREE.BoxGeometry(4, 0.2, 1);
        const tailH = new THREE.Mesh(tailHGeo, bodyMat);
        tailH.position.set(0, 2.8, 7);
        planeMesh.add(tailH);
    }

    planeMesh.scale.set(config.scale, config.scale, config.scale);
    scene.add(planeMesh);
}

function updatePhysics(dt) {
    if (!isPlaying || !planeMesh) return;

    const config = PLANE_CONFIGS[currentPlaneType];

    // Smoothly interpolate current speed towards target speed
    planeSpeed += (targetSpeed - planeSpeed) * config.acceleration * dt;

    // Smoothly interpolate pitch and roll towards targets
    planePitch += (targetPitch - planePitch) * config.pitchRate;
    planeRoll += (targetRoll - planeRoll) * config.pitchRate;

    // Apply rotations
    // Use quaternions to avoid gimbal lock
    const euler = new THREE.Euler(planePitch, 0, -planeRoll, 'YXZ');
    planeMesh.quaternion.setFromEuler(euler);

    // Calculate forward movement vector based on plane's orientation
    const forward = new THREE.Vector3(0, 0, -1);
    forward.applyQuaternion(planeMesh.quaternion);

    // Calculate movement distance
    // Convert km/h to three.js units per second
    const moveDist = (planeSpeed * 1000 / 3600) * SPEED_FACTOR * dt;

    // Update plane position
    planeMesh.position.addScaledVector(forward, moveDist);

    // Prevent going below ground
    if (planeMesh.position.y < 5) {
        planeMesh.position.y = 5;
        planePitch = Math.max(0, planePitch); // Force nose up if hitting ground
    }

    // Calculate turning based on roll (bank to turn)
    // The more we roll, the more we turn
    const turnAmount = -planeRoll * config.turnRate;

    // Rotate the entire plane's heading (Y axis) based on bank angle
    planeMesh.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), turnAmount);

    // Animate propeller if it exists
    const propeller = planeMesh.getObjectByName("propeller");
    if (propeller) {
        propeller.rotation.z += planeSpeed * 0.05;
    }

    updateCamera();
    updateHUD();
}

function updateCamera() {
    // Chase camera setup
    const relativeCameraOffset = new THREE.Vector3(0, 5 + Math.max(0, planePitch * 10), 25);

    // Transform offset based on plane rotation
    const cameraOffset = relativeCameraOffset.applyMatrix4(planeMesh.matrixWorld);

    // Smoothly move camera
    camera.position.lerp(cameraOffset, 0.1);

    // Look a bit ahead of the plane
    const lookAtPos = planeMesh.position.clone();
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(planeMesh.quaternion);
    lookAtPos.addScaledVector(forward, 50);

    camera.lookAt(lookAtPos);
}

function updateHUD() {
    speedDisplay.innerText = Math.round(planeSpeed);
    altitudeDisplay.innerText = Math.round(planeMesh.position.y);

    // Calculate throttle percentage
    const config = PLANE_CONFIGS[currentPlaneType];
    const throttlePercent = ((targetSpeed - config.minSpeed) / (config.maxSpeed - config.minSpeed)) * 100;
    throttleDisplay.innerText = Math.round(throttlePercent);
}

function animate() {
    requestAnimationFrame(animate);

    const dt = clock.getDelta();

    if (isPlaying) {
        updatePhysics(dt);
    }

    renderer.render(scene, camera);
}

// Initialize
initThreeJS();
animate();