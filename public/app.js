let scene, camera, renderer, controls, mesh;
let raycaster, mouse, points = { x: [], y: [] };
let currentMode = null;
let pointMeshes = { x: [], y: [] };
let axisPlaneMeshes = { x: null, y: null };
let axesHelper;
let gridHelperXY, gridHelperXZ, gridHelperYZ;
let manualPosition = { x: 0, y: 0, z: 0 };
let manualRotation = { x: 0, y: 0, z: 0 };
let alignmentRotation = { x: 0, y: 0, z: 0 };
let alignmentPosition = { x: 0, y: 0, z: 0 };
let fittedAxes = { x: null, y: null };
let material = new THREE.MeshPhongMaterial({ color: 0x00aaff, specular: 0x111111, shininess: 30 });

const statusEl = document.getElementById('status');
const selectXBtn = document.getElementById('selectXBtn');
const selectYBtn = document.getElementById('selectYBtn');
const doneXBtn = document.getElementById('doneXBtn');
const doneYBtn = document.getElementById('doneYBtn');
const alignBtn = document.getElementById('alignBtn');
const resetBtn = document.getElementById('resetBtn');
const exportBtn = document.getElementById('exportBtn');
const fileInput = document.getElementById('fileInput');

init();
setupEvents();

function init() {
    const viewer = document.getElementById('viewer');
    
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x1a1a1a);
    
    camera = new THREE.PerspectiveCamera(60, viewer.clientWidth / viewer.clientHeight, 0.1, 1000);
    camera.position.set(5, 5, 5);
    
    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(viewer.clientWidth, viewer.clientHeight);
    viewer.appendChild(renderer.domElement);
    
    controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    
    raycaster = new THREE.Raycaster();
    mouse = new THREE.Vector2();
    
    scene.add(new THREE.AmbientLight(0xffffff, 0.6));
    const dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
    dirLight.position.set(10, 20, 10);
    scene.add(dirLight);
    
    updateAxesAndGrids(5);
    
    window.addEventListener('resize', onResize);
    renderer.domElement.addEventListener('click', onMeshClick);
    
    animate();
}

function onResize() {
    const viewer = document.getElementById('viewer');
    camera.aspect = viewer.clientWidth / viewer.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(viewer.clientWidth, viewer.clientHeight);
}

function setupEvents() {
    fileInput.addEventListener('change', loadMesh);
    selectXBtn.addEventListener('click', () => setMode('x'));
    selectYBtn.addEventListener('click', () => setMode('y'));
    doneXBtn.addEventListener('click', () => finishAxis('x'));
    doneYBtn.addEventListener('click', () => finishAxis('y'));
    alignBtn.addEventListener('click', alignMesh);
    resetBtn.addEventListener('click', resetSelection);
    exportBtn.addEventListener('click', exportMesh);

    document.querySelectorAll('.step-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const axis = btn.dataset.axis;
            const dir = parseInt(btn.dataset.dir);
            const isPos = axis.startsWith('pos');
            const step = parseFloat(document.getElementById(isPos ? 'posStep' : 'rotStep').value);
            const key = axis.slice(3).toLowerCase();

            if (isPos) {
                manualPosition[key] += dir * step;
                document.getElementById(axis + 'Val').textContent = manualPosition[key].toFixed(2);
            } else {
                manualRotation[key] += dir * step;
                document.getElementById(axis + 'Val').textContent = manualRotation[key].toFixed(2);
            }
            applyTransform();
        });
    });

    document.getElementById('resetTransformBtn').addEventListener('click', resetTransform);
}

function setMode(mode) {
    currentMode = mode;
    statusEl.textContent = `Klicke auf das Mesh um Punkte für ${mode.toUpperCase()}-Achse zu wählen (mind. 3)`;
    selectXBtn.style.background = mode === 'x' ? '#ff4444' : '#4a9eff';
    selectYBtn.style.background = mode === 'y' ? '#44ff44' : '#4a9eff';

    doneXBtn.style.display = mode === 'x' ? 'block' : 'none';
    doneYBtn.style.display = mode === 'y' ? 'block' : 'none';
}

