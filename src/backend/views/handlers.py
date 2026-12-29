import datetime
from aiohttp import web
from aiohttp.web import json_response

from aiohttp.web import HTTPBadRequest, HTTPForbidden, HTTPCreated, HTTPNotFound, HTTPConflict, HTTPException, Request, Response
from aiomysql import IntegrityError
from multidict import MultiDict

from db import (check_user, select_task, select_tasks, change_password, select_materials_meta, select_materials_data, select_selection_data,
                select_stocks, select_operations, select_operation_data, select_operations_meta, select_dnm_doc_number, select_operation, select_arrival, select_max_tare_id,
                update_job_status, select_tasks_progress, update_rest_gross_weight, update_arrival, delete_arrival, create_arrival, get_material_id, get_operation_id,
                check_material_item, check_operation_name, update_operation, delete_operation, update_operation_task, search_materials, search_operations,
                select_production_report_data, select_production_graph_data, select_metrics_inventory_aging, select_journal_zone_docs,
                select_measurements_meta, select_measurements_data, select_measurements_last, select_measurements_chart,
                insert_measurement_data, update_measurement_data, delete_measurement_data_value, upsert_measurement_data_value, delete_measurement_data,
                fetch_measurement_kind, fetch_sample_kind, select_processing_scheme_measurements, select_processing_schemes,
                select_scada_test_data,
                select_receipt_meta, select_receipt_docs, save_receipt_doc,
                select_receipt_contract_meta, select_receipt_contract_doc, select_receipt_contract_briefs, select_receipt_contract_schedule, save_receipt_contract_doc, create_receipt_contract_nomenclature, delete_receipt_contract_doc,
                save_receipt_contract_shipment_doc, delete_receipt_contract_shipment_doc, select_receipt_contract_shipment_doc, select_receipt_contract_shipment_meta,
                select_receipt_operation_materials, select_receipt_material_tare_ranges, select_receipt_journal,
                select_issue_meta, select_issue_journal, select_issue_docs, save_issue_doc
                )

from utils import jsonify
from db import DocumentExistsError, ItemsExistsError, ItemsConsumptionError, MaterialError, NameConflict
from db import DOC_TYPE_CUSTOMER, DOC_TYPE_SUPPLIER, DOC_TYPE_PRODUCTION, DEFAULT_PAGE_SIZE, VALID_DOC_TYPES
import json
import asyncio
import sqlite3

class ValidationError(Exception):
    """400 — параметры запроса не соответствуют типу измерения"""

class MeasurementNotFound(Exception):
    """404 — измерение не существует"""

class ApiError(Exception):
    def __init__(self, status: int, detail: str) -> None:
        self.status = status
        self.detail = detail
        super().__init__(detail)


@web.middleware
async def api_error_middleware(request: Request, handler):
    try:
        return await handler(request)
    except ApiError as exc:
        return json_response({"detail": exc.detail}, status=exc.status)
    except web.HTTPException:
        raise
    except Exception:
        request.app["logger"].exception("Необработанная ошибка на %s", request.path)
        return json_response({"detail": "Внутренняя ошибка"}, status=500)


async def json_body(request: Request) -> dict:
    try:
        payload = await request.json()
    except Exception:
        raise ApiError(400, "Ожидается JSON-тело") from None
    if not isinstance(payload, dict):
        raise ApiError(400, "Ожидается JSON-объект")
    return payload


async def login_handler(request: Request):
    """ хэндлен авторизация """
    security = request.app["crypto"]
    body = await request.json()
    login = body.get("login", "")
    password = body.get("password", "")
    password_hash = security.hash_password(password)
    user = None
    async with request.app["db"].acquire() as conn:
        user = await check_user(conn, login, password_hash)
    if user is None:
        raise HTTPForbidden()
    return await jsonify(security.create_jwt(user), request)


async def change_password_handler(request: Request):
    """ хэндер смены пароля """
    security = request.app["crypto"]
    body = await request.json()
    new_password = body.get("newPassword")
    repetition_password = body.get("repetitionPassword")
    if new_password is None or repetition_password is None or new_password != repetition_password:
        raise HTTPBadRequest(body="Проверьте корректность запроса")
    password_hash = security.hash_password(new_password)
    async with request.app["db"].acquire() as conn:
        await change_password(conn, request.user_id, password_hash)
    return HTTPCreated()


async def get_dnm_doc_number(request: Request):
    operation_id = request.match_info.get("operationID", None)
    if operation_id is None:
        raise HTTPBadRequest()
    async with request.app["db"].acquire() as conn:
        dnm_doc_number = await select_dnm_doc_number(conn, operation_id)
    return await jsonify(dnm_doc_number, request)

async def get_operations(request: Request):
    """ получени списка операций """
    stock_id = request.match_info.get("stockID", None)
    #active_operation_mode = request.match_info.get("activeOperationMode", None)
    active_operation_mode_str = request.query.get("activeOperationMode")
    if stock_id is None:
        raise HTTPBadRequest()
    if active_operation_mode_str is None:
        raise HTTPBadRequest()
    active_operation_mode = int (active_operation_mode_str)
    operations = []
    async with request.app["db"].acquire() as conn:
        operations = await select_operations(conn, request.user_id, stock_id, active_operation_mode)
    return await jsonify(operations, request)

async def check_operation_name_handler(request: Request):
    operation_id_str = request.query.get("operationID")
    operation_name = request.query.get("operationName")
    if operation_name is None or operation_id_str is None:
        raise HTTPBadRequest()
    async with request.app["db"].acquire() as conn:
        exists = await check_operation_name(conn, int(operation_id_str), operation_name)
    return await jsonify(exists, request)


async def get_operation(request: Request):
    """ получени списка документов операции """
    stock_id = request.match_info.get("stockID", None)
    operation_id = request.match_info.get("operationID", None)
    if stock_id is None or operation_id is None:
        raise HTTPBadRequest()
    operation = []
    async with request.app["db"].acquire() as conn:
        operation = await select_operation(conn, request.user_id, stock_id, operation_id)
    return await jsonify(operation, request)

