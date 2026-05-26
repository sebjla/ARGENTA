/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Product, BOMItem, CategoryType } from './types';

// Simple CSV line parser that handles quoted fields
export function parseCSVLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current.trim());
  return result;
}

// Automatically detect the brand based on the product code prefix
export function detectBrand(code: string): string {
  const c = code.toUpperCase().trim();
  if (c.startsWith('P-48') || c.startsWith('P-49') || c.startsWith('P-51') || c.startsWith('1944') || c.startsWith('1945')) {
    return 'Fiat';
  }
  if (c.startsWith('PR-57') || c.startsWith('PR-58') || c.startsWith('PR-61') || c.startsWith('BR-')) {
    return 'Renault';
  }
  if (c.startsWith('PCH-')) {
    return 'Chevrolet';
  }
  if (c.startsWith('PVW-') || c.startsWith('P-VW-') || c.startsWith('PV-')) {
    return 'Volkswagen';
  }
  if (c.startsWith('PP-')) {
    return 'Peugeot';
  }
  if (c.startsWith('PF-')) {
    return 'Ford';
  }
  if (c.startsWith('PT-')) {
    return 'Toyota';
  }
  
  // Generic fallback checks if prefix is code letters
  if (c.startsWith('F-') || c.startsWith('FD-')) return 'Ford';
  if (c.startsWith('T-') || c.startsWith('TY-')) return 'Toyota';
  
  return 'Otros';
}

// Automatically detect category (Faro vs Óptica)
export function detectCategory(code: string, bomItems: BOMItem[]): CategoryType {
  const c = code.toUpperCase().trim();
  
  // Explicit "O" suffix usually signals Óptica in this setup (e.g. 1944 O, 1945 O)
  if (c.endsWith(' O') || c.endsWith('O') && !isNaN(Number(c.slice(0, -1).trim()))) {
    return 'Óptica';
  }
  
  // Check main assembly (Level 1) description for clues
  const lvl1Item = bomItems.find(item => item.level === 1);
  if (lvl1Item) {
    const desc = lvl1Item.description.toUpperCase();
    if (desc.includes('OPTICA') || desc.includes('ÓPTICA')) {
      return 'Óptica';
    }
    if (desc.includes('LENTE') && !desc.includes('FARO')) {
      return 'Óptica'; // Lenses might be grouped as optics
    }
  }

  // Fallback to "Faro"
  return 'Faro';
}

