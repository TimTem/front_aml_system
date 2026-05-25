(() => {
const { getClientDetail, yesNo } = window.COMPLIANCE_API;
const params = new URLSearchParams(window.location.search);
const selectedId = params.get("id");
let client = null;
let contacts = [];
let addresses = [];

const clientLabels = {
    id: "Уникальный идентификатор",
    full_name: "ФИО/Наименование",
    transnational_name: "Транснациональное наименование",
    translit_name: "Транслитерированное наименование",
    idn: "ИИН/БИН",
    client_type_id: "Тип клиента",
    bs_client_id: "ИД из БС",
    bs_id: "Система источник",
    branch: "Код филиала",
    is_archive: "Карточка клиента в архиве",
    status: "Состояние анкеты",
    date_insert: "Дата вставки записи",
    user_name: "Пользователь",
    date_update: "Дата изменения записи",
    form_type: "Тип формы",
    ext_sys_id: "ИД внешней системы",
    profile_next_update_date: "Следующее обновление профиля",
    profile_creation_date: "Дата создания профиля",
    profile_last_update_date: "Последнее обновление профиля",
    profile_approve_date: "Дата утверждения профиля",
    susp_level: "Уровень подозрительности",
    is_resident: "Резидент",
    economy_sector: "Сектор экономики",
    version: "Версия",
    manager_created: "Менеджер создавший",
    manager_last_edit: "Менеджер последнего изменения",
    manager_approved: "Менеджер утвердивший",
    is_vip: "VIP клиент",
    is_ipdl: "ИПДЛ",
    short_name: "Краткое наименование",
    tax_number: "Налоговый номер",
    change_date: "Дата изменения",
    aml_idn: "AML ИИН/БИН",
    bank_client: "Является клиентом",
    bs_date_insert: "Дата вставки БС",
    bs_date_update: "Дата изменения БС",
    clients_ref_id: "Референс клиента",
    client_risk_bs: "Риск клиента из БС",
    affiliation: "Аффилированность",
    date_last_change: "Дата последнего изменения",
    date_last_confirm: "Дата последнего подтверждения",
    date_conclusions: "Дата заключения",
    date_endconclusions: "Дата окончания заключения"
};

const contactLabels = {
    id: "ID контакта",
    client_id: "ID клиента",
    contact_type_code: "Тип контакта",
    contact: "Контакт",
    date_insert: "Дата вставки",
    user_name: "Пользователь"
};

const addressLabels = {
    id: "ID адреса",
    client_id: "ID клиента",
    address_type_id: "Тип адреса",
    country_id: "Код страны",
    country_name: "Страна",
    country_display: "Страна из справочника",
    area_id: "ID области",
    region_id: "ID региона",
    city_id: "ID города",
    street_id: "ID улицы",
    house: "Дом",
    office: "Офис/квартира",
    post_code: "Почтовый индекс",
    area_str: "Область",
    region_str: "Регион",
    city_str: "Город",
    street_str: "Улица",
    addr_str: "Адрес строкой"
};

function valueOf(record, field) {
    const value = record?.[field];
    return value === null || value === undefined || value === "" ? "-" : value;
}

function clientTypeLabel(value) {
    const labels = {
        "1": "ЮЛ",
        "2": "ФЛ",
        "3": "ИП"
    };
    return labels[String(value)] || value || "-";
}

function boolLabel(value) {
    return yesNo(value);
}

function renderFieldGrid(fields, className = "", labels = {}) {
    return `
        <dl class="field-grid ${className}">
            ${fields.map(([label, value]) => `
                <div>
                    <dt>${labels[label] || label}</dt>
                    <dd>${value === "" || value === null || value === undefined ? "-" : value}</dd>
                </div>
            `).join("")}
        </dl>
    `;
}

function buildClientGroups() {
    return [
        {
            title: "Основная информация",
            fields: [
                ["id", valueOf(client, "id")],
                ["full_name", valueOf(client, "full_name")],
                ["short_name", valueOf(client, "short_name")],
                ["idn", valueOf(client, "idn")],
                ["aml_idn", valueOf(client, "aml_idn")],
                ["tax_number", valueOf(client, "tax_number")],
                ["client_type_id", `${valueOf(client, "client_type_id")} - ${clientTypeLabel(client.client_type_id)}`],
                ["branch", valueOf(client, "branch")]
            ]
        },
        {
            title: "Системные идентификаторы",
            fields: [
                ["bs_client_id", valueOf(client, "bs_client_id")],
                ["bs_id", valueOf(client, "bs_id")],
                ["ext_sys_id", valueOf(client, "ext_sys_id")],
                ["clients_ref_id", valueOf(client, "clients_ref_id")],
                ["form_type", valueOf(client, "form_type")],
                ["version", valueOf(client, "version")]
            ]
        },
        {
            title: "Статусы и риски",
            fields: [
                ["status", valueOf(client, "status")],
                ["is_archive", boolLabel(client.is_archive)],
                ["bank_client", boolLabel(client.bank_client)],
                ["is_resident", boolLabel(client.is_resident)],
                ["is_vip", boolLabel(client.is_vip)],
                ["is_ipdl", boolLabel(client.is_ipdl)],
                ["susp_level", valueOf(client, "susp_level")],
                ["client_risk_bs", valueOf(client, "client_risk_bs")],
                ["affiliation", valueOf(client, "affiliation")],
                ["economy_sector", valueOf(client, "economy_sector")]
            ]
        },
        {
            title: "Профиль клиента",
            fields: [
                ["profile_creation_date", valueOf(client, "profile_creation_date")],
                ["profile_last_update_date", valueOf(client, "profile_last_update_date")],
                ["profile_next_update_date", valueOf(client, "profile_next_update_date")],
                ["profile_approve_date", valueOf(client, "profile_approve_date")],
                ["manager_created", valueOf(client, "manager_created")],
                ["manager_last_edit", valueOf(client, "manager_last_edit")],
                ["manager_approved", valueOf(client, "manager_approved")]
            ]
        },
        {
            title: "Даты",
            fields: [
                ["date_insert", valueOf(client, "date_insert")],
                ["date_update", valueOf(client, "date_update")],
                ["change_date", valueOf(client, "change_date")],
                ["bs_date_insert", valueOf(client, "bs_date_insert")],
                ["bs_date_update", valueOf(client, "bs_date_update")],
                ["date_last_change", valueOf(client, "date_last_change")],
                ["date_last_confirm", valueOf(client, "date_last_confirm")],
                ["date_conclusions", valueOf(client, "date_conclusions")],
                ["date_endconclusions", valueOf(client, "date_endconclusions")]
            ]
        },
        {
            title: "Наименования",
            fields: [
                ["transnational_name", valueOf(client, "transnational_name")],
                ["translit_name", valueOf(client, "translit_name")],
                ["user_name", valueOf(client, "user_name")]
            ]
        }
    ];
}

function renderClientGroups() {
    document.getElementById("clientFieldGroups").innerHTML = buildClientGroups().map((group) => `
        <article class="detail-card field-group-card">
            <h3>${group.title}</h3>
            ${renderFieldGrid(group.fields, "", clientLabels)}
        </article>
    `).join("");
}

function renderContacts() {
    document.getElementById("clientContactCount").textContent = `${contacts.length} контактов`;
    document.getElementById("clientContactsContainer").innerHTML = contacts.length
        ? contacts.map((contact) => `
            <article class="detail-card field-group-card">
                <h3>${valueOf(contact, "contact_type_code")}</h3>
                ${renderFieldGrid(Object.keys(contact).map((field) => [field, contact[field]]), "", contactLabels)}
            </article>
        `).join("")
        : `<article class="detail-card field-group-card"><h3>Контакты не найдены</h3><p class="empty-state-text">В client_contacts нет записей по client_id = ${valueOf(client, "id")}.</p></article>`;
}

function renderAddresses() {
    document.getElementById("clientAddressCount").textContent = `${addresses.length} адресов`;
    document.getElementById("clientAddressesContainer").innerHTML = addresses.length
        ? addresses.map((address) => `
            <article class="detail-card field-group-card">
                <h3>${valueOf(address, "country_display")}</h3>
                ${renderFieldGrid(Object.keys(address).map((field) => [field, address[field]]), "", addressLabels)}
            </article>
        `).join("")
        : `<article class="detail-card field-group-card"><h3>Адреса не найдены</h3><p class="empty-state-text">В client_address нет записей по client_id = ${valueOf(client, "id")}.</p></article>`;
}

function renderPage() {
    document.title = `Клиент ${valueOf(client, "id")}`;
    document.getElementById("clientDetailTitle").textContent = valueOf(client, "full_name");
    document.getElementById("clientDetailSubtitle").textContent = `ID ${valueOf(client, "id")} · ${valueOf(client, "idn")} · ${clientTypeLabel(client.client_type_id)}`;
    document.getElementById("clientDetailActions").innerHTML = `
        <span class="status-pill ${String(client.status) === "1" ? "success" : "warning"}">${String(client.status) === "1" ? "Активен" : "Неактивен"}</span>
        <span class="status-pill ${String(client.is_archive) === "1" ? "warning" : "info"}">${String(client.is_archive) === "1" ? "Архив" : "Не архив"}</span>
    `;
    document.getElementById("clientMetricType").textContent = clientTypeLabel(client.client_type_id);
    document.getElementById("clientMetricIdn").textContent = valueOf(client, "idn");
    document.getElementById("clientMetricContacts").textContent = contacts.length;
    document.getElementById("clientMetricAddresses").textContent = addresses.length;

    renderClientGroups();
    renderContacts();
    renderAddresses();
}

function renderError(error) {
    document.getElementById("clientDetailTitle").textContent = "Данные не загружены";
    document.getElementById("clientDetailSubtitle").textContent = error.message;
    document.getElementById("clientDetailActions").innerHTML = "";
    document.getElementById("clientMetricType").textContent = "-";
    document.getElementById("clientMetricIdn").textContent = "-";
    document.getElementById("clientMetricContacts").textContent = "0";
    document.getElementById("clientMetricAddresses").textContent = "0";
    document.getElementById("clientFieldGroups").innerHTML = `<article class="detail-card field-group-card"><h3>Ошибка загрузки</h3><p class="empty-state-text">${error.message}</p></article>`;
    document.getElementById("clientContactCount").textContent = "0 контактов";
    document.getElementById("clientAddressCount").textContent = "0 адресов";
    document.getElementById("clientContactsContainer").innerHTML = "";
    document.getElementById("clientAddressesContainer").innerHTML = "";
}

async function init() {
    if (!selectedId) {
        renderError(new Error("ID клиента не передан в адресе страницы."));
        return;
    }

    try {
        const payload = await getClientDetail(selectedId);
        client = payload.client || {};
        contacts = payload.contacts || [];
        addresses = payload.addresses || [];
        renderPage();
    } catch (error) {
        renderError(error);
    }
}

init();
})();