async def get_operations_meta(request: Request):
    """ получени метаданных для операции """
    stock_id = request.match_info.get("stockID", None)
    if stock_id is None:
        raise HTTPBadRequest()
    operation = []
    async with request.app["db"].acquire() as conn:
        operation = await select_operations_meta(conn, request.user_id, stock_id)
    return await jsonify(operation, request)

async def get_operation_data(request: Request):
    """ получение данных операции """
    operation_id = request.match_info.get("operationID", None)
    print(f"Operation ID {operation_id}")
    if operation_id is None:
        raise HTTPBadRequest()
    async with request.app["db"].acquire() as conn:
        operation_data = await select_operation_data(conn, operation_id)
    return await jsonify(operation_data, request)

async def get_max_tare_id(request: Request):
    material = request.match_info.get("material", None)
    if material is None:
        raise HTTPBadRequest()
    max_tare_id = 0
    async with request.app["db"].acquire() as conn:
        max_tare_id = await select_max_tare_id(conn, material)
    return await jsonify(max_tare_id, request)

async def get_arrival(request: Request):
    """ получени позиций документа прихода """
    doc_id = request.match_info.get("docID", None)
    if doc_id is None:
        raise HTTPBadRequest()
    arrival = []
    async with request.app["db"].acquire() as conn:
        arrival = await select_arrival(conn, doc_id)
    return await jsonify(arrival, request)

async def get_stocks(request: Request):
    """ получени списка складов """
    stocks = []
    async with request.app["db"].acquire() as conn:
        stocks = await select_stocks(conn, request.user_id)
    return await jsonify(stocks, request)

async def get_materials_meta(request: Request):
    materials_meta = []
    async with request.app["db"].acquire() as conn:
        materials_meta = await select_materials_meta(conn)
    return await jsonify(materials_meta, request)

async def get_measurements_meta(request: Request):
    meas_id = int(request.query.get("meas_id") or 0)
    measurements_meta = []
    async with request.app["db"].acquire() as conn:
        measurements_meta = await select_measurements_meta(conn, meas_id=meas_id)
    return await jsonify(measurements_meta, request)

async def search_materials_handler(request: Request):
    material_substring = request.query.get("material_substring")
    limit_str = request.query.get("limit")
    limit = int(limit_str)

    materials_list = []
    async with request.app["db"].acquire() as conn:
        materials_list = await search_materials(
            conn,
            material_substring=material_substring,
            limit=limit
        )

    return await jsonify(materials_list, request)

async def search_operations_handler(request: Request):
    operation_substring = request.query.get("operation_substring")
    limit_str = request.query.get("limit")
    limit = int(limit_str)

    operations_list = []
    async with request.app["db"].acquire() as conn:
        operations_list = await search_operations(
            conn,
            operation_substring=operation_substring,
            limit=limit
        )

    return await jsonify(operations_list, request)

async def parse_dim_params(conn, query: MultiDict, meas_id: int):
    """Определяет тип измерения и разбирает размерности.
    kind, operation_id, material_id. operation_id/material_id — None,
    если параметр не передан."""
    kind = await fetch_measurement_kind(conn, meas_id)
    if kind is None:
        raise MeasurementNotFound()

    def _int_or_none(name: str) -> int | None:
        raw = query.get(name)
        if raw is None or raw == "":
            return None
        try:
            return int(raw)
        except ValueError:
            raise ValidationError(f"{name} должен быть числом")

    operation_id = _int_or_none("operation_id")
    material_id = _int_or_none("material_id")

    if kind == 2:
        if material_id is None:
            raise ValidationError("material_id обязателен для измерений по пробам")
        if operation_id is not None:
            raise ValidationError("operation_id не применяется для измерений по пробам")
    else:
        if material_id is not None:
            raise ValidationError("material_id не применяется для повременных измерений")

    return kind, operation_id, material_id

async def get_measurements_data(request: Request):
    try:
        meas_id = int(request.query.get("meas_id") or 0)
    except ValueError:
        return await jsonify({"detail": "meas_id должен быть числом"}, request, status=400)
    if meas_id <= 0:
        return await jsonify({"detail": "meas_id обязателен"}, request, status=400)

    meas_date_start = request.query.get("meas_date_start") or None
    meas_date_end = request.query.get("meas_date_end") or None

    async with request.app["db"].acquire() as conn:
        try:
            meas_kind, operation_id, material_id = await parse_dim_params(conn, request.query, meas_id)
        except MeasurementNotFound:
            return await jsonify({"detail": "Измерение не найдено"}, request, status=404)
        except ValidationError as e:
            return await jsonify({"detail": str(e)}, request, status=400)

        if meas_kind != 2 and (not meas_date_start or not meas_date_end):
            return await jsonify({"detail": "Требуется период meas_date_start — meas_date_end"},
                                 request, status=400)

        measurements_data = await select_measurements_data(
            conn,
            meas_id=meas_id,
            operation_id=operation_id,
            material_id=material_id,
            meas_date_start=meas_date_start or "",
            meas_date_end=meas_date_end or "",
        )

    return await jsonify(measurements_data, request)

async def get_receipt_meta(request: Request):
    async with request.app["db"].acquire() as conn:
        rows = await select_receipt_meta(conn)
    return await jsonify(rows, request)

async def get_issue_meta(request: Request):
    async with request.app["db"].acquire() as conn:
        rows = await select_issue_meta(conn)
    return await jsonify(rows, request)

async def get_receipt_operation_materials(request: Request):
    operation_id = request.query.get("operation_id")
    async with request.app["db"].acquire() as conn:
        rows = await select_receipt_operation_materials(conn, operation_id)
    return await jsonify(rows, request)

async def get_receipt_material_tare_ranges(request: Request):
    material_id = request.query.get("material_id")
    async with request.app["db"].acquire() as conn:
        rows = await select_receipt_material_tare_ranges(conn, material_id)
    return await jsonify(rows, request)

def query_int(
    request: Request,
    name: str,
    default: int | None = None,
    *,
    required: bool = False,
) -> int | None:
    """query-параметр -> int | None; мусор -> 400.

    Нет параметра: required=True -> 400, иначе -> default (None = не задан).
    """
    raw = request.query.get(name)
    if raw is None or raw == "":
        if required:
            raise ApiError(400, f"Параметр '{name}' обязателен")
        return default
    try:
        return int(raw)
    except ValueError:
        raise ApiError(400, f"Параметр '{name}' должен быть числом") from None


