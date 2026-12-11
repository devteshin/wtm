from multiprocessing import cpu_count
from os import getenv

from aiomysql import DictCursor, Pool, create_pool

from .db import (
    check_user, select_task, select_tasks, change_password, select_stocks, select_operations, select_operation_data, select_operations_meta, select_operation, select_arrival, select_max_tare_id, update_operation, update_operation_task, delete_operation,
    update_job_status, check_can_login, select_tasks_progress, update_rest_gross_weight, update_arrival, delete_arrival, create_arrival, 
    select_materials_meta, select_materials_data, get_material_id, select_selection_data, check_operation_name, search_materials, search_operations,
    check_material_item, select_dnm_doc_number, select_production_report_data,  select_production_graph_data, select_metrics_inventory_aging,
    select_journal_zone_docs, select_measurements_meta, select_measurements_data, select_measurements_last, select_measurements_chart,
    insert_measurement_data, update_measurement_data, upsert_measurement_data_value, delete_measurement_data_value, delete_measurement_data,
    fetch_measurement_kind, fetch_sample_kind, select_processing_scheme_measurements, select_processing_schemes, 
    select_receipt_meta, select_receipt_docs, upsert_receipt_doc, 
    select_receipt_contract_meta, select_receipt_contract_doc, select_receipt_contract_briefs, select_receipt_contract_schedule, upsert_receipt_contract_doc, create_receipt_contract_nomenclature, delete_receipt_contract_doc,
    DocumentExistsError, ItemsExistsError, ItemsConsumptionError, MaterialError
)
from .scada_db import select_scada_test_data, tdatetime_to_iso

async def create_connect_db(user: str, password: str, host: str, port: int, db: str) -> Pool:
    return await create_pool(
        user=user,
        password=password,
        host=host,
        port=port,
        db=db,
        minsize=0,
        maxsize=cpu_count()*10,
        autocommit=True,
        cursorclass=DictCursor
    )


__all__ = (
    "select_tasks",
    "select_task",
    "check_user",
    "change_password",
    "select_materials_meta",
    "select_materials_data",
    "select_measurements_meta",
    "select_measurements_data",
    "select_measurements_last",
    "select_processing_scheme_measurements",
    "select_processing_schemes",
    "select_measurements_chart",
    "select_metrics_inventory_aging",
    "select_journal_zone_docs",
    "select_production_report_data",
    "select_production_graph_data",
    "get_material_id",
    "search_materials",
    "search_operations",
    "select_selection_data",
    "select_stocks",
    "select_operations",
    "select_operations_meta",
    "select_operation_data",
    "update_operation",
    "update_operation_task",
    "delete_operation",
    "select_dnm_doc_number",
    "select_operation",
    "select_arrival",
    "select_max_tare_id",
    "update_job_status",
    "update_arrival",
    "delete_arrival",
    "create_arrival",
    "check_can_login",
    "select_tasks_progress",
    "update_rest_gross_weight",
    "check_material_item",
    "check_operation_name",
    "insert_measurement_data",
    "update_measurement_data",
    "upsert_measurement_data_value",
    "delete_measurement_data_value",
    "delete_measurement_data",
    "fetch_measurement_kind",
    "fetch_sample_kind",
    "DocumentExistsError",
    "MaterialError",
    "ItemsExistsError",
    "ItemsConsumptionError",
    "select_scada_test_data",
    "select_receipt_meta",
    "select_receipt_docs",
    "upsert_receipt_doc",
    "select_receipt_contract_meta", 
    "select_receipt_contract_doc", 
    "select_receipt_contract_briefs", 
    "select_receipt_contract_schedule", 
    "upsert_receipt_contract_doc",
    "create_receipt_contract_nomenclature",
    "delete_receipt_contract_doc",
    "tdatetime_to_iso"    
)
