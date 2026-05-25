(() => {
const { getClientFlow, formatAmount } = window.COMPLIANCE_API;

const THREE_URL = "./vendor/three.module.js";
const ORBIT_CONTROLS_URL = "./vendor/OrbitControls.js";

const state = {
    THREE: null,
    OrbitControls: null,
    renderer: null,
    scene: null,
    camera: null,
    controls: null,
    raycaster: null,
    pointer: null,
    graphGroup: null,
    nodeObjects: new Map(),
    interactiveObjects: [],
    selectedObject: null,
    data: null,
    animationFrame: null
};

const elements = {
    host: document.getElementById("flowCanvasHost"),
    status: document.getElementById("flowSceneStatus"),
    input: document.getElementById("flowClientInput"),
    limit: document.getElementById("flowLimit"),
    build: document.getElementById("flowBuildButton"),
    reset: document.getElementById("flowResetView"),
    timeline: document.getElementById("flowTimeline"),
    detailTitle: document.getElementById("flowDetailTitle"),
    detailBody: document.getElementById("flowDetailBody"),
    operationCount: document.getElementById("flowOperationCount"),
    nodeCount: document.getElementById("flowNodeCount"),
    totalOut: document.getElementById("flowTotalOut"),
    totalIn: document.getElementById("flowTotalIn"),
    period: document.getElementById("flowPeriod")
};

function escapeHtml(value) {
    return String(value ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;");
}

function nodeColor(type, focus = false) {
    if (focus || type === "client") {
        return 0xb42318;
    }
    if (type === "operation") {
        return 0xc05621;
    }
    if (type === "account") {
        return 0x5b5f66;
    }
    return 0x047481;
}

function linkColor(type) {
    if (type === "money") {
        return 0x138a5e;
    }
    if (type === "chronology") {
        return 0xd9901a;
    }
    return 0x9aa2ad;
}

function directionLabel(direction) {
    const labels = {
        OUT: "исходящая",
        IN: "входящая",
        LINKED: "связанная",
        PARTICIPATION: "участие"
    };
    return labels[direction] || direction || "-";
}

function setStatus(message, visible = true) {
    elements.status.textContent = message;
    elements.status.hidden = !visible;
}

async function loadThree() {
    const [threeModule, controlsModule] = await Promise.all([
        import(THREE_URL),
        import(ORBIT_CONTROLS_URL)
    ]);
    state.THREE = threeModule;
    state.OrbitControls = controlsModule.OrbitControls;
}

function initScene() {
    const THREE = state.THREE;
    state.scene = new THREE.Scene();
    state.scene.background = new THREE.Color(0xf6f7f9);
    state.camera = new THREE.PerspectiveCamera(48, 1, 0.1, 2000);
    state.camera.position.set(0, 7, 17);

    state.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    state.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    state.renderer.outputColorSpace = THREE.SRGBColorSpace;
    elements.host.appendChild(state.renderer.domElement);

    state.controls = new state.OrbitControls(state.camera, state.renderer.domElement);
    state.controls.enableDamping = true;
    state.controls.dampingFactor = 0.08;
    state.controls.screenSpacePanning = true;
    state.controls.minDistance = 4;
    state.controls.maxDistance = 90;

    state.raycaster = new THREE.Raycaster();
    state.pointer = new THREE.Vector2();
    state.graphGroup = new THREE.Group();
    state.scene.add(state.graphGroup);

    const ambient = new THREE.AmbientLight(0xffffff, 0.72);
    const key = new THREE.DirectionalLight(0xffffff, 0.9);
    key.position.set(8, 14, 10);
    state.scene.add(ambient, key);

    const grid = new THREE.GridHelper(80, 40, 0xd7dce2, 0xe7ebef);
    grid.position.y = -3.4;
    state.scene.add(grid);

    resizeScene();
    window.addEventListener("resize", resizeScene);
    state.renderer.domElement.addEventListener("pointerdown", handlePointerDown);
    animate();
}

function resizeScene() {
    if (!state.renderer) {
        return;
    }
    const rect = elements.host.getBoundingClientRect();
    const width = Math.max(320, rect.width);
    const height = Math.max(360, rect.height);
    state.camera.aspect = width / height;
    state.camera.updateProjectionMatrix();
    state.renderer.setSize(width, height, false);
}

function animate() {
    state.animationFrame = requestAnimationFrame(animate);
    state.controls?.update();
    state.renderer?.render(state.scene, state.camera);
}

function clearGraph() {
    state.nodeObjects.clear();
    state.interactiveObjects = [];
    while (state.graphGroup.children.length) {
        const child = state.graphGroup.children.pop();
        disposeObject(child);
    }
}

function disposeObject(object) {
    object.traverse((child) => {
        if (child.geometry) {
            child.geometry.dispose();
        }
        if (child.material) {
            if (Array.isArray(child.material)) {
                child.material.forEach((material) => material.dispose());
            } else {
                child.material.dispose();
            }
        }
    });
}

function renderGraph(data) {
    const THREE = state.THREE;
    clearGraph();
    state.data = data;

    if (!data.nodes?.length) {
        setStatus("По клиенту не найдены операции для построения графа.");
        return;
    }

    const layout = computeLayout(data);
    const operationGeometry = new THREE.BoxGeometry(0.9, 0.46, 0.9);
    const participantGeometry = new THREE.IcosahedronGeometry(0.44, 2);
    const accountGeometry = new THREE.CylinderGeometry(0.36, 0.36, 0.28, 32);

    for (const node of data.nodes) {
        const position = layout.get(node.id) || new THREE.Vector3(0, 0, 0);
        const color = nodeColor(node.type, node.focus);
        const material = new THREE.MeshStandardMaterial({
            color,
            roughness: 0.42,
            metalness: node.type === "operation" ? 0.18 : 0.04
        });
        const geometry = node.type === "operation" ? operationGeometry : node.type === "account" ? accountGeometry : participantGeometry;
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.copy(position);
        mesh.userData = { type: "node", node };
        if (node.type === "account") {
            mesh.rotation.z = Math.PI / 2;
        }
        mesh.add(makeTextSprite(nodeLabel(node), color));
        state.graphGroup.add(mesh);
        state.nodeObjects.set(node.id, mesh);
        state.interactiveObjects.push(mesh);
    }

    for (const link of data.links || []) {
        const source = state.nodeObjects.get(link.source);
        const target = state.nodeObjects.get(link.target);
        if (!source || !target) {
            continue;
        }
        const linkObject = createLink(source.position, target.position, link);
        state.graphGroup.add(linkObject);
    }

    frameGraph();
    setStatus("", false);
}

function nodeLabel(node) {
    if (node.type === "operation") {
        return String(node.label || "Операция").replace("Операция ", "");
    }
    return node.label || "-";
}

function computeLayout(data) {
    const THREE = state.THREE;
    const layout = new Map();
    const operations = data.operations || [];
    const operationY = new Map();
    const center = (operations.length - 1) / 2;
    const rowGap = 3.25;

    operations.forEach((operation, index) => {
        const y = (center - index) * rowGap;
        const operationId = `operation:${operation.id}`;
        operationY.set(operationId, y);
        layout.set(operationId, new THREE.Vector3(0, y, 0));
    });

    const linkedOperationIds = new Map();
    for (const node of data.nodes || []) {
        linkedOperationIds.set(node.id, new Set());
    }
    for (const link of data.links || []) {
        if (operationY.has(link.source) && linkedOperationIds.has(link.target)) {
            linkedOperationIds.get(link.target).add(link.source);
        }
        if (operationY.has(link.target) && linkedOperationIds.has(link.source)) {
            linkedOperationIds.get(link.source).add(link.target);
        }
    }

    for (const node of data.nodes || []) {
        if (layout.has(node.id)) {
            continue;
        }
        const connected = [...(linkedOperationIds.get(node.id) || [])];
        const y = connected.length
            ? connected.reduce((sum, id) => sum + (operationY.get(id) || 0), 0) / connected.length
            : stableHash(node.id, -center * rowGap, center * rowGap);
        const z = stableHash(node.id + ":z", -1.4, 1.4);
        let x = 4.4;
        if (node.type === "client") {
            x = 0;
            layout.set(node.id, new THREE.Vector3(x, (center + 1.35) * rowGap, 0));
            continue;
        } else if (node.type === "account") {
            x = node.focus ? -3.2 : 2.9;
        } else if (node.type === "counterparty") {
            x = 4.7;
        }
        layout.set(node.id, new THREE.Vector3(x, y, z));
    }
    return layout;
}

function stableHash(value, min, max) {
    let hash = 0;
    for (const char of String(value)) {
        hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
    }
    return min + (hash / 0xffffffff) * (max - min);
}

function createLink(source, target, link) {
    const THREE = state.THREE;
    const group = new THREE.Group();
    const direction = new THREE.Vector3().subVectors(target, source);
    const length = direction.length();
    if (length < 0.01) {
        return group;
    }
    const normalized = direction.clone().normalize();
    const midpoint = new THREE.Vector3().addVectors(source, target).multiplyScalar(0.5);
    const radius = link.type === "money" ? 0.032 : link.type === "chronology" ? 0.018 : 0.01;
    const opacity = link.type === "account" ? 0.45 : 0.82;
    const material = new THREE.MeshStandardMaterial({
        color: linkColor(link.type),
        transparent: true,
        opacity,
        roughness: 0.55
    });
    const cylinder = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, 10), material);
    cylinder.position.copy(midpoint);
    cylinder.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normalized);
    group.add(cylinder);

    if (link.type === "money" || link.type === "chronology") {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(radius * 4.8, radius * 12, 18), material.clone());
        cone.position.copy(target).addScaledVector(normalized, -0.28);
        cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normalized);
        group.add(cone);
    }

    return group;
}