function finishAxis(axis) {
    if (points[axis].length < 3) {
        statusEl.textContent = `Mindestens 3 Punkte für ${axis.toUpperCase()}-Achse benötigt!`;
        return;
    }

    const plane = fitPlane(points[axis]);
    if (!plane) {
        statusEl.textContent = 'Fehler beim Berechnen der Fläche';
        return;
    }

    fittedAxes[axis] = plane.normal;
    currentMode = null;

    // Remove previous plane mesh if exists
    if (axisPlaneMeshes[axis]) {
        scene.remove(axisPlaneMeshes[axis]);
        axisPlaneMeshes[axis] = null;
    }

    // Create plane visualization
    const planeColor = axis === 'x' ? 0xff4444 : 0x44ff44; // red for X, green for Y
    // Compute average distance from centroid to points for radius
    let avgDist = 0;
    points[axis].forEach(p => avgDist += p.distanceTo(plane.centroid));
    avgDist /= points[axis].length;
    const radius = Math.max(avgDist, 0.5);
    const planeGeom = new THREE.CircleGeometry(radius, 32);
    const planeMaterial = new THREE.MeshBasicMaterial({ color: planeColor, side: THREE.DoubleSide, transparent: true, opacity: 0.5 });
    const planeMesh = new THREE.Mesh(planeGeom, planeMaterial);
    planeMesh.position.copy(plane.centroid);
    // Orient the plane to match normal (circle default normal is Z, rotate to plane.normal)
    const zAxis = new THREE.Vector3(0, 0, 1);
    const quaternion = new THREE.Quaternion().setFromUnitVectors(zAxis, plane.normal);
    planeMesh.quaternion.copy(quaternion);
    planeMesh.raycast = () => {}; // disable picking
    scene.add(planeMesh);
    axisPlaneMeshes[axis] = planeMesh;

    statusEl.textContent = `${axis.toUpperCase()}-Achse definiert (Flächennormale: ${plane.normal.x.toFixed(2)}, ${plane.normal.y.toFixed(2)}, ${plane.normal.z.toFixed(2)})`;

    selectXBtn.style.background = '#4a9eff';
    selectYBtn.style.background = '#4a9eff';
    doneXBtn.style.display = 'none';
    doneYBtn.style.display = 'none';

    alignBtn.disabled = !(fittedAxes.x && fittedAxes.y);
}

function fitPlane(pts) {
    if (pts.length < 3) return null;
    
    const centroid = new THREE.Vector3();
    pts.forEach(p => centroid.add(p));
    centroid.divideScalar(pts.length);
    
    if (pts.length === 3) {
        const v1 = new THREE.Vector3().subVectors(pts[1], pts[0]);
        const v2 = new THREE.Vector3().subVectors(pts[2], pts[0]);
        const normal = new THREE.Vector3().crossVectors(v1, v2).normalize();
        return { centroid, normal };
    }
    
    let xx = 0, xy = 0, xz = 0, yy = 0, yz = 0, zz = 0;
    pts.forEach(p => {
        const v = new THREE.Vector3().subVectors(p, centroid);
        xx += v.x * v.x;
        xy += v.x * v.y;
        xz += v.x * v.z;
        yy += v.y * v.y;
        yz += v.y * v.z;
        zz += v.z * v.z;
    });
    
    const C = [[xx, xy, xz], [xy, yy, yz], [xz, yz, zz]];
    const normal = smallestEigenvector(C);
    
    return { centroid, normal };
}

function smallestEigenvector(C) {
    const invC = inverse3x3(C);
    if (!invC) {
        return new THREE.Vector3(0, 1, 0);
    }
    
    let v = new THREE.Vector3(1, 1, 1).normalize();
    for (let i = 0; i < 100; i++) {
        v = new THREE.Vector3(
            invC[0][0]*v.x + invC[0][1]*v.y + invC[0][2]*v.z,
            invC[1][0]*v.x + invC[1][1]*v.y + invC[1][2]*v.z,
            invC[2][0]*v.x + invC[2][1]*v.y + invC[2][2]*v.z
        ).normalize();
    }
    return v;
}

