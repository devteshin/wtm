import jwt_decode from "jwt-decode";

const BASE_URL = "/api";
const TASKS_LIST = "tasks";
const TASK_POSITIONS = "task";
const LOGIN = "login";
const CHANGE_PASSWORD = "change_password";
const STOCK = "stock";
const OPERATION = "operation";
const OPERATION_CREATE = "operation/create";
const OPERATION_UPDATE = "operation/update";
const OPERATION_DELETE = "operation/delete";
const OPERATION_UPDATE_TASK = "operation/update_task";
const CHECK_OPERATION_NAME = "operation/check_name";
const MATERIAL = "material";
const METRICS_INVENOTORY_AGING = "metrics_inventory_aging";
const PRODUCTION_REPORT = "production_report";
const PRODUCTION_GRAPH = "production_graph";
const SEARCH_MATERIAL = "search_materials";
const SEARCH_OPERATION = "search_operations";
const JOURNAL_ZONE_DOCS = "journal_zone_docs";
const DOC = "doc";
const JOB = "job";
const DNM = "dnm";
const ARRIVAL = "arrival";
const ARRIVAL_DELETE = "arrival/delete";
const ARRIVAL_CREATE = "arrival/create";
const MATERIAL_CREATE = "material/create";
const RGW = "rest_gross_weight";
const TASKS_PROGRESS = "tasks_progress";
const CHECK_ITEM = "check_item";


type user = {
    can_login: number;
    id: string;
    employee_name: string;
    login: string;
    role_id: number;
}

export class UnauthorizedError extends Error {
    constructor() {
        super("Unauthorized");
        this.name = "UnauthorizedError";
    }
}

export class ApiRequestError extends Error {
    status: number;

    constructor(message: string, status: number) {
        super(message);
        this.status = status;
    }
}

class ClientAPI {
    currentUser: user | null = null;
    token: string | null;
    constructor() {
        this.currentUser = null;
        this.token = null;
    }

    decodeToken() {
        /** декодирование токена */
        if (this.token) {
            const decode_token = jwt_decode(this.token);
            this.currentUser = decode_token ? decode_token["payload"] : null;
        }
    }

    checkToken() {
        if (!this.token) {
            this.token = window.localStorage.getItem("token");
        }
        if (!this.currentUser && this.token) {
            this.decodeToken();
        }
    }

    private buildQuery<T extends object>(params: T): string {
        const qs = new URLSearchParams();
        Object.entries(params).forEach(([key, value]) => {
            if (value !== undefined && value !== null) {
                qs.append(key, String(value));
            }
        });
        return qs.toString();
    }    

    private async request<T>(url: string, init?: RequestInit): Promise<T> {
        this.checkToken();

        const response = await fetch(url, {
            ...init,
            headers: {
                ...(init?.headers as Record<string, string> | undefined),
                ...this.requestHeaders(),
            },
        });

        if (response.status === 403) {
            window.localStorage.removeItem("token");
            // TODO: заменить на unauthorizedHandler?.() из main.ts после подключения роутера
            location.href = "/login";
            throw new UnauthorizedError();
        }
        if (!response.ok) {
            let detail = "";
            try {
                detail = (await response.json())?.detail ?? "";
            } catch { /* тело не JSON — обходимся без detail */ }
            throw new ApiRequestError(detail || `HTTP ${response.status}`, response.status);
        }
        if (response.status === 204) {
            return undefined as T;
        }
        return (await response.json()) as T;
    }

    private static sleep(ms: number): Promise<void> {
        return new Promise(resolve => setTimeout(resolve, ms));
    }    

    /** ретрай для идемпотентных GET: переживаем обрывы соединения и случайные 5xx */
    async requestSafe<T>(fn: () => Promise<T>, attempts = 3): Promise<T> {
        let lastErr: unknown;
        for (let i = 0; i < attempts; i++) {
            try {
                return await fn();
            } catch (e) {
                lastErr = e;
                const status = (e as { status?: number }).status;
                // 4xx — осмысленный ответ сервера, повторять бессмысленно
                if (typeof status === "number" && status >= 400 && status < 500) throw e;
                await ClientAPI.sleep(150 * 2 ** i);   // 150, 300, 600, 1200 мс
            }
        }
        throw lastErr;
    }

    requestHeaders(): HeadersInit {
        return this.token ? { token: this.token } : {};
    }

    async fetchMaterialsMeta() {
        this.checkToken();
        const response = await fetch(`${BASE_URL}/materials`, { headers: this.requestHeaders() });
        if (response.status === 403) {
            window.localStorage.removeItem("token");
            location.href = "/login";
        }
        const body = await response.json();
        return body;
    }

