import pathlib

from aiohttp.web import Application, FileResponse, Request

from .handlers import (
    change_password_handler, get_stocks, get_task,
    get_tasks, get_dnm_doc_number, get_operations, get_operation_data, get_operations_meta, get_operation, get_arrival, login_handler, rest_gross_weight,
    tasks_progress, update_job_status_handler, get_max_tare_id, check_operation_name_handler, create_operation_handler, update_operation_handler, delete_operation_handler,
    update_jobs_status_handler, create_material_handler, create_arrival_handler, update_arrival_handler, delete_arrival_handler, 
    check_material_item_handler, get_materials_meta, get_materials_data, get_selection_data, update_task_handler, search_materials_handler, search_operations_handler,
    get_production_report_data, get_production_graph_data, get_metrics_inventory_aging, get_journal_zone_docs, get_measurements_meta, get_measurements_data,
    get_measurements_last, get_measurements_chart, get_processing_scheme_measurements, get_processing_schemes,
    post_measurement_data, put_measurement_data, put_measurement_data_value, delete_measurement_data_handler, delete_measurement_data_value_handler,
    get_scada_test, get_receipt_meta, get_receipt_docs, save_receipt_doc_handler, 
    get_receipt_contract_meta, get_receipt_contract_doc, save_receipt_contract_doc_handler, get_receipt_contract_briefs, get_receipt_contract_schedule, create_receipt_contract_nomenclature_handler, delete_receipt_contract_doc_handler,
    save_receipt_contract_shipment_doc_handler, delete_receipt_contract_shipment_doc_handler, get_receipt_contract_shipment_doc, get_receipt_contract_shipment_meta,
    get_receipt_operation_materials, get_receipt_material_tare_ranges, get_receipt_journal,
    get_issue_meta, get_issue_journal, get_issue_docs, save_issue_doc_handler
    )


def index_spa(path: str, filename: str):
    static_files = [p.name for p in pathlib.Path(
        path).iterdir() if p.is_dir() is False]

    async def static_view(request: Request):
        path_to_file = pathlib.Path(path, filename)
        if request.path.removeprefix("/") in static_files:
            path_to_file = pathlib.Path(path, request.path.removeprefix("/"))
        return FileResponse(path_to_file)
    return static_view


