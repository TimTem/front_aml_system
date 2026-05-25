(() => {
const { getClients, yesNo } = window.COMPLIANCE_API;
const tableHead = document.getElementById("clientsTableHead");
const tableBody = document.getElementById("clientsTableBody");
const searchInput = document.getElementById("clientsSearch");
const filterToggle = document.getElementById("clientsFilterToggle");
const filterPanel = document.getElementById("clientsFilterPanel");
const idnFilter = document.getElementById("clientIdnFilter");
const typeFilter = document.getElementById("clientTypeFilter");
const applyFilterButton = document.getElementById("applyClientsFilter");
const resetFilterButton = document.getElementById("resetClientsFilter");
const visibleCount = document.getElementById("clientsVisibleCount");
const idnFilterState = document.getElementById("clientsIdnFilterState");
const typeFilterState = document.getElementById("clientsTypeFilterState");
const filterSummary = document.getElementById("clientsFilterSummary");
let clientProfiles = [];

function valueOf(client, field) {
    const value = client[field];
    return value === null || value === undefined || value === "" ? "" : value;
}

function clientTypeLabel(value) {
    const labels = {
        "1": "ЮЛ",
        "2": "ФЛ",
        "3": "ИП"
    };
    return labels[String(value)] || value || "-";
}

function clientTypeTone(value) {
    if (String(value) === "1") return "info";
    if (String(value) === "2") return "success";
    if (String(value) === "3") return "warning";
    return "info";
}

function detailUrl(clientId) {
    return `client-detail.html?id=${encodeURIComponent(clientId)}`;
}

function contactsByType(contacts, type) {
    const values = contacts
        .filter((contact) => String(contact.contact_type_code || "").toUpperCase() === type)
        .map((contact) => contact.contact)
        .filter(Boolean);
    return values.length ? values.join("<br>") : "-";
}

function primaryAddress(addresses) {
    const address = addresses[0];
    if (!address) {
        return "-";
    }
    if (address.addr_str) {
        return address.country_display ? `${address.country_display}: ${address.addr_str}` : address.addr_str;
    }
    return [
        address.country_display || address.country_name || address.country_id,
        address.city_str,
        address.street_str,
        address.house ? `дом ${address.house}` : "",
        address.office ? `кв./офис ${address.office}` : ""
    ].filter(Boolean).join(", ") || "-";
}

function statusBadge(value) {
    const active = String(value) === "1";
    return `<span class="status-pill ${active ? "success" : "warning"}">${active ? "Активен" : "Неактивен"}</span>`;
}

function yesNoBadge(value) {
    return `<span class="status-pill ${String(value) === "1" ? "success" : "info"}">${yesNo(value)}</span>`;
}

function renderHeader() {
    tableHead.innerHTML = `
        <tr>
            <th>ID</th>
            <th>Клиент</th>
            <th>ИИН/БИН</th>
            <th>Тип клиента</th>
            <th>Филиал</th>
            <th>Статус</th>
            <th>Архив</th>
            <th>Резидент</th>
            <th>Риск</th>
            <th>Телефон</th>
            <th>Email</th>
            <th>Адрес</th>
            <th>Дата изменения</th>
            <th>Действия</th>
        </tr>
    `;
}

function renderLoading() {
    tableBody.innerHTML = `<tr><td colspan="14" class="empty-table-cell">Загрузка данных из clients...</td></tr>`;
}

function renderError(error) {
    tableBody.innerHTML = `<tr><td colspan="14" class="empty-table-cell">Данные не загружены: ${error.message}</td></tr>`;
    document.getElementById("clientsTotal").textContent = "0";
    document.getElementById("clientsLegal").textContent = "0";
    document.getElementById("clientsPhysical").textContent = "0";
    document.getElementById("clientsIp").textContent = "0";
    visibleCount.textContent = "Показано: 0";
}

function renderRows() {
    if (!clientProfiles.length) {
        tableBody.innerHTML = `<tr><td colspan="14" class="empty-table-cell">В таблице clients нет записей.</td></tr>`;
        return;
    }

    tableBody.innerHTML = clientProfiles.map((profile) => {
        const client = profile.client || {};
        const contacts = profile.contacts || [];
        const addresses = profile.addresses || [];
        return `
            <tr
                data-client-id="${valueOf(client, "id")}"
                data-idn="${valueOf(client, "idn")}"
                data-client-type="${valueOf(client, "client_type_id")}"
            >
                <td>${valueOf(client, "id") || "-"}</td>
                <td><span class="cell-main"><span class="main-value">${valueOf(client, "full_name") || "-"}</span><span class="sub-value">${valueOf(client, "short_name") || valueOf(client, "bs_client_id") || "CLIENTS"}</span></span></td>
                <td>${valueOf(client, "idn") || valueOf(client, "aml_idn") || valueOf(client, "tax_number") || "-"}</td>
                <td><span class="status-pill ${clientTypeTone(valueOf(client, "client_type_id"))}">${valueOf(client, "client_type_id") || "-"} - ${clientTypeLabel(valueOf(client, "client_type_id"))}</span></td>
                <td>${valueOf(client, "branch") || "-"}</td>
                <td>${statusBadge(valueOf(client, "status"))}</td>
                <td>${yesNoBadge(valueOf(client, "is_archive"))}</td>
                <td>${yesNoBadge(valueOf(client, "is_resident"))}</td>
                <td>${valueOf(client, "client_risk_bs") || valueOf(client, "susp_level") || "-"}</td>
                <td class="wide-text-cell">${contactsByType(contacts, "PHONE")}</td>
                <td class="wide-text-cell">${contactsByType(contacts, "EMAIL")}</td>
                <td class="wide-text-cell client-address-cell">${primaryAddress(addresses)}</td>
                <td>${valueOf(client, "date_update") || valueOf(client, "change_date") || "-"}</td>
                <td><a class="row-open-button" href="${detailUrl(valueOf(client, "id"))}">Открыть</a></td>
            </tr>
        `;
    }).join("");

    tableBody.querySelectorAll("[data-client-id]").forEach((row) => {
        row.addEventListener("dblclick", () => {
            window.location.href = detailUrl(row.dataset.clientId);
        });
    });
}

function renderCounters() {
    const legal = clientProfiles.filter((profile) => String(profile.client?.client_type_id) === "1").length;
    const physical = clientProfiles.filter((profile) => String(profile.client?.client_type_id) === "2").length;
    const ip = clientProfiles.filter((profile) => String(profile.client?.client_type_id) === "3").length;

    document.getElementById("clientsTotal").textContent = clientProfiles.length;
    document.getElementById("clientsLegal").textContent = legal;
    document.getElementById("clientsPhysical").textContent = physical;
    document.getElementById("clientsIp").textContent = ip;
    visibleCount.textContent = `Показано: ${clientProfiles.length}`;
}

function applyFilters() {
    const query = searchInput.value.trim().toLowerCase();
    const idnQuery = idnFilter.value.trim().toLowerCase();
    const selectedType = typeFilter.value;
    let shown = 0;

    tableBody.querySelectorAll("tr[data-client-id]").forEach((row) => {
        const rowText = row.textContent.toLowerCase();
        const matchesQuery = !query || rowText.includes(query);
        const matchesIdn = !idnQuery || String(row.dataset.idn || "").toLowerCase().includes(idnQuery);
        const matchesType = !selectedType || row.dataset.clientType === selectedType;
        const visible = matchesQuery && matchesIdn && matchesType;

        row.classList.toggle("is-hidden", !visible);
        if (visible) {
            shown += 1;
        }
    });

    visibleCount.textContent = `Показано: ${shown}`;
    idnFilterState.textContent = idnQuery ? `ИИН/БИН: ${idnFilter.value.trim()}` : "ИИН/БИН: все";
    typeFilterState.textContent = selectedType ? `Тип: ${selectedType} - ${clientTypeLabel(selectedType)}` : "Тип: все";
    filterSummary.textContent = activeFilterSummary(shown, idnQuery, selectedType);
}

function activeFilterSummary(shown, idnQuery, selectedType) {
    const filters = [];
    if (idnQuery) filters.push("ИИН/БИН");
    if (selectedType) filters.push(`тип ${selectedType} - ${clientTypeLabel(selectedType)}`);
    return filters.length ? `Применено: ${filters.join(", ")}. Найдено: ${shown}` : "Фильтры не применены";
}

function bindFilters() {
    filterToggle.addEventListener("click", () => {
        filterPanel.hidden = !filterPanel.hidden;
    });
    applyFilterButton.addEventListener("click", applyFilters);
    resetFilterButton.addEventListener("click", () => {
        searchInput.value = "";
        idnFilter.value = "";
        typeFilter.value = "";
        applyFilters();
    });
    searchInput.addEventListener("input", applyFilters);
    idnFilter.addEventListener("input", applyFilters);
    typeFilter.addEventListener("change", applyFilters);
}

async function init() {
    renderHeader();
    bindFilters();
    renderLoading();

    try {
        const payload = await getClients();
        clientProfiles = payload.clients || [];
        renderRows();
        renderCounters();
        applyFilters();
    } catch (error) {
        renderError(error);
    }
}

init();
})();
