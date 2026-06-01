(() => {
const {
    getDetectedOperations,
    getDetectedDetail,
    archiveDetectedOperation,
    sendDetectedOperation,
    formatAmount
} = window.COMPLIANCE_API;

const tableBody = document.getElementById("detectedTableBody");
const detailTitle = document.getElementById("detectedDetailTitle");
const detailStatus = document.getElementById("detectedDetailStatus");
const detailContent = document.getElementById("detectedDetailContent");
const archiveButton = document.getElementById("detectedArchiveButton");
const sendButton = document.getElementById("detectedSendButton");
let detected = [];
let selectedDetectedId = null;

function inputValue(id) {
    return document.getElementById(id).value.trim();
}

function scenarioText(operation) {
    return [operation.p_criteriafirst, operation.p_criteriasecond, operation.p_criteriathird]
        .filter((item) => item !== null && item !== undefined && item !== "")
        .join(", ") || "-";
}

function riskBadge(risk) {
    if (!risk) {
        return '<span class="status-pill info">нет</span>';
    }
    const normalized = String(risk).toUpperCase();
    const tone = ["HIGH", "CRITICAL"].includes(normalized) ? "danger" : normalized === "MEDIUM" ? "warning" : "success";
    return `<span class="status-pill ${tone}">${risk}</span>`;
}

function kfmStatusValue(operation) {
    return Number(operation.p_sendtokfmbool ?? operation.send_to_kfm_bool ?? operation.sendToKfmBool ?? 0);
}

function kfmStatusText(value) {
    const labels = {
        1: "отправлено",
        2: "архив",
        3: "ошибка отправки"
    };
    return labels[value] || "ожидание";
}

function kfmStatusBadge(operation) {
    const value = kfmStatusValue(operation);
    const tone = value === 1 ? "success" : value === 2 ? "warning" : value === 3 ? "danger" : "info";
    return `<span class="status-pill ${tone}">${kfmStatusText(value)}</span>`;
}

function renderCounters() {
    document.getElementById("detectedTotal").textContent = detected.length;
    document.getElementById("detectedHighRisk").textContent = detected.filter((item) => ["HIGH", "CRITICAL"].includes(String(item.ai_risk_level || "").toUpperCase())).length;
    document.getElementById("detectedWithAi").textContent = detected.filter((item) => item.ai_comment).length;
    document.getElementById("detectedRelated").textContent = detected.filter((item) => String(item.p_operation_list || "").includes("|")).length;
}

function renderRows() {
    if (!detected.length) {
        tableBody.innerHTML = '<tr><td colspan="11" class="empty-table-cell">Выявленные операции не найдены.</td></tr>';
        return;
    }

    tableBody.innerHTML = detected.map((operation) => `
        <tr data-id="${operation.id}">
            <td>${escapeHtml(operation.id)}</td>
            <td>${escapeHtml(operation.detected_at || "-")}</td>
            <td><span class="cell-main"><span class="main-value">${escapeHtml(operation.p_bankoperationid || "-")}</span><span class="sub-value">BANKOPERATIONID</span></span></td>
            <td>${escapeHtml(operation.p_offlineoperationid || "-")}</td>
            <td>${escapeHtml(operation.p_operationdatetime || "-")}</td>
            <td>${escapeHtml(scenarioText(operation))}</td>
            <td>${kfmStatusBadge(operation)}</td>
            <td class="numeric-cell">${formatAmount(operation.p_baseamount)}</td>
            <td>${escapeHtml(operation.p_currencycode || "-")}</td>
            <td>${escapeHtml(operation.p_suspicioustypecode || "-")}</td>
            <td>${riskBadge(operation.ai_risk_level)}</td>
        </tr>
    `).join("");

    tableBody.querySelectorAll("tr[data-id]").forEach((row) => {
        row.addEventListener("click", () => openDetail(row.dataset.id));
    });
}

async function loadDetected() {
    tableBody.innerHTML = '<tr><td colspan="11" class="empty-table-cell">Загрузка выявленных операций...</td></tr>';
    try {
        const payload = await getDetectedOperations({
            dateFrom: inputValue("detectedDateFrom"),
            dateTo: inputValue("detectedDateTo"),
            scenarioCode: inputValue("detectedScenarioCode"),
            status: inputValue("detectedStatus"),
            client: inputValue("detectedClient"),
            operationId: inputValue("detectedOperationId")
        });
        detected = payload.operations || [];
        renderCounters();
        renderRows();
    } catch (error) {
        tableBody.innerHTML = `<tr><td colspan="11" class="empty-table-cell">Ошибка загрузки: ${error.message}</td></tr>`;
    }
}

async function openDetail(id) {
    selectedDetectedId = id;
    setCardButtonsDisabled(true);
    detailTitle.textContent = `Выявленная операция #${id}`;
    detailStatus.textContent = "загрузка";
    detailStatus.className = "status-pill warning";
    detailContent.innerHTML = '<div class="empty-table-cell">Загрузка карточки...</div>';
    try {
        const detail = await getDetectedDetail(id);
        renderDetail(detail);
    } catch (error) {
        detailStatus.textContent = "ошибка";
        detailStatus.className = "status-pill danger";
        detailContent.innerHTML = `<div class="empty-table-cell">Ошибка загрузки карточки: ${error.message}</div>`;
    }
}

function renderDetail(detail) {
    const operation = detail.operation || {};
    const ai = (detail.aiReviews || [])[0] || {};
    const status = kfmStatusValue(operation);
    detailStatus.textContent = kfmStatusText(status);
    detailStatus.className = `status-pill ${status === 1 ? "success" : status === 2 ? "warning" : status === 3 ? "danger" : "info"}`;
    selectedDetectedId = operation.id;
    setCardActions(operation);

    detailContent.innerHTML = `
        <div class="detail-block">
            <h3>Операция</h3>
            <dl class="field-grid compact">
                ${field("ID", operation.id)}
                ${field("№ операции", operation.p_bankoperationid)}
                ${field("Offline ID", operation.p_offlineoperationid)}
                ${field("Дата операции", operation.p_operationdatetime)}
                ${field("Сценарии", scenarioText(operation))}
                ${field("Сумма", `${formatAmount(operation.p_baseamount)} ${operation.p_currencycode || ""}`)}
            </dl>
            <h3>Комментарий алгоритма</h3>
            <pre class="comment-box">${escapeHtml(operation.p_operationextrainfo || "Комментарий алгоритма отсутствует.")}</pre>
            <h3>Связанные операции</h3>
            <div class="related-mini-list">${relatedHtml(detail.relatedOperations || [])}</div>
        </div>
        <div class="detail-block">
            <h3>Участники</h3>
            <div class="members-mini-list">${membersHtml(detail.members || [])}</div>
            <h3>ИИ-проверка</h3>
            <dl class="field-grid compact">
                ${field("Риск", ai.risk_level || "нет")}
                ${field("Статус ИИ", ai.status || "нет")}
            </dl>
            <pre class="comment-box">${escapeHtml(ai.comment || "Комментарий ИИ отсутствует.")}</pre>
            <pre class="comment-box">${escapeHtml(ai.recommendation || "Рекомендация ИИ отсутствует.")}</pre>
        </div>
    `;
}

async function runAction(id, action) {
    if (!id) {
        return;
    }
    const isArchive = action === "archive";
    detailTitle.textContent = `Выявленная операция #${id}`;
    detailStatus.textContent = isArchive ? "перенос в архив" : "отправка";
    detailStatus.className = "status-pill warning";
    setCardButtonsDisabled(true);
    try {
        const result = isArchive
            ? await archiveDetectedOperation(id)
            : await sendDetectedOperation(id);
        detailStatus.textContent = kfmStatusText(Number(result.send_to_kfm_bool));
        detailStatus.className = Number(result.send_to_kfm_bool) === 1 ? "status-pill success" : "status-pill warning";
        await loadDetected();
        await openDetail(id);
    } catch (error) {
        detailStatus.textContent = "ошибка отправки";
        detailStatus.className = "status-pill danger";
        detailContent.innerHTML = `<div class="empty-table-cell">${escapeHtml(error.message)}</div>`;
        await loadDetected();
        setCardActions({ id, p_sendtokfmbool: 3 });
    }
}

function setCardActions(operation) {
    const id = operation?.id || selectedDetectedId;
    archiveButton.dataset.id = id || "";
    sendButton.dataset.id = id || "";
    const status = operation ? kfmStatusValue(operation) : null;
    archiveButton.disabled = !id || status === 2;
    sendButton.disabled = !id || status === 1;
}

function setCardButtonsDisabled(disabled) {
    archiveButton.disabled = disabled;
    sendButton.disabled = disabled;
}

function field(label, value) {
    return `<div><dt>${label}</dt><dd>${escapeHtml(value ?? "-")}</dd></div>`;
}

function membersHtml(members) {
    if (!members.length) {
        return '<div class="mini-item"><strong>Нет участников</strong><span>tb_susp_members пуст для этой операции</span></div>';
    }
    return members.map((member) => `
        <div class="mini-item">
            <strong>${escapeHtml(member.p_name || member.p_clientid || "-")}</strong>
            <span>clientId: ${escapeHtml(member.p_clientid || "-")} · роль: ${escapeHtml(member.p_clientrole || "-")} · банк: ${escapeHtml(member.p_bankname || member.p_bank || "-")}</span>
        </div>
    `).join("");
}

function relatedHtml(relatedOperations) {
    if (!relatedOperations.length) {
        return '<div class="mini-item"><strong>Нет связанных операций</strong><span>p_operation_list пуст или операции не найдены</span></div>';
    }
    return relatedOperations.map((item) => {
        const operation = item.operation || {};
        return `
            <div class="mini-item">
                <strong>${escapeHtml(operation.bankoperationid || operation.p_bankoperationid || operation.id || "-")}</strong>
                <span>${escapeHtml(operation.operationdatetime || operation.p_operationdatetime || "-")} · ${formatAmount(operation.baseamount || operation.p_baseamount)} ${escapeHtml(operation.currencycode || operation.p_currencycode || "")}</span>
            </div>
        `;
    }).join("");
}

function escapeHtml(value) {
    return String(value)
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}

document.getElementById("applyDetectedFilters").addEventListener("click", loadDetected);
document.getElementById("detectedRefreshButton").addEventListener("click", loadDetected);
archiveButton.addEventListener("click", () => runAction(archiveButton.dataset.id || selectedDetectedId, "archive"));
sendButton.addEventListener("click", () => runAction(sendButton.dataset.id || selectedDetectedId, "send"));
["detectedScenarioCode", "detectedStatus", "detectedClient", "detectedOperationId"].forEach((id) => {
    document.getElementById(id).addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
            loadDetected();
        }
    });
});

loadDetected();
})();