export function parseCSVData(csvContent: string): { products: Product[], totalRows: number, totalComponents: number, parsingErrors: string[] } {
  const lines = csvContent.split(/\r?\n/);
  const productsMap = new Map<string, BOMItem[]>();
  let totalRows = 0;
  let totalComponents = 0;
  const parsingErrors: string[] = [];

  // Skip the header
  const startIndex = lines[0] && lines[0].toUpperCase().includes('CODIGO') ? 1 : 0;

  for (let i = startIndex; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    
    totalRows++;
    const columns = parseCSVLine(line);
    
    // Check minimal column count
    if (columns.length < 6) {
      parsingErrors.push(`Línea ${i + 1}: Columnas insuficientes (${columns.length})`);
      continue;
    }

    const productCode = columns[0].trim();
    if (!productCode) continue;

    const levelStr = columns[1].trim();
    const level = parseInt(levelStr, 10);
    
    const partCode = columns[2].trim();
    const description = columns[3].trim();
    
    const consStr = columns[4].replace(',', '.').trim();
    const consumption = parseFloat(consStr);
    
    // Some lines might contain #NUM! or empty strings for stock
    const stockStr = columns[5]?.trim() || '0';
    let stock = 0;
    if (stockStr !== '' && stockStr !== '#NUM!' && stockStr !== 'NaN') {
      stock = parseFloat(stockStr.replace(',', '.'));
      if (isNaN(stock)) stock = 0;
    }

    const unit = columns[8]?.trim() || 'Unidad';
    const origen = columns[9]?.trim() || '---';
    const proveedor = columns[10]?.trim() || '---';

    const rawMaterialCode = columns[11]?.trim();
    const rawMaterialDescription = columns[12]?.trim();
    const color = columns[13]?.trim();

    if (isNaN(level) || isNaN(consumption)) {
      parsingErrors.push(`Línea ${i + 1}: Error al parsear nivel (${levelStr}) o consumo (${consStr})`);
      continue;
    }

    const item: BOMItem = {
      level,
      partCode,
      description,
      consumption,
      stock,
      unit,
      origen,
      proveedor,
      rawMaterialCode: rawMaterialCode !== '---' ? rawMaterialCode : undefined,
      rawMaterialDescription: rawMaterialDescription !== '---' ? rawMaterialDescription : undefined,
      color: color !== '---' ? color : undefined
    };

    if (!productsMap.has(productCode)) {
      productsMap.set(productCode, []);
    }
    productsMap.get(productCode)!.push(item);
    totalComponents++;
  }

  const products: Product[] = [];

  productsMap.forEach((bom, code) => {
    // 1. Calculate Feasibility N1 (Level 1 pieces available / total Level 1 pieces)
    const level1Items = bom.filter(item => item.level === 1);
    const availableLvl1 = level1Items.filter(item => item.stock > 0).length;
    const feasibilityN1 = level1Items.length > 0 ? Math.round((availableLvl1 / level1Items.length) * 100) : 0;

    // 2. Calculate Feasibility Full (all parts in BOM available / total parts in BOM)
    const availableFull = bom.filter(item => item.stock > 0).length;
    const feasibilityFull = bom.length > 0 ? Math.round((availableFull / bom.length) * 100) : 0;

    // 3. Compute Cumulative Consumption and Max Units possible to build
    // A BOM list parsed from the CSV lists rows in tree traversal order
    // Let's accurately calculate cumulative consumption
    const cumulativeConsList: number[] = new Array(10).fill(1); // Track consumption path
    
    let maxUnitsN1 = Infinity;
    let maxUnitsFull = Infinity;

    bom.forEach(item => {
      const lvl = item.level;
      if (lvl === 1) {
        cumulativeConsList[1] = item.consumption;
      } else {
        // Parent consumption is from previous index at level lvl - 1
        const parentCons = cumulativeConsList[lvl - 1] || 1;
        cumulativeConsList[lvl] = parentCons * item.consumption;
      }

      const totalRequiredPerProductPiece = cumulativeConsList[lvl];
      
      // Calculate units we can make for this piece
      // If stock is positive and consumption is positive, floor(stock / required)
      const possibleUnits = totalRequiredPerProductPiece > 0 
        ? Math.floor(item.stock / totalRequiredPerProductPiece) 
        : Infinity;

      // Update level 1 limits
      if (lvl === 1) {
        maxUnitsN1 = Math.min(maxUnitsN1, possibleUnits);
      }
      // Update full tree limits
      maxUnitsFull = Math.min(maxUnitsFull, possibleUnits);
    });

    // Make sure maxUnits is not Left at Infinity if there are no items
    if (maxUnitsN1 === Infinity) maxUnitsN1 = 0;
    if (maxUnitsFull === Infinity) maxUnitsFull = 0;

    // Get product display name
    // Try to find the level 1 main assembly node
    const mainAsm = level1Items[0] || bom[0];
    const name = mainAsm ? mainAsm.description : `Faro / Óptica ${code}`;

    const brand = detectBrand(code);
    const category = detectCategory(code, bom);

    products.push({
      code,
      name,
      category,
      brand,
      bom,
      feasibilityN1,
      feasibilityFull,
      maxUnitsN1,
      maxUnitsFull
    });
  });

  return {
    products,
    totalRows,
    totalComponents,
    parsingErrors
  };
}
