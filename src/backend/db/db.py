# pylint: disable=too-many-lines

import datetime
import json
from typing import Any

from aiomysql import Connection, IntegrityError

class DocumentExistsError(Exception):
    pass

class MaterialError(Exception):
    pass

class ItemsExistsError(Exception):
    pass

class ItemsConsumptionError(Exception):
    pass

class NameConflict(Exception):
    """Сущность с таким именем уже существует в недопустимом виде."""

MATERIAL_KIND_MATERIAL = 0
MATERIAL_KIND_PROBE = 1

DUP_ENTRY = 1062

DOC_TYPE_SUPPLIER = 0
DOC_TYPE_CUSTOMER = 0
DOC_TYPE_PRODUCTION = 1

VALID_DOC_TYPES = {DOC_TYPE_CUSTOMER, DOC_TYPE_SUPPLIER, DOC_TYPE_PRODUCTION}

MAX_PAGE_SIZE = 500
DEFAULT_PAGE_SIZE = 100


async def select_materials_data(
    conn: Connection, 
    materials: str = '',
    stocks: str = '',
    material_groups: str = '',
    indicators: str = '',
    indicator_conditions: str = '',
    detailed_mode: str = '',
    only_non_zero_mode: bool | str = False,
    element_order: str = ''
    ):

    if isinstance(only_non_zero_mode, str):
        only_non_zero_mode_int = 1 if only_non_zero_mode.lower() in ('true', '1') else 0
    else:
        only_non_zero_mode_int = int(only_non_zero_mode)

    async with conn.cursor() as cur:

        try:
            await cur.callproc("report_material_stock", [materials, material_groups, stocks, indicators, indicator_conditions, detailed_mode, only_non_zero_mode_int, '', element_order])
        except Exception as e:
            print(f"ERROR callproc \"report_material_stock\": {e}")
            return report_result
        report_result = await cur.fetchall()


    return report_result

async def select_metrics_inventory_aging(
    conn: Connection, 
    slice_date: str = '',
    slice_qty: int = 1,    
    stock_ids: str = '',
    supplier_ids: str = '',
    process_ids: str = '',
    material_ids: str = '',
    arrival_type: int | None = None   
    ):

    async with conn.cursor() as cur:
        try:
            await cur.callproc("make_inventory_aging_history", [slice_date, slice_qty, stock_ids, supplier_ids, process_ids, material_ids, arrival_type])
            q = """
            SELECT * FROM tmp_inventory_aging_history
            ORDER BY inventory_date DESC, FIELD(aging_bucket, '0-30', '31-90', '91-180', '181+');
            """
            await cur.execute(q)
            report_result = await cur.fetchall()

        except Exception as e:
            print(f"ERROR callproc \"make_inventory_aging_history\": {e}")
            return []

    return report_result

async def select_journal_zone_docs(
    conn: Connection, 
            stock_ids: str = '',
            material_ids: str = '',
            zone_ids: str = '',
            date_start: str = '',
            date_end: str = '',
            full_mode: bool | str = False,
            limit: int = 0,
            page: int = 0
    ):

    if isinstance(full_mode, str):
        full_mode_int = 1 if full_mode.lower() in ('true', '1') else 0
    else:
        full_mode_int = int(full_mode)


    async with conn.cursor() as cur:
        try:
            await cur.callproc("journal_zone_docs", [date_start, date_end, stock_ids, material_ids, zone_ids, full_mode_int, limit, page])
            report_result = await cur.fetchall()

            await cur.execute("SELECT @out_total_journal_zone_docs AS total_count")
            result = await cur.fetchone()
            total_count = result.get("total_count", 0)

        except Exception as e:
            print(f"ERROR callproc \"journal_zone_docs\": {e}")
            return {"data": [], "total": 0}

    return {
        "data": report_result,
        "total": total_count
    }


async def select_production_report_data(
    conn: Connection, 
            stock_ids: str = '',
            material_ids: str = '',
            product_ids: str = '',
            process_ids: str = '',
            operation_ids: str = '',
            schema_ids: str = '',
            date_start: str = '',
            date_end: str = '',
            full_mode: bool | str = False,
            limit: int = 0,
            page: int = 0
    ):

    if isinstance(full_mode, str):
        full_mode_int = 1 if full_mode.lower() in ('true', '1') else 0
    else:
        full_mode_int = int(full_mode)


    async with conn.cursor() as cur:
        try:
            await cur.callproc("report_production", [date_start, date_end, stock_ids, schema_ids, process_ids, operation_ids, material_ids, product_ids, full_mode_int, limit, page])
            report_result = await cur.fetchall()

            await cur.execute("SELECT @out_total_report_production AS total_count")
            result = await cur.fetchone()
            total_count = result.get("total_count", 0)

        except Exception as e:
            print(f"ERROR callproc \"report_production\": {e}")
            return {"data": [], "total": 0}

    return {
        "data": report_result,
        "total": total_count
    }


async def select_production_graph_data(
    conn: Connection, 
            graph_type: str = '',
            item_ids: str = '',
            with_coeff: bool | str = False
    ):

    if isinstance(with_coeff, str):
        with_coeff_int = 1 if with_coeff.lower() in ('true', '1') else 0
    else:
        with_coeff_int = int(with_coeff)

    if not item_ids:
        raise ValueError("item_ids is required for graph")

    graph_data = {}

    async with conn.cursor() as cur:
        try:
            if graph_type == "product":  
                await cur.callproc("make_products_chain", [item_ids, with_coeff_int])
                await cur.execute("SELECT * FROM tmp_graph_product_chain")
                graph_data["product_chain"] = await cur.fetchall()
                await cur.execute("SELECT * FROM tmp_graph_material_chain")
                graph_data["material_chain"] = await cur.fetchall()
                await cur.execute("SELECT * FROM tmp_graph_operation_node")
                graph_data["operation_node"] = await cur.fetchall()
                await cur.execute("SELECT * FROM tmp_graph_material_node")
                graph_data["material_node"] = await cur.fetchall()
                await cur.execute("SELECT * FROM tmp_graph_raw_material_node")
                graph_data["raw_material_node"] = await cur.fetchall()
                if with_coeff_int == 1:
                    await cur.execute("SELECT operation_sequence, koeff, next_operation FROM tmp_operations_chain")
                    graph_data["operation_sequences"] = await cur.fetchall()
                else:
                    graph_data["operation_sequences"] = []    

            if graph_type == "material":  
                await cur.callproc("make_materials_chain", [item_ids])
                await cur.execute("SELECT * FROM tmp_graph_product_chain")
                graph_data["product_chain"] = await cur.fetchall()
                await cur.execute("SELECT * FROM tmp_graph_material_chain")
                graph_data["material_chain"] = await cur.fetchall()
                await cur.execute("SELECT * FROM tmp_graph_operation_node")
                graph_data["operation_node"] = await cur.fetchall()
                await cur.execute("SELECT * FROM tmp_graph_material_node")
                graph_data["material_node"] = await cur.fetchall()
                await cur.execute("SELECT * FROM tmp_graph_final_product_node")
                graph_data["final_product_node"] = await cur.fetchall()


        except Exception as e:
            print(f"ERROR callproc \"make_products_chain\": {e}")
            return

    return graph_data


async def select_selection_data(
    conn: Connection, 
    stock_list: str = '',
    indicators: str = '',
    key_material_list: str = '',
    query_type: str = '',
    element_order: str = ''
    ):

    async with conn.cursor() as cur:

        try:
            await cur.callproc("report_material_stock", ['', '', stock_list, indicators, '', query_type, 1, key_material_list, element_order])
        except Exception as e:
            print(f"ERROR callproc \"report_material_stock\": {e}")
            return report_result
        report_result = await cur.fetchall()


    return report_result

async def select_processing_schemes(conn: Connection):
    q_processing_schemes = "SELECT id, name FROM production_sequences WHERE done = 0 ORDER BY name"
    async with conn.cursor() as cur:
        await cur.execute(q_processing_schemes)
        processing_schemes = await cur.fetchall()
    return processing_schemes    

async def select_materials_meta(conn: Connection):
    q_stock = "SELECT id, name FROM stock WHERE app = 1"
    q_element = "SELECT code, name, min_value, max_value, umi, type FROM element ORDER BY code"
    q_process = "SELECT id, process_name AS name FROM technical_process ORDER BY process_name"
    q_supplier = "SELECT id, name FROM companies ORDER BY name"
    q_processing_schemes = "SELECT id, name FROM production_sequences ORDER BY name"
    q_zones = "SELECT id, name FROM warehouse_zones ORDER BY name"

    async with conn.cursor() as cur:
        await cur.execute(q_stock)
        stock_list = await cur.fetchall()

        await cur.execute(q_element)
        material_group_list = await cur.fetchall()

        await cur.execute(q_supplier)
        supplier_list = await cur.fetchall()

        await cur.execute(q_process)
        process_list = await cur.fetchall()

        await cur.execute(q_processing_schemes)
        processing_schemes = await cur.fetchall()

        await cur.execute(q_zones)
        zone_list = await cur.fetchall()

    material_list = await select_materials_list(conn)
    operation_list = await select_operations_list(conn)

    return {
        "material_list": material_list,
        "stock_list": stock_list,
        "material_group_list": material_group_list,
        "supplier_list": supplier_list,
        "process_list": process_list,
        "operation_list": operation_list,
        "processing_schemes": processing_schemes,
        "zone_list": zone_list
    }

async def select_measurements_meta(conn: Connection, meas_id: int = 0):
    q_measurement = "SELECT id, name, measure_kind FROM measurement ORDER BY name"
    q_indicators = """
    SELECT i.id, i.code, i.measurement_unit, i.min_value, i.max_value, i.value_precision FROM measurement_ind_set AS mis
    LEFT JOIN measurement_indicator AS i ON i.id = mis.measurement_ind_id
    WHERE (%(meas_id)s = 0 OR mis.measurement_id = %(meas_id)s)
    """
    q_operation = """
    SELECT o.id, o.name FROM operations AS o
    LEFT JOIN technical_process AS tp ON tp.id = o.tp_id
    INNER JOIN measurement AS m ON m.tp_id = tp.id AND (%(meas_id)s = 0 OR m.id = %(meas_id)s)
    WHERE o.done = 0
    ORDER BY name
    """
    q_material = """
    SELECT material.id, material.material AS name FROM operations AS o
    LEFT JOIN technical_process AS tp ON tp.id = o.tp_id
    LEFT JOIN material ON material.id = o.product_id
    INNER JOIN measurement AS m ON m.tp_id = tp.id AND (%(meas_id)s = 0 OR m.id = %(meas_id)s)
    WHERE o.done = 0 AND material.id IS NOT NULL
    ORDER BY name
    """
    q_indicator_set = """
    SELECT i.id, i.code, i.measurement_unit, i.min_value, i.max_value, i.value_precision, mis.order_num
    FROM measurement_ind_set AS mis
    LEFT JOIN measurement_indicator AS i ON i.id = mis.measurement_ind_id
    WHERE measurement_id = %(meas_id)s AND i.is_active = 1
    ORDER BY i.code
    """

    q_indicator_voice_synonym = """
    SELECT id, indicator_id, synonym
    FROM measurement_ind_voice_synonym
    ORDER BY indicator_id, id
    """


    operation_list = []
    material_list = []
    indicators_list = []
    indicator_set_list = []
    indicator_voice_synonym = []

    async with conn.cursor() as cur:
        await cur.execute(q_measurement)
        measurement_list = await cur.fetchall()
        if meas_id:
            await cur.execute(q_operation, {"meas_id": meas_id})
            operation_list = await cur.fetchall()
            await cur.execute(q_material, {"meas_id": meas_id})
            material_list = await cur.fetchall()
            await cur.execute(q_indicators, {"meas_id": meas_id})
            indicators_list = await cur.fetchall()
            await cur.execute(q_indicator_set, {"meas_id": meas_id})
            indicator_set_list = await cur.fetchall()
            await cur.execute(q_indicator_voice_synonym)
            indicator_voice_synonym = await cur.fetchall()

    return {
        "measurement_list": measurement_list,
        "operation_list": operation_list,
        "material_list": material_list,
        "indicators_list": indicators_list,
        "indicator_set_list": indicator_set_list,
        "indicator_voice_synonym": indicator_voice_synonym
    }

