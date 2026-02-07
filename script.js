import * as THREE from 'https://unpkg.com/three@0.126.0/build/three.module.js';
import { OrbitControls } from 'https://unpkg.com/three@0.126.0/examples/jsm/controls/OrbitControls.js';
import { STLLoader } from 'https://unpkg.com/three@0.126.0/examples/jsm/loaders/STLLoader.js';

let scene, camera, renderer, controls;
let currentMesh = null; // To hold the loaded STL mesh
let currentEdges = null; // To hold the loaded STL edges

const viewerContainer = document.getElementById('viewer-container');

function init() {
    // Scene
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0xcccccc); // Light grey background

    // Camera
    camera = new THREE.PerspectiveCamera(75, viewerContainer.clientWidth / viewerContainer.clientHeight, 0.1, 1000);
    camera.position.set(0, 0, 5); // Initial camera position

    // Renderer
    renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); // preserveDrawingBuffer for JPEG export
    renderer.setSize(viewerContainer.clientWidth, viewerContainer.clientHeight);
    viewerContainer.appendChild(renderer.domElement);
    // renderer.sortObjects = false; // Removed as it's not needed for proper transparency with MeshPhysicalMaterial and correct depth handling

    // Controls
    controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true; // An animation loop is required when damping is enabled
    controls.dampingFactor = 0.05;
    controls.screenSpacePanning = false;
    controls.minDistance = 1;
    controls.maxDistance = 500;

    // Lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
    scene.add(ambientLight);

    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
    directionalLight.position.set(1, 1, 1).normalize();
    scene.add(directionalLight);

    // Handle window resize
    window.addEventListener('resize', onWindowResize, false);
}

function onWindowResize() {
    camera.aspect = viewerContainer.clientWidth / viewerContainer.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(viewerContainer.clientWidth, viewerContainer.clientHeight);
}

function animate() {
    requestAnimationFrame(animate);
    controls.update(); // only required if controls.enableDamping is set to true
    renderer.render(scene, camera);
}

init();
animate();

// --- Event Listeners and UI Interactions ---
document.getElementById('fileInput').addEventListener('change', (event) => {
    const file = event.target.files[0];
    if (!file) {
        return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
        const loader = new STLLoader();
        const geometry = loader.parse(e.target.result);

        // Clear previous model if any
        if (currentMesh) {
            scene.remove(currentMesh);
            currentMesh.geometry.dispose();
            currentMesh.material.dispose();
            currentMesh = null;
        }
        if (currentEdges) {
            scene.remove(currentEdges);
            currentEdges.geometry.dispose();
            currentEdges.material.dispose();
            currentEdges = null;
        }

        // Create Mesh (faces) with MeshPhysicalMaterial for advanced transparency
        const material = new THREE.MeshPhysicalMaterial({
            color: 0xAAAAAA,
            transmission: 1.0,    // For glass-like transparency
            thickness: 0.5,       // Simulates thickness for refraction
            roughness: 0.05,      // Slightly rough to scatter light a bit
            metalness: 0.0,
            clearcoat: 0.1,       // A subtle clear coat effect
            clearcoatRoughness: 0.05,
            premultipliedAlpha: true, // Important for proper blending with transmission
            transparent: true,
            opacity: 0.5,        // Initial opacity, will be controlled by UI
            depthWrite: false,   // Prevents transparent objects from blocking what's behind them
            depthTest: true,     // Still test against depth buffer
            blending: THREE.NormalBlending // Standard blending mode
        });
        currentMesh = new THREE.Mesh(geometry, material);
        currentMesh.renderOrder = 0; // Render faces first

        scene.add(currentMesh);

        // Center and fit model in view
        const boundingBox = new THREE.Box3().setFromObject(currentMesh);
        const center = boundingBox.getCenter(new THREE.Vector3());
        const size = boundingBox.getSize(new THREE.Vector3());

        currentMesh.position.x += (currentMesh.position.x - center.x);
        currentMesh.position.y += (currentMesh.position.y - center.y);
        currentMesh.position.z += (currentMesh.position.z - center.z);

        const maxDim = Math.max(size.x, size.y, size.z);
        const fov = camera.fov * (Math.PI / 180);
        let cameraZ = Math.abs(maxDim / 2 / Math.tan(fov / 2));

        cameraZ *= 1.5; // Add some padding
        camera.position.set(center.x, center.y, center.z + cameraZ);
        camera.lookAt(center);

        controls.target.copy(center);
        controls.update();

        // Reintroduce edges for better visualization
        const edges = new THREE.EdgesGeometry(geometry);
        const edgeMaterial = new THREE.LineBasicMaterial({
            color: 0x000000,
            transparent: true,
            opacity: 1, // Initial opacity, will be controlled by UI
            depthWrite: false,
            depthTest: true,
            blending: THREE.NormalBlending
        });
        currentEdges = new THREE.LineSegments(edges, edgeMaterial);
        currentEdges.renderOrder = 1; // Render edges after faces
        currentEdges.userData.isEdgeLine = true; // Custom property to identify edge lines
        scene.add(currentEdges); // Add lines directly to the scene

        // Ensure edges follow the mesh's position and rotation
        currentEdges.position.copy(currentMesh.position);
        currentEdges.rotation.copy(currentMesh.rotation);
        currentEdges.scale.copy(currentMesh.scale); // Ensure scale also matches

        // Reset transparency controls
        document.getElementById('faceTransparency').value = 0.5; // Initial value for physical material
        document.getElementById('edgeTransparency').value = 1;
    };
    reader.readAsArrayBuffer(file);
});

// Transparency controls now affect the main mesh and separate edge lines
document.getElementById('faceTransparency').addEventListener('input', (event) => {
    if (currentMesh && currentMesh.material) {
        currentMesh.material.opacity = parseFloat(event.target.value);
        currentMesh.material.needsUpdate = true;
    }
});

document.getElementById('edgeTransparency').addEventListener('input', (event) => {
    if (currentEdges && currentEdges.material) {
        currentEdges.material.opacity = parseFloat(event.target.value);
        currentEdges.material.needsUpdate = true;
    }
});

document.getElementById('colorPalettes').addEventListener('click', (event) => {
    if (event.target.classList.contains('color-button')) {
        const color = event.target.dataset.color;
        if (currentMesh && currentMesh.material) {
            // Apply color to the main mesh
            currentMesh.material.color.set(color);
            currentMesh.material.needsUpdate = true;

            // Optionally, apply a darker shade to edges for contrast
            if (currentEdges && currentEdges.material) {
                const edgeColor = new THREE.Color(color);
                edgeColor.multiplyScalar(0.5); // Make edges darker
                currentEdges.material.color.set(edgeColor);
                currentEdges.material.needsUpdate = true;
            }
        }
    }
});

document.getElementById('exportButton').addEventListener('click', () => {
    if (renderer) {
        // Create an image
        const strMime = 'image/jpeg';
        const imgData = renderer.domElement.toDataURL(strMime);
        
        // Create a download link
        const link = document.createElement('a');
        link.download = 'stl_viewer_export.jpeg';
        link.href = imgData;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    }
});