def query_date(request: Request, name: str) -> datetime.date | None:
    raw = request.query.get(name)
    if raw is None or raw == "":
        return None
    try:
        return datetime.date.fromisoformat(raw)
    except ValueError:
        raise ApiError(400, f"Параметр '{name}' должен быть датой YYYY-MM-DD") from None



async def get_receipt_journal(request: Request):
    """GET /receipt/journal — построчный журнал приёмки (документ/материал)."""
    doc_type = query_int(request, "doc_type", required=True)          # обязательный
    if doc_type not in VALID_DOC_TYPES:
        raise ApiError(400, f"doc_type должен быть {DOC_TYPE_SUPPLIER} или {DOC_TYPE_PRODUCTION}")

    date_from = query_date(request, "date_from")
    date_to = query_date(request, "date_to")
    search = (request.query.get("search") or "").strip() or None
    page = query_int(request, "page", default=1)
    page_size = query_int(request, "page_size", default=DEFAULT_PAGE_SIZE)
    stock_id = query_int(request, "stock_id")
    operation_id = query_int(request, "operation_id")

    async with request.app["db"].acquire() as conn:
        rows = await select_receipt_journal(conn, doc_type, date_from, date_to, search, page, page_size, stock_id, operation_id)
    return await jsonify(rows, request)

async def get_issue_journal(request: Request):
    """GET /issue/journal """
    doc_type = query_int(request, "doc_type", required=True)          # обязательный
    if doc_type not in VALID_DOC_TYPES:
        raise ApiError(400, f"doc_type должен быть {DOC_TYPE_CUSTOMER} или {DOC_TYPE_PRODUCTION}")

    date_from = query_date(request, "date_from")
    date_to = query_date(request, "date_to")
    search = (request.query.get("search") or "").strip() or None
    page = query_int(request, "page", default=1)
    page_size = query_int(request, "page_size", default=DEFAULT_PAGE_SIZE)
    stock_id = query_int(request, "stock_id")
    operation_id = query_int(request, "operation_id")

    async with request.app["db"].acquire() as conn:
        rows = await select_issue_journal(conn, doc_type, date_from, date_to, search, page, page_size, stock_id, operation_id)
    return await jsonify(rows, request)

async def get_receipt_docs(request: Request):
    doc_id_raw = request.query.get("doc_id")
    doc_number = request.query.get("doc_number") or None

    doc_id: int | None = None
    if doc_id_raw is not None:
        try:
            doc_id = int(doc_id_raw)
        except ValueError:
            return await jsonify({"detail": "doc_id должен быть числом"}, request, status=400)
        if doc_id <= 0:
            return await jsonify({"detail": "doc_id должен быть больше нуля"}, request, status=400)

    if doc_id is None and not doc_number:
        return await jsonify({"detail": "Нужен doc_id или doc_number"}, request, status=400)

    try:
        async with request.app["db"].acquire() as conn:
            data = await select_receipt_docs(conn, doc_id, doc_number)
    except Exception:
        return await jsonify({"detail": "Внутренняя ошибка сервера"}, request, status=500)

    return await jsonify(data, request)

async def get_issue_docs(request: Request):
    doc_id_raw = query_int(request, "doc_id", required=True)          # обязательный
    doc_type = query_int(request, "doc_type", required=True)          # обязательный
    doc_number = request.query.get("doc_number") or None
    if doc_type not in VALID_DOC_TYPES:
        raise ApiError(400, f"doc_type должен быть {DOC_TYPE_CUSTOMER} или {DOC_TYPE_PRODUCTION}")

    doc_id: int | None = None
    if doc_id_raw is not None:
        try:
            doc_id = int(doc_id_raw)
        except ValueError:
            return await jsonify({"detail": "doc_id должен быть числом"}, request, status=400)
        if doc_id <= 0:
            return await jsonify({"detail": "doc_id должен быть больше нуля"}, request, status=400)

    if doc_id is None and not doc_number:
        return await jsonify({"detail": "Нужен doc_id или doc_number"}, request, status=400)

    try:
        async with request.app["db"].acquire() as conn:
            data = await select_issue_docs(conn, doc_id, doc_type, doc_number)
    except Exception:
        return await jsonify({"detail": "Внутренняя ошибка сервера"}, request, status=500)

    return await jsonify(data, request)


# POST /api/receipt/save
async def save_receipt_doc_handler(request: Request):
    payload = await request.json()
    try:
        async with request.app["db"].acquire() as conn:
            result = await save_receipt_doc(conn, payload)
    except DocumentExistsError as e:
        raise HTTPConflict(text=json.dumps({"detail": str(e)}), content_type="application/json")
    except ItemsConsumptionError as e:
        raise HTTPBadRequest(text=json.dumps({"detail": str(e)}), content_type="application/json")
    return await jsonify(result, request)

def _bad_request(detail: str) -> web.HTTPBadRequest:
    return web.HTTPBadRequest(
        text=json.dumps({"detail": detail}),
        content_type="application/json",
    )

# POST /api/issue/save
async def save_issue_doc_handler(request: Request):
    # битый JSON или не-объект — 400, а не 500
    try:
        payload = await request.json()
    except Exception:
        raise _bad_request("invalid json")

    if not isinstance(payload, dict):
        raise _bad_request("payload must be an object")

    # doc_type — только из известного списка
    doc_type = payload.get("doc_type")
    if doc_type not in (DOC_TYPE_CUSTOMER, DOC_TYPE_PRODUCTION):
        raise _bad_request(f"not supported doc_type {doc_type}")

    # номер обязателен и непуст (фронт тримит, но серверу верить нельзя)
    doc_number = payload.get("doc_number")
    if not isinstance(doc_number, str) or not doc_number.strip():
        raise _bad_request("doc_number is required")

    # rows — обязательный список с обязательными ключами в каждой строке
    rows = payload.get("rows")
    if not isinstance(rows, list):
        raise _bad_request("rows must be a list")
    for i, r in enumerate(rows):
        if not isinstance(r, dict) or "material_id" not in r or "tare_id" not in r:
            raise _bad_request(f"rows[{i}] is malformed")

    try:
        async with request.app["db"].acquire() as conn:
            result = await save_issue_doc(conn, payload)
    except DocumentExistsError as e: #канал 409 не используется: контроль номеров для отгрузки и списания не предусмотрен, но возжмен в будущем
        raise web.HTTPConflict(
            text=json.dumps({"detail": str(e)}),
            content_type="application/json",
        )
    return await jsonify(result, request)

