declare namespace frontend {
    /** Материалы */
    export type IMaterialsMeta = {
        material_list: Array<IMaterial> 
        stock_list: Array<IStock>
        material_group_list: Array<IMaterialGroups>
        supplier_list: Array<ISupplier>
        process_list: Array<IProcess>
        operation_list: Array<IOperation>
        processing_schemes: Array<IProcessingScheme>
        zone_list: Array<IZoneList>
    }

    export type IMeasurementsMeta = {
        measurement_list: Array<IMeasurement> 
        operation_list: Array<IOperation>
        material_list: Array<IMaterial>
        indicators_list: Array<IIndicator>
        indicator_set_list: Array<IIndicatorSet>
        indicator_voice_synonym: Array<IIndicatorVoiceSynonym>
    }

    export type IIndicatorVoiceSynonym = {
        id: number
        indicator_id: number
        synonym: string
    }


    export type IMeasurement = {
        id: number
        name: string
        measure_kind: number
    }
    
    export type IIndicatorSet = {
        id: number
        code: string
        measurement_unit: string
        min_value: number
        max_value: number
        value_precision: number
        order_num: number
    }

    export type IIndicator = {
        id: number
        code: string
        measurement_unit: string
        min_value: number
        max_value: number
        value_precision: number
    }
    
    export type IZoneList = {
        id: number
        name: string
    }

    export type IProcessingSchemeMeasurement = {
       measurement_id: number
       measure_kind: number
       operation_id: number
       material_ids: Array<number>
    }
   

    export type IProcessingScheme = {
        id: number
        name: string
    }
    
   
    export type ISupplier = {
        id: number
        name: string
    }

    export type IProcess = {
        id: number
        name: string
    }

    export type IMaterial = {
        id: number
        name: string
    }

    export type IOperation = {
        id: number
        name: string
    }

    export type IMaterialGroups = {
        code: string
        name: string
        min_value: number
        max_value: number
        umi: string
        type: number
    }

    export type IMaterialsData = {
        stock_name: string
        stock_id: number
        material: string
        material_id: number
        key_material: string
        tare_type: string
        tare_id: number
        tare_mark: string
        material_mark: string
        material_group: string
        rest_tare_amount: number
        rest_net_weight: number
        rest_gross_weight: number
        [key: string]: number | string;
    }    

    export type IMeasurementsData = {
        id: number
        measured_at: string
        measured_at_fmt: string
        measurement_id: number
        measurement: string
        operation_id: number
        operation: string
        probe_num: number | null
        vals?: Record<string, number>
    }    

    export type IMeasurementLast = {
        measurement_id: number
        measurement: string
        last_measured_at: string | null
    }

    export type IMeasurementChart = {
        measured_at: string
        measured_at_fmt: string
        probe_num: number
        code: string
        measurement_unit: string
        order_num: number
        value: number
    }

    // значения показателя при создании — только заполненные
    export type ISampleValuePayload = {
        indicator_id: number
        value: number
    }

    export type ISamplePayload = {
        measurement_id: number
        measured_at: string
        operation_id?: number
        material_id?: number
        probe_num?: number
        values: ISampleValuePayload[]
    }

    export type ISampleCreated = {
        id: number                                        // PK measurement_data
    }

    export type ISamplePatch = {
        measured_at?: string
        operation_id?: number
        material_id?: number
        probe_num?: number
    }

    export type IMetricsInventoryAging = {
        inventory_date: string
        aging_bucket: string
        net_weight: number
    }    

    export type IZoneDocsWithLimit = {
        data: Array<IZoneDocs>
        total: number
    }    

    export type IZoneDocs = {
        stock_name: string
        doc_number: string
        doc_date: string
        zone_label: string
        material: string
        employee_name: string
        note: string
    }    

    export type IProductionReportDataWithLimit = {
        data: Array<IProductionReportData>
        total: number
    }    

    export type IProductionReportData = {
        operation_date_in: string
        process: string
        operation: string
        material: string
        weight_in: number
        product: string
        weight_out: number
        operation_date_out: string;
    }    

    export type IProductionGraphDataBackward = {
        product_chain: Array<IProductionGraphDataProductChainBackward>
        material_chain: Array<IProductionGraphDataMaterialChainBackward>
        operation_node: Array<IProductionGraphOperationNodeBackward>
        material_node: Array<IProductionGraphMaterialNodeBackward>
        raw_material_node: Array<IProductionGraphRawMaterialNodeBackward>
        operation_sequences: Array<IProductionGraphOperationSequencesBackward>
    }    

    export type IProductionGraphOperationSequencesBackward = {
        operation_sequences: string
        koeff: number
        next_operation: string
    }    