def setup_handlers(app: Application):
    try:
        app.router.add_static("/assets", "static/assets")
        app.router.add_static("/models", "static/models")
        app.router.add_get("/{path:(?!api).*}",
                           index_spa("static", "index.html"))
    except ValueError:
        print("static dir not found")

    views = [
        ("POST", "/api/login", login_handler, "login"),
        ("POST", "/api/change_password", change_password_handler, "change_password"),
        ("PUT", "/api/job", update_job_status_handler, "update_job_status"),
        ("POST", "/api/job", update_jobs_status_handler, "update_jobs_status_handler"),
        ("POST", "/api/arrival", update_arrival_handler, "update_arrival_handler"),
        ("POST", "/api/arrival/delete", delete_arrival_handler, "delete_arrival_handler"),
        ("POST", "/api/arrival/create", create_arrival_handler, "create_arrival_handler"),
        ("POST", "/api/material/create", create_material_handler, "create_material_handler"),
        ("POST", "/api/operation/create", create_operation_handler, "create_operation_handler"),
        ("POST", "/api/operation/update", update_operation_handler, "update_operation_handler"),
        ("POST", "/api/operation/update_task", update_task_handler, "update_task_handler"),
        ("POST", "/api/operation/delete", delete_operation_handler, "delete_operation_handler"),
        ("GET", "/api/material/{material}", get_max_tare_id, "get_max_tare_id"),
        ("GET", "/api/stocks", get_stocks, "get_stocks"),
        ("GET", "/api/stock/{stockID}/operations", get_operations, "get_operations"),
        ("GET", "/api/stock/{stockID}/operations_meta", get_operations_meta, "get_operations_meta"),
        ("GET", "/api/stock/{stockID}/operation/{operationID}", get_operation, "get_operation"),
        ("GET", "/api/operation/{operationID}/operation_data", get_operation_data, "get_operation_data"),
        ("GET", "/api/dnm/{operationID}", get_dnm_doc_number, "get_dnm_doc_number"),
        ("GET", "/api/stock/{stockID}/operation/{operationID}/doc/{docID}", get_arrival, "get_arrival"),
        ("GET", "/api/stock/{stockID}/tasks", get_tasks, "get_tasks"),
        ("GET", "/api/stock/{stockID}/tasks_progress", tasks_progress, "tasks_progress"),
        ("GET", "/api/stock/{stockID}/task/{taskID}/material/{materialID}", get_task, "get_task"),
        ("GET", "/api/materials", get_materials_meta, "get_materials_meta"),
        ("GET", "/api/materials_data", get_materials_data, "get_materials_data"),
        ("GET", "/api/measurements_meta", get_measurements_meta, "get_measurements_meta"),
        ("GET", "/api/measurements_data", get_measurements_data, "get_measurements_data"),
        ("GET", "/api/measurements_last", get_measurements_last, "get_measurements_last"),
        ("GET", "/api/measurements_chart", get_measurements_chart, "get_measurements_chart"),
        ("GET", "/api/processing_scheme_measurements/{scheme_id}", get_processing_scheme_measurements, "get_processing_scheme_measurements"),
        ("GET", "/api/processing_schemes", get_processing_schemes, "get_processing_schemes"),
        ("POST", "/api/measurement_data", post_measurement_data, "post_measurement_data"),
        ("PUT", "/api/measurement_data/{sample_id}", put_measurement_data, "put_measurement_data"),
        ("PUT", "/api/measurement_data/{sample_id}/value", put_measurement_data_value, "put_measurement_data_value"),
        ("DELETE", "/api/measurement_data/{sample_id}", delete_measurement_data_handler, "delete_measurement_data_handler"),
        ("DELETE", "/api/measurement_data/{sample_id}/value/{indicator_id}", delete_measurement_data_value_handler, "delete_measurement_data_value_handler"),        
        ("GET", "/api/search_materials", search_materials_handler, "search_materials_handler"),
        ("GET", "/api/search_operations", search_operations_handler, "search_operations_handler"),
        ("GET", "/api/metrics_inventory_aging", get_metrics_inventory_aging, "get_metrics_inventory_aging"),
        ("GET", "/api/journal_zone_docs", get_journal_zone_docs, "get_journal_zone_docs"),
        ("GET", "/api/production_report", get_production_report_data, "get_production_report_data"),
        ("GET", "/api/production_graph", get_production_graph_data, "get_production_graph_data"),
        ("GET", "/api/operation/check_name", check_operation_name_handler, "check_operation_name_handler"),
        ("GET", "/api/selection_data", get_selection_data, "get_selection_data"),
        ("PUT", "/api/rest_gross_weight", rest_gross_weight, "rest_gross_weight"),
        ("POST", "/api/check_item", check_material_item_handler, "check_material_item_handler"),
        ("GET", "/api/scada_test", get_scada_test, "scada_test"),
        ("GET", "/api/receipt/meta", get_receipt_meta, "get_receipt_meta"),
        ("GET", "/api/issue/meta", get_issue_meta, "get_issue_meta"),
        ("GET", "/api/receipt/operation/materails", get_receipt_operation_materials, "get_receipt_operation_materials"),
        ("GET", "/api/receipt/material/tare_ranges", get_receipt_material_tare_ranges, "get_receipt_material_tare_ranges"),
        ("GET", "/api/receipt/docs", get_receipt_docs, "get_receipt_docs"),
        ("POST", "/api/receipt/save", save_receipt_doc_handler, "save_receipt_doc_handler"),
        ("POST", "/api/issue/save", save_issue_doc_handler, "save_issue_doc_handler"),
        ("GET", "/api/receipt/contract/meta", get_receipt_contract_meta, "get_receipt_contract_meta"),
        ("GET", "/api/receipt/contract/doc", get_receipt_contract_doc, "get_receipt_contract_doc"),
        ("GET", "/api/receipt/contract/briefs", get_receipt_contract_briefs, "get_receipt_contract_briefs"),
        ("GET", "/api/receipt/contract/schedule", get_receipt_contract_schedule, "get_receipt_contract_schedule"),
        ("POST", "/api/receipt/contract/save", save_receipt_contract_doc_handler, "save_receipt_contract_doc_handler"),
        ("POST", "/api/receipt/contract/delete", delete_receipt_contract_doc_handler, "delete_receipt_contract_doc_handler"),
        ("POST", "/api/receipt/contract/nomenclature/create", create_receipt_contract_nomenclature_handler, "create_receipt_contract_nomenclature_handler"),
        ("POST", "/api/receipt/contract/shipment/save", save_receipt_contract_shipment_doc_handler, "save_receipt_contract_shipment_doc_handler"),
        ("POST", "/api/receipt/contract/shipment/delete", delete_receipt_contract_shipment_doc_handler, "delete_receipt_contract_shipment_doc_handler"),
        ("GET", "/api/receipt/contract/shipment/doc", get_receipt_contract_shipment_doc, "get_receipt_contract_shipment_doc"),
        ("GET", "/api/receipt/contract/shipment/meta", get_receipt_contract_shipment_meta, "get_receipt_contract_shipment_meta"),
        ("GET", "/api/receipt/journal", get_receipt_journal, "get_receipt_journal"),
        ("GET", "/api/issue/journal", get_issue_journal, "get_issue_journal"),
        ("GET", "/api/issue/docs", get_issue_docs, "get_issue_docs"),
    ]
    for method, path, func, name in [*views]:
        app.router.add_route(method, path, func, name=name)