    async fetchMaterialsData(params: frontend.IMaterialsQueryParams = {}) {
        this.checkToken();

        const queryParams = new URLSearchParams();
        Object.entries(params).forEach(([key, value]) => {
            if (value !== undefined && value !== null) {
            queryParams.append(key, String(value));
            }
        });

        const url = `${BASE_URL}/materials_data${
            queryParams.toString() ? `?${queryParams.toString()}` : ''
        }`;        

        const response = await fetch(url, { headers: this.requestHeaders() });
        if (response.status === 403) {
            window.localStorage.removeItem("token");
            location.href = "/login";
        }
        const body = await response.json();
        return body;
    }

/*     async fetchMeasurementsMeta(params: frontend.IMeasurementsMetaQueryParams = {}) {
        this.checkToken();

        const queryParams = new URLSearchParams();
        Object.entries(params).forEach(([key, value]) => {
            if (value !== undefined && value !== null) {
            queryParams.append(key, String(value));
            }
        });

        const url = `${BASE_URL}/measurements_meta${
            queryParams.toString() ? `?${queryParams.toString()}` : ''
        }`;        

        console.log('url', url);
        const response = await fetch(url, { headers: this.requestHeaders() });
        if (response.status === 403) {
            window.localStorage.removeItem("token");
            location.href = "/login";
        }
        const body = await response.json();
        return body;
    }

    async fetchMeasurementsData(params: frontend.IMeasurementsQueryParams = {}) {
        this.checkToken();

        const queryParams = new URLSearchParams();
        Object.entries(params).forEach(([key, value]) => {
            if (value !== undefined && value !== null) {
            queryParams.append(key, String(value));
            }
        });

        const url = `${BASE_URL}/measurements_data${
            queryParams.toString() ? `?${queryParams.toString()}` : ''
        }`;        

        const response = await fetch(url, { headers: this.requestHeaders() });
        if (response.status === 403) {
            window.localStorage.removeItem("token");
            location.href = "/login";
        }
        const body = await response.json();
        return body;
    }
    

    
    async fetchMeasurementsLast(): Promise<frontend.IMeasurementLast[]> {
        this.checkToken();
        const response = await fetch(`${BASE_URL}/measurements_last`, { headers: this.requestHeaders() });
        if (response.status === 403) {
            window.localStorage.removeItem("token");
            location.href = "/login";
        }
        return await response.json();
    }

    async fetchMeasurementsChart(params: frontend.IMeasurementsChartQueryParams): Promise<frontend.IMeasurementChart[]> {
        this.checkToken();
        const qs = new URLSearchParams({
            meas_id: String(params.meas_id),
            date_start: params.meas_date_start,
            date_end: params.meas_date_end,
        });
        const response = await fetch(`${BASE_URL}/measurements_chart?${qs}`, {
            headers: this.requestHeaders(),
        });
        if (!response.ok) {
            throw new Error(`measurements_chart: HTTP ${response.status}`);
        }
        return await response.json();
    }
 */

    async fetchMeasurementsMeta(
        params: frontend.IMeasurementsMetaQueryParams = {},
    ): Promise<frontend.IMeasurementsMeta> {
        const qs = this.buildQuery(params);
        return this.request(`${BASE_URL}/measurements_meta${qs ? `?${qs}` : ""}`);
    }

    async fetchMeasurementsData(
        params: frontend.IMeasurementsQueryParams = {},
    ): Promise<frontend.IMeasurementsData[]> {
        const qs = this.buildQuery(params);
        return this.request(`${BASE_URL}/measurements_data${qs ? `?${qs}` : ""}`);
    }

    async fetchMeasurementsLast(): Promise<frontend.IMeasurementLast[]> {
        return this.request(`${BASE_URL}/measurements_last`);
    }

    async fetchMeasurementsChart(
        params: frontend.IMeasurementsChartQueryParams,
    ): Promise<frontend.IMeasurementChart[]> {
        const qs = new URLSearchParams({ meas_id: String(params.meas_id) });
        if (params.material_id !== undefined)  qs.set('material_id', String(params.material_id));
        if (params.operation_id !== undefined) qs.set('operation_id', String(params.operation_id));
        if (params.meas_date_start)            qs.set('meas_date_start', params.meas_date_start);
        if (params.meas_date_end)              qs.set('meas_date_end', params.meas_date_end);
        return this.request(`${BASE_URL}/measurements_chart?${qs}`);
    }

    async fetchProcessingSchemeMeasurements(
        schemeId: number,
    ): Promise<frontend.IProcessingSchemeMeasurement[]> {
        return this.request(`${BASE_URL}/processing_scheme_measurements/${schemeId}`);
    }

    async fetchProcessingSchemes(): Promise<frontend.IProcessingScheme[]> {
        return this.request(`${BASE_URL}/processing_schemes`);
    }

    async fetchReceiptMeta(): Promise<frontend.IReceiptMeta> {
        return this.requestSafe(() =>
            this.request<frontend.IReceiptMeta>(`${BASE_URL}/receipt/meta`));
    }

    async fetchReceiptDoc(params: {
        doc_id?: number;
        doc_number?: string;
        }): Promise<frontend.IReceiptDocs> {
        if (!params.doc_id && !params.doc_number) {
            throw new Error('fetchReceiptDoc: требуется doc_id или doc_number');
        }
        const qs = this.buildQuery(params);
        return this.requestSafe(() =>
            this.request<frontend.IReceiptDocs>(`${BASE_URL}/receipt/docs${qs ? `?${qs}` : ''}`));
    }

    async saveReceiptDoc(payload: frontend.IReceiptSavePayload): Promise<frontend.IReceiptSaveResult> {
        return this.request<frontend.IReceiptSaveResult>(`${BASE_URL}/receipt/save`, {
            method: "POST",
            body: JSON.stringify(payload),
        });
    }

