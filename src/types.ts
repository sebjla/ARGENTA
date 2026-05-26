/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface BOMItem {
  level: number;
  partCode: string;
  description: string;
  consumption: number;
  stock: number;
  unit: string;
  origen: string;
  proveedor: string;
  rawMaterialCode?: string;
  rawMaterialDescription?: string;
  color?: string;
}

export type CategoryType = 'Faro' | 'Óptica' | 'Otros';

export interface Product {
  code: string;
  name: string;
  category: CategoryType;
  brand: string;
  bom: BOMItem[];
  
  // Calculated status
  feasibilityN1: number;       // Feasibility % considering only Level 1 components
  feasibilityFull: number;     // Feasibility % considering all components in the BOM
  maxUnitsN1: number;          // Total products possible to make using only Level 1 components
  maxUnitsFull: number;        // Total products possible to make using the full BOM tree
}

export interface ParseResult {
  products: Product[];
  totalRows: number;
  totalComponents: number;
  parsingErrors: string[];
}
