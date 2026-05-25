(() => {
const {
    getAlgorithms,
    saveAlgorithm,
    setAlgorithmActive,
    runAmlCheck
} = window.COMPLIANCE_API;

const OPERATION_FIELDS = [
    ["BASEAMOUNT", "Сумма (нац)"],
    ["CURRENCYAMOUNT", "Сумма (вал)"],
    ["DOCTYPE", "Тип документа"],
    ["DOCCATEGORY", "Категория документа"],
    ["BASEAMOUNT_CONTRACT", "Сумма валютного договора (контракта) в тенге"],
    ["OPERATIONDATETIME", "Дата операции"],
    ["P_TOEXTRACTBOOL", "Подозрительная"],
    ["EKNPCODE", "КНП"],
    ["ABISPRODUCT", "Продукты банка"],
    ["DATE_INSERT", "Дата получения"],
    ["DATE_UPDATE", "Дата изменения"],
    ["DOCSUSPIC", "Тип подозрительности из АБИС"],
    ["OPERATIONSTATUS", "Состояние операции"],
    ["ISONLINE", "Офлайн/онлайн"],
    ["OPERATIONREASON", "Назначение платежа"],
    ["BRANCH", "Филиал"],
    ["WAS_SEND", "Операция отправлена"],
    ["SEGMENTID", "Сегмент клиентов по объему предоставляемых услуг"],
    ["PROPERTY", "Вид имущества"],
    ["BSOPERTYPE", "Тип операции"],
    ["SDP", "Система денежных переводов"],
    ["P_CHECKED", "Проверено"],
    ["CFI", "CFI"],
    ["TRANSACTION_POSTCODE", "Почтовый индекс"],
    ["TRANSACTION_OFFICE", "Офис"],
    ["TRANSACTION_HOUSE", "Дом"],
    ["TRANSACTION_STREET", "Улица"],
    ["TRANSACTION_CITY", "Город"],
    ["TRANSACTION_REGION", "Регион"],
    ["TRANSACTION_AREA", "Область"],
    ["CURRENCYCODE", "Валюта"],
    ["CURRENCYAMOUNT_CB", "Стоимость ценной бумаги в валюте сделки"],
    ["TRANSACTION_COUNTRY", "Страна"],
    ["ABISSERVICE", "Услуга банка"],
    ["INNER_SUSP_CHECK", "Проверка по внутренним подозрительным сценариям"],
    ["PLEDGEKIND", "Вид залогового обеспечения"],
    ["REPATRIATIONPERIOD", "Срок репатриации (в днях)"],
    ["BSUSERNAME", "Пользователь в БС"],
    ["DOCDATE", "Дата документа"],
    ["CURRENCYAMOUNT_CONTRACT", "Сумма валютного договора в валюте заключения"],
    ["ORDERNUMBER", "№ заявки"],
    ["OPER_REF", "Cсылка на родительскую операцию"],
    ["P_REFER", "Референс операции"],
    ["BANKOPERATIONID", "№ операции"],
    ["DOCNUMBER", "№ документа"],
    ["CB_COUNT", "Количество ценных бумаг в сделке"],
    ["BASEAMOUNT_CB", "Стоимость ценной бумаги в тенге"],
    ["ISIN", "ISIN"],
    ["USDAMOUNT", "В долларах"],
    ["CHANGEDATE", "Дата изменения"],
    ["PROPERTYNUMBER", "Регистрационный номер имущества"],
    ["KFMOPERREASON", "Код (КФМ) основания совершения операции"],
    ["ISSUEDBID", "БД"],
    ["TRANSACTION_PLACE", "Место проведения сделки"],
    ["P_PRODUCT_ID", "Код продукта"]
];

const MEMBER_FIELDS = [
    ["BANKCOUNTRYCODE", "Страна банка участника"],
    ["CLIENTROLE", "Роль участника"],
    ["BANKNAME", "Наименование банка участника"],
    ["SDP", "Наименование системы денежных переводов"],
    ["NPDL", "NPDL"],
    ["RESCOUNTRY", "RESCOUNTRY"],
    ["IPDL", "ИПДЛ"],
    ["ACCOUNTOPENDATE", "Дата открытия счета"],
    ["USERNAME", "USERNAME"],
    ["ACCOUNT", "Счет клиента"],
    ["OFFSHOREZONE", "Оффшорная территория"],
    ["FIRSTNAME", "Имя"],
    ["REGOPENDATE", "Дата регистрации участника"],
    ["COUNTRYCODE", "Резидентство"],
    ["CLIENTTYPE", "Тип участника"],
    ["OPERATION_ID", "ID операции"],
    ["P_BANK_CLIENT", "Клиент субъекта финансового мониторинга"],
    ["ORGFORM", "Коды организационных форм"],
    ["BANKCITY", "Город банка"],
    ["AFFILIPDL", "AFFILIPDL"],
    ["BSACCOUNT", "Балансовый счет"],
    ["BANK", "Код банка клиента"],
    ["KBE", "Кбе/код"],
    ["AFFILNPDL", "AFFILNPDL"],
    ["AGREEMENTCLIENTKIND", "AGREEMENTCLIENTKIND"],
    ["LASTNAME", "Фамилия"],
    ["BSCLIENTROLE", "Роль участника (банк)"],
    ["IS_PDL", "ПДЛ"],
    ["MIDDLENAME", "Отчество"],
    ["NAME", "Полное наименование участника"],
    ["CLIENTKIND", "Вид участника"],
    ["CLIENTID", "ИИН/БИН"],
    ["P_SUBACCOUNT", "Субсчет участника операции"],
    ["BANKOPERATIONID", "BANKOPERATIONID"],
    ["P_CITIZENSHIP", "Гражданство"],
    ["BSCLIENTID", "№ клиента (в АБИС)"]
];

const OPERATOR_LABELS = {
    "=": "равно",
    "!=": "не равно",
    ">": "больше",
    ">=": "больше или равно",
    "<": "меньше",
    "<=": "меньше или равно",
    IN: "в списке",
    NOT_IN: "не в списке",
    CONTAINS: "содержит",
    STARTS_WITH: "начинается с",
    ENDS_WITH: "заканчивается на",
    IS_EMPTY: "пусто",
    IS_NOT_EMPTY: "не пусто"
};

const OPERATION_OPTIONS = OPERATION_FIELDS.map(([key, label]) => ({
    value: `operation.${key}`,
    key,
    label,
    group: "Поля операции"
}));
const MEMBER_OPTIONS = MEMBER_FIELDS.map(([key, label]) => ({
    value: `members.any.${key}`,
    key,
    label,
    group: "Поля участников"
}));
const FIELD_OPTIONS = [...OPERATION_OPTIONS, ...MEMBER_OPTIONS];
const HISTORY_MEMBER_FIELDS = MEMBER_OPTIONS.filter((option) => ["CLIENTID", "BSCLIENTID", "ACCOUNT"].includes(option.key));
const AMOUNT_FIELDS = OPERATION_OPTIONS.filter((option) => ["BASEAMOUNT", "CURRENCYAMOUNT", "BASEAMOUNT_CONTRACT", "CURRENCYAMOUNT_CONTRACT", "USDAMOUNT"].includes(option.key));

const tableBody = document.getElementById("algorithmsTableBody");
const searchInput = document.getElementById("algorithmSearch");
const form = document.getElementById("algorithmForm");
const editorTitle = document.getElementById("editorTitle");
const conditionsList = document.getElementById("conditionsList");
const historySection = document.getElementById("historySection");
const preview = document.getElementById("algorithmJsonPreview");
const jsonStatus = document.getElementById("jsonStatus");
const runOutput = document.getElementById("runOutput");

let algorithms = [];
let preservedComplexRules = [];

function value(id) {
    return document.getElementById(id).value.trim();
}

function setValue(id, nextValue) {
    document.getElementById(id).value = nextValue ?? "";
}

function checked(id) {
    return document.getElementById(id).checked;
}

function setChecked(id, nextValue) {
    document.getElementById(id).checked = Boolean(nextValue);
}

function numberOrNull(nextValue) {
    if (nextValue === null || nextValue === undefined || String(nextValue).trim() === "") {
        return null;
    }
    const normalized = String(nextValue).replace(/\u00a0/g, "").replace(/\s/g, "").replace(",", ".");
    const number = Number(normalized);
    return Number.isNaN(number) ? null : number;
}

function parseConditionValue(raw, operator) {
    if (operator === "IS_EMPTY" || operator === "IS_NOT_EMPTY") {
        return null;
    }
    if (operator === "IN" || operator === "NOT_IN") {
        return raw.split(",").map((item) => parseScalar(item.trim())).filter((item) => item !== "");
    }
    return parseScalar(raw);
}

function parseScalar(raw) {
    if (raw === "") {
        return "";
    }
    const normalizedNumber = raw.replace(/\u00a0/g, "").replace(/\s/g, "").replace(",", ".");
    const number = Number(normalizedNumber);
    return Number.isNaN(number) ? raw : number;
}

function normalizeKey(valueToNormalize) {
    return String(valueToNormalize || "")
        .replace(/^operation\./i, "")
        .replace(/^members\.any\./i, "")
        .replace(/^member\./i, "")
        .replace(/[_\-.]/g, "")
        .toLowerCase();
}

function findFieldOption(fieldValue) {
    const exact = FIELD_OPTIONS.find((option) => option.value === fieldValue || option.key === fieldValue);
    if (exact) {
        return exact;
    }
    const normalized = normalizeKey(fieldValue);
    return FIELD_OPTIONS.find((option) => normalizeKey(option.value) === normalized || normalizeKey(option.key) === normalized);
}

function displayField(fieldValue) {
    const option = findFieldOption(fieldValue);
    if (!option) {
        return `${fieldValue}`;
    }
    return `${option.label} · ${option.key}`;
}

function fieldKey(fieldValue) {
    const option = findFieldOption(fieldValue);
    return option ? option.key : String(fieldValue || "").replace(/^operation\./i, "").replace(/^members\.any\./i, "");
}

function groupedFieldOptionsHtml(selectedValue = "") {
    const selectedOption = findFieldOption(selectedValue);
    return ["Поля операции", "Поля участников"].map((group) => {
        const options = FIELD_OPTIONS.filter((option) => option.group === group)
            .map((option) => `<option value="${option.value}" ${selectedOption?.value === option.value ? "selected" : ""}>${escapeHtml(option.label)} · ${option.key}</option>`)
            .join("");
        return `<optgroup label="${group}">${options}</optgroup>`;
    }).join("");
}

function simpleOptionsHtml(options, selectedValue = "") {
    const selectedOption = options.find((option) => normalizeKey(option.value) === normalizeKey(selectedValue) || normalizeKey(option.key) === normalizeKey(selectedValue));
    return options.map((option) => `<option value="${option.key}" ${selectedOption?.key === option.key ? "selected" : ""}>${escapeHtml(option.label)} · ${option.key}</option>`).join("");
}

function operatorOptionsHtml(selectedOperator = "=") {
    return Object.entries(OPERATOR_LABELS)
        .map(([operator, label]) => `<option value="${operator}" ${operator === selectedOperator ? "selected" : ""}>${label}</option>`)
        .join("");
}

function statusBadge(active) {
    return active
        ? '<span class="status-pill success">Включен</span>'
        : '<span class="status-pill warning">Выключен</span>';
}

function typeLabel(type) {
    return type === "SUSPICIOUS" ? "Подозрительный" : "Пороговый";
}

function renderCounters() {
    document.getElementById("algorithmsTotal").textContent = algorithms.length;
    document.getElementById("algorithmsActive").textContent = algorithms.filter((item) => item.active).length;
    document.getElementById("algorithmsSuspicious").textContent = algorithms.filter((item) => item.type === "SUSPICIOUS").length;
    document.getElementById("algorithmsThreshold").textContent = algorithms.filter((item) => item.type === "THRESHOLD").length;
    document.getElementById("runScenarioCodes").value = algorithms.filter((item) => item.active).map((item) => item.scenarioCode).join(",");
}

function renderRows() {
    const query = searchInput.value.trim().toLowerCase();
    const rows = algorithms.filter((algorithm) => {
        const haystack = [
            algorithm.scenarioCode,
            algorithm.name,
            typeLabel(algorithm.type),
            algorithm.suspiciousTypeCode
        ].join(" ").toLowerCase();
        return haystack.includes(query);
    });

    if (!rows.length) {
        tableBody.innerHTML = '<div class="algorithm-empty">Алгоритмы не найдены.</div>';
        return;
    }

    tableBody.innerHTML = rows.map((algorithm) => `
        <button class="algorithm-row" type="button" data-id="${algorithm.id}">
            <span>
                <strong>${escapeHtml(algorithm.scenarioCode)}</strong>
                <small>${escapeHtml(algorithm.name || "Без названия")}</small>
            </span>
            <span class="algorithm-row-meta">
                ${statusBadge(algorithm.active)}
                <small>${typeLabel(algorithm.type)} · ${algorithm.suspiciousTypeCode || "-"}</small>
            </span>
        </button>
    `).join("");

    tableBody.querySelectorAll(".algorithm-row").forEach((row) => {
        row.addEventListener("click", () => editAlgorithm(Number(row.dataset.id)));
    });
}

function conditionRow(rule = {}) {
    const row = document.createElement("div");
    row.className = "condition-row";
    row.innerHTML = `
        <label class="condition-join-field">
            <span>Связка</span>
            <select class="condition-join">
                <option value="AND">И</option>
                <option value="OR">ИЛИ</option>
            </select>
            <em>Первое</em>
        </label>
        <label>
            <span>Поле</span>
            <select class="condition-field">${groupedFieldOptionsHtml(rule.field || "operation.BASEAMOUNT")}</select>
        </label>
        <label>
            <span>Оператор</span>
            <select class="condition-operator">${operatorOptionsHtml(rule.operator || "=")}</select>
        </label>
        <label>
            <span>Значение</span>
            <input class="condition-value" placeholder="11200 или 831,832">
        </label>
        <button class="action-button" type="button" title="Удалить"><svg><use href="icons.svg#icon-trash"></use></svg></button>
    `;
    row.querySelector(".condition-join").value = rule.join || "AND";
    row.querySelector(".condition-value").value = Array.isArray(rule.value) ? rule.value.join(", ") : (rule.value ?? "");
    row.querySelector("button").addEventListener("click", () => {
        row.remove();
        refreshConditionJoinControls();
        updatePreview();
    });
    row.querySelectorAll("select,input").forEach((input) => {
        input.addEventListener("input", updatePreview);
        input.addEventListener("change", updatePreview);
    });
    conditionsList.appendChild(row);
    refreshConditionJoinControls();
}

function readConditionRows() {
    return [...conditionsList.querySelectorAll(".condition-row")].map((row, index) => {
        const field = row.querySelector(".condition-field").value;
        const operator = row.querySelector(".condition-operator").value;
        const rawValue = row.querySelector(".condition-value").value;
        const rule = { field, operator };
        const parsedValue = parseConditionValue(rawValue, operator);
        if (parsedValue !== null) {
            rule.value = parsedValue;
        }
        return {
            join: index === 0 ? "AND" : row.querySelector(".condition-join").value,
            rule
        };
    });
}

function refreshConditionJoinControls() {
    [...conditionsList.querySelectorAll(".condition-row")].forEach((row, index) => {
        const joinField = row.querySelector(".condition-join-field");
        const joinSelect = row.querySelector(".condition-join");
        joinField.classList.toggle("is-first", index === 0);
        joinSelect.disabled = index === 0;
    });
}

function composeConditionTree(conditionRows) {
    const rows = [
        ...conditionRows,
        ...preservedComplexRules.map((rule) => ({ join: "AND", rule }))
    ].filter((item) => item.rule);

    if (!rows.length) {
        return { logic: "AND", rules: [] };
    }
    if (rows.length === 1) {
        return { logic: "AND", rules: [rows[0].rule] };
    }

    const joins = rows.slice(1).map((item) => item.join || "AND");
    if (joins.every((join) => join === joins[0])) {
        return {
            logic: joins[0],
            rules: rows.map((item) => item.rule)
        };
    }

    let tree = rows[0].rule;
    for (let index = 1; index < rows.length; index += 1) {
        tree = {
            logic: rows[index].join || "AND",
            rules: [tree, rows[index].rule]
        };
    }
    return tree;
}

function flattenConditionRows(node, join = "AND") {
    if (!node || typeof node !== "object") {
        return [];
    }
    if (node.field) {
        return [{ ...node, join }];
    }
    if (!Array.isArray(node.rules)) {
        return [];
    }
    const logic = node.logic || join || "AND";
    return node.rules.flatMap((rule, index) => {
        const rows = flattenConditionRows(rule, logic);
        if (index > 0 && rows[0]) {
            rows[0].join = logic;
        }
        return rows;
    });
}

function buildConditions() {
    const conditions = composeConditionTree(readConditionRows());

    if (value("algorithmType") === "SUSPICIOUS") {
        const aggregate = {
            amountField: value("historyAmountField") || "BASEAMOUNT"
        };
        const minCount = numberOrNull(value("historyMinCount"));
        const minSum = numberOrNull(value("historyMinSum"));
        if (minCount !== null) {
            aggregate.count = { operator: ">=", value: minCount };
        }
        if (minSum !== null) {
            aggregate.sum = { operator: ">=", value: minSum };
        }
        conditions.history = {
            lookbackDays: numberOrNull(value("lookbackDays")) || 0,
            includeCurrent: value("historyIncludeCurrent") === "true",
            anchorMember: {
                field: value("historyMatchField"),
                role: numberOrNull(value("anchorRole"))
            },
            candidateMember: {
                field: value("historyMatchField"),
                role: numberOrNull(value("candidateRole"))
            },
            operationConditions: {
                logic: "AND",
                rules: []
            },
            aggregate
        };
        Object.keys(conditions.history.anchorMember).forEach((key) => {
            if (conditions.history.anchorMember[key] === null || conditions.history.anchorMember[key] === "") {
                delete conditions.history.anchorMember[key];
            }
        });
        Object.keys(conditions.history.candidateMember).forEach((key) => {
            if (conditions.history.candidateMember[key] === null || conditions.history.candidateMember[key] === "") {
                delete conditions.history.candidateMember[key];
            }
        });
    }
    return conditions;
}

function deriveFieldsFromConditions(conditions) {
    const fields = new Set();
    const collect = (rule) => {
        const key = fieldKey(rule.field);
        if (key) {
            fields.add(key);
        }
        (rule.rules || []).forEach(collect);
    };
    (conditions.rules || []).forEach(collect);
    if (conditions.history?.aggregate?.amountField) {
        fields.add(fieldKey(conditions.history.aggregate.amountField));
    }
    if (conditions.history?.anchorMember?.field) {
        fields.add(fieldKey(conditions.history.anchorMember.field));
    }
    if (conditions.history?.candidateMember?.field) {
        fields.add(fieldKey(conditions.history.candidateMember.field));
    }
    return [...fields].filter(Boolean);
}

function buildPayload() {
    const thresholds = {};
    const thresholdAmount = numberOrNull(value("thresholdAmount"));
    const thresholdCount = numberOrNull(value("thresholdCount"));
    if (thresholdAmount !== null) {
        thresholds.amount = thresholdAmount;
    }
    if (thresholdCount !== null) {
        thresholds.count = thresholdCount;
    }

    const conditions = buildConditions();

    return {
        id: numberOrNull(value("algorithmId")),
        type: value("algorithmType"),
        scenarioCode: value("scenarioCode"),
        name: value("algorithmName"),
        description: value("algorithmDescription"),
        active: checked("algorithmActive"),
        suspiciousTypeCode: numberOrNull(value("suspiciousTypeCode")),
        operationStatus: numberOrNull(value("operationStatus")) || 1,
        conditions,
        thresholds,
        fields: deriveFieldsFromConditions(conditions)
    };
}

function updatePreview() {
    const isSuspicious = value("algorithmType") === "SUSPICIOUS";
    historySection.hidden = !isSuspicious;
    try {
        preview.textContent = JSON.stringify(buildPayload(), null, 2);
        jsonStatus.textContent = "готово";
        jsonStatus.className = "status-pill info";
    } catch (error) {
        preview.textContent = error.message;
        jsonStatus.textContent = "ошибка";
        jsonStatus.className = "status-pill danger";
    }
}

function syncTypeControls(type) {
    setValue("algorithmType", type);
    document.querySelectorAll("[name='algorithmTypeRadio']").forEach((radio) => {
        radio.checked = radio.value === type;
    });
    updatePreview();
}

function resetForm() {
    form.reset();
    setValue("algorithmId", "");
    setValue("operationStatus", "1");
    setChecked("algorithmActive", true);
    preservedComplexRules = [];
    conditionsList.innerHTML = "";
    conditionRow();
    syncTypeControls("THRESHOLD");
    editorTitle.textContent = "Новый алгоритм";
}

function editAlgorithm(id) {
    const algorithm = algorithms.find((item) => item.id === id);
    if (!algorithm) {
        return;
    }
    setValue("algorithmId", algorithm.id);
    setValue("scenarioCode", algorithm.scenarioCode);
    setValue("suspiciousTypeCode", algorithm.suspiciousTypeCode);
    setValue("operationStatus", algorithm.operationStatus || 1);
    setValue("algorithmName", algorithm.name);
    setValue("algorithmDescription", algorithm.description);
    setChecked("algorithmActive", algorithm.active);
    setValue("thresholdAmount", algorithm.thresholds?.amount ?? "");
    setValue("thresholdCount", algorithm.thresholds?.count ?? "");

    conditionsList.innerHTML = "";
    preservedComplexRules = [];
    const visibleRules = flattenConditionRows(algorithm.conditions);
    if (visibleRules.length) {
        visibleRules.forEach(conditionRow);
    } else {
        conditionRow();
    }

    const history = algorithm.conditions?.history || {};
    setValue("lookbackDays", history.lookbackDays ?? 7);
    setValue("historyMatchField", fieldKey(history.anchorMember?.field || history.candidateMember?.field || "CLIENTID"));
    setValue("anchorRole", history.anchorMember?.role ?? "");
    setValue("candidateRole", history.candidateMember?.role ?? "");
    setValue("historyMinCount", history.aggregate?.count?.value ?? "");
    setValue("historyMinSum", history.aggregate?.sum?.value ?? "");
    setValue("historyAmountField", fieldKey(history.aggregate?.amountField || "BASEAMOUNT"));
    setValue("historyIncludeCurrent", String(history.includeCurrent ?? true));
    syncTypeControls(algorithm.type);
    editorTitle.textContent = `Редактирование ${algorithm.scenarioCode}`;
}

async function loadAlgorithms() {
    tableBody.innerHTML = '<div class="algorithm-empty">Загрузка алгоритмов...</div>';
    try {
        const payload = await getAlgorithms();
        algorithms = payload.algorithms || [];
        renderCounters();
        renderRows();
    } catch (error) {
        tableBody.innerHTML = `<div class="algorithm-empty">Ошибка загрузки: ${escapeHtml(error.message)}</div>`;
    }
}

function fillStaticSelects() {
    document.getElementById("historyMatchField").innerHTML = simpleOptionsHtml(HISTORY_MEMBER_FIELDS, "CLIENTID");
    document.getElementById("historyAmountField").innerHTML = simpleOptionsHtml(AMOUNT_FIELDS, "BASEAMOUNT");
}

function bindForm() {
    document.getElementById("newAlgorithmButton").addEventListener("click", resetForm);
    document.getElementById("refreshAlgorithmsButton").addEventListener("click", loadAlgorithms);
    document.getElementById("addConditionButton").addEventListener("click", () => {
        conditionRow();
        updatePreview();
    });
    document.getElementById("saveAlgorithmButton").addEventListener("click", async () => {
        const payload = buildPayload();
        if (!payload.scenarioCode || !payload.name) {
            runOutput.textContent = "Код сценария и название обязательны.";
            return;
        }
        const result = await saveAlgorithm(payload);
        runOutput.textContent = `Сохранено: ${result.algorithm.scenarioCode}`;
        await loadAlgorithms();
        editAlgorithm(result.algorithm.id);
    });

    searchInput.addEventListener("input", renderRows);
    document.querySelectorAll("[name='algorithmTypeRadio']").forEach((radio) => {
        radio.addEventListener("change", () => syncTypeControls(radio.value));
    });
    form.querySelectorAll("input,select,textarea").forEach((input) => {
        input.addEventListener("input", updatePreview);
        input.addEventListener("change", updatePreview);
    });
}

function bindRun() {
    const now = new Date();
    const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    document.getElementById("runPeriodFrom").value = toLocalInputValue(dayAgo);
    document.getElementById("runPeriodTo").value = toLocalInputValue(now);

    document.getElementById("runCheckButton").addEventListener("click", async () => {
        runOutput.textContent = "Проверка запущена...";
        try {
            const request = {
                triggeredBy: value("runTriggeredBy") || "manual-ui",
                periodFrom: document.getElementById("runPeriodFrom").value,
                periodTo: document.getElementById("runPeriodTo").value,
                scenarioCodes: value("runScenarioCodes").split(",").map((item) => item.trim()).filter(Boolean),
                uncheckedOnly: checked("runUncheckedOnly"),
                useAi: checked("runUseAi")
            };
            const result = await runAmlCheck(request);
            runOutput.textContent = JSON.stringify(result, null, 2);
        } catch (error) {
            runOutput.textContent = `Ошибка запуска: ${error.message}`;
        }
    });
}

function toLocalInputValue(date) {
    const shifted = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return shifted.toISOString().slice(0, 16);
}

function escapeHtml(valueToEscape) {
    return String(valueToEscape ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}

fillStaticSelects();
bindForm();
bindRun();
resetForm();
loadAlgorithms();
})();
