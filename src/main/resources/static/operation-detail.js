(() => {
const { getOperationDetail, formatAmount, yesNo, operationStatus, toBoolean } = window.COMPLIANCE_API;
const params = new URLSearchParams(window.location.search);
const selectedId = params.get("id");
let operation = null;
let participants = [];
let currentStatus = "";

const operationLabels = {
    id: "ID операции",
    bankoperationid: "3.1 Номер операции",
    issuedbid: "БД (система источник)",
    ordernumber: "№ заявки",
    operationdatetime: "Дата и время совершения операции",
    branch: "Филиал",
    currencycode: "3.5 Код валюты операции/валютного договора",
    baseamount: "3.7 Сумма операции в тенге",
    currencyamount: "3.6 Сумма операции в валюте ее проведения",
    eknpcode: "3.3 Код назначения платежа",
    docnumber: "№ документа",
    docdate: "Дата документа",
    doccategory: "Категория документа",
    operationstatus: "Состояние операции",
    operationreason: "Назначение платежа",
    doctype: "Тип документа",
    docsuspic: "Тип подозрительности из АБИС",
    property: "Вид имущества",
    propertynumber: "Регистрационный номер имущества",
    bsopertype: "Тип операции",
    kfmoperreason: "3.8 Код (КФМ) основания совершения операции",
    sdp: "Система денежных переводов",
    bsusername: "Пользователь в БС",
    abisservice: "Услуга банка",
    abisproduct: "Продукты банка",
    repatriationperiod: "Срок репатриации (в днях)",
    pledgekind: "Вид залогового обеспечения",
    segmentid: "Сегмент клиентов по объему предоставляемых услуг",
    usdamount: "Сумма в USD",
    contractnumber: "№ валютного договора",
    contractdate: "Дата валютного договора",
    p_checked: "Проверено",
    p_toextractbool: "Подозрительная",
    load_status: "Статус загрузки",
    date_insert: "Дата получения",
    date_update: "Дата изменения",
    changedate: "Дата изменения",
    risk_checked: "Проверка риска",
    was_send: "Операция отправлена",
    inner_susp_check: "Проверка по внутренним подозрительным банковским сценариям",
    oper_ref: "Ссылка на родительскую операцию",
    p_refer: "Референс операции",
    currencyamount_contract: "3.7.1 Сумма валютного договора (контракта) в валюте заключения",
    baseamount_contract: "3.7.2 Сумма валютного договора (контракта) в тенге",
    currencyamount_cb: "3.7.3 Стоимость за 1 единицу ценной бумаги в валюте сделки",
    baseamount_cb: "3.7.4 Стоимость за 1 единицу ценной бумаги в тенге",
    transaction_country: "Страна",
    transaction_area: "Область",
    transaction_region: "Регион",
    transaction_city: "Город",
    transaction_street: "Улица",
    transaction_house: "Дом",
    transaction_office: "Офис",
    transaction_postcode: "Почтовый индекс",
    isonline: "Офлайн/онлайн",
    transaction_place: "3.16 Место проведения сделки",
    cb_count: "3.17 Количество ценных бумаг, реализуемых в сделке",
    isin: "ISIN",
    cfi: "CFI",
    p_product_id: "Код продукта"
};

const memberLabels = {
    id: "ID участника",
    operation_id: "ID операции",
    bankoperationid: "№ операции",
    name: "Полное наименование участника",
    client_card_id: "ID карточки клиента",
    clientid: "ИИН/БИН",
    bsclientid: "№ клиента в АБИС",
    bankclient: "Клиент субъекта финансового мониторинга",
    regopendate: "Дата регистрации участника",
    countrycode: "Резидентство",
    clienttype: "Тип участника",
    clientrole: "Роль участника",
    clientkind: "Вид участника",
    account: "Счет клиента",
    bsaccount: "Балансовый счет",
    bank: "Код банка клиента",
    bankcountrycode: "Страна банка участника",
    bankname: "Наименование банка участника",
    bankcity: "Город банка",
    ipdl: "ИПДЛ",
    username: "Пользователь",
    lastname: "Фамилия",
    firstname: "Имя",
    middlename: "Отчество",
    sdp: "Наименование системы денежных переводов",
    orgform: "Коды организационных форм",
    offshorezone: "Оффшорная территория",
    kbe: "Кбе/код",
    bsclientrole: "Роль участника (банк)",
    accountopendate: "Дата открытия счета",
    agreementclientkind: "Вид участника по договору",
    rescountry: "Страна резидентства",
    npdl: "НПДЛ",
    affilipdl: "Аффилированность с ИПДЛ",
    affilnpdl: "Аффилированность с НПДЛ",
    p_citizenship: "Гражданство",
    p_subaccount: "Субсчет участника операции",
    is_resident: "Резидент",
    is_pdl: "ПДЛ",
    p_offshore_code: "Код оффшорной территории",
    p_bank_client: "Клиент субъекта финансового мониторинга",
    p_additional_info: "Дополнительная информация"
};

const clientLabels = {
    id: "Уникальный идентификатор",
    full_name: "ФИО/Наименование",
    transnational_name: "Транснациональное наименование",
    translit_name: "Транслитерированное наименование",
    idn: "ИИН/БИН",
    client_type_id: "Идентификатор типа клиента",
    bs_client_id: "ИД из БС",
    bs_id: "Система источник",
    branch: "Код филиала",
    is_archive: "Карточка клиента находится в архиве (закрыта)",
    status: "Состояние анкеты",
    date_insert: "Дата вставки записи",
    user_name: "Пользователь добавивший/изменивший запись",
    date_update: "Дата изменения записи",
    form_type: "Тип формы",
    ext_sys_id: "ИД внешней системы",
    profile_next_update_date: "Дата следующего обновления профиля",
    profile_creation_date: "Дата создания профиля",
    profile_last_update_date: "Дата последнего обновления профиля",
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
    aml_idn: "AML ИИН/БИН",
    bank_client: "Является ли клиентом",
    client_risk_bs: "Риск клиента из БС",
    affiliation: "Аффилированность"
};

function buildOperationGroups(operation, currentStatus) {
    return [
    {
        title: "Основные реквизиты",
        fields: [
            ["id", operation.id],
            ["bankoperationid", operation.bankoperationid],
            ["issuedbid", operation.issuedbid],
            ["ordernumber", operation.ordernumber],
            ["operationdatetime", operation.operationdatetime],
            ["branch", operation.branch],
            ["operationstatus", currentStatus],
            ["load_status", operation.load_status]
        ]
    },
    {
        title: "Суммы и валюта",
        fields: [
            ["currencycode", operation.currencycode],
            ["currencyamount", formatAmount(operation.currencyamount)],
            ["baseamount", formatAmount(operation.baseamount)],
            ["usdamount", formatAmount(operation.usdamount)],
            ["currencyamount_contract", formatAmount(operation.currencyamount_contract)],
            ["baseamount_contract", formatAmount(operation.baseamount_contract)],
            ["currencyamount_cb", formatAmount(operation.currencyamount_cb)],
            ["baseamount_cb", formatAmount(operation.baseamount_cb)],
            ["cb_count", operation.cb_count]
        ]
    },
    {
        title: "Документ и назначение",
        fields: [
            ["docnumber", operation.docnumber],
            ["docdate", operation.docdate],
            ["doccategory", operation.doccategory],
            ["doctype", operation.doctype],
            ["eknpcode", operation.eknpcode],
            ["kfmoperreason", operation.kfmoperreason],
            ["operationreason", operation.operationreason],
            ["docsuspic", operation.docsuspic]
        ]
    },
    {
        title: "Проверки AML",
        fields: [
            ["p_checked", yesNo(operation.p_checked)],
            ["p_toextractbool", yesNo(operation.p_toextractbool)],
            ["risk_checked", yesNo(operation.risk_checked)],
            ["was_send", yesNo(operation.was_send)],
            ["inner_susp_check", yesNo(operation.inner_susp_check)],
            ["load_status", operation.load_status]
        ]
    },
    {
        title: "Служебные даты и ссылки",
        fields: [
            ["date_insert", operation.date_insert],
            ["date_update", operation.date_update],
            ["changedate", operation.changedate],
            ["contractnumber", operation.contractnumber || "-"],
            ["contractdate", operation.contractdate || "-"],
            ["oper_ref", operation.oper_ref || "-"],
            ["p_refer", operation.p_refer]
        ]
    },
    {
        title: "Адрес и место сделки",
        fields: [
            ["transaction_country", operation.transaction_country],
            ["transaction_area", operation.transaction_area],
            ["transaction_region", operation.transaction_region],
            ["transaction_city", operation.transaction_city],
            ["transaction_street", operation.transaction_street],
            ["transaction_house", operation.transaction_house],
            ["transaction_office", operation.transaction_office],
            ["transaction_postcode", operation.transaction_postcode],
            ["isonline", operation.isonline],
            ["transaction_place", operation.transaction_place]
        ]
    },
    {
        title: "Продукт и система",
        fields: [
            ["abisproduct", operation.abisproduct],
            ["abisservice", operation.abisservice],
            ["p_product_id", operation.p_product_id],
            ["bsopertype", operation.bsopertype],
            ["bsusername", operation.bsusername],
            ["sdp", operation.sdp || "-"],
            ["segmentid", operation.segmentid],
            ["repatriationperiod", operation.repatriationperiod],
            ["pledgekind", operation.pledgekind || "-"],
            ["property", operation.property || "-"],
            ["propertynumber", operation.propertynumber || "-"],
            ["isin", operation.isin || "-"],
            ["cfi", operation.cfi || "-"]
        ]
    }
    ];
}

const memberFields = [
    "id",
    "operation_id",
    "bankoperationid",
    "name",
    "client_card_id",
    "clientid",
    "bsclientid",
    "bankclient",
    "regopendate",
    "countrycode",
    "clienttype",
    "clientrole",
    "clientkind",
    "account",
    "bsaccount",
    "bank",
    "bankcountrycode",
    "bankname",
    "bankcity",
    "ipdl",
    "username",
    "lastname",
    "firstname",
    "middlename",
    "sdp",
    "orgform",
    "offshorezone",
    "kbe",
    "bsclientrole",
    "accountopendate",
    "agreementclientkind",
    "rescountry",
    "npdl",
    "affilipdl",
    "affilnpdl",
    "p_citizenship",
    "p_subaccount",
    "is_resident",
    "is_pdl",
    "p_offshore_code",
    "p_bank_client",
    "p_additional_info"
];

const clientFields = [
    "id",
    "full_name",
    "transnational_name",
    "translit_name",
    "idn",
    "client_type_id",
    "bs_client_id",
    "bs_id",
    "branch",
    "is_archive",
    "status",
    "date_insert",
    "user_name",
    "date_update",
    "form_type",
    "ext_sys_id",
    "profile_next_update_date",
    "profile_creation_date",
    "profile_last_update_date",
    "profile_approve_date",
    "susp_level",
    "is_resident",
    "economy_sector",
    "version",
    "manager_created",
    "manager_last_edit",
    "manager_approved",
    "is_vip",
    "is_ipdl",
    "short_name",
    "tax_number",
    "aml_idn",
    "bank_client",
    "client_risk_bs",
    "affiliation"
];

function toneForBoolean(value) {
    return value ? "danger" : "info";
}

function toneForOperationStatus(status) {
    return status === "Не проверено" ? "warning" : "success";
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

function renderOperationGroups() {
    document.getElementById("operationFieldGroups").innerHTML = buildOperationGroups(operation, currentStatus).map((group) => `
        <article class="detail-card field-group-card">
            <h3>${group.title}</h3>
            ${renderFieldGrid(group.fields, "", operationLabels)}
        </article>
    `).join("");
}

function renderMembers() {
    document.getElementById("memberCount").textContent = `${participants.length} участника`;
    document.getElementById("membersContainer").innerHTML = participants.map((participant) => {
        const member = participant.member || {};
        const client = participant.client || null;
        const clientRiskBadge = client
            ? `<span class="status-pill ${client.client_risk_bs > 1 ? "danger" : "info"}">${client.susp_level}</span>`
            : "";
        const clientRelation = client
            ? `<span>ID клиента: <b>${client.id}</b></span>`
            : "";
        const clientCard = client
            ? `
            <div class="client-card rich-client-card">
                <p class="section-kicker">CLIENTS</p>
                <h4>Карточка клиента</h4>
                ${renderFieldGrid(clientFields.map((field) => [field, client[field]]), "compact", clientLabels)}
            </div>
            `
            : "";

        return `
        <article class="member-card rich-member-card">
            <div class="member-header">
                <div>
                    <span class="member-role">${member.clientrole}</span>
                    <h3>${member.name}</h3>
                </div>
                ${clientRiskBadge}
            </div>
            <div class="relation-chain member-chain">
                <span>ID операции у участника: <b>${member.operation_id}</b></span>
                <span>ID карточки клиента: <b>${member.client_card_id}</b></span>
                ${clientRelation}
            </div>
            <h4>Поля участника</h4>
            ${renderFieldGrid(memberFields.map((field) => [field, member[field]]), "compact", memberLabels)}
            ${clientCard}
        </article>
    `;
    }).join("");
}

function renderPage() {
    document.title = `Операция ${operation.bankoperationid || operation.id}`;
    document.getElementById("detailTitle").textContent = `${operation.bankoperationid || operation.id} · ${operation.operationreason || ""}`;
    document.getElementById("detailSubtitle").textContent = `${operation.operationdatetime || ""} · ${operation.branch || ""} · ${operation.currencycode || ""}`;
    document.getElementById("detailHeroActions").innerHTML = `
        <span class="status-pill ${toBoolean(operation.p_toextractbool) ? "danger" : "info"}">${toBoolean(operation.p_toextractbool) ? "Подозрительная" : "Обычная"}</span>
        <span class="status-pill ${toneForOperationStatus(currentStatus)}">${currentStatus}</span>
    `;
    document.getElementById("relationOperationId").textContent = operation.id || "";
    document.getElementById("relationMemberOperationId").textContent = operation.id || "";
    document.getElementById("metricCurrency").textContent = operation.currencycode || "-";
    document.getElementById("metricAmount").textContent = formatAmount(operation.currencyamount);
    document.getElementById("metricStatus").textContent = currentStatus;
    document.getElementById("metricMembers").textContent = participants.length;

    renderOperationGroups();
    renderMembers();
}

function renderError(error) {
    document.getElementById("detailTitle").textContent = "Данные не загружены";
    document.getElementById("detailSubtitle").textContent = error.message;
    document.getElementById("detailHeroActions").innerHTML = "";
    document.getElementById("relationOperationId").textContent = selectedId || "";
    document.getElementById("relationMemberOperationId").textContent = "";
    document.getElementById("metricCurrency").textContent = "-";
    document.getElementById("metricAmount").textContent = "-";
    document.getElementById("metricStatus").textContent = "-";
    document.getElementById("metricMembers").textContent = "0";
    document.getElementById("operationFieldGroups").innerHTML = `
        <article class="detail-card field-group-card">
            <h3>Ошибка загрузки</h3>
            <p class="empty-state-text">${error.message}</p>
        </article>
    `;
    document.getElementById("memberCount").textContent = "0 участников";
    document.getElementById("membersContainer").innerHTML = "";
}

async function init() {
    if (!selectedId) {
        renderError(new Error("ID операции не передан в адресе страницы."));
        return;
    }

    try {
        const payload = await getOperationDetail(selectedId);
        operation = payload.operation || {};
        participants = payload.participants || [];
        currentStatus = operationStatus(operation);
        renderPage();
    } catch (error) {
        renderError(error);
    }
}

init();
})();
