(() => {
const AML_API_BASE = window.AML_API_BASE || "http://localhost:8084";

async function fetchJson(url, options = {}) {
    const response = await fetch(url, {
        ...options,
        headers: {
            Accept: "application/json",
            ...(options.body ? { "Content-Type": "application/json" } : {}),
            ...(options.headers || {})
        }
    });
    const payload = await readPayload(response);
    if (!response.ok) {
        throw new Error(payload.detail || payload.message || payload.error || `HTTP ${response.status}`);
    }
    return payload;
}

async function sendJson(url, method, body) {
    return fetchJson(url, {
        method,
        body: JSON.stringify(body || {})
    });
}

function amlUrl(path) {
    return `${AML_API_BASE}${path}`;
}

async function readPayload(response) {
    const text = await response.text();
    if (!text) {
        return {};
    }
    try {
        return JSON.parse(text);
    } catch {
        return { message: text };
    }
}

function toBoolean(value) {
    if (value === true || value === 1) {
        return true;
    }
    if (value === false || value === 0 || value === null || value === undefined) {
        return false;
    }
    const normalized = String(value).trim().toLowerCase();
    return normalized === "1" || normalized === "true" || normalized === "yes" || normalized === "да";
}

function formatAmount(value) {
    if (value === null || value === undefined || value === "") {
        return "-";
    }
    const number = Number(value);
    if (Number.isNaN(number)) {
        return value;
    }
    return number.toLocaleString("ru-RU", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}

function yesNo(value) {
    return toBoolean(value) ? "Да" : "Нет";
}

function operationStatus(operation) {
    return toBoolean(operation.p_checked) ? "Операция проверена" : "Не проверено";
}

window.COMPLIANCE_API = {
    getOperations: () => fetchJson("/api/operations"),
    getOperationDetail: (id) => fetchJson(`/api/operations/${encodeURIComponent(id)}`),
    getClients: () => fetchJson("/api/clients"),
    getClientDetail: (id) => fetchJson(`/api/clients/${encodeURIComponent(id)}`),
    getClientFlow: (params = {}) => {
        const searchParams = new URLSearchParams();
        Object.entries(params).forEach(([key, value]) => {
            if (value !== null && value !== undefined && String(value).trim() !== "") {
                searchParams.set(key, value);
            }
        });
        return fetchJson(`/api/analysis/client-flow?${searchParams}`);
    },
    getAlgorithms: () => fetchJson(amlUrl("/api/aml/algorithms")),
    saveAlgorithm: (algorithm) => {
        const id = algorithm.id;
        return id
            ? sendJson(amlUrl(`/api/aml/algorithms/${encodeURIComponent(id)}`), "PUT", algorithm)
            : sendJson(amlUrl("/api/aml/algorithms"), "POST", algorithm);
    },
    setAlgorithmActive: (id, active) => sendJson(amlUrl(`/api/aml/algorithms/${encodeURIComponent(id)}/active`), "PATCH", { active }),
    runAmlCheck: (request) => sendJson(amlUrl("/api/aml/check-runs"), "POST", request),
    getCheckRuns: () => fetchJson(amlUrl("/api/aml/check-runs")),
    getDetectedOperations: (params = {}) => {
        const searchParams = new URLSearchParams();
        Object.entries(params).forEach(([key, value]) => {
            if (value !== null && value !== undefined && String(value).trim() !== "") {
                searchParams.set(key, value);
            }
        });
        const suffix = searchParams.toString() ? `?${searchParams}` : "";
        return fetchJson(`/api/aml/detected${suffix}`);
    },
    getDetectedDetail: (id) => fetchJson(`/api/aml/detected/${encodeURIComponent(id)}`),
    archiveDetectedOperation: (id) => sendJson(`/api/aml/detected/${encodeURIComponent(id)}/archive`, "POST"),
    sendDetectedOperation: (id) => sendJson(`/api/aml/detected/${encodeURIComponent(id)}/send-to-kfm`, "POST"),
    formatAmount,
    operationStatus,
    toBoolean,
    yesNo
};
})();