async def get_receipt_contract_meta(request: Request):
    try:
        async with request.app["db"].acquire() as conn:
            rows = await select_receipt_contract_meta(conn)
    except Exception:
        return await jsonify({"detail": "Внутренняя ошибка сервера"}, request, status=500)
    return await jsonify(rows, request)


async def get_receipt_contract_doc(request: Request):
    doc_id_raw = request.query.get("doc_id")

    doc_id: int | None = None   
    if doc_id_raw is not None:
        try:
            doc_id = int(doc_id_raw)
        except ValueError:
            return await jsonify({"detail": "doc_id должен быть числом"}, request, status=400)
        if doc_id <= 0:
            return await jsonify({"detail": "doc_id должен быть больше нуля"}, request, status=400)
    else:    
        return await jsonify({"detail": "doc_id обязателен"}, request, status=400)
    
    try:
        async with request.app["db"].acquire() as conn:
            data = await select_receipt_contract_doc(conn, doc_id)
            if data is None: 
                return await jsonify({"detail": "Контракт не найден"}, request, status=404)
    except Exception:
        return await jsonify({"detail": "Внутренняя ошибка сервера"}, request, status=500)

    return await jsonify(data, request)

async def get_receipt_contract_briefs(request: Request):

    try:
        async with request.app["db"].acquire() as conn:
            data = await select_receipt_contract_briefs(conn)
    except Exception:
        return await jsonify({"detail": "Внутренняя ошибка сервера"}, request, status=500)

    return await jsonify(data, request)

async def get_receipt_contract_schedule(request: Request):

    try:
        async with request.app["db"].acquire() as conn:
            data = await select_receipt_contract_schedule(conn)
    except Exception:
        return await jsonify({"detail": "Внутренняя ошибка сервера"}, request, status=500)

    return await jsonify(data, request)


# POST /api/receipt/contract/save
async def save_receipt_contract_doc_handler(request: Request):

    try:
        payload = await request.json()
    except Exception:
        return await jsonify({"detail": "Некорректный JSON"}, request, status=400)

    missing = [k for k in ("doc_number", "doc_date", "supplier_id", "manufacturer_id",
                        "status_id", "doc_items", "schedule") if k not in payload]
    if missing:
        return await jsonify({"detail": f"Отсутствуют поля: {', '.join(missing)}"}, request, status=400)

    try:
        async with request.app["db"].acquire() as conn:
            result = await save_receipt_contract_doc(conn, payload)
    except DocumentExistsError as e:
        return await jsonify({"detail": str(e)}, request, status=409)
    
    return await jsonify(result, request)

# POST /api/receipt/contract/delete
async def delete_receipt_contract_doc_handler(request: Request):
    try:
        body = await request.json()
    except Exception:
        return await jsonify({"detail": "Ожидался JSON"}, request, status=400)

    doc_id_raw = body.get("doc_id")
    if not isinstance(doc_id_raw, int) or doc_id_raw <= 0:
        return await jsonify({"detail": "doc_id обязателен и должен быть больше нуля"}, request, status=400)

    try:
        async with request.app["db"].acquire() as conn:
            await delete_receipt_contract_doc(conn, doc_id_raw)
    except Exception as e:
        return await jsonify({"detail": str(e)}, request, status=500)

    return await jsonify({"ok": True}, request)

async def create_receipt_contract_nomenclature_handler(request: Request):
    try:
        payload = await request.json()
    except Exception:
        return await jsonify({"detail": "Некорректный JSON"}, request, status=400)
    name = payload.get("name")
    async with request.app["db"].acquire() as conn:
        data = await create_receipt_contract_nomenclature(conn, name)

    return await jsonify(data, request)

# POST /api/receipt/contract/shipment/save
async def save_receipt_contract_shipment_doc_handler(request: Request):

    try:
        payload = await request.json()
    except Exception:
        return await jsonify({"detail": "Некорректный JSON"}, request, status=400)

    missing = [k for k in ("doc_number", "shipment_date", "contract_doc_id", "items") if k not in payload]
    if missing:
        return await jsonify({"detail": f"Отсутствуют поля: {', '.join(missing)}"}, request, status=400)

    try:
        async with request.app["db"].acquire() as conn:
            result = await save_receipt_contract_shipment_doc(conn, payload)
    except DocumentExistsError as e:
        return await jsonify({"detail": str(e)}, request, status=409)
    
    return await jsonify(result, request)

# POST /api/receipt/contract/shipment/delete
async def delete_receipt_contract_shipment_doc_handler(request: Request):
    try:
        body = await request.json()
    except Exception:
        return await jsonify({"detail": "Ожидался JSON"}, request, status=400)

    doc_id_raw = body.get("doc_id")
    if not isinstance(doc_id_raw, int) or doc_id_raw <= 0:
        return await jsonify({"detail": "doc_id обязателен и должен быть больше нуля"}, request, status=400)

    try:
        async with request.app["db"].acquire() as conn:
            await delete_receipt_contract_shipment_doc(conn, doc_id_raw)
    except Exception as e:
        return await jsonify({"detail": str(e)}, request, status=500)

    return await jsonify({"ok": True}, request)

