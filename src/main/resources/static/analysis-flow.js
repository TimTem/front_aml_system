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
    return 0x047481;
}

function linkColor(type) {
    if (type === "money") {
        return 0x138a5e;
    }
    return 0x9aa2ad;
}

function directionLabel(direction) {
    const labels = {
        OUT: "исходящая",
        IN: "входящая",
        LINKED: "продолжение пути",
        PARTICIPATION: "участие"
    };
    return labels[direction] || direction || "-";
}

function roleLabel(role) {
    const labels = {
        1: "отправитель",
        2: "получатель"
    };
    return labels[Number(role)] || "участник";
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
    state.camera.position.set(0, 0, 24);

    state.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    state.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    state.renderer.outputColorSpace = THREE.SRGBColorSpace;
    elements.host.appendChild(state.renderer.domElement);

    state.controls = new state.OrbitControls(state.camera, state.renderer.domElement);
    state.controls.enableDamping = true;
    state.controls.dampingFactor = 0.08;
    state.controls.screenSpacePanning = true;
    state.controls.minDistance = 5;
    state.controls.maxDistance = 120;

    state.raycaster = new THREE.Raycaster();
    state.pointer = new THREE.Vector2();
    state.graphGroup = new THREE.Group();
    state.scene.add(state.graphGroup);

    const ambient = new THREE.AmbientLight(0xffffff, 0.76);
    const key = new THREE.DirectionalLight(0xffffff, 0.9);
    key.position.set(8, 12, 12);
    state.scene.add(ambient, key);

    const grid = new THREE.GridHelper(100, 50, 0xd7dce2, 0xe7ebef);
    grid.rotation.x = Math.PI / 2;
    grid.position.z = -2.4;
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
        setStatus("По указанному ИИН не найдены операции для построения пути денег.");
        return;
    }

    const layout = computeLayout(data);
    const operationGeometry = new THREE.BoxGeometry(1.7, 0.58, 0.44);
    const participantGeometry = new THREE.SphereGeometry(0.46, 32, 20);

    for (const node of data.nodes) {
        const position = layout.get(node.id) || new THREE.Vector3(0, 0, 0);
        const color = nodeColor(node.type, node.focus);
        const material = new THREE.MeshStandardMaterial({
            color,
            roughness: 0.43,
            metalness: node.type === "operation" ? 0.16 : 0.04
        });
        const geometry = node.type === "operation" ? operationGeometry : participantGeometry;
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.copy(position);
        mesh.userData = { type: "node", node };
        mesh.add(makeTextSprite(nodeLabel(node), color, node.type));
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
    const nodes = data.nodes || [];
    const maxRow = Math.max(0, ...nodes.map((node) => numeric(node.row, 0)));
    const rowCenter = maxRow / 2;
    const slotCounters = new Map();

    for (const node of nodes) {
        const level = numeric(node.level, 0);
        const row = numeric(node.row, 0);
        const slotKey = `${level}:${row}`;
        const slotIndex = slotCounters.get(slotKey) || 0;
        slotCounters.set(slotKey, slotIndex + 1);

        const x = level * 3.9;
        const y = (rowCenter - row) * 2.55;
        const z = slotZ(slotIndex) + stableHash(node.id + ":z", -0.18, 0.18);
        layout.set(node.id, new THREE.Vector3(x, y, z));
    }

    return layout;
}

function numeric(value, fallback) {
    const number = Number(value);
    return Number.isFinite(number) ? number : fallback;
}

function slotZ(index) {
    if (index === 0) {
        return 0;
    }
    const side = index % 2 === 0 ? -1 : 1;
    return side * Math.ceil(index / 2) * 0.95;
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
    const radius = link.type === "money" ? 0.035 : 0.018;
    const material = new THREE.MeshStandardMaterial({
        color: linkColor(link.type),
        transparent: true,
        opacity: link.type === "money" ? 0.84 : 0.48,
        roughness: 0.55
    });
    const cylinder = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, 12), material);
    cylinder.position.copy(midpoint);
    cylinder.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normalized);
    group.add(cylinder);

    const cone = new THREE.Mesh(new THREE.ConeGeometry(radius * 4.8, radius * 12, 18), material.clone());
    cone.position.copy(target).addScaledVector(normalized, -0.36);
    cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normalized);
    group.add(cone);

    return group;
}