async def select_measurements_data(conn: Connection, meas_id: int = 0, operation_id: int = 0, material_id: int = 0, meas_date_start: str = '', meas_date_end: str = ''):
    q_measurement_data = """
    SELECT md.id, m.name AS measurement, m.id AS measurement_id
    , o.name AS operation, o.id AS operation_id
    , md.probe_num
    , measured_at
    , DATE_FORMAT(measured_at, '%%d.%%m.%%Y %%H:%%i') AS measured_at_fmt
    , JSON_OBJECTAGG(IFNULL(mv.indicator_id, 0), IFNULL(mv.value, 0)) AS vals
    FROM measurement_data AS md
    LEFT JOIN measurement AS m ON m.id = md.measurement_id
    LEFT JOIN operations AS o ON o.id = md.operation_id
    LEFT JOIN measurement_data_value AS mv ON mv.measurement_data_id=md.id
    WHERE 
    ((%(meas_date_start)s = '' OR measured_at >= %(meas_date_start)s) 
    AND 
    (%(meas_date_end)s = '' OR measured_at <  %(meas_date_end)s  + INTERVAL 1 DAY))
    AND (%(meas_id)s = 0 OR md.measurement_id = %(meas_id)s)
    AND (%(operation_id)s IS NULL OR md.operation_id = %(operation_id)s)
    AND (%(material_id)s IS NULL OR md.material_id = %(material_id)s)
    GROUP BY md.id, m.name, m.id, o.name, o.id, md.probe_num, measured_at, measured_at_fmt
    ORDER BY measured_at
    """

    async with conn.cursor() as cur:
        await cur.execute(q_measurement_data, {"meas_id": meas_id,
                            "operation_id": operation_id, "material_id": material_id, "meas_date_start": meas_date_start, "meas_date_end": meas_date_end})
        #print(cur._executed)
        measurement_data = await cur.fetchall()
        for row in measurement_data:
            row["vals"] = json.loads(row["vals"]) if row["vals"] else {}

    return measurement_data

async def select_processing_scheme_measurements(conn: Connection, ps_id: int = 0):
    q_scheme_measurements = """
    SELECT
        measurement_id,
        measure_kind,
        operation_id,
        JSON_ARRAYAGG(material_id) AS material_ids
    FROM (
        SELECT DISTINCT
            meas.id AS measurement_id,
            meas.measure_kind AS measure_kind,
            o.id    AS operation_id,
            COALESCE(op.product_id, o.product_id) AS material_id
        FROM operations AS o
        INNER JOIN production_sequence_items AS psi
            ON psi.operation = o.id AND psi.ps_id = %(ps_id)s
        INNER JOIN measurement AS meas
            ON meas.tp_id = o.tp_id
        LEFT JOIN operation_products AS op
            ON op.operation_id = o.id
    ) t
    GROUP BY measurement_id, operation_id
    ORDER BY measurement_id, operation_id
    """

    async with conn.cursor() as cur:
        await cur.execute(q_scheme_measurements, {"ps_id": ps_id})
        scheme_measurements = await cur.fetchall()
        for row in scheme_measurements:
            row["material_ids"] = (
                [v for v in json.loads(row["material_ids"]) if v is not None]
                if row["material_ids"] else []
            )

    return scheme_measurements

async def select_receipt_meta(conn: Connection):
    q_stock = "SELECT id, name FROM stock WHERE app = 1"
    q_element = "SELECT element_id as id, code as name FROM element WHERE type <> 0 ORDER BY code"
    q_supplier = "SELECT id, name FROM companies ORDER BY name"
    q_tare_options = "SELECT type_id as id, id as name, weight as tare_weight FROM tare ORDER BY id"
    q_shape_options = "SELECT id, shape_name as name FROM material_shape_type WHERE type = 0 ORDER BY id"    

    async with conn.cursor() as cur:
        await cur.execute(q_stock)
        stock_list = await cur.fetchall()

        await cur.execute(q_element)
        material_group_list = await cur.fetchall()

        await cur.execute(q_supplier)
        supplier_list = await cur.fetchall()

        await cur.execute(q_tare_options)
        tare_options = await cur.fetchall()

        await cur.execute(q_shape_options)
        shape_options = await cur.fetchall()

    material_list = await select_materials_list(conn)
    operation_list = await select_operations_list(conn)

    return {
        "material_list": material_list,
        "stock_list": stock_list,
        "material_group_list": material_group_list,
        "supplier_list": supplier_list,
        "operation_list": operation_list,
        "tare_options": tare_options,
        "shape_options": shape_options
    }

async def select_issue_meta(conn: Connection):
    q_stock = "SELECT id, name FROM stock WHERE app = 1"
    q_customer = "SELECT id, name FROM companies ORDER BY name"     # покупатели

    async with conn.cursor() as cur:
        await cur.execute(q_stock)
        stock_list = await cur.fetchall()
        await cur.execute(q_customer)
        customer_list = await cur.fetchall()

    material_list = await select_materials_list(conn)
    operation_list = await select_operations_list(conn)

    return {
        "material_list": material_list,
        "stock_list": stock_list,
        "customer_list": customer_list,
        "operation_list": operation_list,
    }


async def select_receipt_operation_materials(conn: Connection, operation_id: int):
    q = """
    SELECT product_id FROM operations WHERE id = %(operation_id)s
    UNION
    SELECT op.product_id FROM operation_products op
    WHERE op.operation_id = %(operation_id)s
    """
    async with conn.cursor() as cur:
        await cur.execute(q, {"operation_id": operation_id})
        rows = await cur.fetchall()

    return {
        "operation_id": operation_id,
        "material_ids": [r["product_id"] for r in rows],
    }


async def select_receipt_material_tare_ranges(conn: Connection, material_id: int):
    q = """
    SELECT tare_id
    FROM material_data
    WHERE tare_id IS NOT NULL AND material = %(material_id)s
    ORDER BY CAST(tare_id AS UNSIGNED)
    """
    async with conn.cursor() as cur:
        await cur.execute(q, {"material_id": material_id})
        rows = await cur.fetchall()

    ranges: list[dict] = []
    for r in rows:
        n = int(r["tare_id"])
        if ranges and n == ranges[-1]["to"] + 1:
            ranges[-1]["to"] = n          # продолжаем текущий диапазон
        elif not (ranges and n <= ranges[-1]["to"]):
            ranges.append({"from": n, "to": n})
    return {"material_id": material_id, "ranges": ranges}


async def select_receipt_docs(conn: Connection, doc_id: int | None, doc_number: str | None):
    if doc_id is None and not doc_number:
        raise ValueError("doc_id or doc_number required")

    q_docs = """
        SELECT id, doc_number, doc_date, operation AS operation_id, car_number,
               car_brand, car_driver, stock, stock_from, arrival_doc_type AS doc_type,
               supplier_id, pr_doc_id
        FROM arrival_doc
    """
    if doc_id is not None:
        q_docs += " WHERE id = %(doc_id)s"
    else:
        q_docs += " WHERE doc_number = %(doc_number)s"

    q_doc_items = """
        SELECT a.material AS material_id, a.tare_id, md.tare_mark,
               tare.type_id AS tare_type_id,
               gross_weight, net_weight, shapes.shape_ids AS shape_ids,
               e.element_id AS material_group_id, next_operation_flag
        FROM arrival AS a
        LEFT JOIN material_data AS md ON a.key_material = md.key_material
        LEFT JOIN tare ON tare.id = md.tare_type
        LEFT JOIN element AS e ON e.code = md.material_group
        LEFT JOIN (
            SELECT key_material, JSON_ARRAYAGG(shape_id) AS shape_ids
            FROM material_shapes GROUP BY key_material
        ) shapes ON shapes.key_material = md.key_material
        WHERE doc_id = %(doc_id)s
        ORDER BY a.tare_id
    """

    result: dict = {"docs": []}
    async with conn.cursor() as cur:
        await cur.execute(q_docs, {"doc_id": doc_id, "doc_number": doc_number})
        docs = await cur.fetchall()
        if len(docs) == 1:
            doc_id = docs[0].get("id")
            await cur.execute(q_doc_items, {"doc_id": doc_id})
            doc_items = await cur.fetchall()
            for item in doc_items:
                if isinstance(item.get("shape_ids"), str):
                    item["shape_ids"] = json.loads(item["shape_ids"])
            docs[0]["doc_items"] = doc_items
        result["docs"] = docs
    return result

async def select_issue_docs(conn: Connection, doc_id: int | None, doc_type: int, doc_number: str | None):
    if doc_id is None and not doc_number:
        raise ValueError("doc_id or doc_number required")


    if doc_type == DOC_TYPE_PRODUCTION:
        q_docs = """
            SELECT id, doc_number, production_date AS doc_date, stock, operation AS operation_id, 1 AS doc_type
            FROM production_doc
        """

        q_doc_items = """
            SELECT m.material AS material_name, p.material AS material_id, p.tare_id, md.tare_mark, md.tare_type, t.weight AS tare_weight
                , CONCAT(IFNULL(md.lab_material_mark, md.material_mark), ' ', IFNULL(md.lab_material_group, md.material_group)) AS material_mark_group
                , tare_amount AS qty, net_weight, gross_remain
            FROM production AS p
            LEFT JOIN material_data AS md ON md.key_material = p.key_material
            LEFT JOIN material AS m ON m.id = p.material
            LEFT JOIN tare AS t ON t.id=md.tare_type
            WHERE p.doc_id = %(doc_id)s
            ORDER BY m.material, p.tare_id
        """
    elif doc_type == DOC_TYPE_CUSTOMER:
        q_docs = """
            SELECT id, doc_number, doc_date, car_number,
                car_brand, car_driver, stock, stock_in AS stock_to, customer_id, 0 AS doc_type
            FROM shipment_doc
        """
        q_doc_items = """
            SELECT m.material AS material_name, s.material AS material_id, s.tare_id, md.tare_mark, md.tare_type
                , CONCAT(IFNULL(md.lab_material_mark, md.material_mark), ' ', IFNULL(md.lab_material_group, md.material_group)) AS material_mark_group
                , gross_weight, net_weight 
            FROM shipment AS s
            LEFT JOIN material_data AS md ON md.key_material = s.key_material
            LEFT JOIN material AS m ON m.id = s.material
            WHERE s.doc_id = %(doc_id)s
            ORDER BY m.material, s.tare_id
        """
    else:
        raise ValueError(f"search is not supported for doc_type {doc_type}")

    params: dict = {}
    if doc_id is not None:
        q_docs += " WHERE id = %(doc_id)s"
        params["doc_id"] = doc_id
    else:
        q_docs += " WHERE doc_number = %(doc_number)s"
        params["doc_number"] = doc_number

    result: dict = {"docs": []}
    async with conn.cursor() as cur:
        await cur.execute(q_docs, params)
        #print(cur._executed)
        docs = await cur.fetchall()
        if len(docs) == 1:
            doc_id = docs[0].get("id")
            await cur.execute(q_doc_items, {"doc_id": doc_id})
            #print(cur._executed)
            doc_items = await cur.fetchall()
            docs[0]["doc_items"] = doc_items
        result["docs"] = docs
    return result

async def save_receipt_doc(conn, payload: dict) -> dict:
    doc_id = payload.get("doc_id") or 0

    doc_number_exists = await check_doc_number_arrival(conn, doc_id, payload["doc_number"])
    if doc_number_exists:
        raise DocumentExistsError(
            f"Документ приема из производства '{payload['doc_number']}' уже существует."
        )

    async with conn.cursor() as cur:
        try:
            await cur.callproc("action_arrival_write_before")
            await conn.begin()

            await cur.execute(
                """
                INSERT INTO arrival_doc_tmp
                    (doc_number, doc_date, operation, car_number, car_brand,
                     car_driver, stock, stock_from, supplier_id)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
                """,
                (payload["doc_number"], payload["doc_date"], payload["operation_id"],
                 payload["car_number"], payload["car_brand"], payload["car_driver"],
                 payload["stock"], payload["stock_from"], payload["supplier_id"]),
            )

            rows = [
                (
                    r["material_id"], r["tare_id"], r["tare_mark"], r["tare_type"],
                    r["material_group"], r["shape"], 1,
                    r["gross_weight"], r["net_weight"],
                    r["gross_weight"], r["net_weight"],
                    r["gross_weight"], r["net_weight"],
                    f"{r['material_id']}_{r['tare_id']}", 0, r["next_operation_flag"],
                )
                for r in payload["rows"]
            ]
            await cur.executemany(
                """
                INSERT INTO arrival_tmp
                    (material, tare_id, tare_mark, tare_type, material_group, material_mark,
                     tare_amount, gross_weight_arrival, net_weight_arrival,
                     gross_weight_check, net_weight_check, gross_weight, net_weight,
                     key_material, doc_id, next_operation_flag)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                """,
                rows,
            )

            await cur.callproc("action_arrival_write", [doc_id, 0])

            if not doc_id:
                await cur.execute("SELECT @last_id_arrival_doc AS last_id_arrival_doc")
                result = await cur.fetchone()
                doc_id = int(result["last_id_arrival_doc"])

            err_string = await check_arrival_error(conn, "check_consumption_err")
            if err_string:
                raise ItemsConsumptionError(f"Есть списание по позициям: {err_string}.")

            err_string = await check_arrival_error(conn, "check_extra_input_err")
            if err_string:
                raise ItemsConsumptionError(f"Повторный приход по позициям: {err_string}.")

            await conn.commit()
        except Exception:
            await conn.rollback()
            raise

    return {"doc_id": doc_id}