    async deleteReceiptDoc(query: { doc_id: number }): Promise<void> {
        const p = new URLSearchParams({ doc_id: String(query.doc_id) });
        return this.request<void>(`${BASE_URL}/receipt/delete?${p.toString()}`);
    }


    async fetchMetricsInventoryAging(params: frontend.IMetricsInventoryAgingQueryParams = {}) {
        this.checkToken();

        const queryParams = new URLSearchParams();
        Object.entries(params).forEach(([key, value]) => {
            if (value !== undefined && value !== null) {
            queryParams.append(key, String(value));
            }
        });

        const url = `${BASE_URL}/${METRICS_INVENOTORY_AGING}${
            queryParams.toString() ? `?${queryParams.toString()}` : ''
        }`;        

        const response = await fetch(url, { headers: this.requestHeaders() });
        if (response.status === 403) {
            window.localStorage.removeItem("token");
            location.href = "/login";
        }
        const body = await response.json();
        return body;
    }

    async fetchZoneDocs(params: frontend.IZoneDocsQueryParams = {}) {
        this.checkToken();

        const queryParams = new URLSearchParams();
        Object.entries(params).forEach(([key, value]) => {
            if (value !== undefined && value !== null) {
            queryParams.append(key, String(value));
            }
        });

        const url = `${BASE_URL}/${JOURNAL_ZONE_DOCS}${
            queryParams.toString() ? `?${queryParams.toString()}` : ''
        }`;        

        const response = await fetch(url, { headers: this.requestHeaders() });
        if (response.status === 403) {
            window.localStorage.removeItem("token");
            location.href = "/login";
        }
        const body = await response.json();
        return body;
    }

    async fetchProductionReportData(params: frontend.IProductionReportQueryParams = {}) {
        this.checkToken();

        const queryParams = new URLSearchParams();
        Object.entries(params).forEach(([key, value]) => {
            if (value !== undefined && value !== null) {
            queryParams.append(key, String(value));
            }
        });

        const url = `${BASE_URL}/${PRODUCTION_REPORT}${
            queryParams.toString() ? `?${queryParams.toString()}` : ''
        }`;        

        const response = await fetch(url, { headers: this.requestHeaders() });
        if (response.status === 403) {
            window.localStorage.removeItem("token");
            location.href = "/login";
        }
        const body = await response.json();
        return body;
    }

    async fetchProductionGraphData(params: frontend.IProductionGraphQueryParams = {}) {
        this.checkToken();

        const queryParams = new URLSearchParams();
        Object.entries(params).forEach(([key, value]) => {
            if (value !== undefined && value !== null) {
            queryParams.append(key, String(value));
            }
        });

        const url = `${BASE_URL}/${PRODUCTION_GRAPH}${
            queryParams.toString() ? `?${queryParams.toString()}` : ''
        }`;        

        const response = await fetch(url, { headers: this.requestHeaders() });
        if (response.status === 403) {
            window.localStorage.removeItem("token");
            location.href = "/login";
        }
        const body = await response.json();
        return body;
    }

    async fetchSelectionData(params: frontend.ISelectionQueryParams = {}) {
        this.checkToken();

        const queryParams = new URLSearchParams();
        Object.entries(params).forEach(([key, value]) => {
            if (value !== undefined && value !== null) {
            queryParams.append(key, String(value));
            }
        });

        const url = `${BASE_URL}/selection_data${
            queryParams.toString() ? `?${queryParams.toString()}` : ''
        }`;        

        const response = await fetch(url, { headers: this.requestHeaders() });
        if (response.status === 403) {
            window.localStorage.removeItem("token");
            location.href = "/login";
        }
        const body = await response.json();
        return body;
    }


    async fetchDNMDocNumber(operationId: number): Promise<string> {
        const body = await this.request<string>(
            `${BASE_URL}/${DNM}/${operationId}`,
        );
        return body;
    }

    async searchMaterials(material_substring: string, limit: number) {
        this.checkToken();

        const params = new URLSearchParams({
            material_substring: material_substring,
            limit: String(limit),
        });

        const url = `${BASE_URL}/${SEARCH_MATERIAL}?${params.toString()}`;

        const response = await fetch(url, { headers: this.requestHeaders() });
        if (response.status === 403) {
            window.localStorage.removeItem("token");
            location.href = "/login";
        }

        return response.json();
    }

    async searchOperations(operation_substring: string, limit: number) {
        this.checkToken();

        const params = new URLSearchParams({
            operation_substring: operation_substring,
            limit: String(limit),
        });

        const url = `${BASE_URL}/${SEARCH_OPERATION}?${params.toString()}`;

        const response = await fetch(url, { headers: this.requestHeaders() });
        if (response.status === 403) {
            window.localStorage.removeItem("token");
            location.href = "/login";
        }

        return response.json();
    }

    async fetchOperations(stockID: number, activeOperationMode: boolean) {
    this.checkToken();

    const path = `${BASE_URL}/${STOCK}/${stockID}/operations`;
    const query = `?activeOperationMode=${activeOperationMode ? '1' : '0'}`;

    const url = path + query;

    const response = await fetch(url, { headers: this.requestHeaders() });
    if (response.status === 403) {
        window.localStorage.removeItem("token");
        location.href = "/login";
    }

    return response.json();
    }