function makeTextSprite(text, color) {
    const THREE = state.THREE;
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    const label = String(text || "-").slice(0, 34);
    context.font = "700 28px Arial";
    const metrics = context.measureText(label);
    canvas.width = Math.ceil(metrics.width + 32);
    canvas.height = 54;
    context.font = "700 28px Arial";
    context.fillStyle = "rgba(255,255,255,0.92)";
    context.strokeStyle = `#${color.toString(16).padStart(6, "0")}`;
    context.lineWidth = 3;
    roundRect(context, 4, 7, canvas.width - 8, 38, 8);
    context.fill();
    context.stroke();
    context.fillStyle = "#1f232b";
    context.fillText(label, 16, 35);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true }));
    sprite.position.set(0, 0.72, 0);
    sprite.scale.set(canvas.width / 120, canvas.height / 120, 1);
    return sprite;
}

function roundRect(context, x, y, width, height, radius) {
    context.beginPath();
    context.moveTo(x + radius, y);
    context.lineTo(x + width - radius, y);
    context.quadraticCurveTo(x + width, y, x + width, y + radius);
    context.lineTo(x + width, y + height - radius);
    context.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
    context.lineTo(x + radius, y + height);
    context.quadraticCurveTo(x, y + height, x, y + height - radius);
    context.lineTo(x, y + radius);
    context.quadraticCurveTo(x, y, x + radius, y);
    context.closePath();
}