    export type IProductionGraphDataProductChainBackward = {
        product: string
        operation: string
        product_weight: number
        koeff: number
        operation_level: number
        product_id: number
        operation_id: number
    }    

    export type IProductionGraphDataMaterialChainBackward = {
        material: string
        operation: string
        material_weight: number
        koeff: number
        operation_level: number
        adjusted_material_weight: number
        material_id: number
        operation_id: number
    }    

    export type IProductionGraphOperationNodeBackward = {
        operation: string
        total_operation_weight: number
        product_operation_weight: number
        koeff: number
        operation_id: number
        process_name: string
    }    

    export type IProductionGraphMaterialNodeBackward = {
        material: string
        weight_in: number
        weight_out: number
        material_id: number
    }    

    export type IProductionGraphRawMaterialNodeBackward = {
        material: string
        weight_out: number
        adjusted_weight_out: number
        material_id: number
    }    

    export type IProductionGraphDataForward = {
        product_chain: Array<IProductionGraphDataProductChainForward>
        material_chain: Array<IProductionGraphDataMaterialChainForward>
        operation_node: Array<IProductionGraphOperationNodeForward>
        material_node: Array<IProductionGraphMaterialNodeForward>
        final_product_node: Array<IProductionGraphFinalProductNodeBackward>
    }    

    export type IProductionGraphDataProductChainForward = {
        product: string
        operation: string
        product_weight: number
        operation_level: number
        product_id: number
        operation_id: number
    }    

    export type IProductionGraphDataMaterialChainForward = {
        material: string
        operation: string
        material_weight: number
        operation_level: number
        material_id: number
        operation_id: number
    }    

    export type IProductionGraphOperationNodeForward = {
        operation: string
        total_operation_weight: number
        material_operation_weight: number
        operation_id: number
        process_name: string
    }    

    export type IProductionGraphMaterialNodeForward = {
        material: string
        weight_in: number
        weight_out: number
        material_id: number
    }    

     export type IProductionGraphFinalProductNodeBackward = {
        product: string
        weight_in: number
        product_id: number
    }    
   
    export type ISelectionData = {
        stock_name: string
        material: string
        material_id: number
        rest_tare_amount: number
        rest_net_weight: number
        [key: string]: number | string; 
    }    

    export type ISelectionIndData = {
        [key: string]: number;
    }    

    export type IMaterialsQueryParams = {
        materials?: string;
        stocks?: string;
        material_groups?: string;
        indicators?: string;
        indicator_conditions?: string;
        detailed_mode?: string;
        only_non_zero_mode?: boolean;
        element_order?: string;
    }

    export type IMeasurementsQueryParams = {
        meas_id?: number;
        operation_id?: number;
        material_id?: number;
        meas_date_start?: string;
        meas_date_end?: string;
    }

    export type IMeasurementsChartQueryParams = {
        meas_id: number;
        meas_date_start?: string;
        meas_date_end?: string;
        operation_id?: number;
        material_id?: number;
    }

    export type IMeasurementsMetaQueryParams = {
        meas_id?: number;
    }

    export type IMetricsInventoryAgingQueryParams = {
        slice_date?: string;
        slice_qty?: number;
        stock_ids?: string;
        supplier_ids? :string;
        process_ids?: string;
        material_ids? :string;
        arrival_type?: number | null
    }

    export type IZoneDocsQueryParams = {
        stock_ids?: string;
        material_ids?: string;
        zone_ids?: string;
        date_start?: string;
        date_end?: string;
        full_mode?: boolean;
        page?: number;
        limit?: number;
    }

    export type IProductionReportQueryParams = {
        stock_ids?: string;
        material_ids?: string;
        product_ids?: string;
        process_ids?: string;
        operation_ids?: string;
        schema_ids?: string;
        date_start?: string;
        date_end?: string;
        full_mode?: boolean;
        page?: number;
        limit?: number;
    }

    export type IProductionGraphQueryParams = {
        type?: string;
        item_ids?: string;
        with_coeff?: boolean;
    }

    export type ISelectionQueryParams = {
        stock_list?: string;
        indicators?: string;
        key_material_list?: string;
        query_type?: string;
        element_order?: string;
    }

    export type ITaskItemKeyMaterial = {
    key_material: string;
    material_id: number;
    };

    export type ITaskItemsKeyMaterial = ITaskItemKeyMaterial[];


    /** Операции */
    export type IOperationsList = {
        id: number
        operation: string
        doc_count: number
    }

    /** Документы операции */
    export type IOperationDoc = {
        doc_id: number
        doc_number: string
        doc_date: string
        operation: string
        material_id: number
        material: string
        net_weight: number
        tare_mount: number
    }