async def save_issue_doc(conn, payload: dict) -> dict:
    doc_type = payload.get("doc_type")
    if doc_type == DOC_TYPE_CUSTOMER:
        return await save_shipment_doc(conn, payload)
    elif doc_type == DOC_TYPE_PRODUCTION:
        return await save_production_doc(conn, payload)
    else:
        raise ValueError(f"not supported doc_type {doc_type}")


async def save_shipment_doc(conn, payload: dict) -> dict:
    doc_id = payload.get("doc_id") or 0
    customer_id = payload.get("customer_id") or 0
    stock_to = payload.get("stock_to") or 0


    async with conn.cursor() as cur:
        try:
            await conn.begin()
            if doc_id:
                await cur.execute(
                    """
                    UPDATE shipment_doc SET
                        doc_number = %s, doc_date = %s, car_number = %s, car_brand = %s,
                        car_driver = %s, stock = %s, stock_in = %s, customer_id = %s
                    WHERE id = %s
                    """,
                    (payload["doc_number"], payload["doc_date"],
                    payload["car_number"], payload["car_brand"], payload["car_driver"],
                    payload["stock"], stock_to, customer_id, doc_id),
                )
                await cur.execute("DELETE FROM shipment WHERE doc_id = %s", (doc_id,))
            else:    
                await cur.execute(
                    """
                    INSERT INTO shipment_doc
                        (doc_number, doc_date, car_number, car_brand,
                        car_driver, stock, stock_in, customer_id)
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
                    """,
                    (payload["doc_number"], payload["doc_date"],
                    payload["car_number"], payload["car_brand"], payload["car_driver"],
                    payload["stock"], stock_to, customer_id),
                )
                doc_id = cur.lastrowid
            rows = [
                (
                    f"{r['material_id']}_{r['tare_id']}", 1, r["gross_weight"], r["net_weight"],
                    r["material_id"], r["tare_id"], doc_id,
                )
                for r in payload["rows"]
            ]
            await cur.executemany(
                """
                INSERT INTO shipment
                    (key_material, tare_amount, gross_weight, net_weight, material, tare_id, doc_id)
                VALUES (%s, %s, %s, %s, %s, %s, %s)
                """,
                rows,
            )

            await conn.commit()
        except Exception:
            await conn.rollback()
            raise

    return {"doc_id": doc_id}

async def save_production_doc(conn, payload: dict) -> dict:
    doc_id = payload.get("doc_id") or 0
    operation_id = payload.get("operation_id") or 0

    async with conn.cursor() as cur:
        try:
            await conn.begin()
            if doc_id:
                await cur.execute(
                    """
                    UPDATE production_doc SET
                        doc_number = %s, production_date = %s, operation = %s, stock = %s 
                    WHERE id = %s
                    """,
                    (payload["doc_number"], payload["doc_date"],
                    operation_id, payload["stock"], doc_id),
                )
                await cur.execute("DELETE FROM production WHERE doc_id = %s", (doc_id,))
            else:    
                await cur.execute(
                    """
                    INSERT INTO production_doc
                        (doc_number, production_date, operation, stock)
                    VALUES (%s, %s, %s, %s)
                    """,
                    (payload["doc_number"], payload["doc_date"],
                    operation_id, payload["stock"]),
                )
                doc_id = cur.lastrowid
            rows = [
                (
                    f"{r['material_id']}_{r['tare_id']}", r["qty"], r["net_weight"], r["gross_remain"],
                    r["material_id"], r["tare_id"], doc_id,
                )
                for r in payload["rows"]
            ]
            await cur.executemany(
                """
                INSERT INTO production
                    (key_material, tare_amount, net_weight, gross_remain, material, tare_id, doc_id)
                VALUES (%s, %s, %s, %s, %s, %s, %s)
                """,
                rows,
            )

            await conn.commit()
        except Exception:
            await conn.rollback()
            raise

    return {"doc_id": doc_id}




async def select_receipt_contract_meta(conn: Connection):
    q_element = "SELECT element_id AS id, code, umi AS measurement_unit, min_value, MAX_VALUE, 2 AS value_precision FROM element WHERE TYPE = 1 ORDER BY code"
    q_companies = "SELECT id, name FROM companies ORDER BY name"
    q_status = "SELECT id, STATUS AS name FROM receipt_contract_status ORDER BY id"
    q_nomenclature = "SELECT id, name FROM contract_nomenclature ORDER BY name"

    async with conn.cursor() as cur:

        await cur.execute(q_nomenclature)
        contract_nomenclature_list = await cur.fetchall()

        await cur.execute(q_element)
        indicator_list = await cur.fetchall()

        await cur.execute(q_companies)
        companies_list = await cur.fetchall()

        await cur.execute(q_status)
        contract_status_list = await cur.fetchall()

    return {
        "contract_nomenclature_list": contract_nomenclature_list,
        "indicator_list": indicator_list,
        "supplier_list": companies_list,
        "manufacturer_list": companies_list,
        "contract_status_list": contract_status_list
    }

async def select_receipt_contract_doc(conn: Connection, doc_id: int):
    if doc_id is None:
        raise ValueError("doc_id required")

    q_doc = """
        SELECT id, doc_number, doc_date, supplier_id, manufacturer_id, status_id
        FROM receipt_contract_doc
        WHERE id = %(doc_id)s
    """

    q_doc_items = """
        SELECT id, contract_nomenclature_id, indicator_id, indicator_value, net_weight, price
        FROM receipt_contract_items       
        WHERE doc_id = %(doc_id)s
    """
    q_schedule = """
        SELECT id, shipment_date, net_weight, receipt_date FROM receipt_contract_schedule
        WHERE doc_id = %(doc_id)s
    """

    q_shipment_doc = """
        SELECT
            d.id,
            d.contract_doc_id,
            d.doc_number,
            d.shipment_date,
            d.planned_receipt_date,
            d.actual_receipt_date,
            d.truck_number,
            d.truck_brand,
            d.driver,
            d.arrival_doc_id,
            COALESCE(i.total_net_weight, 0) AS total_weight,
            COALESCE(i.items, JSON_ARRAY()) AS items
        FROM receipt_contract_shipment_doc d
        LEFT JOIN (
            SELECT
                s.doc_id,
                SUM(s.net_weight) AS total_net_weight,
                JSON_ARRAYAGG(
                    JSON_OBJECT(
                        'id', s.id,
                        'contract_nomenclature_id', s.contract_nomenclature_id,
                        'net_weight', s.net_weight
                    )
                ) AS items
            FROM receipt_contract_shipment_items s
            GROUP BY s.doc_id
        ) i ON i.doc_id = d.id
        WHERE d.contract_doc_id = %(doc_id)s
        ORDER BY d.shipment_date, d.id
    """

    async with conn.cursor() as cur:
        await cur.execute(q_doc, {"doc_id": doc_id})
        doc = await cur.fetchone()
        if doc:
            await cur.execute(q_doc_items, {"doc_id": doc_id})
            doc_items = await cur.fetchall()
            doc["doc_items"] = doc_items
            await cur.execute(q_schedule, {"doc_id": doc_id})
            schedule = await cur.fetchall()
            doc["schedule"] = schedule

            await cur.execute(q_shipment_doc, {"doc_id": doc_id})
            shipments = await cur.fetchall()
            for s in shipments:
                raw = s.get("items")
                s["items"] = json.loads(raw) if isinstance(raw, str) else (raw or [])

            if doc:
                doc["shipments"] = shipments

    return doc

async def select_receipt_contract_briefs(conn: Connection):
    q_brief = """
        SELECT id, doc_number, doc_date, supplier_id, manufacturer_id, status_id
        	, IFNULL(i.items_count, 0) AS items_count, IFNULL(i.total_amount, 0) AS total_amount, IFNULL(s_count.schedule_count, 0) AS schedule_count
            , s_date.shipment_date AS next_shipment_date
            , s_date.receipt_date AS next_receipt_date 
        FROM receipt_contract_doc AS doc
        LEFT JOIN (
            SELECT doc_id, COUNT(doc_id) AS items_count, SUM(ROUND(net_weight * price, 2)) AS total_amount
            FROM receipt_contract_items       
            GROUP BY doc_id
        ) i ON i.doc_id = doc.id
        LEFT JOIN (
            SELECT doc_id, COUNT(doc_id) AS schedule_count
            FROM receipt_contract_schedule
            GROUP BY doc_id
        ) s_count ON s_count.doc_id = doc.id
        LEFT JOIN (
            SELECT min_shipment.doc_id, min_shipment.shipment_date AS shipment_date, MIN(s.receipt_date) AS receipt_date  FROM
            (
                SELECT doc_id, MIN(shipment_date) AS shipment_date FROM receipt_contract_schedule
                WHERE shipment_date >= DATE(NOW())
                GROUP BY doc_id
            ) min_shipment
            LEFT JOIN receipt_contract_schedule AS s ON s.doc_id = min_shipment.doc_id
            WHERE s.receipt_date >= DATE(NOW())
            GROUP BY doc_id
            )s_date ON s_date.doc_id = doc.id
        ORDER BY doc.doc_date DESC
    """
    async with conn.cursor() as cur:
        await cur.execute(q_brief)
        briefs = await cur.fetchall()
    return { "briefs": briefs}

async def select_receipt_contract_schedule(conn: Connection):
    q_schedule = """
        SELECT doc.id AS contract_id, doc_number, supplier_id, manufacturer_id, status_id
            , s.shipment_date, s.net_weight, s.receipt_date 
        FROM receipt_contract_doc AS doc
        LEFT JOIN receipt_contract_schedule AS s ON s.doc_id = doc.id
    """
    async with conn.cursor() as cur:
        await cur.execute(q_schedule)
        schedule = await cur.fetchall()
    return { "entries": schedule}

async def save_receipt_contract_doc(conn, payload: dict) -> dict:
    doc_id = payload.get("id") or 0

    doc_number_exists = await check_doc_number_receipt_contract(conn, doc_id, payload["doc_number"], payload["doc_date"], payload["supplier_id"])
    if doc_number_exists:
        raise DocumentExistsError(
            f"Контракт с такими реквизитами уже существует."
        )

    async with conn.cursor() as cur:
        try:
            await conn.begin()
            if not doc_id: # new record
                await cur.execute(
                    """
                    INSERT INTO receipt_contract_doc
                        (doc_number, doc_date, supplier_id, manufacturer_id, status_id)
                    VALUES (%s, %s, %s, %s, %s)
                    """,
                    (payload["doc_number"], payload["doc_date"], payload["supplier_id"],
                    payload["manufacturer_id"], payload["status_id"]),
                )
                doc_id = cur.lastrowid
            else:
               # блокируем строку: защита от 404 и от параллельного апдейта того же дока
                await cur.execute(
                    "SELECT id FROM receipt_contract_doc WHERE id = %s FOR UPDATE",
                    (doc_id,),
                )
                if not await cur.fetchone():
                    await conn.rollback()
                    raise LookupError(f"Контракт id={doc_id} не найден")

                await cur.execute(
                    """
                    UPDATE receipt_contract_doc
                    SET 
                    doc_number = %s,
                    doc_date = %s,
                    supplier_id = %s,
                    manufacturer_id = %s,
                    status_id = %s
                    WHERE id = %s
                    """,
                    (payload["doc_number"], payload["doc_date"], payload["supplier_id"],
                    payload["manufacturer_id"], payload["status_id"], doc_id),
                )

            doc_items = payload["doc_items"]
            schedule = payload["schedule"]
            await cur.execute("delete from receipt_contract_items where doc_id =  %(doc_id)s", {"doc_id": doc_id})
            await cur.execute("delete from receipt_contract_schedule where doc_id =  %(doc_id)s", {"doc_id": doc_id})

            q_insert_items = """
                INSERT INTO receipt_contract_items
                    (contract_nomenclature_id, doc_id, indicator_id, indicator_value, net_weight, price)
                VALUES (%s, %s, %s, %s, %s, %s)
            """
            values = [(items["contract_nomenclature_id"], doc_id, items["indicator_id"],
                      items["indicator_value"], items["net_weight"], items["price"]) for items in doc_items]
            await cur.executemany(q_insert_items, values)

            q_insert_schedule = """
                INSERT INTO receipt_contract_schedule (doc_id, shipment_date, net_weight, receipt_date)
                VALUES (%s, %s, %s, %s)
            """
            values = [(doc_id, s["shipment_date"], s["net_weight"], s["receipt_date"]) for s in schedule]
            await cur.executemany(q_insert_schedule, values)

            await conn.commit()

        except IntegrityError as e:
            await conn.rollback()
            if e.args[0] == DUP_ENTRY:
                raise DocumentExistsError(f"Контракт '{payload['doc_number']}' уже существует.")
            raise
        except Exception:
            await conn.rollback()
            raise


    return {"doc_id": doc_id}