# GET /api/receipt/contract/shipment/doc
async def get_receipt_contract_shipment_doc(request: Request):
    doc_id_raw = request.query.get("doc_id")

    doc_id: int | None = None   
    if doc_id_raw is not None:
        try:
            doc_id = int(doc_id_raw)
        except ValueError:
            return await jsonify({"detail": "doc_id должен быть числом"}, request, status=400)
        if doc_id <= 0:
            return await jsonify({"detail": "doc_id должен быть больше нуля"}, request, status=400)
    else:    
        return await jsonify({"detail": "doc_id обязателен"}, request, status=400)
    
    try:
        async with request.app["db"].acquire() as conn:
            data = await select_receipt_contract_shipment_doc(conn, doc_id)
            if data is None: 
                return await jsonify({"detail": "Отгрузка не найдена"}, request, status=404)
    except Exception:
        return await jsonify({"detail": "Внутренняя ошибка сервера"}, request, status=500)

    return await jsonify(data, request)

# GET /api/receipt/contract/shipment/meta
async def get_receipt_contract_shipment_meta(request: Request):
    try:
        async with request.app["db"].acquire() as conn:
            rows = await select_receipt_contract_shipment_meta(conn)
    except Exception:
        return await jsonify({"detail": "Внутренняя ошибка сервера"}, request, status=500)
    return await jsonify(rows, request)


async def get_measurements_last(request: Request):
    async with request.app["db"].acquire() as conn:
        rows = await select_measurements_last(conn)
    return await jsonify(rows, request)

async def get_measurements_chart(request: Request):
    try:
        meas_id = int(request.query.get("meas_id") or 0)
    except ValueError:
        return await jsonify({"detail": "meas_id должен быть числом"}, request, status=400)
    if meas_id <= 0:
        return await jsonify({"detail": "meas_id обязателен"}, request, status=400)

    meas_date_start = request.query.get("meas_date_start") or None
    meas_date_end = request.query.get("meas_date_end") or None

    async with request.app["db"].acquire() as conn:
        try:
            meas_kind, operation_id, material_id = await parse_dim_params(conn, request.query, meas_id)
        except MeasurementNotFound:
            return await jsonify({"detail": "Измерение не найдено"}, request, status=404)
        except ValidationError as e:
            return await jsonify({"detail": str(e)}, request, status=400)

        if meas_kind != 2 and (not meas_date_start or not meas_date_end):
            return await jsonify({"detail": "Требуется период meas_date_start — meas_date_end"},
                                 request, status=400)
        data = await select_measurements_chart(conn, meas_id, meas_date_start, meas_date_end, operation_id, material_id, meas_kind)

    return await jsonify(data, request)


async def get_materials_data(request: Request):
    
    materials = request.query.get("materials")
    stocks = request.query.get("stocks")
    material_groups = request.query.get("material_groups")
    indicators = request.query.get("indicators")
    indicator_conditions = request.query.get("indicator_conditions")
    detailed_mode = request.query.get("detailed_mode")
    only_non_zero_mode = request.query.get("only_non_zero_mode")
    element_order = request.query.get("element_order")

    materials_data = []
    async with request.app["db"].acquire() as conn:
        materials_data = await select_materials_data(
            conn,
            materials=materials,
            stocks=stocks,
            material_groups=material_groups,
            indicators=indicators,
            indicator_conditions=indicator_conditions,
            detailed_mode=detailed_mode,
            only_non_zero_mode=only_non_zero_mode,
            element_order=element_order
        )

    return await jsonify(materials_data, request)

async def get_production_graph_data(request: Request):
    
    graph_type = request.query.get("type")
    item_ids = request.query.get("item_ids")
    with_coeff = request.query.get("with_coeff")

    production_graph_data = {}
    async with request.app["db"].acquire() as conn:
        production_graph_data = await select_production_graph_data(
            conn,
            graph_type = graph_type,
            item_ids = item_ids,
            with_coeff = with_coeff
        )

    return await jsonify(production_graph_data, request)

async def get_metrics_inventory_aging(request: Request):

    slice_date = request.query.get("slice_date")    
    slice_qty = request.query.get("slice_qty")    
    stock_ids = request.query.get("stock_ids")
    supplier_ids = request.query.get("supplier_ids")
    process_ids = request.query.get("process_ids")
    material_ids = request.query.get("material_ids")
    arrival_type_raw = request.query.get("arrival_type")
    arrival_type: int | None = None
    if arrival_type_raw is not None:
        val = int(arrival_type_raw)
        if val in (0, 1):
            arrival_type = val

    production_report_data = []
    async with request.app["db"].acquire() as conn:
        production_report_data = await select_metrics_inventory_aging(
            conn,
            slice_date = slice_date,
            slice_qty=slice_qty,
            stock_ids = stock_ids,
            supplier_ids = supplier_ids,
            process_ids = process_ids,
            material_ids = material_ids,
            arrival_type = arrival_type
        )

    return await jsonify(production_report_data, request)


async def get_journal_zone_docs(request: Request):
    
    stock_ids = request.query.get("stock_ids")
    material_ids = request.query.get("material_ids")
    zone_ids = request.query.get("zone_ids")
    date_start = request.query.get("date_start")
    date_end = request.query.get("date_end")
    full_mode = request.query.get("full_mode")
    limit = request.query.get("limit")
    page = request.query.get("page")

    journal_zone_docs = []
    async with request.app["db"].acquire() as conn:
        journal_zone_docs = await select_journal_zone_docs(
            conn,
            stock_ids = stock_ids,
            material_ids = material_ids,
            zone_ids = zone_ids,
            date_start = date_start,
            date_end = date_end,
            full_mode = full_mode,
            limit = limit,
            page = page
        )

    return await jsonify(journal_zone_docs, request)


async def get_production_report_data(request: Request):
    
    stock_ids = request.query.get("stock_ids")
    material_ids = request.query.get("material_ids")
    product_ids = request.query.get("product_ids")
    process_ids = request.query.get("process_ids")
    operation_ids = request.query.get("operation_ids")
    schema_ids = request.query.get("schema_ids")
    date_start = request.query.get("date_start")
    date_end = request.query.get("date_end")
    full_mode = request.query.get("full_mode")
    limit = request.query.get("limit")
    page = request.query.get("page")

    production_report_data = []
    async with request.app["db"].acquire() as conn:
        production_report_data = await select_production_report_data(
            conn,
            stock_ids = stock_ids,
            material_ids = material_ids,
            product_ids = product_ids,
            process_ids = process_ids,
            operation_ids = operation_ids,
            schema_ids = schema_ids,
            date_start = date_start,
            date_end = date_end,
            full_mode = full_mode,
            limit = limit,
            page = page
        )

    return await jsonify(production_report_data, request)

