let scene, camera, renderer, controls, mesh;
let raycaster, mouse;
let isSelecting = false;
let tempPoints = [];
let tempPointMeshes = [];
let tempPointLabels = [];
let definedAxes = [];
let axesHelper;
let gridHelperXY, gridHelperXZ, gridHelperYZ;
let manualPosition = { x: 0, y: 0, z: 0 };
let manualRotation = { x: 0, y: 0, z: 0 };
let alignmentRotation = { x: 0, y: 0, z: 0 };
let alignmentPosition = { x: 0, y: 0, z: 0 };
let material = new THREE.MeshPhongMaterial({ color: 0x00aaff, specular: 0x111111, shininess: 30 });

const statusEl = document.getElementById('status');
const selectSurfaceBtn = document.getElementById('selectSurfaceBtn');
const doneSurfaceBtn = document.getElementById('doneSurfaceBtn');
const alignBtn = document.getElementById('alignBtn');
const resetBtn = document.getElementById('resetBtn');
const exportBtn = document.getElementById('exportBtn');
const fileInput = document.getElementById('fileInput');
const axisAssignDiv = document.getElementById('axisAssign');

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
    selectSurfaceBtn.addEventListener('click', startSurfaceSelection);
    doneSurfaceBtn.addEventListener('click', finishSurface);
    alignBtn.addEventListener('click', alignMesh);
    resetBtn.addEventListener('click', resetSelection);
    exportBtn.addEventListener('click', exportMesh);

    document.querySelectorAll('.axisAssignBtn').forEach(btn => {
        btn.addEventListener('click', () => assignAxis(btn.dataset.axis));
    });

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

    document.querySelectorAll('.cam-btn').forEach(btn => {
        btn.addEventListener('click', () => setCameraView(btn.dataset.view));
    });

    document.getElementById('resetTransformBtn').addEventListener('click', resetTransform);
}

function startSurfaceSelection() {
    isSelecting = true;
    tempPoints = [];
    tempPointMeshes.forEach(m => scene.remove(m));
    tempPointMeshes = [];
    updatePointDisplay();
    statusEl.textContent = 'Klicke auf das Mesh um Punkte für eine Fläche zu wählen (mind. 3)';
    selectSurfaceBtn.style.background = '#ff9900';
    doneSurfaceBtn.style.display = 'none';
    axisAssignDiv.style.display = 'none';
}

function finishSurface() {
    if (tempPoints.length < 3) {
        statusEl.textContent = 'Mindestens 3 Punkte benötigt!';
        return;
    }

    const plane = fitPlane(tempPoints);
    if (!plane) {
        statusEl.textContent = 'Fehler beim Berechnen der Fläche';
        return;
    }

    isSelecting = false;
    selectSurfaceBtn.style.background = '#4a9eff';
    doneSurfaceBtn.style.display = 'none';
    axisAssignDiv.style.display = 'block';
    statusEl.textContent = `Fläche fertig (${tempPoints.length} Punkte). Wähle eine Achse zu der die Fläche ausgerichtet werden soll.`;
}

function assignAxis(axis) {
    const plane = fitPlane(tempPoints);
    if (!plane) return;

    const colors = { x: 0xff4444, y: 0x44ff44, z: 0x4444ff };
    const axisNames = { x: 'X', y: 'Y', z: 'Z' };

    let avgDist = 0;
    tempPoints.forEach(p => avgDist += p.distanceTo(plane.centroid));
    avgDist /= tempPoints.length;
    const radius = Math.max(avgDist, 0.5);

    const planeGeom = new THREE.CircleGeometry(radius, 32);
    const planeMaterial = new THREE.MeshBasicMaterial({ color: colors[axis], side: THREE.DoubleSide, transparent: true, opacity: 0.5 });
    const planeMesh = new THREE.Mesh(planeGeom, planeMaterial);
    planeMesh.position.copy(plane.centroid);
    const zAxis = new THREE.Vector3(0, 0, 1);
    const quaternion = new THREE.Quaternion().setFromUnitVectors(zAxis, plane.normal);
    planeMesh.quaternion.copy(quaternion);
    planeMesh.raycast = () => {};
    mesh.add(planeMesh);

    definedAxes.push({
        axis: axis,
        points: [...tempPoints],
        normal: plane.normal,
        centroid: plane.centroid,
        planeMesh: planeMesh
    });

    tempPoints = [];
    tempPointMeshes.forEach(m => scene.remove(m));
    tempPointMeshes = [];
    tempPointLabels.forEach(l => scene.remove(l));
    tempPointLabels = [];
    axisAssignDiv.style.display = 'none';
    selectSurfaceBtn.style.background = '#4a9eff';

    updatePointDisplay();
    updateDefinedAxesDisplay();

    statusEl.textContent = `Fläche der ${axisNames[axis]}-Achse zugeordnet (Normale: ${plane.normal.x.toFixed(2)}, ${plane.normal.y.toFixed(2)}, ${plane.normal.z.toFixed(2)})`;

    alignBtn.disabled = definedAxes.length < 1;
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
            statusEl.textContent = 'Mesh geladen. Klicke auf "Fläche wählen" um Punkte für eine Fläche zu definieren.';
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
    if (!isSelecting || !mesh) return;

    const rect = renderer.domElement.getBoundingClientRect();
    mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(mouse, camera);
    const intersects = raycaster.intersectObject(mesh);

    if (intersects.length > 0) {
        const point = intersects[0].point.clone();
        addPoint(point);
    }
}