    async fetchOperationsMeta(stockID: number) {
        this.checkToken();
        const response = await fetch(`${BASE_URL}/${STOCK}/${stockID}/operations_meta`, { headers: this.requestHeaders() });
        if (response.status === 403) {
            window.localStorage.removeItem("token");
            location.href = "/login";
        }
        const body = await response.json();
        return body;
    }

    async fetchOperationData(operationID: number) {
        this.checkToken();
        const response = await fetch(`${BASE_URL}/${OPERATION}/${operationID}/operation_data`, { headers: this.requestHeaders() });
        if (response.status === 403) {
            window.localStorage.removeItem("token");
            location.href = "/login";
        }
        const body = await response.json();
        return body;
    }


    async fetchOperation(stockID: number, operationID: number) {
        this.checkToken();
        const response = await fetch(`${BASE_URL}/${STOCK}/${stockID}/${OPERATION}/${operationID}`, { headers: this.requestHeaders() });
        if (response.status === 403) {
            window.localStorage.removeItem("token");
            location.href = "/login";
        }
        const body = await response.json();
        return body;
    }

    async fetchMaxTareID(material: string) {
        this.checkToken();
        const response = await fetch(`${BASE_URL}/${MATERIAL}/${material}`, { headers: this.requestHeaders() });
        if (response.status === 403) {
            window.localStorage.removeItem("token");
            location.href = "/login";
        }
        const body = await response.json();
        return body;
    }

    async fetchArrival(stockID: number, operationID: number, docID: number) {
        /** получение списка позиций в документе приема из производства */
        this.checkToken();
        const response = await fetch(`${BASE_URL}/${STOCK}/${stockID}/${OPERATION}/${operationID}/${DOC}/${docID}`, { headers: this.requestHeaders() });
        if (response.status === 403) {
            window.localStorage.removeItem("token");
            location.href = "/login";
        }
        if (response.status === 404) {
            alert("Документ не найден");
            location.href = "/";
        }
        if (response.status !== 200) {
            location.href = "/stock/" + stockID + "/operations";
        }
        const body = await response.json();
        return body;
    }

    async fetchStocks() {
        this.checkToken();
        const response = await fetch(`${BASE_URL}/stocks`, { headers: this.requestHeaders() });
        if (response.status === 403) {
            window.localStorage.removeItem("token");
            location.href = "/login";
        }
        const body = await response.json();
        return body;
    }

    async fetchTasksList(stockID: number) {
        /** получение списка задач */
        this.checkToken();
        const response = await fetch(`${BASE_URL}/${STOCK}/${stockID}/${TASKS_LIST}`, { headers: this.requestHeaders() });
        if (response.status === 403) {
            window.localStorage.removeItem("token");
            location.href = "/login";
        }
        const body = await response.json();
        return body;
    }

    async fetchTasksProgress(stockID: number) {
        /** получение списка прогресса по задачам */
        this.checkToken();
        const response = await fetch(`${BASE_URL}/${STOCK}/${stockID}/${TASKS_PROGRESS}`, { headers: this.requestHeaders() });
        if (response.status === 403) {
            window.localStorage.removeItem("token");
            location.href = "/login";
        }
        const body = await response.json();
        return body;
    }

    async fetchTask(stockID: number, taskID: number, materialID: number, tareType: string): Promise<frontend.ITaskP> {
        /** получение списка позиций в задаче */
        this.checkToken();
        const response = await fetch(`${BASE_URL}/${STOCK}/${stockID}/${TASK_POSITIONS}/${taskID}/${MATERIAL}/${materialID}?tareType=${tareType}`, { headers: this.requestHeaders() });
        if (response.status === 403) {
            window.localStorage.removeItem("token");
            location.href = "/login";
        }
        if (response.status === 404) {
            alert("Задача не найдена");
            location.href = "/";
        }
        if (response.status !== 200) {
            location.href = "/";
        }
        const body = await response.json();
        body.jobs.forEach(job => job.done = Boolean(job.done));
        return body;
    }

    async updateJobStatus(taskID: number, materialID: number, taraID: number, netWeightFact: number, restGrossWeight: number, processingID: number, done: boolean) {
        const url = `${BASE_URL}/${JOB}`;
        const payload = {
            taskID,
            materialID,
            taraID,
            netWeightFact,
            restGrossWeight,
            processingID,
            done
        };
        const headers = {
            "Content-Type": "application/json",
            ...this.requestHeaders()
        };
        const response = await fetch(url, { method: "PUT", headers, body: JSON.stringify(payload) });
        if (response.status !== 201) {
            throw new Error(await response.text());
        }
        return;
    }

    async updateJobsStatus(payload: any) {
        const url = `${BASE_URL}/${JOB}`;
        const headers = {
            "Content-Type": "application/json",
            ...this.requestHeaders()
        };
        
        const response = await fetch(url, { method: "POST", headers, body: JSON.stringify(payload) });
        if (response.status !== 201) {
            throw new Error(await response.text());
        }

        return;
    }