async def get_selection_data(request: Request):
    
    stock_list = request.query.get("stock_list")
    indicators = request.query.get("indicators")
    key_material_list = request.query.get("key_material_list")
    query_type = request.query.get("query_type")
    element_order = request.query.get("element_order")

    selection_data = []
    async with request.app["db"].acquire() as conn:
        selection_data = await select_selection_data(
            conn,
            stock_list=stock_list,
            indicators=indicators,
            key_material_list=key_material_list,
            query_type=query_type,
            element_order=element_order
        )

    return await jsonify(selection_data, request)

async def get_tasks(request: Request):
    """ получение списка заданий """
    stock_id = request.match_info.get("stockID", None)
    if stock_id is None:
        raise HTTPBadRequest()
    tasks = []
    async with request.app["db"].acquire() as conn:
        tasks = await select_tasks(conn, request.user_id, stock_id)
    return await jsonify(tasks, request)


async def tasks_progress(request: Request):
    """ прогресс задач """
    stock_id = request.match_info.get("stockID", None)
    if stock_id is None:
        raise HTTPBadRequest()
    tasks = []
    async with request.app["db"].acquire() as conn:
        tasks = await select_tasks_progress(conn, request.user_id, stock_id)
    return await jsonify(tasks, request)


async def get_task(request: Request):
    """ получение позиций в задании """
    # TODO: нужна привязка еще и по ID юзера
    stock_id = request.match_info.get("stockID", None)
    doc_id = request.match_info.get("taskID", None)
    material_id = request.match_info.get("materialID", None)
    if doc_id is None or stock_id is None or material_id is None:
        raise HTTPBadRequest()
    task = {}
    async with request.app["db"].acquire() as conn:
        task = await select_task(conn, int(stock_id), int(doc_id), int(material_id), request.user_id)
        if task is None:
            raise HTTPNotFound()
    return await jsonify(task, request)

async def update_job_status_handler(request: Request):
    job = await request.json()
    doc_id = job.get("taskID", None)
    material_id = job.get("materialID", None)
    tara_id = job.get("taraID", None)
    status = job.get("done", None)
    net_weight_fact = job.get("netWeightFact", None)
    rest_gross_weight = job.get("restGrossWeight", None)
    add_processing_id = job.get("processingID", 0)

    if doc_id is None or material_id is None or tara_id is None or status is None or net_weight_fact is None:
        raise HTTPBadRequest()
    async with request.app["db"].acquire() as conn:
        try:
            await update_job_status(
                conn,
                doc_id,
                request.user_id,
                material_id,
                tara_id,
                float(net_weight_fact),
                float(rest_gross_weight),
                int(add_processing_id),
                status)  # pylint: disable=too-many-function-args
        except Exception as exc:
            raise HTTPBadRequest(
                body=str(exc))  # pylint: disable=raise-missing-from
    return HTTPCreated()

async def check_material_item_handler(request: Request):
    item = await request.json()
    material_id = item.get("materialID", None)
    tara_id = item.get("taraID", None)
    doc_id = item.get("taskID", None)

    doc_list = []

    if doc_id is None or material_id is None or tara_id is None:
        raise HTTPBadRequest()
    async with request.app["db"].acquire() as conn:
        try:
            doc_list = await check_material_item(
                conn,
                material_id,
                tara_id,
                doc_id)  # pylint: disable=too-many-function-args
        except Exception as exc:
            raise HTTPBadRequest(
                body=str(exc))  # pylint: disable=raise-missing-from
    return await jsonify(doc_list, request)

async def update_jobs_status_handler(request: Request):
    payload: dict = await request.json()
    doc_id = payload.get("taskID", None)
    material_id = payload.get("materialID", None)
    jobs: list[dict] = payload.get("jobs", [])
    if len(jobs) == 0:
        return HTTPCreated()
    if doc_id is None or material_id is None:
        raise HTTPBadRequest()
    async with request.app["db"].acquire() as conn:
        try:
            for j in jobs:
                await update_job_status(
                    conn,
                    doc_id,
                    request.user_id,
                    material_id,
                    **j)
        except Exception as exc:
            raise HTTPBadRequest(
                body=str(exc))  # pylint: disable=raise-missing-from
    return HTTPCreated()

async def create_material_handler(request: Request):
    payload = await json_body(request)

    name = (payload.get("name") or "").strip()
    if not name:
        raise ApiError(400, "Поле name обязательно")

    async with request.app["db"].acquire() as conn:
        try:
            new_material_id = await get_material_id(conn, name)
        except NameConflict as exc:
            raise ApiError(409, str(exc)) from exc
        except Exception:
            request.app["logger"].exception("create_material: ошибка БД")
            raise ApiError(500, "Создание материала: внутренняя ошибка") from None

    return json_response({"id": new_material_id}, status=201)


async def create_operation_handler(request: Request):
    payload = await json_body(request)

    name = (payload.get("name") or "").strip()
    if not name:
        raise ApiError(400, "Поле name обязательно")

    async with request.app["db"].acquire() as conn:
        try:
            new_operation_id = await get_operation_id(conn, name)
        except NameConflict as exc:
            raise ApiError(409, str(exc)) from exc
        except Exception:
            request.app["logger"].exception("create_operation: ошибка БД")
            raise ApiError(500, "Создание операции: внутренняя ошибка") from None

    return json_response({"id": new_operation_id}, status=201)


async def create_arrival_handler(request: Request):
    payload: dict = await request.json()
    stock_id = payload.get("stockID", None)
    user_id = payload.get("userID", None)
    operation_id = payload.get("operationID", None)
    doc_number = payload.get("docNumber", None)

    if stock_id is None or operation_id is None or user_id is None or doc_number is None:
        raise HTTPBadRequest()
    async with request.app["db"].acquire() as conn:
        try:
            new_doc_id = await create_arrival(conn, stock_id, operation_id, user_id, doc_number)
            if new_doc_id is None:
                return Response(status=409, text=json.dumps({"new_doc_id": 0}), content_type='application/json')            
        except Exception as exc:
            raise HTTPBadRequest(body=str(exc))  # pylint: disable=raise-missing-from
    return Response(status=201, text=json.dumps({"new_doc_id": new_doc_id}), content_type='application/json')