    /** Склад */
    export type IStock = {
        id: number
        name: string
        tasks_count: number
    }

    /** Задача для списка */
    export type ITaskL = {
        material: string
        material_id: number
        doc_id: number
        doc_number: string
        planned_date: string
        technical_process: string
        operation: string
        amount: number
        weight: number|string
        amount_fact: number
        weight_fact: number
        tare_type: string
        category: string
        net_weight_fact: number
        done: number
    }

    /** Задание из задачи */
    export type IJob = {
        /** id материала */
        material_id: string
        /** название материала */
        material: string
        /** id тары */
        tare_id: number
        /** маркировка */
        tare_mark: string
        /** вес тары */
        tara_weight: number
        /** брутто */
        rest_gross_weight: number
        /** категория */
        category: string
        /** тип тары */
        tare_type: string
        /** кол-во тар */
        task_tare_amount: number
        /** нетто */
        task_net_weight: number
        /** взято веса нетто */
        net_weight_fact: number
        /** id типа процесса */
        add_processing_id: number
        /** работа выполнена */
        done: boolean
    }

    /** Ограничение по весу в категории материала */
    export type ITaskWeight = {
        category: string
        net_weight_fact: number
        material: string
        material_id: number
        tare_amount: number
        tare_amount_fact: number
        task_weight: number
        category_details: string
    }

    export type IProcessingType = {
        id: number
        process_name: string
    }

    export type ICatMat = {
        [key: string]: string
    }

    /** Задача со списком заданий */
    export type ITaskP = {
        id: number
        doc_number: string
        doc_date: string
        planned_date: string
        stock: number
        technical_process: string
        operation: string
        material: string
        task_weights: Array<ITaskWeight>
        jobs: Array<IJob>
        processing_types: Array<IProcessingType>
        catmat: ICatMat
    }

    export type IArrivalItems = {
        key_material_str: string
        material: string
        tare_id: number
        gross_weight: number
        tare_type: string
        tare_weight: number
        next_operation_flag: string
        shape_ids: number[]
    }

    export type ITareOptions = {
        tare_type: string
        tare_weight: number
        tare_type_id: number
    }

    export type IShapeOptions = {
        shape_id: number
        shape_name: string
    }

    export type IBaseRawMaterial = {
        material: string
        material_id: number
    }

    export type IRawMaterial = {
        material_id: number
        material: string
        tare_id: number
        net_weight: number
    }

    export type IArrival = {
        doc_number: string
        doc_date: string
        operation: string
        operation_material: string
        operation_product_list: Array<string>
        raw_materials: Array<IRawMaterial>
        base_raw_materials: Array<IBaseRawMaterial>
        items: Array<IArrivalItems>
        tare_options: Array<ITareOptions>
        shape_options: Array<IShapeOptions>
    }

    export type ILoginPayload = {
        login: string;
        password: string;
    }

    export type IChangePassword = {
        newPassword: string;
        repetitionPassword: string;
    }

    export type IDocList = {
        next_doc_number_list: string;
    }

    export interface IScadaTestParams {
        limit?: number;
    }

    export interface IScadaTestRow {
        code: number;
        stationID: number;
        passportID: number;
        valueTime: number | null;
        value_time_iso: string | null;
        valueData: number | string | null;
    }

    export interface IMetaOption {
        id: number;
        name: string;
    }

    export interface ITareOption extends IMetaOption {
        tare_weight: number;
    }

    export interface IReceiptMeta {
        material_list: IMetaOption[];
        stock_list: IMetaOption[];
        material_group_list: IMetaOption[];
        supplier_list: IMetaOption[];
        operation_list: IMetaOption[];
        tare_options: ITareOption[];
        shape_options: IMetaOption[];
    }

    export interface IReceiptDocs {
        docs: IReceiptDoc[];
    }

    export interface IReceiptDoc {
        id: number;
        doc_number: string;
        doc_date: string;
        operation_id: number;
        car_number: string; 
        car_brand: string; 
        car_driver: string; 
        stock: number; 
        stock_from: number; 
        doc_type: number; 
        supplier_id: number; 
        pr_doc_id: number;
        doc_items: IReceiptDocItem[],
    }

    export interface IReceiptDocItem {
        material_id: number;
        tare_id: number;
        tare_mark: string;
        tare_type_id: number;
        gross_weight: number;
        net_weight: number;
        shape_ids: number[]|null;
        material_group_id: number;
        next_operation_flag: number|null;
    }