    handleError(error) {
        if (error instanceof Error) {
            alert(error);
        } else {
            alert("Произошла неопознанная ошибка");
        }
        return;
    }

    async updateArrival(payload: any) {
        const url = `${BASE_URL}/${ARRIVAL}`;
        const headers = {
            "Content-Type": "application/json",
            ...this.requestHeaders()
        };

        try {
            const response = await fetch(url, { method: "POST", headers, body: JSON.stringify(payload) });
            const responseBody = await response.text(); // Считываем тело ответа как текст

            if (!response.ok) {
                let errorMessage;
                try {
                    const errorData = JSON.parse(responseBody); // Пробуем распарсить текст как JSON
                    errorMessage = errorData.message || "Неизвестная ошибка"; // Получаем сообщение об ошибке
                } catch {
                    errorMessage = responseBody || "Неизвестная ошибка"; // Если не удалось распарсить как JSON, используем текст
                }
                throw new Error(errorMessage);
            }
        } catch (error) {
            this.handleError(error);
            return false
        }                
        return true;
    }

    async createMaterial(payload: frontend.INamePayload): Promise<number> {
        const body = await this.request<frontend.ICreatedId>(
            `${BASE_URL}/${MATERIAL_CREATE}`,
            { method: "POST", body: JSON.stringify(payload) },
        );
        return body.id;
    }

    async createOperation(payload: frontend.INamePayload): Promise<number> {
        const body = await this.request<frontend.ICreatedId>(
            `${BASE_URL}/${OPERATION_CREATE}`,
            { method: "POST", body: JSON.stringify(payload) },
        );
        return body.id;
    }

    async deleteOperation(operationID: number) {
        const url = `${BASE_URL}/${OPERATION_DELETE}`;
        const payload = {
            operationID: operationID,
        };
        const headers = {
            "Content-Type": "application/json",
            ...this.requestHeaders()
        };

        try {
            const response = await fetch(url, { method: "POST", headers, body: JSON.stringify(payload) });
            if (!response.ok) {
                const responseBody = await response.text(); // Считываем тело ответа как текст
                let errorMessage = "";
                try {
                    const errorData = JSON.parse(responseBody); // Пробуем распарсить текст как JSON
                    errorMessage = errorData.message || "Неизвестная ошибка"; // Получаем сообщение об ошибке
                } catch {
                    errorMessage = responseBody || "Неизвестная ошибка"; // Если не удалось распарсить как JSON, используем текст
                }
                throw new Error(errorMessage);
            }
            else {
                const data = await response.json();
                const delete_status = data.success;
                return delete_status;

            };
        } catch (error) {
            this.handleError(error);
            return false;
        }
        return true;
    }

    async updateOperation(payload: any) {
        const url = `${BASE_URL}/${OPERATION_UPDATE}`;
        const headers = {
            "Content-Type": "application/json",
            ...this.requestHeaders()
        };

        try {
            const response = await fetch(url, { method: "POST", headers, body: JSON.stringify(payload) });
            if (!response.ok) {
                const responseBody = await response.text(); // Считываем тело ответа как текст
                let errorMessage = "";
                try {
                    const errorData = JSON.parse(responseBody); // Пробуем распарсить текст как JSON
                    errorMessage = errorData.message || "Неизвестная ошибка"; // Получаем сообщение об ошибке
                } catch {
                    errorMessage = responseBody || "Неизвестная ошибка"; // Если не удалось распарсить как JSON, используем текст
                }
                throw new Error(errorMessage);
            }
            else {
                const data = await response.json();
                const operation_id = data.operation_id;
                return operation_id;
            };
        } catch (error) {
            this.handleError(error);
            return null;
        }
    }

    async updateTask(payload: any) {
        const url = `${BASE_URL}/${OPERATION_UPDATE_TASK}`;
        const headers = {
            "Content-Type": "application/json",
            ...this.requestHeaders()
        };

        try {
            const response = await fetch(url, { method: "POST", headers, body: JSON.stringify(payload) });
            if (!response.ok) {
                const responseBody = await response.text(); // Считываем тело ответа как текст
                let errorMessage = "";
                try {
                    const errorData = JSON.parse(responseBody); // Пробуем распарсить текст как JSON
                    errorMessage = errorData.message || "Неизвестная ошибка"; // Получаем сообщение об ошибке
                } catch {
                    errorMessage = responseBody || "Неизвестная ошибка"; // Если не удалось распарсить как JSON, используем текст
                }
                throw new Error(errorMessage);
            }
            else {
                const data = await response.json();
                const task_id = data.task_id;
                return task_id;
            };
        } catch (error) {
            this.handleError(error);
            return null;
        }
    }