async def update_task_handler(request: Request):
    payload: dict = await request.json()
    stock_id = payload.get("stockId", None)
    operation_id = payload.get("operationId", None)
    task_id = payload.get("taskId", None)
    task_items: list[dict] = payload.get("taskItems", [])
    print(f"Received update for {payload}")
    print(stock_id)
    print(operation_id)
    print(task_id)
    print(task_items)
    if stock_id is None or operation_id is None or task_id is None or task_items is None:
        raise HTTPBadRequest()
    async with request.app["db"].acquire() as conn:
        try:
            task_id = await update_operation_task(conn, stock_id, operation_id, task_id, task_items)
            if task_id is None:
                return Response(status=409, text=json.dumps({"task_id": 0}), content_type='application/json')
        except Exception as exc:
            raise HTTPBadRequest(body=str(exc))  # pylint: disable=raise-missing-from
    return Response(status=201, text=json.dumps({"task_id": task_id}), content_type='application/json')



async def update_operation_handler(request: Request):
    payload: dict = await request.json()
    stock_id = payload.get("stockId", None)
    operation_id = payload.get("operationId", None)
    operation_name = payload.get("operationName", None)
    product_id = payload.get("productId", None)
    process_id = payload.get("processId", None)
    executors_id = payload.get("executorIds", None)
    is_completed = payload.get("isCompleted", None)
    document_template_id = payload.get("documentTemplateId", None)
    task_id = payload.get("taskId", None)
    if stock_id is None or operation_id is None or operation_name is None or product_id is None or process_id is None or executors_id is None or is_completed is None or document_template_id is None or task_id is None:
        raise HTTPBadRequest()
    async with request.app["db"].acquire() as conn:
        try:
            updated_operation_id = await update_operation(conn, stock_id, operation_id, operation_name, product_id, process_id, executors_id, is_completed, document_template_id, task_id)
            if updated_operation_id is None:
                return Response(status=409, text=json.dumps({"operation_id": 0}), content_type='application/json')
        except Exception as exc:
            raise HTTPBadRequest(body=str(exc))  # pylint: disable=raise-missing-from
    return Response(status=201, text=json.dumps({"operation_id": updated_operation_id}), content_type='application/json')


async def delete_operation_handler(request: Request):
    payload: dict = await request.json()
    operation_id = payload.get("operationID")

    if operation_id is None:
        raise HTTPBadRequest(body="operationID is required")

    async with request.app["db"].acquire() as conn:
        try:
            success = await delete_operation(conn, operation_id)
        except Exception as exc:
            raise HTTPBadRequest(body=str(exc))

    return Response(status=200, text=json.dumps({"success": success}), content_type='application/json')

async def update_arrival_handler(request: Request):
    payload: dict = await request.json()
    stock_id = payload.get("stockID", None)
    doc_id = payload.get("docID", None)
    doc_number = payload.get("docNumber", None)
    doc_date = payload.get("docDate", None)
    arrival_items: list[dict] = payload.get("arrival_items", [])
    production_items: list[dict] = payload.get("production_items", [])

    if stock_id is None or doc_id is None or doc_number is None or doc_date is None:
        raise HTTPBadRequest()
    async with request.app["db"].acquire() as conn:
        try:
            await update_arrival(conn, stock_id, doc_id, doc_number, doc_date, arrival_items, production_items)
        except DocumentExistsError as exc:
            raise HTTPConflict(body=str(exc))  # pylint: disable=raise-missing-from
        except ItemsExistsError as exc:
            raise HTTPConflict(body=str(exc))  # pylint: disable=raise-missing-from
        except ItemsConsumptionError as exc:
            raise HTTPConflict(body=str(exc))  # pylint: disable=raise-missing-from
        except MaterialError as exc:
            raise HTTPConflict(body=str(exc))  # pylint: disable=raise-missing-from
        except Exception as exc:
            raise HTTPBadRequest(body=str(exc))  # pylint: disable=raise-missing-from
    return HTTPCreated()

async def delete_arrival_handler(request: Request):
    payload: dict = await request.json()
    doc_id = payload.get("docID", None)

    if doc_id is None:
        raise HTTPBadRequest()
    async with request.app["db"].acquire() as conn:
        try:
            await delete_arrival(conn, doc_id)
        except ItemsConsumptionError as exc:
            raise HTTPConflict(body=str(exc))  # pylint: disable=raise-missing-from
        except Exception as exc:
            raise HTTPBadRequest(
                body=str(exc))  # pylint: disable=raise-missing-from
    return HTTPCreated()

async def rest_gross_weight(request: Request):
    job = await request.json()
    # return HTTPCreated()
    doc_id = job.get("taskID", None)
    material_id = job.get("material_id", None)
    tare_id = job.get("tare_id", None)
    gross_weight = job.get("gross_weight", None)
    # if doc_id is None or material_id is None or tare_id is None or gross_weight is None:
    #     raise HTTPBadRequest()
    # async with request.app["db"].acquire() as conn:
    #     try:
    #         await update_rest_gross_weight(
    #             conn,
    #             doc_id,
    #             material_id,
    #             tare_id,
    #             gross_weight)
    #     except Exception as exc:
    #         raise HTTPBadRequest(
    #             body=str(exc))  # pylint: disable=raise-missing-from
    return HTTPCreated()