async def delete_receipt_contract_doc(conn: Connection, doc_id: int):
    async with conn.cursor() as cur:
        await cur.execute(
            "delete from receipt_contract_doc where id = %(doc_id)s",
            {"doc_id": doc_id},
        )
        await conn.commit()

async def create_receipt_contract_nomenclature(conn: Connection, name: str):
    if not name: 
        raise LookupError(f"Некорректное наименование номенклатуры")

    async with conn.cursor() as cur:
        try:
            await cur.execute("select id from contract_nomenclature where name = %s", name)
            if result := await cur.fetchone():
               return {"id": result["id"], "name": name}

            await cur.execute("INSERT INTO contract_nomenclature (name) VALUES (%s)", name)
            nomenclature_id = cur.lastrowid
        except Exception:
            raise
    return {"id": nomenclature_id, "name": name}

async def save_receipt_contract_shipment_doc(conn, payload: dict) -> dict:
    doc_id = payload.get("doc_id") or 0
    contract_doc_id = payload["contract_doc_id"]

    async with conn.cursor() as cur:
        try:
            await conn.begin()

            if not doc_id:  # новый документ
                await cur.execute(
                    """
                    INSERT INTO receipt_contract_shipment_doc
                        (contract_doc_id, doc_number, shipment_date, planned_receipt_date,
                         truck_number, truck_brand, driver)
                    VALUES (%s, %s, %s, %s, %s, %s, %s)
                    """,
                    (contract_doc_id, payload["doc_number"], payload["shipment_date"],
                     payload["planned_receipt_date"], payload["truck_number"],
                     payload["truck_brand"], payload["driver"]),
                )
                doc_id = cur.lastrowid
            else:
                # блокируем строку: защита от 404 и от параллельного апдейта того же дока
                await cur.execute(
                    """SELECT id FROM receipt_contract_shipment_doc
                       WHERE id = %s AND contract_doc_id = %s FOR UPDATE""",
                    (doc_id, contract_doc_id),
                )
                if not await cur.fetchone():
                    await conn.rollback()
                    raise LookupError(f"Отгрузка id={doc_id} не найдена")

                await cur.execute(
                    """
                    UPDATE receipt_contract_shipment_doc
                    SET doc_number = %s,
                        shipment_date = %s,
                        planned_receipt_date = %s,
                        truck_number = %s,
                        truck_brand = %s,
                        driver = %s
                    WHERE id = %s AND contract_doc_id = %s
                    """,
                    (payload["doc_number"], payload["shipment_date"],
                     payload["planned_receipt_date"], payload["truck_number"],
                     payload["truck_brand"], payload["driver"],
                     doc_id, contract_doc_id),
                )

            # полная замена табличной части (Вариант А)
            await cur.execute(
                "DELETE FROM receipt_contract_shipment_items WHERE doc_id = %(doc_id)s",
                {"doc_id": doc_id},
            )
            q_insert_items = """
                INSERT INTO receipt_contract_shipment_items
                    (doc_id, contract_nomenclature_id, net_weight)
                VALUES (%s, %s, %s)
            """
            values = [(doc_id, it["contract_nomenclature_id"], it["net_weight"])
                      for it in payload["items"]]
            await cur.executemany(q_insert_items, values)

            await conn.commit()

        except IntegrityError as e:
            await conn.rollback()
            if e.args[0] == DUP_ENTRY:
                raise DocumentExistsError(
                    f"Отгрузка по документу №{payload['doc_number']} уже существует.")
            raise
        except Exception:
            await conn.rollback()
            raise

    return {"doc_id": doc_id}

async def delete_receipt_contract_shipment_doc(conn: Connection, doc_id: int):
    async with conn.cursor() as cur:
        await cur.execute(
            "delete from receipt_contract_shipment_doc where id = %(doc_id)s",
            {"doc_id": doc_id},
        )
        await conn.commit()

async def select_receipt_contract_shipment_doc(conn: Connection, doc_id: int):
    if doc_id is None:
        raise ValueError("doc_id required")

    q_doc = """
        SELECT
            d.id,
            d.contract_doc_id,
            d.doc_number,
            d.shipment_date,
            d.planned_receipt_date,
            d.actual_receipt_date,
            d.truck_number,
            d.truck_brand,
            d.driver,
            d.arrival_doc_id,
            ad.doc_number AS arrival_doc_number,
            COALESCE(i.total_net_weight, 0) AS total_weight,
            COALESCE(i.items, JSON_ARRAY()) AS items
        FROM receipt_contract_shipment_doc d
        LEFT JOIN arrival_doc AS ad ON ad.id = d.arrival_doc_id
        LEFT JOIN (
            SELECT
                s.doc_id,
                SUM(s.net_weight) AS total_net_weight,
                JSON_ARRAYAGG(
                    JSON_OBJECT(
                        'id', s.id,
                        'contract_nomenclature_id', s.contract_nomenclature_id,
                        'net_weight', s.net_weight
                    )
                ) AS items
            FROM receipt_contract_shipment_items s
            WHERE s.doc_id = %(doc_id)s
            GROUP BY s.doc_id
        ) i ON i.doc_id = d.id
        WHERE d.id = %(doc_id)s
    """

    async with conn.cursor() as cur:
        await cur.execute(q_doc, {"doc_id": doc_id})
        contract_shipment_doc = await cur.fetchone()
        if contract_shipment_doc is None:
            return None     
        raw = contract_shipment_doc.get("items")
        contract_shipment_doc["items"] = json.loads(raw) if isinstance(raw, str) else (raw or [])


    return contract_shipment_doc

async def select_receipt_contract_shipment_meta(conn: Connection):
    q_nomenclature = "SELECT id, name FROM contract_nomenclature ORDER BY name"

    async with conn.cursor() as cur:

        await cur.execute(q_nomenclature)
        contract_nomenclature_list = await cur.fetchall()

    return {
        "contract_nomenclature_list": contract_nomenclature_list,
    }


async def select_measurements_last(conn: Connection):
    q = """
    SELECT m.id AS measurement_id, m.name AS measurement
    , MAX(md.measured_at) AS last_measured_at
    FROM measurement AS m
    LEFT JOIN measurement_data AS md ON md.measurement_id = m.id
    GROUP BY m.id, m.name
    ORDER BY last_measured_at DESC, m.name
    """
    async with conn.cursor() as cur:
        await cur.execute(q)
        return await cur.fetchall()

async def select_measurements_chart(conn, meas_id, date_start, date_end,
                                    operation_id, material_id, measure_kind):

    conds = [
        "md.measurement_id = %(meas_id)s"
    ]

    if measure_kind == 2:
        conds.append("(%(material_id)s IS NULL OR %(material_id)s = md.material_id)")
    else:
        conds.append("(%(operation_id)s IS NULL OR %(operation_id)s = md.operation_id)")
        conds.append("md.measured_at >= %(date_start)s")
        conds.append("md.measured_at < DATE_ADD(%(date_end)s, INTERVAL 1 DAY)")

    q = f"""
    SELECT md.measured_at
    , DATE_FORMAT(md.measured_at, '%%d.%%m.%%Y %%H:%%i') AS measured_at_fmt
    , md.probe_num
    , i.code AS code
    , i.measurement_unit AS measurement_unit
    , mis.order_num
    , mv.value
    FROM measurement_data AS md
    INNER JOIN measurement_data_value AS mv ON mv.measurement_data_id = md.id
    LEFT JOIN measurement_indicator AS i ON i.id = mv.indicator_id
    LEFT JOIN measurement_ind_set AS mis
           ON mis.measurement_id = md.measurement_id
          AND mis.measurement_ind_id = mv.indicator_id
    WHERE {' AND '.join(conds)}
    """
    async with conn.cursor() as cur:
        await cur.execute(q, {
            "meas_id": meas_id,
            "date_start": date_start,
            "date_end": date_end,
            "operation_id": operation_id,
            "material_id": material_id,
        })
        return await cur.fetchall()

async def select_materials_list(conn: Connection):
    q_material = "SELECT id, material as name FROM material WHERE kind = 0 ORDER BY material"
    async with conn.cursor() as cur:
        await cur.execute(q_material)
        materials_list = await cur.fetchall()

    return materials_list

async def select_operations_list(conn: Connection):
    q_operations = "SELECT id, name FROM operations ORDER BY name"
    async with conn.cursor() as cur:
        await cur.execute(q_operations)
        operations_list = await cur.fetchall()

    return operations_list

async def select_tasks(conn: Connection, user_id: int, stock_id: int) -> list:
    """ получение списка заданий """

    q = """
SELECT
    doc_id
    , material_id
    , material
    , category
    , planned_date
    , technical_process
    , operation
    , weight
    , net_weight_fact
    , exists_in_categories
    , done
FROM
    (
    SELECT * FROM task_operator_materials
    ) tom
ORDER BY
    doc_id
    , material
	, CASE
	WHEN REPLACE(category, ',', '.') REGEXP '^-?[0-9]+(\\.[0-9]+)?$' THEN
	CAST(REPLACE(category, ',', '.') AS DECIMAL(10, 3))
	ELSE 0
	END,
	category ASC
    """

    result = []
    
    async with conn.cursor() as cur:

        try:
            await cur.callproc("app_get_operator_task_table", [user_id, stock_id])
        except Exception as e:
            print(f"ERROR callproc \"app_get_operator_task_table\": {e}")
            return result    
        try:
            await cur.execute(q)
        except Exception as e:
            return result    
        result = await cur.fetchall()
        if isinstance(result, tuple):
            result = []
    return result

async def select_tasks_progress(conn: Connection, user_id: int, stock_id: int) -> list:

    q = """
SELECT
    material
    , doc_id
    , doc_number
    , planned_date
    , technical_process
    , operation
    , category
    , weight
    , net_weight_fact AS weight_fact
    , done
FROM
    (
    SELECT * FROM task_operator_categories
    ) toc
ORDER BY
    doc_id ASC
	, CASE
	WHEN REPLACE(category, ',', '.') REGEXP '^-?[0-9]+(\\.[0-9]+)?$' THEN
	CAST(REPLACE(category, ',', '.') AS DECIMAL(10, 3))
	ELSE 0
	END,
	category ASC
    """

    result = []
    
    async with conn.cursor() as cur:
        try:
            await cur.callproc("app_get_operator_task_table", [user_id, stock_id])
        except Exception as e:
            print(f"ERROR callproc \"app_get_operator_task_table\": {e}")
            return result    
        try:
            await cur.execute(q)
        except Exception as e:
            return result    
        result = await cur.fetchall()
        if isinstance(result, tuple):
            result = []
    return result


async def select_task_meta(conn: Connection, stock_id: int, doc_id: int, material_id: int):

    q = """
SELECT
    ptd.id
    , ptd.doc_number
    , ptd.doc_date
    , ptd.planned_date
    , ptd.stock
    , ptd.technical_process
    , o.name AS operation
    , (SELECT material FROM material WHERE id = %(material_id)s) AS material
FROM
    production_task_doc ptd
LEFT JOIN operations AS o ON o.id = ptd.operation    
WHERE
    ptd.id = %(doc_id)s
    AND
    ptd.stock = %(stock_id)s
    AND
    o.done = 0
"""

    q_categories_materials = """
SELECT 
	category
	, GROUP_CONCAT(DISTINCT m.material SEPARATOR ';') AS meterials
FROM 
	selection_materials AS sm
LEFT JOIN material AS m ON
    m.id = sm.material
WHERE
    pt_doc_id = (SELECT IF(parent_doc_id = 0, id, parent_doc_id) FROM production_task_doc WHERE id = %(doc_id)s)
GROUP BY
    category
"""

    task = None
    async with conn.cursor() as cur:
        await cur.execute(q, {"doc_id": doc_id, "stock_id": stock_id, "material_id": material_id})
        task = await cur.fetchone()
        if task is not None:
            catmat = {}
            await cur.execute(q_categories_materials, {"doc_id": doc_id})
            for row in await cur.fetchall():
                catmat[row["category"]] = row["meterials"]
            task["catmat"] = catmat
    return task