function addPoint(point) {
    tempPoints.push(point);

    const sphere = new THREE.Mesh(
        new THREE.SphereGeometry(0.05, 16, 16),
        new THREE.MeshBasicMaterial({ color: 0xff9900 })
    );
    sphere.position.copy(point);
    scene.add(sphere);
    tempPointMeshes.push(sphere);

    // Add number label
    const label = createNumberLabel(tempPoints.length, point);
    tempPointLabels.push(label);

    updatePointDisplay();

    statusEl.textContent = `${tempPoints.length} Punkte gewählt (mind. 3, dann "Fläche fertig" klicken)`;

    if (tempPoints.length >= 3) {
        doneSurfaceBtn.style.display = 'block';
        doneSurfaceBtn.style.background = '#ff9900';
    }
}

function createNumberLabel(number, position) {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const context = canvas.getContext('2d');
    context.fillStyle = 'rgba(255, 153, 0, 0.9)';
    context.beginPath();
    context.arc(64, 64, 56, 0, 2 * Math.PI);
    context.fill();
    context.strokeStyle = '#ffffff';
    context.lineWidth = 6;
    context.stroke();
    context.fillStyle = '#ffffff';
    context.font = 'bold 72px Arial';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(number.toString(), 64, 64);

    const texture = new THREE.CanvasTexture(canvas);
    const spriteMaterial = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false });
    const sprite = new THREE.Sprite(spriteMaterial);
    sprite.position.copy(position);
    sprite.position.y += 0.2;
    sprite.scale.set(0.5, 0.5, 1);
    scene.add(sprite);
    return sprite;
}

function removePoint(idx) {
    if (idx < 0 || idx >= tempPoints.length) return;

    // Remove point mesh and label from scene
    if (tempPointMeshes[idx]) {
        scene.remove(tempPointMeshes[idx]);
    }
    if (tempPointLabels[idx]) {
        scene.remove(tempPointLabels[idx]);
    }

    // Remove from arrays
    tempPoints.splice(idx, 1);
    tempPointMeshes.splice(idx, 1);
    tempPointLabels.splice(idx, 1);

    // Rebuild labels with correct numbers
    rebuildPointLabels();

    updatePointDisplay();

    // Update status
    const count = tempPoints.length;
    statusEl.textContent = `${count} Punkte gewählt (mind. 3, dann "Fläche fertig" klicken)`;

    if (count < 3) {
        doneSurfaceBtn.style.display = 'none';
    }
}

function rebuildPointLabels() {
    // Remove all existing labels
    tempPointLabels.forEach(label => scene.remove(label));
    tempPointLabels = [];

    // Create new labels with correct numbers
    tempPoints.forEach((point, idx) => {
        const label = createNumberLabel(idx + 1, point);
        tempPointLabels.push(label);
    });
}

function updatePointDisplay() {
    const el = document.getElementById('pointList');
    el.innerHTML = tempPoints.map((p, i) =>
        `<div class="point-item" style="color:#ff9900; display:flex; justify-content:space-between; align-items:center;">
            <span>P${i+1}: (${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)})</span>
            <button onclick="removePoint(${i})" style="width:auto; padding:2px 8px; background:#f44; font-size:11px; margin-left:5px;">X</button>
        </div>`
    ).join('') + (tempPoints.length >= 3 ? '<div style="color:#0f0;font-size:11px;">✓ Bereit für "Fläche fertig"</div>' : '');
}