function inverse3x3(m) {
    const [[a, b, c], [d, e, f], [g, h, i]] = m;
    const det = a*(e*i - f*h) - b*(d*i - f*g) + c*(d*h - e*g);
    if (Math.abs(det) < 1e-10) return null;
    
    const invDet = 1.0 / det;
    return [
        [(e*i - f*h)*invDet, (c*h - b*i)*invDet, (b*f - c*e)*invDet],
        [(f*g - d*i)*invDet, (a*i - c*g)*invDet, (c*d - a*f)*invDet],
        [(d*h - e*g)*invDet, (b*g - a*h)*invDet, (a*e - b*d)*invDet]
    ];
}

function loadMesh(event) {
    const file = event.target.files[0];
    if (!file) return;
    
    const ext = file.name.split('.').pop().toLowerCase();
    const reader = new FileReader();
    
    reader.onload = function(e) {
        let geometry;
        try {
            if (ext === 'obj') {
                const loader = new THREE.OBJLoader();
                const obj = loader.parse(e.target.result);
                geometry = obj.children[0] ? obj.children[0].geometry : new THREE.BufferGeometry();
            } else if (ext === 'stl') {
                const loader = new THREE.STLLoader();
                geometry = loader.parse(e.target.result);
            } else if (ext === 'ply') {
                geometry = loadPLY(e.target.result);
            }
            
            if (!geometry || !geometry.attributes.position) {
                statusEl.textContent = 'Fehler: Keine Geometrie gefunden';
                return;
            }
            
            if (mesh) scene.remove(mesh);
            mesh = new THREE.Mesh(geometry, material);
            
    centerMesh(mesh);
    scene.add(mesh);

    const box = new THREE.Box3().setFromObject(mesh);
    const size = box.getSize(new THREE.Vector3()).length();
    updateAxesAndGrids(size);

    frameCameraToObject(mesh, size);

    resetSelection();
            document.getElementById('axisSelection').style.display = 'block';
            document.getElementById('exportSection').style.display = 'none';
            document.getElementById('transformSection').style.display = 'block';
            statusEl.textContent = 'Mesh geladen. Wähle Achsen-Punkte (mind. 3 pro Achse).';
        } catch (err) {
            statusEl.textContent = 'Fehler beim Laden: ' + err.message;
        }
    };
    
    if (ext === 'stl') reader.readAsArrayBuffer(file);
    else reader.readAsText(file);
}

function loadPLY(text) {
    const lines = text.split('\n');
    let vertexCount = 0, headerEnd = 0;
    
    for (let i = 0; i < lines.length; i++) {
        if (lines[i].startsWith('element vertex')) vertexCount = parseInt(lines[i].split(' ')[2]);
        if (lines[i].startsWith('end_header')) { headerEnd = i + 1; break; }
    }
    
    const vertices = [];
    for (let i = headerEnd; i < headerEnd + vertexCount; i++) {
        const parts = lines[i].split(' ').map(Number);
        vertices.push(parts[0], parts[1], parts[2]);
    }
    
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    return geometry;
}

function centerMesh(m) {
    const geometry = m.geometry;
    geometry.center();
    m.position.set(0, 0, 0);
}

function frameCameraToObject(mesh, size) {
    const box = new THREE.Box3().setFromObject(mesh);
    const center = box.getCenter(new THREE.Vector3());
    const sizeVec = box.getSize(new THREE.Vector3());
    const maxDim = Math.max(sizeVec.x, sizeVec.y, sizeVec.z);
    const fov = camera.fov * (Math.PI / 180);
    let cameraDistance = Math.abs(maxDim / Math.sin(fov / 2));

    if (cameraDistance < 5) cameraDistance = 5;

    camera.position.set(center.x + cameraDistance * 0.5, center.y + cameraDistance * 0.5, center.z + cameraDistance * 0.5);
    camera.lookAt(center);
    camera.updateProjectionMatrix();
    controls.target.copy(center);
    controls.update();
}

