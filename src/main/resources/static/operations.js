(() => {
const { getOperations, formatAmount, operationStatus, toBoolean, yesNo } = window.COMPLIANCE_API;
const tableBody = document.getElementById("operationsTableBody");
const searchInput = document.querySelector("[data-table-search]");
const filterToggle = document.getElementById("operationFilterToggle");
const filterPanel = document.getElementById("operationFilterPanel");
const dateFromInput = document.getElementById("operationDateFrom");
const dateToInput = document.getElementById("operationDateTo");
const operationIdFilter = document.getElementById("operationIdFilter");
const bankOperationIdFilter = document.getElementById("bankOperationIdFilter");
const amountFieldFilter = document.getElementById("amountFieldFilter");
const amountOperatorFilter = document.getElementById("amountOperatorFilter");
const amountValueFilter = document.getElementById("amountValueFilter");
const applyDateFilterButton = document.getElementById("applyDateFilter");
const resetDateFilterButton = document.getElementById("resetDateFilter");
const visibleCount = document.getElementById("visibleCount");
const filterSummary = document.getElementById("filterSummary");
let operations = [];

function valueOf(record, field) {
    return record[field] ?? "";
}

function statusTone(status) {
    if (status === "Операция проверена") {
        return "success";
    }
    if (status === "Не проверено") {
        return "warning";
    }
    return "info";
}

function yesNoBadge(value) {
    const tone = toBoolean(value) ? "danger" : "info";
    return `<span class="status-pill ${tone}">${yesNo(value)}</span>`;
}

function detailUrl(operationId) {
    return `operation-detail.html?id=${encodeURIComponent(operationId)}`;
}

function renderLoading() {
    tableBody.innerHTML = `<tr><td colspan="20" class="empty-table-cell">Загрузка данных из tb_offlineoperations...</td></tr>`;
}

function renderError(error) {
    tableBody.innerHTML = `<tr><td colspan="20" class="empty-table-cell">Данные не загружены: ${error.message}</td></tr>`;
    visibleCount.textContent = "Показано: 0";
    document.getElementById("operationsTotal").textContent = "0";
    document.getElementById("operationsSuspicious").textContent = "0";
    document.getElementById("operationsChecked").textContent = "0";
    document.getElementById("operationsSent").textContent = "0";
    document.getElementById("uncheckedCount").textContent = "Не проверено: 0";
    document.getElementById("notSentCount").textContent = "Операция проверена: 0";
    filterSummary.textContent = "Фильтры не применены";
}

function renderRows() {
    if (!operations.length) {
        tableBody.innerHTML = `<tr><td colspan="20" class="empty-table-cell">В tb_offlineoperations нет записей.</td></tr>`;
        return;
    }

    tableBody.innerHTML = operations.map((operation) => {
        const status = operationStatus(operation);
        return `
        <tr
            data-operation-id="${valueOf(operation, "id")}"
            data-bankoperationid="${valueOf(operation, "bankoperationid")}"
            data-operation-datetime="${valueOf(operation, "operationdatetime")}"
            data-currencyamount="${valueOf(operation, "currencyamount")}"
            data-baseamount="${valueOf(operation, "baseamount")}"
            data-currencyamount_contract="${valueOf(operation, "currencyamount_contract")}"
            data-baseamount_contract="${valueOf(operation, "baseamount_contract")}"
        >
            <td class="checkbox-cell"><input type="checkbox" aria-label="Выбрать операцию ${valueOf(operation, "bankoperationid")}"></td>
            <td><span class="cell-main"><span class="main-value">${valueOf(operation, "bankoperationid")}</span><span class="sub-value">BANKOPERATIONID</span></span></td>
            <td>${valueOf(operation, "issuedbid")}</td>
            <td><span class="status-pill ${statusTone(status)}">${status}</span></td>
            <td>${valueOf(operation, "id")}</td>
            <td>${valueOf(operation, "operationdatetime")}</td>
            <td>${valueOf(operation, "eknpcode")}</td>
            <td>${valueOf(operation, "currencycode")}</td>
            <td class="numeric-cell">${formatAmount(valueOf(operation, "currencyamount"))}</td>
            <td class="numeric-cell">${formatAmount(valueOf(operation, "baseamount"))}</td>
            <td>${valueOf(operation, "branch")}</td>
            <td>${valueOf(operation, "doccategory")}</td>
            <td class="numeric-cell">${formatAmount(valueOf(operation, "currencyamount_contract"))}</td>
            <td class="numeric-cell">${formatAmount(valueOf(operation, "baseamount_contract"))}</td>
            <td>${valueOf(operation, "kfmoperreason")}</td>
            <td class="wide-text-cell">${valueOf(operation, "operationreason")}</td>
            <td>${yesNoBadge(valueOf(operation, "p_toextractbool"))}</td>
            <td>${yesNoBadge(valueOf(operation, "p_checked"))}</td>
            <td>${yesNoBadge(valueOf(operation, "was_send"))}</td>
            <td><a class="row-open-button" href="${detailUrl(valueOf(operation, "id"))}">Открыть</a></td>
        </tr>`;
    }).join("");

    tableBody.querySelectorAll("[data-operation-id]").forEach((row) => {
        row.addEventListener("dblclick", () => {
            window.location.href = detailUrl(row.dataset.operationId);
        });
    });
}

function renderCounters() {
    const suspicious = operations.filter((operation) => toBoolean(operation.p_toextractbool)).length;
    const pending = operations.filter((operation) => !toBoolean(operation.p_checked)).length;
    const checked = operations.filter((operation) => toBoolean(operation.p_checked)).length;
    const sent = operations.filter((operation) => toBoolean(operation.was_send)).length;

    document.getElementById("operationsTotal").textContent = operations.length;
    document.getElementById("operationsSuspicious").textContent = suspicious;
    document.getElementById("operationsChecked").textContent = checked;
    document.getElementById("operationsSent").textContent = sent;
    document.getElementById("uncheckedCount").textContent = `Не проверено: ${pending}`;
    document.getElementById("notSentCount").textContent = `Операция проверена: ${checked}`;
    visibleCount.textContent = `Показано: ${operations.length}`;
}

function parseOperationDate(value) {
    if (!value) {
        return null;
    }
    const parsed = new Date(String(value).replace(" ", "T"));
    return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function parseInputDate(value) {
    return value ? new Date(value) : null;
}

function parseAmount(value) {
    if (!value.trim()) {
        return null;
    }
    return Number(value.replace(/\s/g, "").replace(",", "."));
}

function compareAmount(actual, operator, expected) {
    if (expected === null || Number.isNaN(expected)) {
        return true;
    }

    const actualNumber = Number(actual || 0);
    const tolerance = 0.0001;
    if (operator === "=") {
        return Math.abs(actualNumber - expected) < tolerance;
    }
    if (operator === ">") {
        return actualNumber > expected;
    }
    if (operator === "<") {
        return actualNumber < expected;
    }
    if (operator === ">=") {
        return actualNumber >= expected;
    }
    if (operator === "<=") {
        return actualNumber <= expected;
    }
    return true;
}

function amountFieldLabel(value) {
    const labels = {
        currencyamount: "Сумма (вал)",
        baseamount: "Сумма (нац)",
        currencyamount_contract: "Сумма договора (вал)",
        baseamount_contract: "Сумма договора (тенге)"
    };
    return labels[value] || "Сумма";
}

function updateFilterSummary(shown) {
    const activeFilters = [];

    if (dateFromInput.value || dateToInput.value) {
        activeFilters.push("дата операции");
    }
    if (operationIdFilter.value.trim()) {
        activeFilters.push("ID операции");
    }
    if (bankOperationIdFilter.value.trim()) {
        activeFilters.push("№ операции");
    }
    if (amountValueFilter.value.trim()) {
        activeFilters.push(`${amountFieldLabel(amountFieldFilter.value)} ${amountOperatorFilter.value} ${amountValueFilter.value}`);
    }

    filterSummary.textContent = activeFilters.length
        ? `Применено: ${activeFilters.join(", ")}. Найдено: ${shown}`
        : "Фильтры не применены";
}

function applyFilters() {
    const query = searchInput.value.trim().toLowerCase();
    const dateFrom = parseInputDate(dateFromInput.value);
    const dateTo = parseInputDate(dateToInput.value);
    const operationIdQuery = operationIdFilter.value.trim();
    const bankOperationIdQuery = bankOperationIdFilter.value.trim();
    const amountField = amountFieldFilter.value;
    const amountOperator = amountOperatorFilter.value;
    const amountValue = parseAmount(amountValueFilter.value);
    let shown = 0;

    tableBody.querySelectorAll("tr[data-operation-id]").forEach((row) => {
        const rowText = row.textContent.toLowerCase();
        const operationDate = parseOperationDate(row.dataset.operationDatetime);
        const amount = row.getAttribute(`data-${amountField}`);
        const matchesQuery = query.length === 0 || rowText.includes(query);
        const matchesFrom = !dateFrom || (operationDate && operationDate >= dateFrom);
        const matchesTo = !dateTo || (operationDate && operationDate <= dateTo);
        const matchesId = operationIdQuery.length === 0 || String(row.dataset.operationId || "").includes(operationIdQuery);
        const matchesBankOperationId = bankOperationIdQuery.length === 0 || String(row.dataset.bankoperationid || "").includes(bankOperationIdQuery);
        const matchesAmount = compareAmount(amount, amountOperator, amountValue);
        const isVisible = matchesQuery && matchesFrom && matchesTo && matchesId && matchesBankOperationId && matchesAmount;

        row.classList.toggle("is-hidden", !isVisible);
        if (isVisible) {
            shown += 1;
        }
    });

    visibleCount.textContent = `Показано: ${shown}`;
    updateFilterSummary(shown);
}

function bindFilters() {
    filterToggle.addEventListener("click", () => {
        filterPanel.hidden = !filterPanel.hidden;
    });

    applyDateFilterButton.addEventListener("click", applyFilters);

    resetDateFilterButton.addEventListener("click", () => {
        dateFromInput.value = "";
        dateToInput.value = "";
        operationIdFilter.value = "";
        bankOperationIdFilter.value = "";
        amountFieldFilter.value = "currencyamount";
        amountOperatorFilter.value = "=";
        amountValueFilter.value = "";
        searchInput.value = "";
        applyFilters();
    });

    searchInput.addEventListener("input", applyFilters);
    operationIdFilter.addEventListener("input", applyFilters);
    bankOperationIdFilter.addEventListener("input", applyFilters);
    amountValueFilter.addEventListener("input", applyFilters);
    dateFromInput.addEventListener("change", applyFilters);
    dateToInput.addEventListener("change", applyFilters);
    amountFieldFilter.addEventListener("change", applyFilters);
    amountOperatorFilter.addEventListener("change", applyFilters);
}

async function init() {
    bindFilters();
    renderLoading();

    try {
        const payload = await getOperations();
        operations = payload.operations || [];
        renderRows();
        renderCounters();
        applyFilters();
    } catch (error) {
        renderError(error);
    }
}

init();
})();