# POST /api/measurement_data
async def post_measurement_data(request: Request):
    payload = await request.json()
    probe_num_raw = payload.get("probe_num")
    probe_num = int(probe_num_raw) if probe_num_raw not in (None, "") else None
    measured_at = payload.get("measured_at")
    if not measured_at:
        measured_at = datetime.now().strftime("%Y-%m-%d %H:%M:%S")


    async with request.app["db"].acquire() as conn:
        measure_kind = await fetch_measurement_kind(conn, int(payload["measurement_id"]))
        if measure_kind is None:
            return await jsonify({"detail": "Измерение не найдено"}, request, status=404)

        if measure_kind == 2 and probe_num is None:
            return await jsonify({"detail": "Для этого измерения требуется номер пробы"}, request, status=400)
        if measure_kind != 2 and probe_num is not None:
            return await jsonify({"detail": "Для этого измерения номер пробы не используется"}, request, status=400)

        if measure_kind == 2:
            operation_id=0
            material_id=int(payload["material_id"])
        else:    
            operation_id=int(payload["operation_id"])
            material_id=0
        result = await insert_measurement_data(
            conn,
            measurement_id=int(payload["measurement_id"]),
            measured_at=measured_at,
            operation_id=operation_id,
            material_id=material_id,
            probe_num=probe_num,
            values=payload.get("values") or [],
            entered_by=request.user_id
        )
    return await jsonify(result, request)

#GET /api/processing_scheme_measurements/{scheme_id}
async def get_processing_scheme_measurements(request: Request):
    scheme_id = int(request.match_info["scheme_id"])

    async with request.app["db"].acquire() as conn:
        data = await select_processing_scheme_measurements(conn, scheme_id)

    return await jsonify(data, request)

#GET /api/processing_schemes
async def get_processing_schemes(request: Request):

    async with request.app["db"].acquire() as conn:
        data = await select_processing_schemes(conn)

    return await jsonify(data, request)


# PUT /api/measurement_data/{sample_id}
async def put_measurement_data(request: Request):
    sample_id = int(request.match_info["sample_id"])
    payload = await request.json()

    patch = {}
    if "measured_at" in payload and payload["measured_at"]:
        patch["measured_at"] = payload["measured_at"]
    if "operation_id" in payload and payload["operation_id"] is not None:
        patch["operation_id"] = int(payload["operation_id"])
    if "material_id" in payload and payload["material_id"] is not None:
        patch["material_id"] = int(payload["material_id"])

    if "probe_num" in payload:
        probe_num_raw = payload["probe_num"]
        if probe_num_raw not in (None, ""):
            try:
                patch["probe_num"] = int(probe_num_raw)
            except (TypeError, ValueError):
                return await jsonify(
                    {"detail": "probe_num должен быть числом"}, request, status=400,
                )
            if patch["probe_num"] < 1:
                return await jsonify(
                    {"detail": "Номер пробы должен быть не меньше 1"}, request, status=400,
                )

    
    async with request.app["db"].acquire() as conn:
        # истина о типе измерения — из базы, не из payload
        measure_kind = await fetch_sample_kind(conn, sample_id)
        if measure_kind is None:
            return await jsonify({"detail": "Проба не найдена"}, request, status=404)

        if measure_kind != 2 and patch.get("probe_num") is not None:
            return await jsonify({"detail": "Для этого измерения номер пробы не используется"},
                                 request, status=400)
        if measure_kind == 2 and "probe_num" not in patch:
            return await jsonify({"detail": "Для этого измерения требуется номер пробы"},
                                 request, status=400)

        if measure_kind == 2:
            if "operation_id" in patch:
                return await jsonify({"detail": "Операция не применяется для измерений по пробам"},
                                     request, status=400)
            if patch.get("material_id") == 0:
                return await jsonify({"detail": "Для этого измерения требуется материал"},
                                     request, status=400)
        else:
            if "material_id" in patch:
                return await jsonify({"detail": "Материал не применяется для повременных измерений"},
                                     request, status=400)
            patch.pop("probe_num", None)   # страховка: время-пробе номер не пишем

        if measure_kind == 2 and "measured_at" in patch:
            return await jsonify({"detail": "Время внесения пробы не изменяется"},
                                 request, status=400)

        if not patch:
            return await jsonify({"detail": "Нет данных для обновления"}, request, status=400)
        
        try:
            result = await update_measurement_data(conn, sample_id, patch)
        except IntegrityError as e:
            if e.args[0] == 1062:   # ER_DUP_ENTRY: дубль uq_probe
                return await jsonify(
                    {"detail": "Проба с таким номером для этого материала уже есть"},
                    request, status=409,
                )
            raise

    return await jsonify(result or {}, request)


# PUT /api/measurement_data/{sample_id}/value
async def put_measurement_data_value(request: Request):
    sample_id = int(request.match_info["sample_id"])
    payload = await request.json()
    indicator_id = int(payload["indicator_id"])
    value = payload.get("value")
    async with request.app["db"].acquire() as conn:
        if value is None:
            # стёрли значение — удаляем запись (то самое решение «DELETE вместо null»)
            await delete_measurement_data_value(conn, sample_id, indicator_id)
            return await jsonify({}, request)
        await upsert_measurement_data_value(conn, sample_id, indicator_id, value)
    return await jsonify({}, request)


# DELETE /api/measurement_data/{sample_id}
async def delete_measurement_data_handler(request: Request):
    sample_id = int(request.match_info["sample_id"])
    async with request.app["db"].acquire() as conn:
        await delete_measurement_data(conn, sample_id)
    return await jsonify({}, request)

async def delete_measurement_data_value_handler(request: Request):
    sample_id = int(request.match_info["sample_id"])
    indicator_id = int(request.match_info["indicator_id"])
    async with request.app["db"].acquire() as conn:
        await delete_measurement_data_value(conn, sample_id, indicator_id)
    return await jsonify({}, request)

async def get_scada_test(request: Request):
    """ тест: чтение N последних записей из базы Симп Лайт (SQLite) """
    db_path = request.app["scada_db_path"]
    try:
        limit = int(request.query.get("limit", 20))
    except ValueError:
        limit = 20
    limit = max(1, min(limit, 1000))

    try:
        data = await asyncio.to_thread(select_scada_test_data, db_path, limit)
    except sqlite3.Error as exc:
        raise HTTPBadRequest(body=str(exc))  # pylint: disable=raise-missing-from
    except OSError as exc:
        raise HTTPBadRequest(body=str(exc))  # pylint: disable=raise-missing-from

    return await jsonify(data, request)