function updateAxesAndGrids(size) {
    if (axesHelper) scene.remove(axesHelper);
    if (gridHelperXY) scene.remove(gridHelperXY);
    if (gridHelperXZ) scene.remove(gridHelperXZ);
    if (gridHelperYZ) scene.remove(gridHelperYZ);
    
    const axisSize = Math.max(size * 2, 50);
    const gridSize = Math.max(size * 2, 50);
    const divisions = 50;
    
    axesHelper = new THREE.AxesHelper(axisSize);
    scene.add(axesHelper);
    
    gridHelperXZ = new THREE.GridHelper(gridSize, divisions, 0x444444, 0x222222);
    scene.add(gridHelperXZ);
    
    gridHelperXY = new THREE.GridHelper(gridSize, divisions, 0x444444, 0x222222);
    gridHelperXY.rotation.x = Math.PI / 2;
    scene.add(gridHelperXY);
    
    gridHelperYZ = new THREE.GridHelper(gridSize, divisions, 0x444444, 0x222222);
    gridHelperYZ.rotation.z = -Math.PI / 2;
    scene.add(gridHelperYZ);
}

function onMeshClick(event) {
    if (!currentMode || !mesh) return;
    
    const rect = renderer.domElement.getBoundingClientRect();
    mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    
    raycaster.setFromCamera(mouse, camera);
    const intersects = raycaster.intersectObject(mesh);
    
    if (intersects.length > 0) {
        const point = intersects[0].point.clone();
        addPoint(currentMode, point);
    }
}

function addPoint(axis, point) {
    points[axis].push(point);
    
    const color = axis === 'x' ? 0xff0000 : axis === 'y' ? 0x00ff00 : 0x0000ff;
    const sphere = new THREE.Mesh(
        new THREE.SphereGeometry(0.05, 16, 16),
        new THREE.MeshBasicMaterial({ color })
    );
    sphere.position.copy(point);
    scene.add(sphere);
    pointMeshes[axis].push(sphere);
    
    updatePointDisplay();
    
    statusEl.textContent = `${axis.toUpperCase()}-Achse: ${points[axis].length} Punkte gewählt (mind. 3, dann "Fläche fertig" klicken)`;
}

function updatePointDisplay() {
    ['x', 'y'].forEach(axis => {
        const el = document.getElementById(axis + 'Points');
        el.innerHTML = points[axis].map((p, i) =>
            `<div class="point-item axis-${axis}">P${i+1}: (${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)})</div>`
        ).join('') + (points[axis].length >= 3 ? '<div style="color:#0f0;font-size:11px;">✓ Bereit für "Fläche fertig"</div>' : '');
    });
}

function alignMesh() {
    if (!fittedAxes.x || !fittedAxes.y) return;

    const xDir = fittedAxes.x.clone().normalize();
    const yDir = fittedAxes.y.clone().normalize();

    const zDir = new THREE.Vector3().crossVectors(xDir, yDir).normalize();
    const yCorrected = new THREE.Vector3().crossVectors(zDir, xDir).normalize();

    const rotationMatrix = new THREE.Matrix4().makeBasis(xDir, yCorrected, zDir);
    const invRotation = new THREE.Matrix4().copy(rotationMatrix).invert();

    const euler = new THREE.Euler().setFromRotationMatrix(invRotation);
    alignmentRotation.x = euler.x;
    alignmentRotation.y = euler.y;
    alignmentPosition.x = 0;
    alignmentPosition.y = 0;

    mesh.material = new THREE.MeshPhongMaterial({ color: 0x00aaff, specular: 0x111111, shininess: 30 });
    if (!scene.children.includes(mesh)) scene.add(mesh);

    document.getElementById('exportSection').style.display = 'block';
    document.getElementById('transformSection').style.display = 'block';
    statusEl.textContent = 'Mesh ausgerichtet! Du kannst es nun exportieren oder transformieren.';

    // Remove plane visualizations
    if (axisPlaneMeshes.x) { scene.remove(axisPlaneMeshes.x); axisPlaneMeshes.x = null; }
    if (axisPlaneMeshes.y) { scene.remove(axisPlaneMeshes.y); axisPlaneMeshes.y = null; }

    pointMeshes.x.forEach(m => scene.remove(m));
    pointMeshes.y.forEach(m => scene.remove(m));
    points = { x: [], y: [] };
    pointMeshes = { x: [], y: [] };
    updatePointDisplay();

    resetTransform();
}