function frameGraph() {
    const nodes = [...state.nodeObjects.values()];
    if (!nodes.length) {
        return;
    }
    const box = new state.THREE.Box3().setFromObject(state.graphGroup);
    const center = box.getCenter(new state.THREE.Vector3());
    const size = box.getSize(new state.THREE.Vector3());
    const maxSize = Math.max(size.x, size.y, size.z, 8);
    state.controls.target.copy(center);
    state.camera.position.set(center.x, center.y, center.z + maxSize * 1.18 + 12);
    state.camera.lookAt(center);
    state.controls.update();
}

function handlePointerDown(event) {
    const rect = state.renderer.domElement.getBoundingClientRect();
    state.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    state.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    state.raycaster.setFromCamera(state.pointer, state.camera);
    const intersections = state.raycaster.intersectObjects(state.interactiveObjects, false);
    if (intersections.length) {
        selectObject(intersections[0].object);
    }
}

function selectObject(object) {
    if (state.selectedObject) {
        state.selectedObject.scale.setScalar(1);
        state.selectedObject.material.emissive?.setHex(0x000000);
    }
    state.selectedObject = object;
    object.scale.setScalar(1.22);
    object.material.emissive?.setHex(0x222222);
    renderNodeDetails(object.userData.node);
}

function focusNode(nodeId) {
    const object = state.nodeObjects.get(nodeId);
    if (!object) {
        return;
    }
    selectObject(object);
    state.controls.target.copy(object.position);
    state.camera.position.copy(object.position).add(new state.THREE.Vector3(0, 4.2, 8.2));
    state.controls.update();
}