async def select_processing_types(conn: Connection):
    q = """SELECT pt.id, pt.process_name FROM processing_type AS pt ORDER BY pt.id ASC"""
    processing_types: list[dict] = []
    async with conn.cursor() as cur:
        await cur.execute(q)
        processing_types.extend(await cur.fetchall())
    return processing_types


async def select_task(conn: Connection, stock_id: int, doc_id: int, material_id: int, user_id: int):
    """ получение позиций задания """

    async with conn.cursor() as cur:
        try:
            await cur.callproc("app_get_task_table", [doc_id, material_id])
        except Exception as e:
            print(f"ERROR callproc \"app_get_task_table\": {e}")
            return None    

    task = await select_task_meta(conn, stock_id, doc_id, material_id)
    if task is None:
        return task

    task["task_weights"] = await get_task_weights(conn, doc_id, material_id, user_id)
    task["processing_types"] = await select_processing_types(conn)

    q = """
SELECT 
	material
	, material_id
	, tare_id
	, tare_mark
	, tare_type
	, tara_weight
	, category
	, rest_gross_weight
	, task_tare_amount
	, task_net_weight
	, net_weight_fact
	, add_processing_id
	, done
	FROM
	(
		SELECT * FROM app_production_task_items
	) pti
    """

    jobs = []
    async with conn.cursor() as cur:
        await cur.execute(q)
        jobs = await cur.fetchall()
    task["jobs"] = jobs

    return task


async def get_task_weights(conn: Connection, doc_id: int, material_id: int, user_id: int):
    
    q1 = """
SELECT
	doc_id
	, material_id
	, material
	, category
	, tare_amount
	, task_weight
	, tare_amount_fact
	, net_weight_fact
	, category_details
FROM
	(
	SELECT * FROM task_weight
	) tw
"""
    task_weights: list[dict] = []

    async with conn.cursor() as cur:
        await cur.execute(q1)
        task_weights = await cur.fetchall()
        # fix: пустой результат возвращает пустой tuple, а не list
        if isinstance(task_weights, tuple):
            task_weights = []
    return task_weights

async def check_material_item(conn: Connection, material_id: int, tare_id: int, doc_id: int):
    
    q = """
SELECT	@next_doc_number_list AS next_doc_number_list
    """
    next_doc_list: list[dict] = []

    async with conn.cursor() as cur:
        try:
            await cur.callproc("check_material_next_process", [material_id, tare_id, doc_id])
        except Exception as e:
            print(f"ERROR callproc \"check_material_next_process\": {e}")
            return next_doc_list    

        await cur.execute(q)
        next_doc_list = await cur.fetchall()
        if isinstance(next_doc_list, tuple):
            next_doc_list = []

    return next_doc_list



async def check_user(conn: Connection, login: str, password_hash: str):
    """ проверка авторизации пользователя """
    q = """
SELECT
    s.id
    , s.login
    , s.employee_name
    , s.can_login
    , s.role_id
FROM
    staff s
WHERE
    s.can_login IS TRUE
    AND
    s.login = %(login)s
    AND
    s.password = %(password_hash)s
    """
    result = {}
    async with conn.cursor() as cur:
        await cur.execute(q, {"login": login, "password_hash": password_hash})
        result = await cur.fetchone()
    return result


async def change_password(conn: Connection, user_id: int, password_hash: str):
    q = """
    UPDATE staff
    SET password=%(password_hash)s
    WHERE id = %(user_id)s AND can_login = 1
    """
    async with conn.cursor() as cur:
        await cur.execute(q, {"user_id": user_id, "password_hash": password_hash})


async def check_can_login(conn: Connection, user_id: int):
    """ проверка возможности входа по токену"""
    q = """ SELECT EXISTS (SELECT TRUE FROM staff s WHERE s.id = %(user_id)s AND s.can_login IS TRUE ) AS can_login """
    can_login = False
    async with conn.cursor() as cur:
        await cur.execute(q, {"user_id": user_id})
        result = await cur.fetchone()
        if result.get("can_login", 0) == 1:
            can_login = True
    return can_login


async def select_dnm_doc_number(conn: Connection, operation_id: int):
    if operation_id == 0:
        return ""

    async with conn.cursor() as cur:
        try:
            await cur.callproc("get_dnm_doc_number", [operation_id])
        except Exception as e:
            print(f"ERROR callproc \"get_dnm_doc_number\": {e}")
            return ""   
        try:
            await cur.execute("SELECT @dnm_doc_number AS dnm_doc_number")
            result = await cur.fetchone()
            dnm_doc_number = result.get("dnm_doc_number", None)
            return dnm_doc_number
        except Exception as e:
            print(f"ERROR \"select_dnm_doc_number\": {e}")

    return ""


async def select_operations(conn: Connection, user_id: int, stock_id: int, active_operation_mode: int):
    q = """
        SELECT 
            o.id
            , o.name AS operation 
            , IFNULL(a.doc_count, 0) AS doc_count
        FROM operations AS o
        LEFT JOIN operation_executors AS oe ON oe.operation_id = o.id
        LEFT JOIN 
            (
            SELECT operation, COUNT(doc_number) AS doc_count FROM arrival_doc AS doc
            WHERE operation <> '' AND stock = %(stock_id)s
            GROUP BY operation
            )a ON
            a.operation = o.id
        WHERE 
            executor_id = %(user_id)s 
            AND o.done <> %(active_operation_mode)s
        ORDER BY o.name       
    """
    operations = []
    async with conn.cursor() as cur:
        await cur.execute(q, {"user_id": user_id, "stock_id":stock_id, "active_operation_mode":active_operation_mode})
        operations = await cur.fetchall()
    return operations

async def select_operations_meta(conn: Connection, user_id: int, stock_id: int):
    operations_meta = {}
    async with conn.cursor() as cur:
        await cur.execute("SELECT id, process_name FROM technical_process")
        processes = await cur.fetchall()
        await cur.execute("SELECT id, employee_name FROM staff")
        executors = await cur.fetchall()
        await cur.execute("SELECT id, name AS template_name FROM doc_num_modifier")
        doc_templates = await cur.fetchall()
    #material_list = await select_materials_list(conn)
    #operations_meta["products"] =  material_list
    operations_meta["processes"] = processes
    operations_meta["executors"] = executors
    operations_meta["doc_templates"] = doc_templates
    return operations_meta

async def select_operation_data(conn: Connection, operation_id: int):
    async with conn.cursor() as cur:
        await cur.execute(
            """
            SELECT name, product_id, IFNULL(m.material, '') AS product_name, dnm_id, tp_id, done
            FROM operations AS o
            LEFT JOIN material AS m ON m.id = o.product_id
            WHERE o.id = %(operation_id)s
            """,
            {"operation_id": operation_id},
        )
        row = await cur.fetchone()

        if row is None:
            return None

        operation_data = {
            "operationName": row["name"],
            "productId": row["product_id"],
            "productName": row["product_name"],
            "processId": row["tp_id"],
            "documentTemplateId": row["dnm_id"],
            "isCompleted": bool(row["done"]),
        }

        await cur.execute(
            "SELECT executor_id FROM operation_executors WHERE operation_id = %(operation_id)s",
            {"operation_id": operation_id},
        )
        executors_raw = await cur.fetchall()
        operation_data["executorIds"] = [e["executor_id"] for e in executors_raw]

        await cur.execute(
            """
            SELECT ptd.id AS task_id, IF(ptd.parent_doc_id = 1 OR ptd.arrival_doc_id = 1, 1, 0) AS is_task_items_blocked 
            FROM production_task_doc AS ptd 
            INNER JOIN operations AS o ON o.id = ptd.operation AND o.id = %(operation_id)s
            WHERE ptd.type = 0 AND ptd.doc_number = o.name
            """,
            {"operation_id": operation_id},
        )
        result = await cur.fetchone()
        if result:
            operation_data["taskId"] = result["task_id"]
            operation_data["isTaskItemsBlocked"] = bool(result["is_task_items_blocked"])
        else:    
            operation_data["taskId"] = 0
            operation_data["isTaskItemsBlocked"] = False

        operation_data["taskItemsKeyMaterial"] = []
        if operation_data["taskId"]:
            await cur.execute(
                """
                SELECT key_material, s.material AS material_id FROM selection AS s
                LEFT JOIN production_task_fact AS ptf ON ptf.selection_id = s.id
                WHERE s.pt_doc_id = %(task_id)s AND ptf.selection_id IS NULL
                """,
                {"task_id": operation_data["taskId"]},
            )
            operation_data["taskItemsKeyMaterial"] = await cur.fetchall()

        return operation_data


def build_task_items_values(task_items: list[dict]) -> list[tuple]:
    values = []
    for i, item in enumerate(task_items):
        material_id = item.get("material_id")
        tare_id = item.get("tare_id")
        net_weight = item.get("net_weight")

        if material_id is None or tare_id is None:
            raise ValueError(f"task_items[{i}] missing material_id or tare_id")
        if net_weight is None:
            raise ValueError(f"task_items[{i}] missing net_weight")

        material_id_str = str(material_id)
        tare_id_str = str(tare_id)

        key_material = f"{material_id_str}_{tare_id_str}"
        values.append((
            key_material,
            1,              # tare_amount
            net_weight,     
            material_id,    
            tare_id,        
            0               # doc_id далее SP app_upsert_task_doc установит нужный doc_id
        ))
    return values

async def update_operation_task(conn: Connection, stock_id: int, operation_id: int, task_id: int, task_items: list[dict]):
    if not operation_id:
        return None

    async with conn.cursor() as cur:
        await cur.execute("DROP TABLE IF EXISTS task_items_tmp")
        await conn.begin()
        try:
                await cur.execute("""CREATE TEMPORARY TABLE task_items_tmp (
                    key_material VARCHAR(255),
                    tare_amount INT,
                    net_weight FLOAT,
                    material INT,
                    tare_id INT,
                    doc_id INT
                );
                """)

                q_insert_task_items = "INSERT INTO task_items_tmp (key_material, tare_amount, net_weight, material, tare_id, doc_id) VALUES (%s, %s, %s, %s, %s, %s)"
                values = build_task_items_values(task_items)
                if values:
                    await cur.executemany(q_insert_task_items, values)

                await cur.callproc("app_upsert_task_doc", [task_id, operation_id, stock_id])
                await cur.execute("SELECT @out_task_doc_id AS task_doc_id")
                result = await cur.fetchone()
                task_doc_id = result.get("task_doc_id") if result else None

        except Exception as e:
            await conn.rollback()
            print(f"ERROR \"update_operation_task\": {e}")
            return
        await conn.commit()

    return task_doc_id  

async def update_operation(conn: Connection, stock_id: int, operation_id: int, operation_name: str, product_id: int, process_id: int, executors_id: list[int], is_completed: bool, document_template_id: int, task_id: int):

    new_operation_id = None
    async with conn.cursor() as cur:
        await conn.begin()
        try:

            await cur.callproc("upsert_operation", [operation_id, operation_name, product_id, document_template_id, process_id, int(is_completed), 1])
            result = await cur.fetchone()
            if result and len(result) > 0:
                new_operation_id = result.get("operation_id")

            if new_operation_id is None:
                await conn.rollback()
                raise ValueError("Хранимая процедура upsert_operation не вернула operation_id")

            if executors_id:
                await cur.execute("DELETE FROM operation_executors WHERE operation_id = %(operation_id)s", {"operation_id":new_operation_id})
                q_insert_executors = "INSERT INTO operation_executors (operation_id, executor_id) VALUES (%s, %s)"
                values = [(new_operation_id, eid) for eid in executors_id]
                await cur.executemany(q_insert_executors, values)

        except Exception as e:
            await conn.rollback()
            print(f"ERROR \"update_operation\": {e}")
            return
        await conn.commit()

    return new_operation_id   


async def select_operation(conn: Connection, user_id: int, stock_id: int, operation_id: int):
    q = """
SELECT
	doc.id as doc_id 
	, doc_number
	, DATE_FORMAT(doc_date, '%%d.%%m.%%Y') AS doc_date
	, a.material AS material_id
	, m.material AS material
	, ROUND(SUM(net_weight), 2) AS net_weight
	, SUM(tare_amount) AS tare_amount
    , doc_date AS sorted_doc_date 
FROM
	arrival_doc AS doc
LEFT JOIN  
	arrival AS a ON
	a.doc_id = doc.id
LEFT JOIN material as m ON m.id = a.material
INNER JOIN operations AS o ON o.id = doc.operation
    AND o.id IN (SELECT operation_id FROM operation_executors WHERE executor_id = %(user_id)s)    
WHERE 
	doc.stock = %(stock_id)s 
	AND doc.operation = %(operation_id)s
GROUP BY 
	doc.id
    , doc_number
	, doc_date
    , material_id
    , material
ORDER BY 
	sorted_doc_date DESC
	, doc_number
    , material 
    """
    operation = []
    async with conn.cursor() as cur:
        await cur.execute(q, {"user_id": user_id, "stock_id":stock_id, "operation_id":operation_id})
        operation = await cur.fetchall()
    return operation