    async createArrival(payload: any) {
        const url = `${BASE_URL}/${ARRIVAL_CREATE}`;
        const headers = {
            "Content-Type": "application/json",
            ...this.requestHeaders()
        };

        try {
            const response = await fetch(url, { method: "POST", headers, body: JSON.stringify(payload) });
            if (!response.ok) {
                const responseBody = await response.text(); // Считываем тело ответа как текст
                let errorMessage = "";
                try {
                    const errorData = JSON.parse(responseBody); // Пробуем распарсить текст как JSON
                    errorMessage = errorData.message || "Неизвестная ошибка"; // Получаем сообщение об ошибке
                } catch {
                    errorMessage = responseBody || "Неизвестная ошибка"; // Если не удалось распарсить как JSON, используем текст
                }
                throw new Error(errorMessage);
            }
            else {
                const data = await response.json();
                const newDocId = data.new_doc_id;
                return newDocId;
            };
        } catch (error) {
            this.handleError(error);
            return 0;
        }
    }

    async deleteArrival(docID: number) {
        const url = `${BASE_URL}/${ARRIVAL_DELETE}`;
        const payload = {
            docID: docID,
        };
        const headers = {
            "Content-Type": "application/json",
            ...this.requestHeaders()
        };

        try {
            const response = await fetch(url, { method: "POST", headers, body: JSON.stringify(payload) });
            if (!response.ok) {
                const responseBody = await response.text(); // Считываем тело ответа как текст
                let errorMessage = "";
                try {
                    const errorData = JSON.parse(responseBody); // Пробуем распарсить текст как JSON
                    errorMessage = errorData.message || "Неизвестная ошибка"; // Получаем сообщение об ошибке
                } catch {
                    errorMessage = responseBody || "Неизвестная ошибка"; // Если не удалось распарсить как JSON, используем текст
                }
                throw new Error(errorMessage);
            };
        } catch (error) {
            this.handleError(error);
            return false;
        }
        return true;
    }


    async checkOperationName(params: { operationID: number; operationName: string }) {
        this.checkToken();

        const queryParams = new URLSearchParams();
        Object.entries(params).forEach(([key, value]) => {
            if (value !== undefined && value !== null) {
            queryParams.append(key, String(value));
            }
        });

        const url = `${BASE_URL}/${CHECK_OPERATION_NAME}${
            queryParams.toString() ? `?${queryParams.toString()}` : ''
        }`;        

        const response = await fetch(url, { headers: this.requestHeaders() });
        if (response.status === 403) {
            window.localStorage.removeItem("token");
            location.href = "/login";
            throw new Error("Unauthorized");
        }
        if (!response.ok) {
            let errorBody;
            try {
            errorBody = await response.json();
            } catch {
            errorBody = {};
            }
            throw new Error(errorBody.message || `HTTP ${response.status}`);
        }
        const body = await response.json();
        return body;

    }

    async checkMaterialItem(materialID: number, taraID: number, taskID: number) {
        const url = `${BASE_URL}/${CHECK_ITEM}`;
        const payload = {
            materialID,
            taraID,
            taskID,
        };

        const headers = {
            "Content-Type": "application/json",
            ...this.requestHeaders()
        };
        const response = await fetch(url, { method: "POST", headers, body: JSON.stringify(payload) });

        const body = await response.json();

        return body;
    }

    async updateRestGrossWeight(taskID: number, job: frontend.IJob) {
        this.checkToken();
        const url = `${BASE_URL}/${RGW}`;
        const payload = {
            taskID,
            material_id: job.material_id,
            tare_id: job.tare_id,
            gross_weight: job.rest_gross_weight
        };
        const headers = {
            "Content-Type": "application/json",
            ...this.requestHeaders()
        };
        const response = await fetch(url, { method: "PUT" ,headers, body: JSON.stringify(payload) });
        if (response.status !== 201) {
            throw new Error(await response.text());
        }
        return;
    }

/*     async createMeasurementData(payload: frontend.ISamplePayload): Promise<frontend.ISampleCreated> {
        this.checkToken();
        const response = await fetch(`${BASE_URL}/measurement_data`, {
            method: "POST",
            headers: this.requestHeaders(),
            body: JSON.stringify(payload),
        });
        if (response.status === 403) {
            window.localStorage.removeItem("token");
            location.href = "/login";
            return Promise.reject(new Error("Unauthorized"));
        }
        if (!response.ok) {
            let detail = "";
            try {
                detail = (await response.json())?.detail ?? "";
            } catch {  }
            throw Object.assign(new Error(detail || `HTTP ${response.status}`), {
                status: response.status,
            });
        }
        return await response.json();
    }

    async updateMeasurementData(id: number, patch: frontend.ISamplePatch): Promise<void> {
        this.checkToken();
        const response = await fetch(`${BASE_URL}/measurement_data/${id}`, {
            method: "PUT",
            headers: this.requestHeaders(),
            body: JSON.stringify(patch),
        });
        if (response.status === 403) {
            window.localStorage.removeItem("token");
            location.href = "/login";
        }
        if (!response.ok) {
            let detail = "";
            try {
                detail = (await response.json())?.detail ?? "";
            } catch {  }
            throw Object.assign(new Error(detail || `HTTP ${response.status}`), {
                status: response.status,
            });
        }        
    }

    async upsertMeasurementValue(
        sampleId: number,
        v: { indicator_id: number; value: number },
    ): Promise<void> {
        this.checkToken();
        const response = await fetch(`${BASE_URL}/measurement_data/${sampleId}/value`, {
            method: "PUT",
            headers: this.requestHeaders(),
            body: JSON.stringify(v),
        });
        if (response.status === 403) {
            window.localStorage.removeItem("token");
            location.href = "/login";
        }
    }

    async deleteMeasurementData(id: number): Promise<void> {
        this.checkToken();
        const response = await fetch(`${BASE_URL}/measurement_data/${id}`, {
            method: "DELETE",
            headers: this.requestHeaders(),
        });
        if (response.status === 403) {
            window.localStorage.removeItem("token");
            location.href = "/login";
        }
    }

    async deleteMeasurementValue(sampleId: number, indicatorId: number): Promise<void> {
        this.checkToken();
        const response = await fetch(`${BASE_URL}/measurement_data/${sampleId}/value/${indicatorId}`, {
            method: "DELETE",
            headers: this.requestHeaders(),
        });
        if (response.status === 403) {
            window.localStorage.removeItem("token");
            location.href = "/login";
        }
    }
 */