    export interface IReceiptRowSave {
        tare_id: number;                    // обязательное число (валидация — след. итерация)
        gross_weight: number;
        net_weight: number;
        material_id: number | null;
        material_group_id: number | null;
        material_group: string | null;
        tare_type_id: number | null;
        tare_type: string | null;
        tare_mark: string | null;
        shape_ids: number[] | null;
        shape: string | null;
        next_operation_flag: number | null;
    }

    export interface IReceiptSavePayload {
        doc_id?: number;                    // нет → новый документ
        doc_type: number;
        doc_number: string;
        doc_date: string;
        supplier_id: number;
        stock_from: number;
        operation_id: number;
        stock: number;
        car_number: string | null;
        car_brand: string | null;
        car_driver: string | null;
        rows: IReceiptRowSave[];
    }

    export interface IReceiptSaveResult {
        doc_id: number;
    }

    /** диапазон номеров включительно; контракт: отсортированы по from, не пересекаются */
    export interface INumRange { from: number; to: number }

    export interface IOperationMaterials {
    operation_id: number;
    material_ids: number[];        
    }

    export interface ITareNumberRanges {
    material_id: number;
    ranges: INumRange[]; // ЗАНЯТЫЕ (оприходованные) номера тары материала
    }



    export interface IReceiptContratMeta {
        contract_nomenclature_list: IMetaOption[]; // список материалов
        indicator_list: IIndicator[]; 
        supplier_list: IMetaOption[]; // поставщики
        manufacturer_list: IMetaOption[]; // производители
        contract_status_list: IMetaOption[]; // статусы договоров
    }

    export interface IReceiptContractDoc {
        id: number;
        doc_number: string;
        doc_date: string;
        supplier_id: number; 
        manufacturer_id: number;
        status_id: number; 
        doc_items: IReceiptContractDocItem[];
        schedule: IReceiptContractScheduleItem[];
        shipments: IContractShipmentDoc[]
    }

    export interface IReceiptContractDocItem {
        id: number;
        contract_nomenclature_id: number;
        indicator_id: number;
        indicator_value: number;
        net_weight: number;
        price: number;
    }

    export interface IReceiptContractScheduleItem {
        id: number;
        shipment_date: string | null;  // YYYY-MM-DD
        net_weight: number | null;     // кг
        receipt_date: string | null;   // YYYY-MM-DD
    }    

    // плоская строка реестра портфеля: сводные вместо doc_items/schedule
    export interface IReceiptContractBrief {
        id: number;
        doc_number: string;
        doc_date: string;
        supplier_id: number;
        manufacturer_id: number;
        status_id: number;
        items_count: number;              // Позиций = doc_items.length
        total_amount: number;             // Σ(net_weight × price) — расчётный агрегат
        schedule_count: number;           // Отгрузок = schedule.length
        next_shipment_date: string | null; // ближайшая отгрузка сегодня или позже
        next_receipt_date: string | null;  // приход этой партии
    }

    export interface IReceiptContractBriefs {
        briefs: IReceiptContractBrief[];
    }

    // плоская строка экрана графика: контракт × партия, без doc_items
    export interface IReceiptContractScheduleEntry {
        contract_id: number;
        doc_number: string;
        supplier_id: number;
        manufacturer_id: number;
        status_id: number;
        shipment_date: string | null;
        net_weight: number | null;
        receipt_date: string | null;
    }

    export interface IReceiptContractScheduleEntries {
        entries: IReceiptContractScheduleEntry[];
    }


    export interface IReceiptContractSaveResult {
        doc_id: number;
    }

    export interface IReceiptContractDocSaveItem {
        contract_nomenclature_id: number;
        indicator_id: number;
        indicator_value: number;
        net_weight: number;
        price: number;
    }

    export interface IReceiptContractDeletePayload {
        doc_id: number;
    }

    interface IReceiptContractDeleteResult {
        ok: boolean;          
    }

    export interface IReceiptContractScheduleSaveItem {
        shipment_date: string | null;
        net_weight: number;
        receipt_date: string | null;
    }

    export interface IReceiptContractSavePayload {
        id: number;
        doc_number: string;
        doc_date: string | null;
        supplier_id: number;
        manufacturer_id: number;
        status_id: number;
        doc_items: IReceiptContractDocSaveItem[];
        schedule: IReceiptContractScheduleSaveItem[];
    }


    export interface IReceiptContractNomenclatureCreatePayload {
        name: string;
    }

    export interface IContractShipmentItem {
        id: number;
        contract_nomenclature_id: number | null;
        net_weight: number | null;
    }

    export interface IContractShipmentMeta {
        contract_nomenclature_list: IMetaOption[];
    }