async def select_max_tare_id(conn: Connection, material: str):
    q = """
    SELECT IFNULL(MAX(tare_id), 0) AS max_tare_id FROM arrival
    INNER JOIN material AS m ON m.id = arrival.material AND m.material = %(material)s
"""

    async with conn.cursor() as cur:
        try:
            await cur.execute(q, {"material": material})
            result = await cur.fetchone()
            max_tare_id = result.get("max_tare_id", 0)
            return max_tare_id

        except Exception as e:
            return 0

async def select_arrival(conn: Connection, doc_id: int):
    q_items = """
SELECT
    arrival.key_material
    , CONCAT(m.material, '_', tare_id) AS key_material_str
	, m.material AS material
	, tare_id
	, gross_weight
	, tare_type
	, tare.weight AS tare_weight
    , IFNULL(next_operation_flag, '') AS next_operation_flag 
FROM
	arrival
LEFT JOIN tare ON tare.id = arrival.tare_type    
LEFT JOIN material AS m ON m.id = arrival.material
WHERE 
	doc_id = %(doc_id)s 
    """

    q_operation_product_list = """
    SELECT m.material AS product_name FROM arrival_doc AS doc
    INNER JOIN operation_products AS op ON op.operation_id = doc.operation
    LEFT JOIN material AS m ON m.id = op.product_id
    WHERE doc.id = %(doc_id)s
    """

    arrival = {}

    arrival = await select_arrival_meta(conn, doc_id)
    if arrival is None:
        return None

    arrival_items = []
    async with conn.cursor() as cur:
        await cur.execute(q_items, {"doc_id": doc_id})
        arrival_items = await cur.fetchall()
        await cur.execute(q_operation_product_list, {"doc_id": doc_id})
        arrival_operation_product_list = await cur.fetchall()

    items_shape_data = await select_shape_data(conn, doc_id)

    arrival["items"] = [
        {
            "key_material_str": item["key_material_str"],
            "material": item["material"],
            "tare_id": item["tare_id"],
            "gross_weight": item["gross_weight"],
            "tare_type": item["tare_type"],
            "tare_weight": item["tare_weight"],
            "next_operation_flag": item["next_operation_flag"],
            "shape_ids": [
                int(x) for x in items_shape_data.get(item["key_material"], "").split(",")
            ] if items_shape_data.get(item["key_material"]) else []
        }
        for item in arrival_items
    ]
 
    arrival["tare_options"] = await select_tare_options(conn)
    arrival["shape_options"] = await select_shape_options(conn)

    # получаем материалы - продукты предыдущих этапов из схемы производства
    arrival["base_raw_materials"] = await select_base_raw_material(conn, arrival["operation"])

    # получаем материалы (позиции документа) списанные на операцию текущего документа прихода из производства по ссылке из этого документа
    # на документ production_doc 
    arrival["raw_materials"] = await select_raw_materials_to_arrival_doc_operation(conn, doc_id)
    arrival['operation_product_list'] = [item["product_name"] for item in arrival_operation_product_list]

    return arrival

async def select_tare_options(conn: Connection):
    q = """
SELECT
	id as tare_type
	, weight as tare_weight
	, type_id as tare_type_id
FROM
	tare
WHERE app = 1    
ORDER BY id    
    """
    tare_options = []
    async with conn.cursor() as cur:
        await cur.execute(q)
        tare_options = await cur.fetchall()

    return tare_options

async def select_shape_options(conn: Connection):
    q = "SELECT id as shape_id, shape_name FROM material_shape_type WHERE type = 0 ORDER BY id"
    shape_options = []
    async with conn.cursor() as cur:
        await cur.execute(q)
        shape_options = await cur.fetchall()

    return shape_options

async def select_shape_data(conn: Connection, doc_id: int):
    q_items = """
    SELECT key_material, GROUP_CONCAT(shape_id) AS shape_id_list FROM material_shapes
    WHERE key_material IN (SELECT key_material FROM arrival WHERE doc_id = %(doc_id)s)
    GROUP BY key_material
    """

    shape_data_dict = {}
    async with conn.cursor() as cur:
        await cur.execute(q_items, {"doc_id": doc_id})
        shape_data = await cur.fetchall()
        if len(shape_data):
            shape_data_dict = {row["key_material"]: row["shape_id_list"] for row in shape_data}
    
    return shape_data_dict


async def select_arrival_meta(conn: Connection, doc_id: int):
    q = """
SELECT
	doc_number
	, doc_date
    , o.name as operation
    , IFNULL(m.material, '') AS operation_material
FROM
	arrival_doc AS a
LEFT JOIN operations AS o ON o.id = a.operation
LEFT JOIN material AS m ON m.id = o.product_id
WHERE 
	a.id = %(doc_id)s 
    """
    arrival_meta = {}
    async with conn.cursor() as cur:
        await cur.execute(q, {"doc_id": doc_id})
        arrival_meta = await cur.fetchone()
    return arrival_meta

async def select_base_raw_material(conn: Connection, operation: str):
    q = """
        SELECT DISTINCT sd.material AS material_id, m.material AS material FROM stock_data AS sd
        INNER JOIN arrival_doc AS doc ON doc.id = sd.doc_id 
        AND doc.operation IN (
            SELECT operation FROM production_sequence_items AS psi
            INNER JOIN
            (
                SELECT ps_id, stage - 1 AS stage FROM production_sequence_items AS psi
                INNER JOIN operations AS o ON o.id = psi.operation AND o.name = %(operation)s
            ) prev_psi ON prev_psi.ps_id = psi.ps_id AND prev_psi.stage >= psi.stage
        )
        LEFT JOIN material AS m ON m.id = sd.material
        WHERE sd.doc_type = 0
    """
    base_raw_material = []
    async with conn.cursor() as cur:
        await cur.execute(q, {"operation": operation})
        base_raw_material = await cur.fetchall()

    return base_raw_material

async def select_raw_materials_to_arrival_doc_operation(conn: Connection, arrival_doc_id: int):
    # материалы списанные на операцию документа прихода из производства
    q = """
        SELECT p.material AS material_id, m.material, tare_id, net_weight FROM production AS p
        INNER JOIN production_doc AS doc ON p.doc_id = doc.id 
            AND doc.id = (SELECT pr_doc_id FROM arrival_doc WHERE id = %(arrival_doc_id)s)
        LEFT JOIN material AS m ON m.id = p.material
        order by m.material, tare_id
    """
    raw_materials = []
    async with conn.cursor() as cur:
        await cur.execute(q, {"arrival_doc_id": arrival_doc_id})
        raw_materials = await cur.fetchall()

    return [
            {
                "material_id": int(item["material_id"]),
                "material": item["material"],
                "tare_id": item["tare_id"],
                "net_weight": item["net_weight"],
            }
            for item in raw_materials
        ]

async def select_stocks(conn: Connection, user_id: int):
    q = """
SELECT
    s.id
    , s.name
    , SUM(IF(o.done = 0 AND oe.executor_id = %(user_id)s, 1, 0)) tasks_count
FROM
    stock s
LEFT JOIN production_task_doc ptd ON ptd.stock = s.id
LEFT JOIN operations AS o ON o.id = ptd.operation
LEFT JOIN operation_executors oe ON oe.operation_id = o.id
WHERE
    s.app IS TRUE
GROUP BY
    s.id
    , s.name
ORDER BY
    s.name
    """
    stocks = []
    async with conn.cursor() as cur:
        await cur.execute(q, {"user_id": user_id})
        stocks = await cur.fetchall()
    return stocks

def make_arrival_items_string(doc_id: int, material_id_dict: dict, shape_id_dict: dict, arrival_items: list[dict]):

    res_string = ""

    for item in arrival_items:
        item_net_weight = item["gross_weight"] - item["tare_weight"]
        item_next_operation_flag = item["next_operation_flag"] if item["next_operation_flag"] != "" else "NULL"
        item_material_mark = ', '.join(str(shape_id_dict.get(x, x)) for x in item["shape_ids"])   

        item_string = (f",({material_id_dict[item["material"]]},{item["tare_id"]},'{item["tare_type"]}',1"
        f",{item["gross_weight"]},{item_net_weight},{item["gross_weight"]},{item_net_weight}"
        f",'{material_id_dict[item["material"]]}_{item["tare_id"]}',{doc_id},{item_next_operation_flag}, '{item_material_mark}')")

        res_string = res_string + item_string

    if res_string:
        res_string = res_string[1:]

    return res_string

def make_production_items_string(production_items: list[dict]):

    res_string = ""

    for item in production_items:

        item_string = (f",('{item["material_id"]}_{item["tare_id"]}',1"
        f",{item["net_weight"]},{item["material_id"]},{item["tare_id"]},0)")

        res_string = res_string + item_string

    if res_string:
        res_string = res_string[1:]

    return res_string

async def update_arrival(conn: Connection, stock_id: int, doc_id: int, doc_number: str, doc_date: str, arrival_items: list[dict], production_items: list[dict]):

    doc_number_exists = await check_doc_number_arrival(conn, doc_id, doc_number)

    if doc_number_exists:
        raise DocumentExistsError(f"Документ приема из производства'{doc_number}' уже существует.")

    if production_items:
        doc_number_exists = await check_doc_number_production(conn, doc_id, doc_number)

        if doc_number_exists:
            raise DocumentExistsError(f"Документ списания материалов в производство'{doc_number}' уже существует.")

    material_id_dict = await get_material_id_dict(conn, arrival_items)
    if material_id_dict is None:
        raise MaterialError(f"Ошибка при формировании кода материала.")

    shape_id_dict = await get_shape_id_dict(conn)

    q_insert_doc_tmp = """
        insert into arrival_doc_tmp 
        (
        doc_number, doc_date, operation, car_number, car_brand, car_driver, stock, stock_from
        )
        select 
        %(doc_number)s, %(doc_date)s, operation, car_number, car_brand, car_driver, stock, stock_from 
        from arrival_doc where id = %(doc_id)s
    """

    arrival_values_string = make_arrival_items_string(doc_id, material_id_dict, shape_id_dict, arrival_items)
    if arrival_values_string:
        q_insert_arrival_tmp = """
            INSERT INTO arrival_tmp (material, tare_id, tare_type, tare_amount, gross_weight_arrival
            , net_weight_arrival, gross_weight, net_weight, key_material, doc_id, next_operation_flag, material_mark)
            VALUES
        """ + arrival_values_string

    production_values_string = make_production_items_string(production_items)
    if production_values_string:
        q_insert_production_tmp = """
            INSERT INTO production_tmp (key_material, tare_amount, net_weight, material, tare_id, doc_id)
            VALUES
        """ + production_values_string

    async with conn.cursor() as cur:
        await cur.callproc("action_arrival_write_before")
        await conn.begin()
        try:
            await cur.execute(q_insert_doc_tmp, {"doc_number": doc_number, "doc_date": doc_date, "doc_id": doc_id})
            if arrival_values_string:
                await cur.execute(q_insert_arrival_tmp)
            if production_values_string:
                await cur.execute(q_insert_production_tmp)
            await cur.callproc("action_arrival_write", [doc_id, 0])
            await cur.callproc("action_arrival_util_app_update_production", [doc_id])

        except Exception as e:
            await conn.rollback()
            print(f"ERROR \"update_arrival\": {e}")
            return

        err_string = await check_arrival_error(conn, "check_consumption_err")
        if err_string:
            await conn.rollback()

            raise ItemsConsumptionError(f"Есть списание по позициям: {err_string}.")
        err_string = await check_arrival_error(conn, "check_extra_input_err")
        if err_string:
            await conn.rollback()
            raise ItemsConsumptionError(f"Повторный приход по позициям: {err_string}.")
        await conn.commit()


    return    

async def get_material_id_dict(conn: Connection, arrival_items: list[dict]):
    material_id_dict = {}

    for item in {item["material"] for item in arrival_items}:
        material_id_dict[item] = await get_material_id(conn, item)
        if material_id_dict[item] == 0:
            return None
    return material_id_dict

