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
  shape_options: ITareOption[];
}