function updateDefinedAxesDisplay() {
    const el = document.getElementById('definedAxes');
    const axisNames = { x: 'X', y: 'Y', z: 'Z' };
    const axisColors = { x: '#ff4444', y: '#44ff44', z: '#4444ff' };

    if (definedAxes.length === 0) {
        el.innerHTML = '';
        return;
    }

    el.innerHTML = '<h4 style="margin:10px 0 5px 0; color:#aaa;">Definierte Achsen (zum Bearbeiten anklicken):</h4>' +
        definedAxes.map((item, idx) => `
            <div class="defined-axis axis-${item.axis}">
                <div style="display:flex; justify-content:space-between; align-items:center;">
                    <strong style="color:${axisColors[item.axis]}; cursor:pointer; text-decoration:underline;" onclick="editAxis(${idx})" title="Klicken zum Bearbeiten">${axisNames[item.axis]}-Achse bearbeiten</strong>
                    <button onclick="removeAxis(${idx})" style="width:auto; padding:3px 10px; background:#f44; font-size:11px;">Entfernen</button>
                </div>
                <div style="font-size:11px; margin-top:3px;">${item.points.length} Punkte | Normale: (${item.normal.x.toFixed(2)}, ${item.normal.y.toFixed(2)}, ${item.normal.z.toFixed(2)})</div>
            </div>
        `).join('');
}

// Kabsch algorithm - optimal rotation aligning dirs to targets
// Uses a robust method that treats all axes equally
function alignAxes(dirs, targets) {
    if (dirs.length === 0) return new THREE.Quaternion();

    if (dirs.length === 1) {
        const axis = new THREE.Vector3().crossVectors(dirs[0], targets[0]);
        const angle = dirs[0].angleTo(targets[0]);
        return new THREE.Quaternion().setFromAxisAngle(axis, angle);
    }

    // Build orthonormal bases from source and target directions using Gram-Schmidt
    // This gives equal weight to both axes
    const u0 = dirs[0].clone().normalize();
    const u1 = dirs[1].clone().sub(u0.clone().multiplyScalar(dirs[1].dot(u0))).normalize();
    const u2 = new THREE.Vector3().crossVectors(u0, u1).normalize();

    const v0 = targets[0].clone().normalize();
    const v1 = targets[1].clone().sub(v0.clone().multiplyScalar(targets[1].dot(v0))).normalize();
    const v2 = new THREE.Vector3().crossVectors(v0, v1).normalize();

    // Build rotation matrix R = V * U^T (maps source basis to target basis)
    const R = new THREE.Matrix3();
    R.set(
        v0.x*u0.x + v1.x*u1.x + v2.x*u2.x,
        v0.x*u0.y + v1.x*u1.y + v2.x*u2.y,
        v0.x*u0.z + v1.x*u1.z + v2.x*u2.z,
        v0.y*u0.x + v1.y*u1.x + v2.y*u2.x,
        v0.y*u0.y + v1.y*u1.y + v2.y*u2.y,
        v0.y*u0.z + v1.y*u1.z + v2.y*u2.z,
        v0.z*u0.x + v1.z*u1.x + v2.z*u2.x,
        v0.z*u0.y + v1.z*u1.y + v2.z*u2.y,
        v0.z*u0.z + v1.z*u1.z + v2.z*u2.z
    );

    // Ensure proper rotation (det > 0)
    if (R.determinant() < 0) {
        R.elements[2] *= -1;
        R.elements[5] *= -1;
        R.elements[8] *= -1;
    }

    return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().setFromMatrix3(R));
}

function alignMesh() {
    if (definedAxes.length < 1) return;

    const xAxis = definedAxes.find(a => a.axis === 'x');
    const yAxis = definedAxes.find(a => a.axis === 'y');
    const zAxis = definedAxes.find(a => a.axis === 'z');

    const dirs = [];
    const targets = [];

    if (xAxis) {
        dirs.push(xAxis.normal.clone().normalize());
        targets.push(new THREE.Vector3(1, 0, 0));
    }
    if (yAxis) {
        dirs.push(yAxis.normal.clone().normalize());
        targets.push(new THREE.Vector3(0, 1, 0));
    }
    if (zAxis) {
        dirs.push(zAxis.normal.clone().normalize());
        targets.push(new THREE.Vector3(0, 0, 1));
    }

    const quat = alignAxes(dirs, targets);
    const euler = new THREE.Euler().setFromQuaternion(quat);

    alignmentRotation.x = euler.x;
    alignmentRotation.y = euler.y;
    alignmentRotation.z = euler.z;

    // Calculate position offset to keep the surface at the same place
    if (definedAxes.length > 0) {
        const referenceAxis = definedAxes[0];
        const centroid = referenceAxis.centroid;
        const alignmentQuat = new THREE.Quaternion().setFromEuler(euler);
        const transformedCentroid = centroid.clone().applyQuaternion(alignmentQuat);
        alignmentPosition.x = centroid.x - transformedCentroid.x;
        alignmentPosition.y = centroid.y - transformedCentroid.y;
        alignmentPosition.z = centroid.z - transformedCentroid.z;
    } else {
        alignmentPosition.x = 0;
        alignmentPosition.y = 0;
        alignmentPosition.z = 0;
    }

    // NEW: Position mesh on ground (y=0) using bounding box
    const tempGeom = mesh.geometry.clone();
    tempGeom.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(quat));
    tempGeom.computeBoundingBox();
    alignmentPosition.y += -tempGeom.boundingBox.min.y;

    mesh.material = new THREE.MeshPhongMaterial({ color: 0x00aaff, specular: 0x111111, shininess: 30 });
    if (!scene.children.includes(mesh)) scene.add(mesh);

    document.getElementById('exportSection').style.display = 'block';
    document.getElementById('transformSection').style.display = 'block';
    statusEl.textContent = 'Mesh ausgerichtet! Du kannst es nun exportieren oder transformieren.';

    resetTransform();
}