async def get_shape_id_dict(conn: Connection):
    shape_id_dict = {}

    async with conn.cursor() as cur:
        await cur.execute("SELECT id, shape_name FROM material_shape_type WHERE type = 0")
        shape_items = await cur.fetchall()
        if len(shape_items):
            shape_id_dict = {row["id"]: row["shape_name"] for row in shape_items}

    return shape_id_dict


async def get_material_id(conn: Connection, material: str) -> int:
    async with conn.cursor() as cur:
        await cur.execute(
            "SELECT id, kind FROM material WHERE material = %(material)s",
            {"material": material},
        )
        row = await cur.fetchone()
        if row is not None:
            if row.get("kind") == MATERIAL_KIND_PROBE:
                raise NameConflict(f"Материал «{material}» уже существует как проба")
            return row["id"]
        await cur.execute(
            "INSERT INTO material (material, kind) VALUES (%(material)s, %(kind)s)",
            {"material": material, "kind": MATERIAL_KIND_MATERIAL},
        )
        return cur.lastrowid


async def get_operation_id(conn: Connection, operation_name: str) -> int:
    async with conn.cursor() as cur:
        await cur.execute(
            "SELECT id FROM operations WHERE name = %(name)s",
            {"name": operation_name},
        )
        row = await cur.fetchone()
        if row is not None:
            return row["id"]
        await cur.execute(
            "INSERT INTO operations (name) VALUES (%(name)s)",
            {"name": operation_name},
        )
        return cur.lastrowid

async def search_materials(conn: Connection, material_substring: str, limit: int):
    if not material_substring:
        material_list = await select_materials_list(conn)
        return material_list
    
    pattern = f"%{material_substring}%"

    async with conn.cursor() as cur:

        q = """
            SELECT id, material as name
            FROM material
            WHERE kind = 0
            AND material LIKE %(pattern)s
            ORDER BY material
            LIMIT %(limit)s
        """
        await cur.execute(q, {"pattern": pattern, "limit": limit + 1})
        material_list = await cur.fetchall()

        if len(material_list) > limit:
            return  [
                    {
                        "id": -1,
                        "name": f"Найдено более {limit} совпадений — слишком много для списка.",
                    }
                ]
        else:
            return material_list


async def search_operations(conn: Connection, operation_substring: str, limit: int):
    if not operation_substring:
        operation_list = await select_operations_list(conn)
        return operation_list
    
    pattern = f"%{operation_substring}%"

    async with conn.cursor() as cur:

        q = """
            SELECT id, name
            FROM operations
            WHERE name LIKE %(pattern)s
            ORDER BY name
            LIMIT %(limit)s
        """
        await cur.execute(q, {"pattern": pattern, "limit": limit + 1})
        operation_list = await cur.fetchall()

        if len(operation_list) > limit:
            return  [
                    {
                        "id": -1,
                        "name": f"Найдено более {limit} совпадений — слишком много для списка.",
                    }
                ]
        else:
            return operation_list



async def check_operation_name(conn: Connection, operation_id: int, operation_name: str):
    q = """ SELECT EXISTS (SELECT TRUE FROM operations 
    WHERE name = %(operation_name)s 
    AND id <> %(operation_id)s) AS operation_exists 
    """
    async with conn.cursor() as cur:
        await cur.execute(q, {"operation_id": operation_id, "operation_name": operation_name})
        result = await cur.fetchone()

    return bool(result.get("operation_exists", 0))


async def check_doc_number_arrival(conn: Connection, doc_id: int, doc_number: str):
    q = """ SELECT EXISTS (SELECT TRUE FROM arrival_doc WHERE doc_number = %(doc_number)s AND id <> %(doc_id)s) AS doc_number_exists """
    doc_number_exists = False
    async with conn.cursor() as cur:
        await cur.execute(q, {"doc_id": doc_id, "doc_number": doc_number})
        result = await cur.fetchone()
        if result.get("doc_number_exists", 0) == 1:
            doc_number_exists = True
    return doc_number_exists

async def check_doc_number_receipt_contract(conn: Connection, doc_id: int, doc_number: str, doc_date: str, supplier_id):
    q = """ SELECT EXISTS (SELECT TRUE FROM receipt_contract_doc 
    WHERE doc_number = %(doc_number)s AND doc_date = %(doc_date)s AND supplier_id = %(supplier_id)s
    AND id <> %(doc_id)s) AS doc_number_exists 
    """
    doc_number_exists = False
    async with conn.cursor() as cur:
        await cur.execute(q, {"doc_id": doc_id, "doc_number": doc_number, "doc_date": doc_date, "supplier_id": supplier_id})
        result = await cur.fetchone()
        if result.get("doc_number_exists", 0) == 1:
            doc_number_exists = True
    return doc_number_exists

async def check_doc_number_production(conn: Connection, doc_id: int, doc_number: str):
    q = """ SELECT EXISTS (SELECT TRUE FROM production_doc 
    WHERE doc_number = %(doc_number)s 
    AND id <> (SELECT pr_doc_id FROM arrival_doc WHERE id = %(doc_id)s)) AS doc_number_exists 
    """
    async with conn.cursor() as cur:
        await cur.execute(q, {"doc_id": doc_id, "doc_number": doc_number})
        result = await cur.fetchone()

    return bool(result.get("doc_number_exists", 0))


async def delete_operation(conn: Connection, operation_id: int) -> bool:
    async with conn.cursor() as cur:
        await cur.callproc("delete_unused_operation", [operation_id])
        return cur.rowcount == 1
    
async def delete_arrival(conn: Connection, doc_id: int):

    async with conn.cursor() as cur:
        try:
            await cur.callproc("action_arrival_delete_before")
            #await cur.execute("START TRANSACTION;")
            await conn.begin()
            await cur.callproc("action_arrival_util_app_delete_production", [doc_id])
            await cur.callproc("action_arrival_delete", [doc_id])

        except Exception as e:
            await conn.rollback()
            #await cur.execute("ROLLBACK;")
            print(f"ERROR \"delete_arrival\": {e}")
            return

        err_string = await check_arrival_error(conn, "check_consumption_err")
        if err_string:
            await conn.rollback()
            #await cur.execute("ROLLBACK;")
            raise ItemsConsumptionError(f"Есть списание по позициям: {err_string}.")
        await conn.commit()
        #await cur.execute("COMMIT;")


async def check_arrival_error(conn: Connection, err_table_name: str):
    async with conn.cursor() as cur:
        try:
            await cur.execute("SELECT material, tare_id FROM " + err_table_name)
            err_list = await cur.fetchall()
            err_string = ""
            if not isinstance(err_list, tuple):
                for item in err_list:
                    err_string += f", '{item['material']} номер {item['tare_id']}'"
                err_string = err_string[1:] if err_string else ""
            return err_string
        except:
            return ""


async def create_arrival(conn: Connection, stock_id: int, operation_id: int, user_id: int, doc_number: str):
    if operation_id == 0:
        return None

    q_create = """
        INSERT INTO arrival_doc (doc_number, doc_date, operation, stock)
        VALUES (%(doc_number)s, CURDATE(), %(operation_id)s, %(stock_id)s)
    """

    try:
        async with conn.cursor() as cur:
            await cur.execute(q_create, {"stock_id": stock_id, "operation_id": operation_id, "user_id": user_id, "doc_number": doc_number})

            await cur.execute("SELECT LAST_INSERT_ID() AS id")
            result = await cur.fetchone()
            new_doc_id = result.get("id", None)
            return new_doc_id

    except Exception as e:
        print(f"ERROR \"create_arrival\": {e}")

    return None


async def update_job_status(conn: Connection, doc_id: int, user_id: int, material_id: int, tara_id: int, net_weight_fact: float, rest_gross_weight: float, add_processing_id: int, status: bool):

    async with conn.cursor() as cur:
        try:
            await cur.callproc("app_update_job_status", [doc_id, user_id, material_id, tara_id, net_weight_fact, rest_gross_weight, add_processing_id, status])
        except Exception as e:
            print(f"ERROR callproc \"app_update_job_status\": {e}")
    return


async def update_rest_gross_weight(conn: Connection, doc_id: int, material_id: int, tare_id: int, gross_weight: float):
     q = """
 UPDATE production_task
 SET
     gross_weight = %(gross_weight)s
 WHERE
     doc_id = %(doc_id)s
     AND
     material = %(material_id)s
     AND
     tare_id = %(tare_id)s
     """
     async with conn.cursor() as cur:
         await cur.execute(q, {
             "doc_id": doc_id,
             "material_id": material_id,
             "tare_id": tare_id,
             "gross_weight": gross_weight
         })

async def insert_measurement_data(conn, measurement_id: int, measured_at: str,
                                  operation_id: int, material_id: int,
                                  probe_num: int | None, values: list | None,
                                  entered_by: int):
    async with conn.cursor() as cur:
        sample_id: int

        if probe_num is not None:
            # probe-проба размерится материалом; операция не применима
            operation_id = 0

            q_dup = """
            SELECT id FROM measurement_data
            WHERE measurement_id = %(measurement_id)s
              AND operation_id = 0
              AND material_id = %(material_id)s
              AND probe_num = %(probe_num)s
            """
            params = {
                "measurement_id": measurement_id,
                "material_id": material_id,
                "probe_num": probe_num,
            }
            await cur.execute(q_dup, params)
            row = await cur.fetchone()

            if row:
                sample_id = row["id"]
            else:
                q_ins = """
                INSERT INTO measurement_data
                    (measurement_id, operation_id, material_id, probe_num, measured_at, entered_by)
                VALUES (%(measurement_id)s, %(operation_id)s, %(material_id)s, %(probe_num)s, %(measured_at)s, %(entered_by)s)
                """
                try:
                    await cur.execute(q_ins, {
                        **params,
                        "operation_id": 0,
                        "measured_at": measured_at,
                        "entered_by": entered_by,
                    })
                    sample_id = cur.lastrowid
                except IntegrityError:
                    # гонка двойного create: кто-то успел вставить ту же пробу
                    await cur.execute(q_dup, params)
                    row = await cur.fetchone()
                    if row is None:
                        raise
                    sample_id = row["id"]
        else:
            q_ins = """
            INSERT INTO measurement_data
                (measurement_id, operation_id, measured_at, entered_by)
            VALUES (%(measurement_id)s, %(operation_id)s, %(measured_at)s, %(entered_by)s)
            """
            # material_id не передаём — колонка NOT NULL DEFAULT 0
            await cur.execute(q_ins, {
                "measurement_id": measurement_id,
                "operation_id": operation_id,
                "measured_at": measured_at,
                "entered_by": entered_by,
            })
            sample_id = cur.lastrowid

        # перезапись значений: одна проба — один показатель — одно значение
        for v in values or []:
            await cur.execute(
                """
                INSERT INTO measurement_data_value
                    (measurement_data_id, indicator_id, value)
                VALUES (%(measurement_data_id)s, %(indicator_id)s, %(value)s)
                ON DUPLICATE KEY UPDATE value = VALUES(value)
                """,
                {
                    "measurement_data_id": sample_id,
                    "indicator_id": v["indicator_id"],
                    "value": v["value"],
                },
            )

        return {"id": sample_id}


async def update_measurement_data(conn, sample_id: int, patch: dict):
    if not patch:
        return
    set_clause = ", ".join(f"{k} = %({k})s" for k in patch)
    sql = f"UPDATE measurement_data SET {set_clause} WHERE id = %(id)s"
    async with conn.cursor() as cur:
        await cur.execute(sql, {**patch, "id": sample_id})


async def upsert_measurement_data_value(conn, sample_id: int, indicator_id: int, value: float) -> None:
    async with conn.cursor() as cur:
        await cur.execute(
            """INSERT INTO measurement_data_value (measurement_data_id, indicator_id, value)
               VALUES (%(sample_id)s, %(indicator_id)s, %(value)s)
               ON DUPLICATE KEY UPDATE value = %(value)s""",
            {"sample_id": sample_id, "indicator_id": indicator_id, "value": value},
        )


async def delete_measurement_data_value(conn, sample_id: int, indicator_id: int):
    async with conn.cursor() as cur:
        await cur.execute(
            """DELETE FROM measurement_data_value
               WHERE measurement_data_id = %(sample_id)s AND indicator_id = %(indicator_id)s""",
            {"sample_id": sample_id, "indicator_id": indicator_id},
        )


async def delete_measurement_data(conn, sample_id: int):
    async with conn.cursor() as cur:
        await cur.execute("DELETE FROM measurement_data WHERE id = %(id)s", {"id": sample_id})