function renderNodeDetails(node) {
    const operation = node.type === "operation"
        ? state.data.operations.find((item) => `operation:${item.id}` === node.id)
        : null;
    elements.detailTitle.textContent = node.label || "-";
    if (operation) {
        elements.detailBody.innerHTML = `
            <dl class="flow-detail-grid">
                <div><dt>Дата</dt><dd>${escapeHtml(operation.date)}</dd></div>
                <div><dt>Сумма</dt><dd>${formatAmount(operation.amount)} ${escapeHtml(operation.currency)}</dd></div>
                <div><dt>Тип</dt><dd>${escapeHtml(operation.method)}</dd></div>
                <div><dt>Направление</dt><dd>${directionLabel(operation.direction)}</dd></div>
                <div><dt>Отправитель</dt><dd>${escapeHtml(operation.sender || "-")}</dd></div>
                <div><dt>Получатель</dt><dd>${escapeHtml(operation.receiver || "-")}</dd></div>
                <div class="wide"><dt>Назначение</dt><dd>${escapeHtml(operation.purpose || "-")}</dd></div>
            </dl>
            <h4>Участники</h4>
            <div class="flow-member-list">
                ${(operation.members || []).map((member) => `
                    <div>
                        <strong>${escapeHtml(member.name || "-")}</strong>
                        <span>${escapeHtml(member.clientid || "-")} · роль ${escapeHtml(member.clientrole || "-")} · ${escapeHtml(member.account || "-")}</span>
                    </div>
                `).join("") || '<p class="empty-state-text">Участники не найдены.</p>'}
            </div>
        `;
        return;
    }
    elements.detailBody.innerHTML = `
        <dl class="flow-detail-grid">
            <div><dt>Тип узла</dt><dd>${nodeTypeLabel(node.type)}</dd></div>
            <div><dt>Описание</dt><dd>${escapeHtml(node.subtitle || "-")}</dd></div>
        </dl>
        ${renderRawPreview(node.raw)}
    `;
}

function nodeTypeLabel(type) {
    const labels = {
        client: "клиент",
        counterparty: "контрагент",
        account: "счет",
        operation: "операция"
    };
    return labels[type] || type || "-";
}

function renderRawPreview(raw = {}) {
    const fields = ["clientid", "client_card_id", "account", "bankname", "countrycode", "clientrole", "operation_id"]
        .filter((field) => raw[field] !== null && raw[field] !== undefined && raw[field] !== "");
    if (!fields.length) {
        return "";
    }
    return `
        <h4>Данные</h4>
        <dl class="flow-detail-grid">
            ${fields.map((field) => `<div><dt>${escapeHtml(field)}</dt><dd>${escapeHtml(raw[field])}</dd></div>`).join("")}
        </dl>
    `;
}

function renderTimeline(data) {
    const items = data.timeline || [];
    elements.timeline.innerHTML = items.length
        ? items.map((item) => `
            <button type="button" class="flow-timeline-item" data-node-id="${escapeHtml(item.nodeId)}">
                <span>${escapeHtml(item.index)}</span>
                <strong>${formatAmount(item.amount)} ${escapeHtml(item.currency)}</strong>
                <small>${escapeHtml(item.date || "-")} · ${directionLabel(item.direction)} · ${escapeHtml(item.method || "-")}</small>
            </button>
        `).join("")
        : '<p class="empty-state-text">Операции по клиенту не найдены.</p>';

    elements.timeline.querySelectorAll("[data-node-id]").forEach((button) => {
        button.addEventListener("click", () => focusNode(button.dataset.nodeId));
    });
}

function renderSummary(data) {
    const summary = data.summary || {};
    elements.operationCount.textContent = summary.operationCount || 0;
    elements.nodeCount.textContent = summary.nodeCount || 0;
    elements.totalOut.textContent = formatAmount(summary.totalOut || 0);
    elements.totalIn.textContent = formatAmount(summary.totalIn || 0);
    elements.period.textContent = summary.firstOperationDate
        ? `${summary.firstOperationDate} - ${summary.lastOperationDate || summary.firstOperationDate}`
        : "период не выбран";
}

async function loadFlow() {
    const clientId = elements.input.value.trim();
    if (!clientId) {
        setStatus("Укажите клиента для построения хронологии.");
        return;
    }

    setStatus("Загрузка операций и построение графа...");
    elements.build.disabled = true;
    try {
        const data = await getClientFlow({
            clientId,
            limit: elements.limit.value,
            includeLinked: false
        });
        renderSummary(data);
        renderTimeline(data);
        renderGraph(data);
        elements.detailTitle.textContent = "Элемент не выбран";
        elements.detailBody.innerHTML = '<p class="empty-state-text">Выберите узел на 3D-полотне или операцию в хронологии.</p>';
    } catch (error) {
        setStatus(`Ошибка: ${error.message}`);
    } finally {
        elements.build.disabled = false;
    }
}

function bindEvents() {
    elements.build.addEventListener("click", loadFlow);
    elements.reset.addEventListener("click", frameGraph);
    elements.input.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
            event.preventDefault();
            loadFlow();
        }
    });
}

async function init() {
    bindEvents();
    try {
        await loadThree();
        initScene();
        await loadFlow();
    } catch (error) {
        setStatus(`3D-сцена не загрузилась: ${error.message}`);
    }
}

init();
})();