    async createMeasurementData(
        payload: frontend.ISamplePayload,
    ): Promise<frontend.ISampleCreated> {
        return this.request(`${BASE_URL}/measurement_data`, {
            method: "POST",
            body: JSON.stringify(payload),
        });
    }

    async updateMeasurementData(id: number, patch: frontend.ISamplePatch): Promise<void> {
        await this.request(`${BASE_URL}/measurement_data/${id}`, {
            method: "PUT",
            body: JSON.stringify(patch),
        });
    }

    async upsertMeasurementValue(
        sampleId: number,
        v: { indicator_id: number; value: number },
    ): Promise<void> {
        await this.request(`${BASE_URL}/measurement_data/${sampleId}/value`, {
            method: "PUT",
            body: JSON.stringify(v),
        });
    }

    async deleteMeasurementData(id: number): Promise<void> {
        await this.request(`${BASE_URL}/measurement_data/${id}`, { method: "DELETE" });
    }

    async deleteMeasurementValue(sampleId: number, indicatorId: number): Promise<void> {
        await this.request(`${BASE_URL}/measurement_data/${sampleId}/value/${indicatorId}`, {
            method: "DELETE",
        });
    }

    async doLogin(payload: frontend.ILoginPayload) {
        /** авторизация */
        const response = await fetch(`${BASE_URL}/${LOGIN}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
        if (response.ok === false) {
            throw "Неправильный логин или пароль";
        }
        const token = await response.json();
        window.localStorage.setItem("token", token as string);
        this.decodeToken();
        location.href = "/";
        return;
    }

    async changePasswor(payload: frontend.IChangePassword) {
        const response = await fetch(`${BASE_URL}/${CHANGE_PASSWORD}`, { method: "POST", headers: { "Content-Type": "application/json", ...this.requestHeaders() }, body: JSON.stringify(payload) });
        if (response.status !== 201) {
            throw new Error(await response.text());
        }
        return;
    }

    async fetchScadaTestData(params: frontend.IScadaTestParams = {}) {
    this.checkToken();

    const queryParams = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null) {
        queryParams.append(key, String(value));
        }
    });

    const url = `${BASE_URL}/scada_test${
        queryParams.toString() ? `?${queryParams.toString()}` : ''
    }`;

    const response = await fetch(url, { headers: this.requestHeaders() });
    if (response.status === 403) {
        window.localStorage.removeItem("token");
        location.href = "/login";
    }
    const body = await response.json();
    return body;
    }

    async fetchReceiptContractMeta(): Promise<frontend.IReceiptContratMeta> {
        return this.requestSafe(() =>
            this.request<frontend.IReceiptContratMeta>(`${BASE_URL}/receipt/contract/meta`));
    }

    async fetchReceiptContractDoc(params: { doc_id: number }): Promise<frontend.IReceiptContractDoc> {
        if (!params.doc_id) {
            throw new Error('fetchReceiptContractDoc: требуется doc_id');
        }
        const qs = this.buildQuery(params);
        return this.requestSafe(() =>
            this.request<frontend.IReceiptContractDoc>(`${BASE_URL}/receipt/contract/doc${qs ? `?${qs}` : ''}`));
    }

    async saveReceiptContractDoc(payload: frontend.IReceiptContractSavePayload): Promise<frontend.IReceiptContractSaveResult> {
        return this.request<frontend.IReceiptContractSaveResult>(`${BASE_URL}/receipt/contract/save`, {
            method: "POST",
            body: JSON.stringify(payload),
        });
    }

    async deleteReceiptContractDoc(payload: frontend.IReceiptContractDeletePayload): Promise<frontend.IReceiptContractDeleteResult> {
        return await this.request<frontend.IReceiptContractDeleteResult>(`${BASE_URL}/receipt/contract/delete`, {
            method: "POST",
            body: JSON.stringify(payload),
        });
    }

    async fetchReceiptContractBriefs(): Promise<frontend.IReceiptContractBriefs> {       // портфель
        return this.requestSafe(() =>
            this.request<frontend.IReceiptContractBriefs>(`${BASE_URL}/receipt/contract/briefs`));
    }

    async fetchReceiptContractSchedule(): Promise<frontend.IReceiptContractScheduleEntries> { // график
        return this.requestSafe(() =>
            this.request<frontend.IReceiptContractScheduleEntries>(`${BASE_URL}/receipt/contract/schedule`));
    }

    // POST /receipt-contracts/nomenclature → { id, name }
    async createReceiptContractNomenclature(payload: frontend.IReceiptContractNomenclatureCreatePayload): Promise<frontend.IMetaOption> {
        return this.request<frontend.IMetaOption>(`${BASE_URL}/receipt/contract/nomenclature/create`, {
            method: "POST",
            body: JSON.stringify(payload),
        });
    }

    async saveReceiptContractShipmentDoc(payload: frontend.IContractShipmentSavePayload)
    : Promise<frontend.IReceiptShipmentSaveResult> {
    return await this.request<frontend.IReceiptShipmentSaveResult>(`${BASE_URL}/receipt/contract/shipment/save`, {
        method: "POST",
        body: JSON.stringify(payload),
        });
    }

    async deleteReceiptContractShipmentDoc(params: { doc_id: number })
    : Promise<frontend.IReceiptShipmentDeleteResult> {
    return await this.request<frontend.IReceiptShipmentDeleteResult>(`${BASE_URL}/receipt/contract/shipment/delete`, {
        method: "POST",
        body: JSON.stringify(params),
        });
    }

    
    async fetchReceiptContractShipmentDoc(params: { doc_id: number }): Promise<frontend.IContractShipmentDoc> {
        if (!params.doc_id) {
            throw new Error('fetchReceiptContractShipmentDoc: требуется doc_id');
        }
        const qs = this.buildQuery(params);
        return this.requestSafe(() =>
            this.request<frontend.IContractShipmentDoc>(`${BASE_URL}/receipt/contract/shipment/doc${qs ? `?${qs}` : ''}`));
    }

    async fetchReceiptContractShipmentMeta(): Promise<frontend.IContractShipmentMeta> {
        return this.requestSafe(() =>
            this.request<frontend.IContractShipmentMeta>(`${BASE_URL}/receipt/contract/shipment/meta`));
    }

    async fetchOperationMaterials(params: { operation_id: number }): Promise<frontend.IOperationMaterials> {
        if (!params.operation_id) {
            throw new Error('fetchOperationMaterials: требуется operation_id');
        }
        const qs = this.buildQuery(params);
        return this.requestSafe(() =>
            this.request<frontend.IOperationMaterials>(`${BASE_URL}/receipt/operation/materails${qs ? `?${qs}` : ''}`));

    };

    async fetchTareNumberRanges(params: { material_id: number }): Promise<frontend.ITareNumberRanges> {
        if (!params.material_id) {
            throw new Error('fetchTareNumberRanges: требуется material_id');
        }
        const qs = this.buildQuery(params);
        return this.requestSafe(() =>
            this.request<frontend.ITareNumberRanges>(`${BASE_URL}/receipt/material/tare_ranges${qs ? `?${qs}` : ''}`));
    };

    async fetchReceiptJournal(
        params: frontend.IReceiptJournalQuery,
    ): Promise<frontend.IReceiptJournalPage> {
        const qs = this.buildQuery(params);
        // журнал — тяжёлый GET: обрыв и 5xx retray-им, 4xx — нет
        return this.requestSafe(() => this.request<frontend.IReceiptJournalPage>(
            `${BASE_URL}/receipt/journal${qs ? `?${qs}` : ""}`,
        ));
    }

    async fetchIssueMeta(): Promise<frontend.IIssueMeta> {
        return this.requestSafe(() =>
            this.request<frontend.IIssueMeta>(`${BASE_URL}/issue/meta`));
    }

    async fetchIssueJournal(query: frontend.IIssueJournalQuery): Promise<frontend.IIssueJournalPage> {
        const p = new URLSearchParams({ doc_type: String(query.doc_type) });
        if (query.date_from) p.set('date_from', query.date_from);
        if (query.date_to) p.set('date_to', query.date_to);
        if (query.search) p.set('search', query.search);
        if (query.page != null) p.set('page', String(query.page));
        if (query.page_size != null) p.set('page_size', String(query.page_size));
        if (query.stock_id != null) p.set('stock_id', String(query.stock_id));
        if (query.operation_id != null) p.set('operation_id', String(query.operation_id));
        return this.request<frontend.IIssueJournalPage>(`${BASE_URL}/issue/journal?${p.toString()}`);
    }

    async fetchIssueDoc(query: { doc_id: number, doc_type: number }): Promise<frontend.IIssueDoc> {
        const p = new URLSearchParams({ doc_id: String(query.doc_id) });
        return this.request<frontend.IIssueDoc>(`${BASE_URL}/issue/doc?${p.toString()}`);
    }

    async saveIssueDoc(payload: frontend.IIssueSavePayload): Promise<frontend.IIssueSaveResult> {
        return this.request<frontend.IIssueSaveResult>(`${BASE_URL}/issue/save`, {
            method: 'POST',
            body: JSON.stringify(payload),
        });
    }

    async deleteIssueDoc(query: { doc_id: number }): Promise<void> {
        const p = new URLSearchParams({ doc_id: String(query.doc_id) });
        return this.request<void>(`${BASE_URL}/issue/delete?${p.toString()}`);
    }


    
}

export default ClientAPI;