async def fetch_measurement_kind(conn, measurement_id: int) -> int | None:
    """Вид измерения (measure_kind) или None, если измерения нет."""
    async with conn.cursor() as cur:
        await cur.execute(
            "SELECT measure_kind FROM measurement WHERE id = %s",
            (measurement_id,),
        )
        row = await cur.fetchone()
        return row["measure_kind"] if row else None

async def fetch_sample_kind(conn, sample_id: int) -> int | None:
    """Вид измерения по id пробы (join) или None, если пробы нет."""
    async with conn.cursor() as cur:
        await cur.execute(
            """
            SELECT m.measure_kind
            FROM measurement_data d
            JOIN measurement m ON m.id = d.measurement_id
            WHERE d.id = %s
            """,
            (sample_id,),
        )
        row = await cur.fetchone()
        return row["measure_kind"] if row else None


def build_receipt_journal_filters(
    doc_type: int,
    date_from: datetime.date | None = None,
    date_to: datetime.date | None = None,
    search: str | None = None,
    stock_id: int | None = None,
    operation_id: int | None = None,
) -> tuple[list[str], dict[str, Any]]:
    """Собирает условия WHERE журнала: общие для запроса данных и COUNT.

    doc_type обязателен; date_from/date_to — готовые datetime.date из хендлера
    (валидация на границе HTTP), search — уже очищенная строка.
    Несуществующие фильтры не попадают в SQL вовсе — не через IS NULL-заглушки,
    иначе MySQL не использует индексы на doc_date.
    """
    if doc_type not in VALID_DOC_TYPES:
        raise ValueError(f"doc_type must be one of {sorted(VALID_DOC_TYPES)}")

    conditions = ["d.arrival_doc_type = %(doc_type)s"]
    params: dict[str, Any] = {"doc_type": doc_type}

    if date_from is not None:
        conditions.append("d.doc_date >= %(date_from)s")
        params["date_from"] = date_from

    if date_to is not None:
        # правая граница исключающая: прибавляем день, чтобы не срезать
        # документы последнего дня (в doc_date есть время)
        conditions.append("d.doc_date < %(date_to)s")
        params["date_to"] = date_to + datetime.timedelta(days=1)

    if stock_id is not None:
        conditions.append("d.stock = %(stock_id)s")
        params["stock_id"] = stock_id

    if operation_id is not None:
        conditions.append("d.operation = %(operation_id)s")
        params["operation_id"] = operation_id

    search_clean = (search or "").strip()
    if search_clean:
        if doc_type == DOC_TYPE_SUPPLIER or doc_type == DOC_TYPE_CUSTOMER:
            search_field = "c.name"
        elif doc_type == DOC_TYPE_PRODUCTION:
            search_field = "o.name"
        else:
            raise ValueError(f"search is not supported for doc_type {doc_type}")

        conditions.append(
            f"(d.doc_number LIKE %(like)s OR m.material LIKE %(like)s "
            f"OR {search_field} LIKE %(like)s)"
        )
        escaped = search_clean.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        params["like"] = f"%{escaped}%"

    return conditions, params

def build_issue_journal_filters(
    doc_type: int,
    date_from: datetime.date | None = None,
    date_to: datetime.date | None = None,
    search: str | None = None,
    stock_id: int | None = None,
    operation_id: int | None = None,
) -> tuple[list[str], dict[str, Any]]:
    """Собирает условия WHERE журнала: общие для запроса данных и COUNT.

    doc_type обязателен; date_from/date_to — готовые datetime.date из хендлера
    (валидация на границе HTTP), search — уже очищенная строка.
    Несуществующие фильтры не попадают в SQL вовсе — не через IS NULL-заглушки,
    иначе MySQL не использует индексы на doc_date.
    """
    if doc_type not in VALID_DOC_TYPES:
        raise ValueError(f"doc_type must be one of {sorted(VALID_DOC_TYPES)}")

    conditions = ["TRUE"]
    params: dict[str, Any] = {}

    if doc_type ==  DOC_TYPE_CUSTOMER:
        date_field = "d.doc_date"
        search_field = "c.name"
    elif doc_type == DOC_TYPE_PRODUCTION:
        date_field = "d.production_date"
        search_field = "o.name"

    if date_from is not None:
        conditions.append(f"{date_field} >= %(date_from)s")
        params["date_from"] = date_from

    if date_to is not None:
        conditions.append(f"{date_field} < %(date_to)s")
        params["date_to"] = date_to + datetime.timedelta(days=1)

    if stock_id is not None:
        conditions.append("d.stock = %(stock_id)s")
        params["stock_id"] = stock_id

    if operation_id is not None:
        conditions.append("d.operation = %(operation_id)s")
        params["operation_id"] = operation_id

    search_clean = (search or "").strip()
    if search_clean:

        conditions.append(
            f"(d.doc_number LIKE %(like)s OR m.material LIKE %(like)s "
            f"OR {search_field} LIKE %(like)s)"
        )
        escaped = search_clean.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        params["like"] = f"%{escaped}%"

    return conditions, params


def build_page_params(page: int, page_size: int) -> dict[str, int]:
    """Нормализация пагинации: без отрицательных и аномально больших страниц."""
    page_size = min(max(int(page_size or DEFAULT_PAGE_SIZE), 1), MAX_PAGE_SIZE)
    page = max(int(page or 1), 1)
    return {"page_size": page_size, "offset": (page - 1) * page_size}


async def select_receipt_journal(
    conn,
    doc_type: int,
    date_from: datetime.date | None = None,
    date_to: datetime.date | None = None,
    search: str | None = None,
    page: int = 1,
    page_size: int = DEFAULT_PAGE_SIZE,
    stock_id: int | None = None,
    operation_id: int | None = None,
) -> dict[str, Any]:
    conditions, params = build_receipt_journal_filters(doc_type, date_from, date_to, search, stock_id, operation_id)
    where_clause = " AND ".join(conditions)
    params.update(build_page_params(page, page_size))

    # условия подзапроса агрегации — те же фильтры, но с другим алиасом
    sub_conditions = [
        "dd.arrival_doc_type = %(doc_type)s",
    ]
    if "stock_id" in params:
        sub_conditions.append("dd.stock = %(stock_id)s")   
    if "operation_id" in params:
        sub_conditions.append("dd.operation = %(operation_id)s")   
    if "date_from" in params:
        sub_conditions.append("dd.doc_date >= %(date_from)s")
    if "date_to" in params:
        sub_conditions.append("dd.doc_date < %(date_to)s")
    sub_where = " AND ".join(sub_conditions)

    joins = f"""
        FROM arrival_doc AS d
        LEFT JOIN (
            SELECT a.doc_id, a.material,
                SUM(a.tare_amount) AS qty,
                SUM(a.gross_weight) AS gross_weight,
                SUM(a.net_weight)   AS net_weight
            FROM arrival AS a
            INNER JOIN arrival_doc AS dd ON dd.id = a.doc_id
            WHERE {sub_where}
            GROUP BY a.doc_id, a.material
        ) g ON g.doc_id = d.id
        LEFT JOIN material   AS m  ON m.id = g.material
        LEFT JOIN operations AS o  ON o.id = d.operation
        LEFT JOIN stock      AS st ON st.id = d.stock
        LEFT JOIN stock      AS sf ON sf.id = d.stock_from
        LEFT JOIN companies  AS c  ON c.id = d.supplier_id
        WHERE {where_clause}
    """

    count_sql = f"SELECT COUNT(*) AS total {joins}"

    data_sql = f"""
        SELECT
            d.id                 AS doc_id,
            d.doc_number,
            d.doc_date,
            d.arrival_doc_type   AS doc_type,
            c.name               AS supplier_name,
            sf.name              AS stock_from_name,
            o.name               AS operation_name,
            st.name              AS stock_name,
            g.material           AS material_id,
            m.material           AS material_name,
            g.qty,
            g.gross_weight,
            g.net_weight
        {joins}
        ORDER BY d.doc_date DESC, d.id DESC
        LIMIT %(page_size)s OFFSET %(offset)s
    """

    async with conn.cursor() as cur:
        await cur.execute(data_sql, params)
        #print(cur._executed)
        items = await cur.fetchall()
        await cur.execute(count_sql, params)
        #print(cur._executed)
        res = await cur.fetchone()
        total = res["total"] if res else 0

    return {"total": total, "items": items}

async def select_issue_journal(
    conn,
    doc_type: int,
    date_from: datetime.date | None = None,
    date_to: datetime.date | None = None,
    search: str | None = None,
    page: int = 1,
    page_size: int = DEFAULT_PAGE_SIZE,
    stock_id: int | None = None,
    operation_id: int | None = None,
) -> dict[str, Any]:
    conditions, params = build_issue_journal_filters(doc_type, date_from, date_to, search, stock_id, operation_id)
    where_clause = " AND ".join(conditions)
    params.update(build_page_params(page, page_size))

    sub_where = ""

    if doc_type == DOC_TYPE_CUSTOMER:
        sub_conditions = []
        if "stock_id" in params:
            sub_conditions.append("dd.stock = %(stock_id)s")   
        if "date_from" in params:
            sub_conditions.append("dd.doc_date >= %(date_from)s")
        if "date_to" in params:
            sub_conditions.append("dd.doc_date < %(date_to)s")
        if sub_conditions:    
            sub_where = "WHERE " + " AND ".join(sub_conditions)

        joins = f"""
            FROM shipment_doc AS d
            LEFT JOIN (
                SELECT s.doc_id, s.material,
                    SUM(s.tare_amount) AS qty,
                    SUM(s.gross_weight) AS gross_weight,
                    SUM(s.net_weight)   AS net_weight
                FROM shipment AS s
                INNER JOIN shipment_doc AS dd ON dd.id = s.doc_id
                {sub_where}
        		GROUP BY s.doc_id, s.material
            ) g ON g.doc_id = d.id
            LEFT JOIN material   AS m  ON m.id = g.material
            LEFT JOIN stock      AS st ON st.id = d.stock_in
            LEFT JOIN stock      AS sf ON sf.id = d.stock
            LEFT JOIN companies  AS c  ON c.id = d.customer_id
            WHERE {where_clause}
        """
        count_sql = f"SELECT COUNT(*) AS total {joins}"

        data_sql = f"""
            SELECT
                d.id                 AS doc_id,
                d.doc_number,
                d.doc_date,
                c.name               AS customer_name,
                sf.name              AS stock_name,
                st.name              AS stock_to_name,
                g.material           AS material_id,
                m.material           AS material_name,
                g.qty,
                g.gross_weight,
                g.net_weight
            {joins}
            ORDER BY d.doc_date DESC, d.id DESC
            LIMIT %(page_size)s OFFSET %(offset)s
        """
    elif doc_type == DOC_TYPE_PRODUCTION:
        sub_conditions = []
        if "stock_id" in params:
            sub_conditions.append("dd.stock = %(stock_id)s")   
        if "operation_id" in params:
            sub_conditions.append("dd.operation = %(operation_id)s")   
        if "date_from" in params:
            sub_conditions.append("dd.production_date >= %(date_from)s")
        if "date_to" in params:
            sub_conditions.append("dd.production_date < %(date_to)s")
        if sub_conditions:    
            sub_where = "WHERE " + " AND ".join(sub_conditions)

        joins = f"""
            FROM production_doc AS d
            LEFT JOIN (
                SELECT p.doc_id, p.material,
                    SUM(p.tare_amount) AS qty,
                    SUM(p.net_weight)   AS net_weight
                FROM production AS p
                INNER JOIN production_doc AS dd ON dd.id = p.doc_id
                {sub_where}
        		GROUP BY p.doc_id, p.material
            ) g ON g.doc_id = d.id
            LEFT JOIN material   AS m  ON m.id = g.material
            LEFT JOIN stock      AS sf ON sf.id = d.stock
            LEFT JOIN operations AS o ON o.id = d.operation
            WHERE {where_clause}
        """
        count_sql = f"SELECT COUNT(*) AS total {joins}"

        data_sql = f"""
            SELECT
                d.id                 AS doc_id,
                d.doc_number,
                d.production_date    AS doc_date, 
                d.operation          AS operation_id,
                o.name               AS operation_name,
                sf.name              AS stock_name,
                g.material           AS material_id,
                m.material           AS material_name,
                g.qty,
                g.net_weight
            {joins}
            ORDER BY d.production_date DESC, d.id DESC
            LIMIT %(page_size)s OFFSET %(offset)s
        """
    else:
        raise ValueError(f"search is not supported for doc_type {doc_type}")

    async with conn.cursor() as cur:
        await cur.execute(data_sql, params)
        #print(cur._executed)
        items = await cur.fetchall()
        await cur.execute(count_sql, params)
        #print(cur._executed)
        res = await cur.fetchone()
        total = res["total"] if res else 0

    return {"total": total, "items": items}