function resetTransform() {
    manualPosition = { x: 0, y: 0, z: 0 };
    manualRotation = { x: 0, y: 0, z: 0 };
    ['posXVal', 'posYVal', 'posZVal', 'rotXVal', 'rotYVal', 'rotZVal'].forEach(id => {
        document.getElementById(id).textContent = '0.00';
    });
    applyTransform();
}

function applyTransform() {
    if (!mesh) return;

    mesh.position.set(
        alignmentPosition.x + manualPosition.x,
        alignmentPosition.y + manualPosition.y,
        alignmentPosition.z + manualPosition.z
    );

    const alignmentQuat = new THREE.Quaternion().setFromEuler(
        new THREE.Euler(alignmentRotation.x, alignmentRotation.y, alignmentRotation.z)
    );
    const manualQuat = new THREE.Quaternion().setFromEuler(
        new THREE.Euler(
            THREE.MathUtils.degToRad(manualRotation.x),
            THREE.MathUtils.degToRad(manualRotation.y),
            THREE.MathUtils.degToRad(manualRotation.z)
        )
    );
    mesh.quaternion.copy(alignmentQuat).multiply(manualQuat);
}

function resetSelection() {
    currentMode = null;
    points = { x: [], y: [] };
    pointMeshes.x.forEach(m => scene.remove(m));
    pointMeshes.y.forEach(m => scene.remove(m));
    pointMeshes = { x: [], y: [] };
    fittedAxes = { x: null, y: null };
    updatePointDisplay();
    alignBtn.disabled = true;
    selectXBtn.style.background = '#4a9eff';
    selectYBtn.style.background = '#4a9eff';
    doneXBtn.style.display = 'none';
    doneYBtn.style.display = 'none';
    document.getElementById('transformSection').style.display = 'none';
    statusEl.textContent = 'Auswahl zurückgesetzt. Wähle neue Punkte.';

    // Remove plane visualizations
    if (axisPlaneMeshes.x) { scene.remove(axisPlaneMeshes.x); axisPlaneMeshes.x = null; }
    if (axisPlaneMeshes.y) { scene.remove(axisPlaneMeshes.y); axisPlaneMeshes.y = null; }

    alignmentRotation.x = 0;
    alignmentRotation.y = 0;
    alignmentPosition.x = 0;
    alignmentPosition.y = 0;
    resetTransform();
}

function exportMesh() {
    if (!mesh) return;

    const geometry = mesh.geometry.clone();
    const positionAttr = geometry.attributes.position;
    const matrix = new THREE.Matrix4();
    matrix.makeRotationFromEuler(mesh.rotation);
    matrix.setPosition(mesh.position);
    positionAttr.applyMatrix4(matrix);

    const positions = positionAttr.array;
    const indices = geometry.index;

    let obj = '# Exported aligned mesh\n';

    for (let i = 0; i < positions.length; i += 3) {
        obj += `v ${positions[i].toFixed(6)} ${positions[i+1].toFixed(6)} ${positions[i+2].toFixed(6)}\n`;
    }

    if (indices) {
        const indexArray = indices.array;
        for (let i = 0; i < indexArray.length; i += 3) {
            obj += `f ${indexArray[i]+1} ${indexArray[i+1]+1} ${indexArray[i+2]+1}\n`;
        }
    } else {
        for (let i = 1; i <= positions.length / 3; i += 3) {
            obj += `f ${i} ${i+1} ${i+2}\n`;
        }
    }

    const blob = new Blob([obj], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'aligned_mesh.obj';
    a.click();
    URL.revokeObjectURL(url);

    statusEl.textContent = 'Mesh exportiert als aligned_mesh.obj';
}

function animate() {
    requestAnimationFrame(animate);
    controls.update();
    renderer.render(scene, camera);
}