window.removeAxis = function(idx) {
    const item = definedAxes[idx];
    if (item && item.planeMesh) {
        mesh.remove(item.planeMesh);
    }
    definedAxes.splice(idx, 1);
    updateDefinedAxesDisplay();
    alignBtn.disabled = definedAxes.length < 2;
};

// Make removePoint and editAxis available globally for onclick handlers
window.removePoint = removePoint;
window.editAxis = editAxis;

function editAxis(idx) {
    const item = definedAxes[idx];
    if (!item) return;

    // Remove plane mesh from mesh
    if (item.planeMesh) {
        mesh.remove(item.planeMesh);
    }

    // Restore points to tempPoints
    tempPoints = [...item.points];

    // Recreate point meshes
    tempPointMeshes = [];
    tempPointLabels = [];
    tempPoints.forEach((point, i) => {
        const sphere = new THREE.Mesh(
            new THREE.SphereGeometry(0.05, 16, 16),
            new THREE.MeshBasicMaterial({ color: 0xff9900 })
        );
        sphere.position.copy(point);
        scene.add(sphere);
        tempPointMeshes.push(sphere);

        // Recreate label
        const label = createNumberLabel(i + 1, point);
        tempPointLabels.push(label);
    });

    // Remove axis from definedAxes
    definedAxes.splice(idx, 1);

    // Enter selection mode
    isSelecting = true;
    selectSurfaceBtn.style.background = '#ff9900';
    doneSurfaceBtn.style.display = tempPoints.length >= 3 ? 'block' : 'none';
    if (tempPoints.length >= 3) {
        doneSurfaceBtn.style.background = '#ff9900';
    }
    axisAssignDiv.style.display = 'none';

    // Update displays
    updatePointDisplay();
    updateDefinedAxesDisplay();

    alignBtn.disabled = definedAxes.length < 1;

    statusEl.textContent = `Achse bearbeiten: ${tempPoints.length} Punkte geladen. Klicke auf das Mesh um weitere Punkte hinzuzufügen oder "Fläche fertig" um fortzufahren.`;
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
    isSelecting = false;
    tempPoints = [];
    tempPointMeshes.forEach(m => scene.remove(m));
    tempPointMeshes = [];
    tempPointLabels.forEach(l => scene.remove(l));
    tempPointLabels = [];

    definedAxes.forEach(item => {
        if (item.planeMesh) mesh.remove(item.planeMesh);
    });
    definedAxes = [];

    updatePointDisplay();
    updateDefinedAxesDisplay();

    alignBtn.disabled = true;
    selectSurfaceBtn.style.background = '#4a9eff';
    doneSurfaceBtn.style.display = 'none';
    axisAssignDiv.style.display = 'none';
    document.getElementById('transformSection').style.display = 'none';
    statusEl.textContent = 'Auswahl zurückgesetzt. Wähle neue Punkte.';

    alignmentRotation.x = 0;
    alignmentRotation.y = 0;
    alignmentRotation.z = 0;
    alignmentPosition.x = 0;
    alignmentPosition.y = 0;
    alignmentPosition.z = 0;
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

function setCameraView(view) {
    if (!mesh) return;

    const box = new THREE.Box3().setFromObject(mesh);
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z);
    const distance = maxDim * 1.5;

    switch(view) {
        case 'front':
            camera.position.set(center.x, center.y, center.z + distance);
            break;
        case 'back':
            camera.position.set(center.x, center.y, center.z - distance);
            break;
        case 'right':
            camera.position.set(center.x + distance, center.y, center.z);
            break;
        case 'left':
            camera.position.set(center.x - distance, center.y, center.z);
            break;
        case 'top':
            camera.position.set(center.x, center.y + distance, center.z);
            break;
        case 'bottom':
            camera.position.set(center.x, center.y - distance, center.z);
            break;
    }

    camera.lookAt(center);
    controls.target.copy(center);
    controls.update();

    document.querySelectorAll('.cam-btn').forEach(btn => btn.classList.remove('active'));
    document.querySelector(`.cam-btn[data-view="${view}"]`).classList.add('active');
}