function makeTextSprite(text, color, type) {
    const THREE = state.THREE;
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    const label = String(text || "-").slice(0, type === "operation" ? 26 : 32);
    context.font = "700 26px Arial";
    const metrics = context.measureText(label);
    canvas.width = Math.ceil(metrics.width + 34);
    canvas.height = 54;
    context.font = "700 26px Arial";
    context.fillStyle = "rgba(255,255,255,0.94)";
    context.strokeStyle = `#${color.toString(16).padStart(6, "0")}`;
    context.lineWidth = 3;
    roundRect(context, 4, 7, canvas.width - 8, 38, 8);
    context.fill();
    context.stroke();
    context.fillStyle = "#1f232b";
    context.fillText(label, 17, 35);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true }));
    sprite.position.set(0, type === "operation" ? 0.62 : 0.76, 0);
    sprite.scale.set(canvas.width / 118, canvas.height / 118, 1);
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
    state.camera.position.set(center.x, center.y, center.z + maxSize * 1.04 + 10);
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
    object.scale.setScalar(1.2);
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
    state.camera.position.copy(object.position).add(new state.THREE.Vector3(0, 0, 8.2));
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
            <h4>Участники операции</h4>
            <div class="flow-member-list">
                ${(operation.members || []).map((member) => `
                    <div>
                        <strong>${escapeHtml(member.name || member.clientid || "-")}</strong>
                        <span>${escapeHtml(member.clientid || member.client_card_id || "-")} · ${roleLabel(member.clientrole)} · ${escapeHtml(member.countrycode || "-")}</span>
                    </div>
                `).join("") || '<p class="empty-state-text">Участники не найдены.</p>'}
            </div>
        `;
        return;
    }
    elements.detailBody.innerHTML = `
        <dl class="flow-detail-grid">
            <div><dt>Тип узла</dt><dd>${nodeTypeLabel(node.type)}</dd></div>
            <div><dt>Идентификатор</dt><dd>${escapeHtml(node.raw?.clientid || node.raw?.client_card_id || "-")}</dd></div>
            <div><dt>Страна</dt><dd>${escapeHtml(node.raw?.countrycode || "-")}</dd></div>
            <div><dt>Банк</dt><dd>${escapeHtml(node.raw?.bankname || "-")}</dd></div>
        </dl>
        ${renderRawPreview(node.raw)}
    `;
}

function nodeTypeLabel(type) {
    const labels = {
        client: "исходный клиент",
        participant: "участник",
        operation: "операция"
    };
    return labels[type] || type || "-";
}

function renderRawPreview(raw = {}) {
    const fields = ["clientid", "client_card_id", "bsclientid", "countrycode", "bankname", "clientrole", "operation_id"]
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
                <small>${escapeHtml(item.date || "-")} · ${escapeHtml(item.method || "-")}</small>
                <em>${escapeHtml(item.sender || "-")} -> ${escapeHtml(item.receiver || "-")}</em>
            </button>
        `).join("")
        : '<p class="empty-state-text">Для указанного ИИН не найдена цепочка исходящих операций.</p>';

    elements.timeline.querySelectorAll("[data-node-id]").forEach((button) => {
        button.addEventListener("click", () => focusNode(button.dataset.nodeId));
    });
}

function renderSummary(data) {
    const summary = data.summary || {};
    elements.operationCount.textContent = summary.operationCount || 0;
    elements.nodeCount.textContent = summary.participantCount || 0;
    elements.totalOut.textContent = formatAmount(summary.totalOut || 0);
    elements.totalIn.textContent = formatAmount(summary.totalIn || 0);
    elements.period.textContent = summary.firstOperationDate
        ? `${summary.firstOperationDate} - ${summary.lastOperationDate || summary.firstOperationDate}`
        : "период не выбран";
}

async function loadFlow() {
    const clientId = elements.input.value.trim();
    if (!clientId) {
        setStatus("Укажите ИИН/БИН или идентификатор клиента для построения пути денег.");
        return;
    }

    setStatus("Загрузка операций и построение пути денежных средств...");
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
        elements.detailBody.innerHTML = '<p class="empty-state-text">Выберите элемент на 3D-полотне.</p>';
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