    export interface IContractShipmentDoc {
        id: number;
        contract_doc_id: number;
        doc_number: string | null;
        shipment_date: string | null;
        planned_receipt_date: string | null;
        actual_receipt_date: string | null;
        truck_number: string | null;
        truck_brand: string | null;
        driver: string | null;
        arrival_doc_id: number | null;
        arrival_doc_number: string | null;
        total_weight: number | null;
        items: IContractShipmentItem[];
    }

    export interface IContractShipmentSavePayload {
        contract_doc_id: number;
        doc_id: number;                 // 0 = создать
        doc_number: string;
        shipment_date: string | null;
        planned_receipt_date: string | null;
        truck_number: string | null;
        truck_brand: string | null;
        driver: string | null;
        items: IContractNomenclature[];
    }

    export interface IContractNomenclature { 
        contract_nomenclature_id: number;
        net_weight: number
    }

    export interface IReceiptShipmentSaveResult { ok: boolean; doc_id: number; }
    export interface IReceiptShipmentDeleteResult { ok: boolean; }

    export interface INamePayload {
        name: string;
    }

    export interface ICreatedId {
        id: number;
    }

    interface IReceiptJournalQuery {
        doc_type: 0 | 1;
        date_from?: string;
        date_to?: string;
        search?: string;
        page?: number;
        page_size?: number;
        stock_id? :number;
        operation_id?: number;
    }

    interface IReceiptJournalRow {
        doc_id: number;
        doc_number: string;
        doc_date: string;
        doc_type: number;
        supplier_name: string | null;
        stock_from_name: string | null;
        operation_name: string | null;
        stock_name: string | null;
        material_id: number | null;
        material_name: string | null;
        qty: number|null;
        gross_weight: number | null;
        net_weight: number | null;
    }

    interface IReceiptJournalPage {
        total: number;
        items: IReceiptJournalRow[];
    }


    export interface IIssueMeta {
        material_list: IMetaOption[];
        stock_list: IMetaOption[];
        customer_list: IMetaOption[];
        operation_list: IMetaOption[];
    }

    export interface IIssueDocs {
        docs: IIssueDoc[];
    }


    // шапка приходит разной по видам: production без customer/машины,
    // shipment без operation — поэтому необязательные поля допускают null
    export interface IIssueDoc {
        id: number;
        doc_number: string;
        doc_date: string;                 // production_date AS doc_date
        doc_type: number;
        operation_id: number | null;      // production
        stock: number;                    // склад-источник, оба вида
        stock_to: number | null;          // shipment
        customer_id: number | null;       // shipment
        car_number: string | null;        // shipment
        car_brand: string | null;
        car_driver: string | null;
        doc_items: IIssueDocItem[];
    }

    export interface IIssueDocItem {
        material_id: number | null;
        material_name: string | null;     // из JOIN, для отображения
        material_mark_group: string | null;
        tare_id: number | null;
        tare_mark: string | null;
        tare_type: string | null;
        qty: number | null;               // production (tare_amount)
        gross_weight: number | null;      // shipment
        net_weight: number | null;        // оба вида
        tare_weight: number | null;        // production
        gross_remain: number | null;       // production
    }

    export interface IIssueSavePayload {
        doc_id?: number;                  // нет → новый документ
        doc_type: number;
        doc_number: string;
        doc_date: string;
        stock: number | null;
        operation_id: number | null;      // production
        customer_id: number | null;       // shipment
        stock_to: number | null;          // shipment
        car_number: string | null;
        car_brand: string | null;
        car_driver: string | null;
        rows: IIssueRowSave[];
    }

    export interface IIssueRowSave {
        material_id: number | null;       // null не пройдёт валидацию — см. validateDoc
        tare_id: number | null;
        qty: number | null;               // production
        gross_weight: number | null;      // shipment
        net_weight: number | null;
        gross_remain: number | null;
    }

    export interface IIssueSaveResult {
        doc_id: number;
    }

    interface IIssueJournalQuery {
        doc_type: 0 | 1;
        date_from?: string;
        date_to?: string;
        search?: string;
        page?: number;
        page_size?: number;
        stock_id? :number;
        operation_id?: number;
    }

    interface IIssueJournalRow {
        doc_id: number;
        doc_number: string;
        doc_date: string;
        doc_type: number;
        customer_name: string | null;
        stock_to_name: string | null;
        operation_name: string | null;
        stock_name: string | null;
        material_id: number | null;
        material_name: string | null;
        qty: number|null;
        gross_weight: number | null;
        net_weight: number | null;
    }

    interface IIssueJournalPage {
        total: number;
        items: IIssueJournalRow[];
    }



}
