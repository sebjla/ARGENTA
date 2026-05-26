/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useRef } from 'react';
import { 
  Layers, 
  Package, 
  Upload, 
  Search, 
  RefreshCw, 
  TrendingUp, 
  AlertTriangle, 
  CheckCircle, 
  FileText, 
  SlidersHorizontal, 
  Download, 
  Edit3, 
  Plus, 
  Trash2, 
  X, 
  Info,
  ArrowUpDown,
  BookOpen,
  Printer,
  Calculator
} from 'lucide-react';
import { Product, BOMItem, CategoryType } from './types';
import { parseCSVData } from './csvParser';
import { DEFAULT_CSV_DATA } from './defaultData';

export default function App() {
  // Parsing baseline data safely
  const initialData = useMemo(() => {
    return parseCSVData(DEFAULT_CSV_DATA);
  }, []);

  // Application database states
  const [products, setProducts] = useState<Product[]>(initialData.products);
  const [selectedProductCode, setSelectedProductCode] = useState<string>(initialData.products[0]?.code || '');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<CategoryType | 'All'>('All');
  const [selectedBrand, setSelectedBrand] = useState<string>('All');
  const [sortBy, setSortBy] = useState<'feasibilityN1' | 'feasibilityFull' | 'maxUnitsFull' | 'code'>('feasibilityN1');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [simulatedQuantity, setSimulatedQuantity] = useState<number>(10);
  
  // Tab control state (Sober layout with simple tabs)
  const [activeTab, setActiveTab] = useState<'dashboard' | 'planner' | 'loader' | 'help'>('dashboard');
  
  // Planner state
  const [plannedQuantities, setPlannedQuantities] = useState<Record<string, number>>({});
  const [plannerSearch, setPlannerSearch] = useState('');
  const [showOnlyPlannerShortages, setShowOnlyPlannerShortages] = useState(false);
  
  // CSV Input and status
  const [csvInputText, setCsvInputText] = useState('');
  const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  
  // Editing inline component stocks
  const [editingPartCode, setEditingPartCode] = useState<string | null>(null);
  const [editingStockValue, setEditingStockValue] = useState<number>(0);
  
  // Adding manual components
  const [isAddingComponent, setIsAddingComponent] = useState(false);
  const [newCompLevel, setNewCompLevel] = useState<number>(1);
  const [newCompPartCode, setNewCompPartCode] = useState('');
  const [newCompDesc, setNewCompDesc] = useState('');
  const [newCompCons, setNewCompCons] = useState<number>(1);
  const [newCompStock, setNewCompStock] = useState<number>(0);
  const [newCompOrigin, setNewCompOrigin] = useState('COMPRA');
  const [newCompSupplier, setNewCompSupplier] = useState('');
  
  // Printing state
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [showPlannerPrintModal, setShowPlannerPrintModal] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Derive current selected product
  const selectedProduct = useMemo(() => {
    return products.find(p => p.code === selectedProductCode) || null;
  }, [products, selectedProductCode]);

  // Derive all available car brands
  const availableBrands = useMemo(() => {
    const brands = new Set<string>();
    products.forEach(p => {
      if (p.brand) brands.add(p.brand);
    });
    return Array.from(brands).sort();
  }, [products]);

  // Shows temporary notifications
  const triggerNotification = (type: 'success' | 'error', message: string) => {
    setNotification({ type, message });
    setTimeout(() => {
      setNotification(null);
    }, 5000);
  };

  // Process and ingest any CSV text data
  const processUploadedCSV = (csvText: string) => {
    try {
      const parsed = parseCSVData(csvText);
      if (parsed.products.length === 0) {
        triggerNotification('error', 'No se detectaron productos válidos. Verifique el orden y nombres de las columnas.');
        return;
      }

      setProducts(parsed.products);
      if (parsed.products.length > 0) {
        setSelectedProductCode(parsed.products[0].code);
      }
      triggerNotification('success', `Excel procesado: ${parsed.products.length} productos cargados (${parsed.totalRows} filas).`);
    } catch (err: any) {
      triggerNotification('error', `Error al parsear planilla: ${err.message || err}`);
    }
  };

  // Paste Raw CSV handler
  const handlePasteCSVSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!csvInputText.trim()) {
      triggerNotification('error', 'Copie y pegue filas con cabeceras de columnas válidas.');
      return;
    }
    processUploadedCSV(csvInputText);
  };

  // Handle Drag & Drop Upload
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      if (text) {
        processUploadedCSV(text);
      }
    };
    reader.readAsText(file);
  };

  // Recalculates metrics for modified product structures
  const recalculateProductMetrics = (updatedProducts: Product[]): Product[] => {
    return updatedProducts.map(p => {
      const bom = p.bom;
      const level1Items = bom.filter(item => item.level === 1);
      const availableLvl1 = level1Items.filter(item => item.stock > 0).length;
      const feasibilityN1 = level1Items.length > 0 ? Math.round((availableLvl1 / level1Items.length) * 100) : 0;

      const availableFull = bom.filter(item => item.stock > 0).length;
      const feasibilityFull = bom.length > 0 ? Math.round((availableFull / bom.length) * 100) : 0;

      const cumulativeConsList: number[] = new Array(10).fill(1);
      let maxUnitsN1 = Infinity;
      let maxUnitsFull = Infinity;

      bom.forEach(item => {
        const lvl = item.level;
        if (lvl === 1) {
          cumulativeConsList[1] = item.consumption;
        } else {
          const parentCons = cumulativeConsList[lvl - 1] || 1;
          cumulativeConsList[lvl] = parentCons * item.consumption;
        }

        const totalRequiredPerProductPiece = cumulativeConsList[lvl];
        const possibleUnits = totalRequiredPerProductPiece > 0 
          ? Math.floor(item.stock / totalRequiredPerProductPiece) 
          : Infinity;

        if (lvl === 1) {
          maxUnitsN1 = Math.min(maxUnitsN1, possibleUnits);
        }
        maxUnitsFull = Math.min(maxUnitsFull, possibleUnits);
      });

      if (maxUnitsN1 === Infinity) maxUnitsN1 = 0;
      if (maxUnitsFull === Infinity) maxUnitsFull = 0;

      return {
        ...p,
        feasibilityN1,
        feasibilityFull,
        maxUnitsN1,
        maxUnitsFull
      };
    });
  };

  // Update Stock levels inline
  const handleUpdateStock = (partCode: string, newStockAmt: number) => {
    if (isNaN(newStockAmt) || newStockAmt < 0) return;

    const modifiedProducts = products.map(p => {
      const updatedBOM = p.bom.map(item => {
        if (item.partCode === partCode) {
          return { ...item, stock: newStockAmt };
        }
        return item;
      });
      return { ...p, bom: updatedBOM };
    });

    const recalculated = recalculateProductMetrics(modifiedProducts);
    setProducts(recalculated);
    setEditingPartCode(null);
    triggerNotification('success', `Stock actualizado para componente [ ${partCode} ] a ${newStockAmt} unidades.`);
  };

  // Add customized component directly to current model BOM
  const handleAddComponent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProductCode || !newCompPartCode.trim() || !newCompDesc.trim()) {
      triggerNotification('error', 'Complete los campos obligatorios del componente.');
      return;
    }

    const newBOMItem: BOMItem = {
      level: newCompLevel,
      partCode: newCompPartCode.trim().toUpperCase(),
      description: newCompDesc.trim(),
      consumption: newCompCons,
      stock: newCompStock,
      unit: 'Unidad',
      origen: newCompOrigin,
      proveedor: newCompSupplier.trim() || 'FÁBRICA'
    };

    const modifiedProducts = products.map(p => {
      if (p.code === selectedProductCode) {
        return {
          ...p,
          bom: [...p.bom, newBOMItem]
        };
      }
      return p;
    });

    const recalculated = recalculateProductMetrics(modifiedProducts);
    setProducts(recalculated);
    
    // Reset Form state
    setIsAddingComponent(false);
    setNewCompPartCode('');
    setNewCompDesc('');
    setNewCompCons(1);
    setNewCompStock(0);
    setNewCompSupplier('');
    triggerNotification('success', 'Componente agregado con éxito al listado de receta de este producto.');
  };

  // Remove a component from selected BOM
  const handleRemoveComponent = (partCode: string) => {
    const verified = window.confirm(`¿Remover componente ${partCode} de la lista de receta del producto actual?`);
    if (!verified) return;

    const modifiedProducts = products.map(p => {
      if (p.code === selectedProductCode) {
        return {
          ...p,
          bom: p.bom.filter(item => item.partCode !== partCode)
        };
      }
      return p;
    });

    const recalculated = recalculateProductMetrics(modifiedProducts);
    setProducts(recalculated);
    triggerNotification('success', `Componente ${partCode} removido de la receta del producto.`);
  };

  // Export current simulation state to CSV
  const handleExportCSV = () => {
    let csv = 'CODIGO de PRODUCTO,nivel,CODIGO de PIEZA,DESCRIPCION de la PIEZA,CONS x UNID,Stock,UNID. MEDIDA,ORIGEN,PROVEEDOR\n';
    products.forEach(p => {
      p.bom.forEach(item => {
        csv += `"${p.code}",${item.level},"${item.partCode}","${item.description}",${item.consumption},${item.stock},"${item.unit}","${item.origen}","${item.proveedor}"\n`;
      });
    });

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `inventario_argenta_${new Date().toISOString().slice(0,10)}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    triggerNotification('success', 'Planilla CSV exportada correctamente.');
  };

  // Download report as formatted text `.txt`
  const handleDownloadTxtReport = () => {
    if (!selectedProduct) return;
    
    let text = `=========================================================================================\n`;
    text += `                          ARGENTA S.A. - REPORTE DE RECETA DE PRODUCTO                    \n`;
    text += `=========================================================================================\n\n`;
    text += `MODELO:      ${selectedProduct.name}\n`;
    text += `CODIGO:      ${selectedProduct.code}\n`;
    text += `MARCA:       ${selectedProduct.brand}\n`;
    text += `CATEGORIA:   ${selectedProduct.category}\n`;
    text += `GENERADO:    ${new Date().toLocaleString('es-AR')}\n\n`;
    text += `CAPACIDAD DE LOTE MAXIMO (BOM):   ${selectedProduct.maxUnitsFull} unidades\n`;
    text += `ENSAMBLADO RAPIDO (NIVEL 1):       ${selectedProduct.maxUnitsN1 === Infinity ? 0 : selectedProduct.maxUnitsN1} unidades\n\n`;
    text += `------------------------------------------------------------------------------------------------------------------------\n`;
    text += `NIVEL   | CODIGO COMPONENTE  | DESCRIPCION                                | CONSUMO | STOCK   | ORIGEN   | PROVEEDOR\n`;
    text += `------------------------------------------------------------------------------------------------------------------------\n`;
    
    selectedProduct.bom.forEach(item => {
      const levelStr = `N${item.level}`.padEnd(7);
      const codeStr = item.partCode.padEnd(18);
      const descStr = item.description.substring(0, 42).padEnd(42);
      const consStr = `${item.consumption} ${item.unit === 'Unidad' ? 'un' : item.unit}`.padEnd(8);
      const stockStr = `${item.stock}`.padEnd(8);
      const originStr = item.origen.padEnd(9);
      const supplierStr = (item.proveedor || 'FÁBRICA').substring(0, 15);
      
      text += `${levelStr} | ${codeStr} | ${descStr} | ${consStr} | ${stockStr} | ${originStr} | ${supplierStr}\n`;
    });
    
    text += `------------------------------------------------------------------------------------------------------------------------\n\n`;
    text += `Fin del reporte.\n`;

    try {
      const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `Receta-${selectedProduct.code}-${new Date().toISOString().slice(0,10)}.txt`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      triggerNotification('success', 'Reporte descargado con éxito.');
    } catch (err) {
      triggerNotification('error', 'Error al descargar el archivo de reporte.');
    }
  };

  // Copy report as formatted text to clipboard
  const handleCopyTxtReport = () => {
    if (!selectedProduct) return;
    
    let text = `=========================================================================================\n`;
    text += `                          ARGENTA S.A. - REPORTE DE RECETA DE PRODUCTO                    \n`;
    text += `=========================================================================================\n\n`;
    text += `MODELO:      ${selectedProduct.name}\n`;
    text += `CODIGO:      ${selectedProduct.code}\n`;
    text += `MARCA:       ${selectedProduct.brand}\n`;
    text += `CATEGORIA:   ${selectedProduct.category}\n`;
    text += `GENERADO:    ${new Date().toLocaleString('es-AR')}\n\n`;
    text += `CAPACIDAD DE LOTE MAXIMO (BOM):   ${selectedProduct.maxUnitsFull} unidades\n`;
    text += `ENSAMBLADO RAPIDO (NIVEL 1):       ${selectedProduct.maxUnitsN1 === Infinity ? 0 : selectedProduct.maxUnitsN1} unidades\n\n`;
    text += `------------------------------------------------------------------------------------------------------------------------\n`;
    text += `NIVEL   | CODIGO COMPONENTE  | DESCRIPCION                                | CONSUMO | STOCK   | ORIGEN   | PROVEEDOR\n`;
    text += `------------------------------------------------------------------------------------------------------------------------\n`;
    
    selectedProduct.bom.forEach(item => {
      const levelStr = `N${item.level}`.padEnd(7);
      const codeStr = item.partCode.padEnd(18);
      const descStr = item.description.substring(0, 42).padEnd(42);
      const consStr = `${item.consumption} ${item.unit === 'Unidad' ? 'un' : item.unit}`.padEnd(8);
      const stockStr = `${item.stock}`.padEnd(8);
      const originStr = item.origen.padEnd(9);
      const supplierStr = (item.proveedor || 'FÁBRICA').substring(0, 15);
      
      text += `${levelStr} | ${codeStr} | ${descStr} | ${consStr} | ${stockStr} | ${originStr} | ${supplierStr}\n`;
    });
    
    text += `------------------------------------------------------------------------------------------------------------------------\n`;

    try {
      navigator.clipboard.writeText(text);
      triggerNotification('success', 'Reporte copiado al portapapeles en formato tabular.');
    } catch (err) {
      triggerNotification('error', 'Su navegador bloqueó la copia automática.');
    }
  };

  // Launch browser printing
  const handlePrintCommand = () => {
    window.print();
  };

  // Download planner report as formatted text `.txt`
  const handleDownloadPlannerTxtReport = () => {
    let text = `=========================================================================================\n`;
    text += `                            ARGENTA S.A. - CONSOLIDADO DE NECESIDADES                    \n`;
    text += `=========================================================================================\n\n`;
    text += `GENERADO:    ${new Date().toLocaleString('es-AR')}\n`;
    text += `USUARIO:     sebavaghi@gmail.com\n\n`;
    text += `PRODUCTOS EN PLAN DE PRODUCCIÓN:\n`;
    let totalPlannedQty = 0;
    products.forEach(p => {
      const qty = plannedQuantities[p.code] || 0;
      if (qty <= 0) return;
      text += `  - ${p.code}: ${p.name.padEnd(35)} (Cantidad: ${qty} un.)\n`;
      totalPlannedQty += qty;
    });
    
    if (totalPlannedQty === 0) {
      text += `  (No hay productos planificados en este lote)\n`;
    } else {
      text += `\nTOTAL UNIDADES A PLANIFICAR: ${totalPlannedQty} un.\n`;
    }
    
    text += `\n------------------------------------------------------------------------------------------------------------\n`;
    text += `CODIGO COMPONENTE  | DESCRIPCION                                | REQUERIDO | DISPONIBLE | FALTANTE / ESTADO\n`;
    text += `------------------------------------------------------------------------------------------------------------\n`;
    
    consolidatedRequirements.forEach(item => {
      const deficiency = Math.max(0, item.totalRequired - item.stockAvailable);
      const statusText = deficiency > 0 ? `FALTAN ${deficiency} un` : 'OK - EN STOCK';
      
      const codeStr = item.partCode.padEnd(18);
      const descStr = item.description.substring(0, 42).padEnd(42);
      const reqStr = `${item.totalRequired} ${item.unit === 'Unidad' ? 'un' : item.unit}`.padEnd(9);
      const stockStr = `${item.stockAvailable}`.padEnd(10);
      const stateStr = statusText;
      
      text += `${codeStr} | ${descStr} | ${reqStr} | ${stockStr} | ${stateStr}\n`;
    });
    
    text += `------------------------------------------------------------------------------------------------------------\n\n`;
    text += `Fin del reporte de necesidades de producción.\n`;

    try {
      const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `Necesidades-Produccion-${new Date().toISOString().slice(0,10)}.txt`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      triggerNotification('success', 'Planilla de consolidado descargada correctamente.');
    } catch (err) {
      triggerNotification('error', 'Error al descargar la planilla de planificación.');
    }
  };

  // Copy planner requirements to clipboard as table
  const handleCopyPlannerReport = () => {
    let text = `=========================================================================================\n`;
    text += `                            ARGENTA S.A. - CONSOLIDADO DE NECESIDADES                    \n`;
    text += `=========================================================================================\n\n`;
    text += `GENERADO:    ${new Date().toLocaleString('es-AR')}\n`;
    text += `USUARIO:     sebavaghi@gmail.com\n\n`;
    text += `PRODUCTOS EN PLAN DE PRODUCCIÓN:\n`;
    let totalPlannedQty = 0;
    products.forEach(p => {
      const qty = plannedQuantities[p.code] || 0;
      if (qty <= 0) return;
      text += `  - ${p.code}: ${p.name.padEnd(35)} (Cantidad: ${qty} un.)\n`;
      totalPlannedQty += qty;
    });
    
    if (totalPlannedQty === 0) {
      text += `  (No hay productos planificados en este lote)\n`;
    } else {
      text += `\nTOTAL UNIDADES A PLANIFICAR: ${totalPlannedQty} un.\n`;
    }
    
    text += `\n------------------------------------------------------------------------------------------------------------\n`;
    text += `CODIGO COMPONENTE  | DESCRIPCION                                | REQUERIDO | DISPONIBLE | FALTANTE / ESTADO\n`;
    text += `------------------------------------------------------------------------------------------------------------\n`;
    
    consolidatedRequirements.forEach(item => {
      const deficiency = Math.max(0, item.totalRequired - item.stockAvailable);
      const statusText = deficiency > 0 ? `FALTAN ${deficiency} un` : 'OK - EN STOCK';
      
      const codeStr = item.partCode.padEnd(18);
      const descStr = item.description.substring(0, 42).padEnd(42);
      const reqStr = `${item.totalRequired} ${item.unit === 'Unidad' ? 'un' : item.unit}`.padEnd(9);
      const stockStr = `${item.stockAvailable}`.padEnd(10);
      const stateStr = statusText;
      
      text += `${codeStr} | ${descStr} | ${reqStr} | ${stockStr} | ${stateStr}\n`;
    });
    
    text += `------------------------------------------------------------------------------------------------------------\n`;

    try {
      navigator.clipboard.writeText(text);
      triggerNotification('success', 'Planilla de consolidado copiada al portapapeles.');
    } catch (err) {
      triggerNotification('error', 'Su navegador bloqueó la copia automática.');
    }
  };

  // Filter and sort products lists
  const filteredProducts = useMemo(() => {
    return products
      .filter(p => {
        const matchesCategory = selectedCategory === 'All' || p.category === selectedCategory;
        const matchesBrand = selectedBrand === 'All' || p.brand === selectedBrand;
        const matchesSearch = searchTerm === '' || 
          p.code.toLowerCase().includes(searchTerm.toLowerCase()) || 
          p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
          p.bom.some(item => 
            item.partCode.toLowerCase().includes(searchTerm.toLowerCase()) ||
            item.description.toLowerCase().includes(searchTerm.toLowerCase())
          );
        return matchesCategory && matchesBrand && matchesSearch;
      })
      .sort((a, b) => {
        let valA: any = a[sortBy];
        let valB: any = b[sortBy];

        if (sortBy === 'code') {
          return sortOrder === 'asc' 
            ? valA.localeCompare(valB) 
            : valB.localeCompare(valA);
        }

        return sortOrder === 'asc' ? valA - valB : valB - valA;
      });
  }, [products, selectedCategory, selectedBrand, searchTerm, sortBy, sortOrder]);

  // Overall Global statistics summary
  const globalStats = useMemo(() => {
    if (products.length === 0) return { avgN1: 0, avgFull: 0, totalProducts: 0, perfectN1: 0, perfectFull: 0 };
    
    let sumN1 = 0;
    let sumFull = 0;
    let perfectN1 = 0;
    let perfectFull = 0;

    products.forEach(p => {
      sumN1 += p.feasibilityN1;
      sumFull += p.feasibilityFull;
      if (p.feasibilityN1 === 100) perfectN1++;
      if (p.feasibilityFull === 100) perfectFull++;
    });

    return {
      avgN1: Math.round(sumN1 / products.length),
      avgFull: Math.round(sumFull / products.length),
      totalProducts: products.length,
      perfectN1,
      perfectFull
    };
  }, [products]);

  // 5 Top shortages components
  const criticalShortages = useMemo(() => {
    const occurrenceMap = new Map<string, { desc: string, count: number }>();
    products.forEach(p => {
      p.bom.forEach(item => {
        if (item.stock === 0) {
          const current = occurrenceMap.get(item.partCode) || { desc: item.description, count: 0 };
          current.count += 1;
          occurrenceMap.set(item.partCode, current);
        }
      });
    });

    return Array.from(occurrenceMap.entries())
      .map(([code, val]) => ({
        partCode: code,
        description: val.desc,
        impactedProducts: val.count
      }))
      .sort((a, b) => b.impactedProducts - a.impactedProducts)
      .slice(0, 5);
  }, [products]);

  // Consolidado de Necesidades de Producción para múltiples productos seleccionados
  const consolidatedRequirements = useMemo(() => {
    const reqs: Record<string, {
      partCode: string;
      description: string;
      unit: string;
      totalRequired: number;
      stockAvailable: number;
      origen: string;
      proveedor: string;
    }> = {};

    Object.entries(plannedQuantities).forEach(([prodCode, qty]) => {
      const quantity = qty as number;
      if (!quantity || quantity <= 0) return;
      const product = products.find(p => p.code === prodCode);
      if (!product) return;

      product.bom.forEach(item => {
        const existing = reqs[item.partCode];
        const needed = item.consumption * quantity;
        if (existing) {
          existing.totalRequired += needed;
        } else {
          reqs[item.partCode] = {
            partCode: item.partCode,
            description: item.description,
            unit: item.unit,
            totalRequired: needed,
            stockAvailable: item.stock,
            origen: item.origen,
            proveedor: item.proveedor || 'FÁBRICA'
          };
        }
      });
    });

    return Object.values(reqs).sort((a, b) => a.partCode.localeCompare(b.partCode));
  }, [plannedQuantities, products]);

  return (
    <>
      <div className="min-h-screen bg-[#111317] text-zinc-100 flex flex-col font-sans transition-colors [color-scheme:dark] print:hidden">
      
      {/* PROFESSIONAL SOBER HEADER */}
      <header id="main-header" className="bg-[#16191f] border-b border-zinc-800 py-4 px-6 sticky top-0 z-40">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          
          <div className="flex items-center gap-4">
            <div className="p-2 bg-zinc-800 rounded-md text-zinc-300 border border-zinc-700">
              <Layers className="h-5 w-5 text-zinc-300" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs uppercase tracking-widest font-bold text-zinc-400 font-mono">Control de Inventario</span>
                <span className="text-[10px] bg-zinc-800 border border-zinc-700 text-zinc-400 px-2 py-0.5 rounded uppercase font-semibold">BOM Argenta</span>
              </div>
              <h1 className="text-lg font-semibold tracking-tight text-white mt-1">
                Análisis de Factibilidad y Stock
              </h1>
            </div>
          </div>

          {/* SOBER MENÚ DE NAVEGACIÓN */}
          <div className="flex items-center bg-[#111317] border border-zinc-800 rounded-md p-1 w-full md:w-auto self-stretch md:self-auto">
            <button
              id="tab-dashboard"
              onClick={() => setActiveTab('dashboard')}
              className={`flex-1 md:flex-none text-xs px-4 py-2 font-medium rounded transition-colors ${
                activeTab === 'dashboard' 
                  ? 'bg-zinc-800 text-white font-semibold' 
                  : 'text-zinc-450 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Dashboard Analítico
            </button>
            <button
              id="tab-planner"
              onClick={() => setActiveTab('planner')}
              className={`flex-1 md:flex-none text-xs px-4 py-2 font-medium rounded transition-colors ${
                activeTab === 'planner' 
                  ? 'bg-zinc-800 text-white font-semibold' 
                  : 'text-zinc-450 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Planificador de Demanda
            </button>
            <button
              id="tab-loader"
              onClick={() => setActiveTab('loader')}
              className={`flex-1 md:flex-none text-xs px-4 py-2 font-medium rounded transition-colors ${
                activeTab === 'loader' 
                  ? 'bg-zinc-800 text-white font-semibold' 
                  : 'text-zinc-450 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Carga Diaria de Stock
            </button>
            <button
              id="tab-help"
              onClick={() => setActiveTab('help')}
              className={`flex-1 md:flex-none text-xs px-4 py-2 font-medium rounded transition-colors ${
                activeTab === 'help' 
                  ? 'bg-zinc-800 text-white font-semibold' 
                  : 'text-zinc-450 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Guía de Operación
            </button>
          </div>

          {/* QUICK TOOLBOX EXPORTER */}
          <div className="flex items-center gap-2 w-full md:w-auto justify-end">
            <button
              id="btn-export-csv"
              onClick={handleExportCSV}
              className="w-full md:w-auto flex items-center justify-center gap-2 px-4 py-2 bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 rounded text-xs font-semibold text-zinc-200 transition-colors"
            >
              <Download className="h-4 w-4" />
              <span>Exportar Planilla Actualizada</span>
            </button>
          </div>

        </div>
      </header>

      {/* FEEDBACK STATUS BOARD */}
      {notification && (
        <div className="bg-[#16191f] border-b border-zinc-800 px-6 py-2 transition-all">
          <div className="max-w-7xl mx-auto flex items-center justify-between">
            <div className={`text-xs flex items-center gap-2 ${notification.type === 'success' ? 'text-emerald-400' : 'text-rose-400'}`}>
              {notification.type === 'success' ? (
                <CheckCircle className="h-4 w-4" />
              ) : (
                <AlertTriangle className="h-4 w-4" />
              )}
              <span>{notification.message}</span>
            </div>
            <button 
              onClick={() => setNotification(null)}
              className="text-zinc-400 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* COMPACT STATISTICS OVERVIEW BAR */}
      <section id="stats-overview-bar" className="bg-[#14161b] border-b border-zinc-800">
        <div className="max-w-7xl mx-auto grid grid-cols-2 md:grid-cols-5 divide-y md:divide-y-0 md:divide-x divide-zinc-800 text-zinc-400 text-xs">
          
          <div className="p-4 flex flex-col justify-center">
            <span className="text-[10px] uppercase font-mono tracking-wider text-zinc-500">Mapeados</span>
            <div className="text-xl font-bold text-zinc-150 mt-1 flex items-baseline gap-2">
              <span className="text-white font-mono">{globalStats.totalProducts}</span>
              <span className="text-[10px] text-zinc-500 font-normal">Modelos</span>
            </div>
          </div>

          <div className="p-4 flex flex-col justify-center">
            <span className="text-[10px] uppercase font-mono tracking-wider text-zinc-500">Factibilidad N1</span>
            <div className="text-xl font-bold text-zinc-150 mt-1 flex items-baseline gap-2">
              <span className="text-emerald-400 font-mono">{globalStats.avgN1}%</span>
              <span className="text-[10px] text-emerald-600 font-normal">Promedio</span>
            </div>
          </div>

          <div className="p-4 flex flex-col justify-center col-span-2 md:col-span-1">
            <span className="text-[10px] uppercase font-mono tracking-wider text-zinc-500">Factibilidad Total (BOM)</span>
            <div className="text-xl font-bold text-zinc-150 mt-1 flex items-baseline gap-2">
              <span className="text-slate-400 font-mono">{globalStats.avgFull}%</span>
              <span className="text-[10px] text-slate-500 font-normal">Promedio</span>
            </div>
          </div>

          <div className="p-4 flex flex-col justify-center">
            <span className="text-[10px] uppercase font-mono tracking-wider text-zinc-500">Modelos Completos</span>
            <div className="text-xl font-bold text-zinc-150 mt-1 flex items-baseline gap-2">
              <span className="text-zinc-100 font-mono">{globalStats.perfectFull}</span>
              <span className="text-[10px] text-zinc-500 font-normal">100% stock</span>
            </div>
          </div>

          <div className="p-4 flex flex-col justify-center">
            <span className="text-[10px] uppercase font-mono tracking-wider text-zinc-500">Faltantes Críticos</span>
            <div className="text-xl font-bold text-zinc-150 mt-1 flex items-baseline gap-22">
              <span className="text-rose-400 font-mono">
                {products.length > 0 ? Array.from(new Set(products.flatMap(p => p.bom.filter(item => item.stock === 0).map(item => item.partCode)))).length : 0}
              </span>
              <span className="text-[11px] text-rose-500/80 font-normal">Cero Stock</span>
            </div>
          </div>

        </div>
      </section>

      {/* CORE WORKSPACE ENTRY POINT */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-6 flex flex-col gap-6">
        
        {/* VIEW 1: MASTER DASHBOARD WITH SPLIT LAYOUT */}
        {activeTab === 'dashboard' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            
            {/* LEFT COMPONENT: PATIENT FILTERS & PRODUCT SELECTOR (SPAN 7) */}
            <div className="lg:col-span-7 flex flex-col gap-4">
              
              {/* COMPACT & SOBER FILTER AREA */}
              <div id="filter-wrapper" className="bg-[#16191f] border border-zinc-800 rounded-lg p-4 flex flex-col gap-3.5">
                
                {/* Search Bar & Category Toggle in a serious layout */}
                <div className="flex flex-col md:flex-row gap-3 items-stretch">
                  
                  {/* Text search */}
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-2.5 h-4 w-4 text-zinc-500" />
                    <input
                      type="text"
                      placeholder="Buscar modelo o código de componente..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="w-full pl-9 pr-8 py-1.5 bg-[#111317] border border-zinc-800 rounded text-xs text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-zinc-700 transition-colors"
                    />
                    {searchTerm && (
                      <button 
                        onClick={() => setSearchTerm('')}
                        className="absolute right-3 top-2.5 text-zinc-500 hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Category switcher */}
                  <div className="flex bg-[#111317] border border-zinc-800 p-0.5 rounded text-xs gap-1">
                    <button
                      id="cat-filter-all"
                      onClick={() => setSelectedCategory('All')}
                      className={`px-3 py-1.5 rounded transition-colors ${
                        selectedCategory === 'All' 
                          ? 'bg-zinc-800 text-white font-semibold' 
                          : 'text-zinc-450 text-zinc-450 text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      Todos
                    </button>
                    <button
                      id="cat-filter-faro"
                      onClick={() => setSelectedCategory('Faro')}
                      className={`px-3 py-1.5 rounded transition-colors ${
                        selectedCategory === 'Faro' 
                          ? 'bg-zinc-800 text-white font-semibold' 
                          : 'text-zinc-450 text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      Faros
                    </button>
                    <button
                      id="cat-filter-optica"
                      onClick={() => setSelectedCategory('Óptica')}
                      className={`px-3 py-1.5 rounded transition-colors ${
                        selectedCategory === 'Óptica' 
                          ? 'bg-zinc-800 text-white font-semibold' 
                          : 'text-zinc-450 text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      Ópticas
                    </button>
                  </div>

                </div>

                {/* Brands row */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-3 border-t border-zinc-800/60 text-xs">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-zinc-500 font-mono">Marca:</span>
                    <button
                      onClick={() => setSelectedBrand('All')}
                      className={`px-2 py-1 rounded text-[11px] border transition-colors ${
                        selectedBrand === 'All'
                          ? 'bg-zinc-800 border-zinc-700 text-white font-semibold'
                          : 'bg-transparent border-zinc-850 hover:border-zinc-800 text-zinc-400'
                      }`}
                    >
                      Todas
                    </button>
                    {availableBrands.map(b => (
                      <button
                        key={b}
                        onClick={() => setSelectedBrand(b)}
                        className={`px-2 py-1 rounded text-[11px] border transition-colors ${
                          selectedBrand === b
                            ? 'bg-zinc-800 border-zinc-700 text-white font-semibold'
                            : 'bg-transparent border-zinc-850 hover:border-zinc-800 text-zinc-400'
                        }`}
                      >
                        {b}
                      </button>
                    ))}
                  </div>

                  {(searchTerm || selectedCategory !== 'All' || selectedBrand !== 'All') && (
                    <button
                      onClick={() => {
                        setSearchTerm('');
                        setSelectedCategory('All');
                        setSelectedBrand('All');
                      }}
                      className="text-zinc-400 hover:text-white flex items-center gap-1 font-semibold text-xs"
                    >
                      <RefreshCw className="h-3 w-3" />
                      Reestablecer filtros
                    </button>
                  )}
                </div>

              </div>

              {/* PRODUCTS LIST TABLE */}
              <div id="product-list-card" className="bg-[#16191f] border border-zinc-800 rounded-lg p-4 flex flex-col flex-1 min-h-[480px]">
                
                {/* Header list tool */}
                <div className="flex items-center justify-between gap-3 mb-4">
                  <h3 className="font-semibold text-white text-xs uppercase tracking-wider font-mono flex items-center gap-1.5 text-zinc-300">
                    <Package className="h-4 w-4" />
                    Modelos Disponibles ({filteredProducts.length})
                  </h3>

                  {/* Sorter select controls */}
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-zinc-500 font-sans">Ordenar por:</span>
                    <select
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as any)}
                      className="bg-[#111317] border border-zinc-800 text-zinc-300 px-2 py-1 rounded focus:outline-none focus:border-zinc-700 text-xs"
                    >
                      <option value="feasibilityN1">Factibilidad N1</option>
                      <option value="feasibilityFull">Factibilidad BOM Completa</option>
                      <option value="maxUnitsFull">Unidades Producibles</option>
                      <option value="code">Código de Modelo</option>
                    </select>
                    <button
                      onClick={() => setSortOrder(prev => prev === 'asc' ? 'desc' : 'asc')}
                      type="button"
                      className="p-1 px-1.5 bg-[#111317] hover:bg-zinc-800 border border-zinc-850 rounded text-zinc-400 hover:text-white"
                      title="Alternar Orden"
                    >
                      <ArrowUpDown className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Main list view scroller */}
                <div className="overflow-y-auto flex-1 max-h-[580px] pr-1 divide-y divide-zinc-850">
                  {filteredProducts.length === 0 ? (
                    <div className="py-16 text-center text-zinc-500">
                      <AlertTriangle className="h-8 w-8 text-zinc-600 mx-auto mb-2" />
                      <p className="text-xs font-semibold text-zinc-400">Sin resultados</p>
                      <p className="text-[11px] text-zinc-600 mt-1">Ajuste los filtros o cargue un archivo CSV diario.</p>
                    </div>
                  ) : (
                    filteredProducts.map((p) => {
                      const isSelected = p.code === selectedProductCode;
                      
                      // Discreet gray scale with light badge colors instead of screaming neon alerts
                      const fullFeasColor = p.feasibilityFull === 100 
                        ? 'text-emerald-400 border-emerald-950/40 bg-emerald-950/20' 
                        : p.feasibilityFull > 40 
                          ? 'text-amber-400 border-amber-950/40 bg-amber-950/10'
                          : 'text-zinc-400 border-zinc-850 bg-zinc-900/40';

                      const n1Badge = p.feasibilityN1 === 100
                        ? 'text-emerald-450 bg-emerald-900/10'
                        : p.feasibilityN1 > 40
                          ? 'text-amber-450 bg-amber-900/10'
                          : 'text-zinc-500 bg-zinc-900/40';

                      return (
                        <div
                          key={p.code}
                          id={`product-item-${p.code}`}
                          onClick={() => setSelectedProductCode(p.code)}
                          className={`p-3 cursor-pointer text-left transition-colors flex flex-col md:flex-row md:items-center justify-between gap-2.5 ${
                            isSelected 
                              ? 'bg-zinc-900 border-l-2 border-l-slate-400' 
                              : 'hover:bg-zinc-900/45'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            {/* Product badges */}
                            <div className="flex items-center gap-1.5 text-[11px] font-mono flex-wrap">
                              <span className="font-bold text-zinc-300 bg-zinc-950 px-1.5 py-0.5 rounded border border-zinc-850">
                                {p.code}
                              </span>
                              <span className="text-zinc-400 px-1.5 py-0.5 rounded bg-zinc-850">
                                {p.brand}
                              </span>
                              <span className="text-zinc-500 text-[10px]">
                                {p.category}
                              </span>
                            </div>
                            
                            {/* Product Name */}
                            <h4 className="text-xs font-semibold text-zinc-100 mt-1.5 truncate">
                              {p.name}
                            </h4>
                          </div>

                          {/* Sober calculations values */}
                          <div className="flex items-center justify-between md:justify-end gap-5 border-t md:border-none border-zinc-850/50 pt-2 md:pt-0">
                            
                            <div className="flex gap-3 text-right">
                              <div>
                                <span className="block text-[9px] uppercase tracking-wider font-mono text-zinc-500">Nivel 1</span>
                                <span className={`inline-block py-0.5 text-xs font-bold font-mono ${n1Badge}`}>
                                  {p.feasibilityN1}%
                                </span>
                              </div>
                              <div>
                                <span className="block text-[9px] uppercase tracking-wider font-mono text-zinc-500">Árbol BOM</span>
                                <span className={`inline-block px-1.5 py-0.5 text-xs font-bold font-mono border rounded ${fullFeasColor}`}>
                                  {p.feasibilityFull}%
                                </span>
                              </div>
                            </div>

                            <div className="text-right min-w-[70px]">
                              <span className="block text-[9px] uppercase tracking-wider font-mono text-zinc-500">Capacidad</span>
                              <span id={`units-${p.code}`} className="block text-xs font-bold font-mono text-zinc-200 mt-0.5">
                                {p.maxUnitsFull === Infinity ? 0 : p.maxUnitsFull} un.
                              </span>
                            </div>

                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

              </div>

            </div>

            {/* RIGHT COMPONENT: DRILLDOWN RECIPIENTS & EDITOR (SPAN 5) */}
            <div className="lg:col-span-5 flex flex-col gap-4">
              
              {selectedProduct ? (
                <div id="drilldown-panel" className="bg-[#16191f] border border-zinc-800 rounded-lg p-5 flex flex-col gap-5">
                  
                  {/* TITLE HEAD */}
                  <div className="border-b border-zinc-800 pb-3">
                    <div className="flex items-start justify-between gap-3 flex-wrap sm:flex-nowrap">
                      <div className="flex flex-col gap-1.5 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] uppercase font-bold tracking-wider font-mono text-slate-400 bg-zinc-900 border border-zinc-800 px-2 py-0.5 rounded">
                            {selectedProduct.brand} • {selectedProduct.category}
                          </span>
                        </div>
                        <h2 className="text-base font-semibold text-white tracking-tight mt-1 truncate" title={selectedProduct.name}>
                          {selectedProduct.name}
                        </h2>
                        <span className="text-[11px] font-mono text-zinc-500 mt-0.5">
                          Código de receta: <strong className="text-zinc-450 text-zinc-300 font-normal">{selectedProduct.code}</strong>
                        </span>
                      </div>
                      <button
                        id="btn-print-recipe"
                        type="button"
                        onClick={() => setShowPrintModal(true)}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 hover:text-white border border-zinc-700 rounded text-xs font-semibold text-zinc-300 transition-colors shrink-0 self-start mt-2 sm:mt-0"
                        title="Imprimir receta de componentes"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        <span>Imprimir Receta</span>
                      </button>
                    </div>
                  </div>

                  {/* SOBER NUMBERS SUMMARY BLOCK */}
                  <div className="grid grid-cols-2 gap-3 bg-zinc-900 p-3 rounded border border-zinc-850">
                    <div className="text-center">
                      <span className="block text-[10px] text-zinc-500 font-mono uppercase tracking-wider">Unidades de Lote Máximo</span>
                      <span className="block text-xl font-bold font-mono text-white mt-1">
                        {selectedProduct.maxUnitsFull}
                      </span>
                      <span className="block text-[9px] text-zinc-500 mt-0.5">Basado en BOM completa</span>
                    </div>

                    <div className="text-center border-l border-zinc-800">
                      <span className="block text-[10px] text-zinc-500 font-mono uppercase tracking-wider">Ensamblado Rápido (N1)</span>
                      <span className="block text-xl font-bold font-mono text-zinc-350 text-zinc-300 mt-1">
                        {selectedProduct.maxUnitsN1 === Infinity ? 0 : selectedProduct.maxUnitsN1}
                      </span>
                      <span className="block text-[9px] text-zinc-500 mt-0.5">Considerando solo Nivel 1</span>
                    </div>
                  </div>

                  {/* BOM COMPONENT RECIPE LIST */}
                  <div className="flex flex-col gap-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-medium font-mono uppercase tracking-wider text-zinc-400 flex items-center gap-1">
                        <SlidersHorizontal className="h-3.5 w-3.5" />
                        Componentes de la Receta o BOM ({selectedProduct.bom.length})
                      </h4>
                      
                      <button
                        onClick={() => setIsAddingComponent(prev => !prev)}
                        className="text-xs text-zinc-400 hover:text-white flex items-center gap-1 tracking-tight"
                      >
                        {isAddingComponent ? (
                          <>
                            <X className="h-3 w-3" />
                            Cancelar
                          </>
                        ) : (
                          <>
                            <Plus className="h-3 w-3" />
                            Añadir pieza
                          </>
                        )}
                      </button>
                    </div>

                    {/* MANUAL COMPONENT INLINE FORM VIEW */}
                    {isAddingComponent && (
                      <form 
                        onSubmit={handleAddComponent}
                        className="bg-zinc-900 border border-zinc-800 p-4 rounded flex flex-col gap-3 text-xs"
                      >
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[10px] text-zinc-400 uppercase font-mono mb-1">Nivel de Árbol *</label>
                            <select 
                              value={newCompLevel}
                              onChange={(e) => setNewCompLevel(parseInt(e.target.value))}
                              className="w-full bg-[#111317] border border-zinc-800 rounded px-2 py-1.5 font-mono text-zinc-200"
                            >
                              <option value={1}>1 (Inmediato)</option>
                              <option value={2}>2 (Sub-nivel)</option>
                              <option value={3}>3 (Fase Intermedia)</option>
                              <option value={4}>4 (Química/Metal)</option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-[10px] text-zinc-400 uppercase font-mono mb-1">Código de Pieza *</label>
                            <input 
                              type="text"
                              required
                              placeholder="Ej: AB-123"
                              value={newCompPartCode}
                              onChange={(e) => setNewCompPartCode(e.target.value)}
                              className="w-full bg-[#111317] border border-zinc-805 border-zinc-800 rounded px-2.5 py-1.5 font-mono text-zinc-150"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-[10px] text-zinc-400 uppercase font-mono mb-1">Descripción del Componente *</label>
                          <input 
                            type="text"
                            required
                            placeholder="Ej: CARCASA CON INSERTO..."
                            value={newCompDesc}
                            onChange={(e) => setNewCompDesc(e.target.value)}
                            className="w-full bg-[#111317] border border-zinc-800 rounded px-2.5 py-1.5 text-zinc-150"
                          />
                        </div>

                        <div className="grid grid-cols-3 gap-2">
                          <div>
                            <label className="block text-[10px] text-zinc-400 uppercase font-mono mb-1">Consumo</label>
                            <input 
                              type="number"
                              step="any"
                              required
                              value={newCompCons}
                              onChange={(e) => setNewCompCons(parseFloat(e.target.value))}
                              className="w-full bg-[#111317] border border-zinc-800 rounded px-2 py-1.5 font-mono"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] text-zinc-400 uppercase font-mono mb-1">Stock</label>
                            <input 
                              type="number"
                              required
                              value={newCompStock}
                              onChange={(e) => setNewCompStock(parseFloat(e.target.value))}
                              className="w-full bg-[#111317] border border-zinc-800 rounded px-2 py-1.5 font-mono"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] text-zinc-400 uppercase font-mono mb-1">Origen</label>
                            <select
                              value={newCompOrigin}
                              onChange={(e) => setNewCompOrigin(e.target.value)}
                              className="w-full bg-[#111317] border border-zinc-850 border-zinc-800 rounded px-1.5 py-1.5 font-mono text-zinc-400"
                            >
                              <option value="ENSAMBLE">ENSAMBLE</option>
                              <option value="INYECCION">INYECCION</option>
                              <option value="METALIZADO">METALIZADO</option>
                              <option value="PINTURA">PINTURA</option>
                              <option value="COMPRA">COMPRA</option>
                            </select>
                          </div>
                        </div>

                        <button
                          type="submit"
                          className="mt-1 w-full py-2 bg-zinc-800 hover:bg-zinc-700 text-white font-semibold rounded border border-zinc-700 transition-colors"
                        >
                          Guardar Pieza en Receta
                        </button>
                      </form>
                    )}

                    {/* CORE RECIPE RENDERING (SIMPLE COMPACT TABLE) */}
                    <div className="max-h-[380px] overflow-y-auto border border-zinc-800/80 rounded bg-zinc-900/60 select-none">
                      <table className="w-full text-left text-xs text-zinc-300">
                        <thead>
                          <tr className="bg-[#111317] border-b border-zinc-800 text-[10px] uppercase font-mono tracking-wider text-zinc-500">
                            <th className="py-2.5 px-3 font-medium">Código / Nivel</th>
                            <th className="py-2.5 px-3 font-medium">Descripción</th>
                            <th className="py-2.5 px-3 font-medium text-right">Consumo</th>
                            <th className="py-2.5 px-3 font-medium text-right">Inventario</th>
                            <th className="py-2.5 px-3 font-medium text-right w-16">Acción</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-850">
                          {selectedProduct.bom.map((item, idx) => {
                            const isStockEmpty = item.stock === 0;
                            const isEditingThis = editingPartCode === item.partCode;
                            const simulatedRemainder = item.stock - (item.consumption * simulatedQuantity);
                            const isShortage = simulatedRemainder < 0;

                            return (
                              <tr 
                                key={`${item.partCode}-${idx}`} 
                                id={`bom-item-${item.partCode}`}
                                className={`group transition-colors ${
                                  isStockEmpty 
                                    ? 'bg-[#1e1515]/20 hover:bg-[#1e1515]/40' 
                                    : 'hover:bg-zinc-800/40'
                                }`}
                              >
                                {/* Código / Nivel */}
                                <td className="py-3 px-3 font-mono">
                                  <div className="flex items-center gap-1.5">
                                    <span className="font-bold text-zinc-300 select-all">
                                      {item.partCode}
                                    </span>
                                    <span className="text-[9px] text-zinc-500 font-sans tracking-wide">
                                      (N{item.level})
                                    </span>
                                  </div>
                                </td>

                                {/* Descripción */}
                                <td className="py-3 px-3">
                                  <span className="text-zinc-200 block text-[11px] font-medium leading-normal break-words max-w-[180px] sm:max-w-xs" title={item.description}>
                                    {item.description}
                                  </span>
                                </td>

                                {/* Consumo */}
                                <td className="py-3 px-3 text-right font-mono text-zinc-300">
                                  {item.consumption} <span className="text-[10px] text-zinc-500">{item.unit === 'Unidad' ? 'un' : item.unit}</span>
                                </td>

                                {/* Inventario */}
                                <td className="py-3 px-3 text-right font-mono">
                                  {isEditingThis ? (
                                    <div className="inline-flex items-center gap-1">
                                      <input
                                        type="number"
                                        value={editingStockValue}
                                        onChange={(e) => setEditingStockValue(parseFloat(e.target.value) || 0)}
                                        onKeyDown={(e) => {
                                          if (e.key === 'Enter') handleUpdateStock(item.partCode, editingStockValue);
                                        }}
                                        className="w-14 bg-zinc-950 border border-zinc-700 font-mono text-[10px] text-center rounded p-0.5 focus:outline-none focus:border-zinc-500 text-white"
                                        autoFocus
                                      />
                                      <button
                                        onClick={() => handleUpdateStock(item.partCode, editingStockValue)}
                                        className="px-1.5 py-0.5 bg-zinc-800 hover:bg-zinc-700 text-white rounded text-[9px] font-semibold border border-zinc-700"
                                      >
                                        ok
                                      </button>
                                    </div>
                                  ) : (
                                    <div className="inline-flex flex-col items-end">
                                      <span 
                                        onClick={() => {
                                          setEditingPartCode(item.partCode);
                                          setEditingStockValue(item.stock);
                                        }}
                                        className={`font-bold cursor-pointer hover:underline ${
                                          isStockEmpty 
                                            ? 'text-rose-400' 
                                            : isShortage 
                                              ? 'text-amber-400' 
                                              : 'text-emerald-400'
                                        }`}
                                        title="Click para editar stock"
                                      >
                                        {item.stock}
                                      </span>
                                      {simulatedQuantity > 0 && isShortage && (
                                        <span className="text-[8px] text-rose-500 font-medium">Faltan {Math.abs(simulatedRemainder)}</span>
                                      )}
                                    </div>
                                  )}
                                </td>

                                {/* Acciones */}
                                <td className="py-3 px-3 text-right">
                                  <div className="flex items-center justify-end gap-1.5 opacity-60 group-hover:opacity-100 transition-opacity">
                                    {!isEditingThis && (
                                      <button
                                        onClick={() => {
                                          setEditingPartCode(item.partCode);
                                          setEditingStockValue(item.stock);
                                        }}
                                        className="p-1 hover:bg-zinc-800 rounded text-zinc-500 hover:text-white transition-colors"
                                        title="Modificar Stock"
                                      >
                                        <Edit3 className="h-3 w-3" />
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveComponent(item.partCode)}
                                      className="p-1 hover:bg-zinc-805 hover:text-rose-400 rounded text-zinc-500 transition-colors"
                                      title="Quitar"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                    </div>

                  {/* BATCH MANUFACTURING LOT SIMULATOR */}
                  <div className="mt-3 p-4 bg-zinc-900 border border-zinc-800 rounded flex flex-col gap-3">
                    <span className="text-xs font-mono uppercase tracking-wider text-zinc-300 font-semibold">
                      Análisis de Lote Requerido
                    </span>
                    <p className="text-[11px] text-zinc-450 text-zinc-400 leading-normal">
                      Simule la fabricación de un lote de este modelo para validar si cuenta con stock suficiente y destacar los cuellos de botella inmediatamente:
                    </p>
                    <div className="flex items-center gap-3">
                      <div className="flex-1 flex items-center gap-2">
                        <span className="text-xs text-zinc-450 font-mono text-zinc-400">Lote:</span>
                        <input
                          type="number"
                          min={1}
                          value={simulatedQuantity}
                          onChange={(e) => setSimulatedQuantity(parseInt(e.target.value) || 1)}
                          className="w-full bg-[#111317] border border-zinc-810 border-zinc-800 rounded py-1 px-2.5 focus:outline-none text-zinc-100 font-mono text-xs font-bold"
                        />
                        <span className="text-xs text-zinc-450 font-mono text-zinc-400 shrink-0">ópticas/faros</span>
                      </div>
                    </div>
                    
                    {/* Simulated validation result discrete message */}
                    <div className="mt-1">
                      {selectedProduct.bom.some(item => (item.stock - (item.consumption * simulatedQuantity)) < 0) ? (
                        <div className="flex items-start gap-2 text-xs text-rose-450 text-rose-350 bg-[#251515]/30 p-2.5 border border-[#3e1e1e] rounded">
                          <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
                          <span>Componentes insuficientes. Se resaltan en rojo las piezas de receta que causan cuellos de botella para producir {simulatedQuantity} un.</span>
                        </div>
                      ) : (
                        <div className="flex items-start gap-2 text-xs text-emerald-450 text-emerald-350 bg-[#16251a]/30 p-2.5 border border-[#1e3e26] rounded">
                          <CheckCircle className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                          <span>¡Viabilidad de stock confirmada! Se dispone de material libre para manufacturar el lote de {simulatedQuantity} piezas.</span>
                        </div>
                      )}
                    </div>
                  </div>

                </div>
              ) : (
                <div className="p-16 text-center rounded bg-[#16191f] border border-zinc-800 border-dashed flex flex-col items-center justify-center gap-2">
                  <Package className="h-8 w-8 text-zinc-650 text-zinc-600 mb-1" />
                  <p className="text-xs font-semibold text-zinc-400">Ningún modelo seleccionado</p>
                  <p className="text-[11px] text-zinc-505 text-zinc-500 max-w-xs">Seleccione un faro u óptica del listado izquierdo para desglosar sus componentes.</p>
                </div>
              )}

              {/* CRITICAL SHORTAGES ALERT CARD */}
              <div id="bottlenecks-card" className="bg-[#16191f] border border-zinc-800 rounded bg-[#16191f] p-4">
                <h4 className="text-xs font-semibold font-mono uppercase tracking-wider text-rose-450 text-rose-400 flex items-center gap-2 mb-2">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Piezas Críticas con Cero Existencias
                </h4>
                <p className="text-[11px] text-zinc-505 text-zinc-500 leading-normal mb-3">
                  Los siguientes componentes tienen stock <strong>0</strong> y detienen la viabilidad de la mayor cantidad de productos de la planta:
                </p>
                <div className="flex flex-col gap-2">
                  {criticalShortages.map((c, i) => (
                    <div key={i} className="flex justify-between items-center p-2.5 bg-zinc-900 border border-zinc-850 rounded text-xs gap-2">
                      <div className="min-w-0 pr-2">
                        <span className="font-mono text-[10px] font-bold text-rose-400 bg-[#251515] border border-rose-900/35 px-1 py-0.5 rounded">
                          {c.partCode}
                        </span>
                        <span className="block font-medium text-zinc-300 mt-1 truncate" title={c.description}>
                          {c.description}
                        </span>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="text-rose-400 font-bold block">{c.impactedProducts} modelos</span>
                        <span className="text-[9px] text-zinc-550 text-zinc-500 block font-mono">detenidos</span>
                      </div>
                    </div>
                  ))}
                  {criticalShortages.length === 0 && (
                    <p className="text-[11px] text-emerald-450 text-emerald-400 font-mono">No hay faltantes absolutos críticos detectados.</p>
                  )}
                </div>
              </div>

            </div>

          </div>
        )}

        {/* VIEW 4: PRODUCTION REQUIREMENTS PLANNER / EXPLODER TAB */}
        {activeTab === 'planner' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            
            {/* CATALOG PANEL (LEFT - 5 SPANS) */}
            <div className="lg:col-span-5 bg-[#16191f] border border-zinc-800 rounded-lg p-4 flex flex-col gap-4">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider font-mono text-white flex items-center gap-1.5 animate-pulse">
                  <Calculator className="h-4 w-4 text-emerald-450 text-emerald-450" />
                  Catálogo de Modelos a Planificar
                </h3>
                <p className="text-[11px] text-zinc-400 mt-1 leading-normal">
                  Suma o edita la cantidad de productos que planea fabricar para calcular de forma instantánea el explosionado de componentes.
                </p>
              </div>

              {/* Search bar inside planner */}
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-zinc-500" />
                <input
                  type="text"
                  placeholder="Filtrar por nombre o receta de modelo..."
                  value={plannerSearch}
                  onChange={(e) => setPlannerSearch(e.target.value)}
                  className="w-full bg-[#111317] border border-zinc-800 rounded pl-8 pr-10 py-1.5 text-xs text-zinc-200 focus:outline-none focus:border-zinc-700 font-sans"
                />
                {plannerSearch && (
                  <button
                    onClick={() => setPlannerSearch('')}
                    className="absolute right-2.5 top-2.5 text-zinc-500 hover:text-white"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>

              {/* Fast modifiers buttons */}
              <div className="flex gap-2 flex-wrap items-center justify-between text-[11px] bg-[#111317] p-2 border border-zinc-850 rounded">
                <span className="text-zinc-500 font-mono">Métodos Rápidos:</span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const allTens: Record<string, number> = {};
                      products.forEach(p => { allTens[p.code] = 10; });
                      setPlannedQuantities(allTens);
                      triggerNotification('success', 'Planificado lote de 10 unidades para cada modelo registrado.');
                    }}
                    className="px-1.5 py-0.5 bg-zinc-800 hover:bg-zinc-705 border border-zinc-700 text-zinc-300 font-medium rounded text-[10px] transition-colors cursor-pointer"
                  >
                    +10 Todo
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPlannedQuantities({});
                      triggerNotification('success', 'Cantidades restablecidas a cero.');
                    }}
                    className="px-1.5 py-0.5 bg-rose-955/40 hover:bg-rose-900/40 text-rose-300 border border-rose-900/30 font-medium rounded text-[10px] transition-colors cursor-pointer"
                  >
                    Limpiar Todo
                  </button>
                </div>
              </div>

              {/* Product list catalog */}
              <div className="flex flex-col gap-2 max-h-[500px] overflow-y-auto pr-1">
                {products
                  .filter(p => {
                    const term = plannerSearch.toLowerCase();
                    return p.name.toLowerCase().includes(term) || p.code.toLowerCase().includes(term);
                  })
                  .map(p => {
                    const currentQty = plannedQuantities[p.code] || 0;
                    return (
                      <div 
                        key={p.code} 
                        className={`p-3 rounded border transition-colors flex flex-col gap-2 ${
                          currentQty > 0 
                            ? 'bg-zinc-900/80 border-slate-705 border-slate-700' 
                            : 'bg-[#111317] border-zinc-850 hover:border-zinc-800'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-[9px] uppercase tracking-wider font-mono text-zinc-400 bg-zinc-800 px-1 py-0.5 border border-zinc-700 rounded">
                                {p.brand}
                              </span>
                              <span className="text-[9px] uppercase tracking-wider font-mono text-zinc-400">
                                {p.category}
                              </span>
                            </div>
                            <h4 className="text-xs font-semibold text-zinc-200 truncate mt-1.5" title={p.name}>
                              {p.name}
                            </h4>
                            <p className="text-[10px] font-mono text-zinc-500 mt-0.5">Receta / BOM: <span className="text-zinc-300">{p.code}</span></p>
                          </div>
                          
                          <div className="text-right shrink-0">
                            <span className="block text-[9px] font-mono text-zinc-500">Stock Lote</span>
                            <span className="text-[11px] font-bold font-mono text-zinc-300">
                              {p.maxUnitsFull === Infinity ? 0 : p.maxUnitsFull} un.
                            </span>
                          </div>
                        </div>

                        {/* Interactive adjuster controls */}
                        <div className="flex items-center justify-between gap-4 border-t border-zinc-850 pt-2 mt-1">
                          <span className="text-[10px] text-zinc-400 font-sans">Lote a Fabricar (un):</span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                const next = Math.max(0, currentQty - 5);
                                setPlannedQuantities(prev => ({ ...prev, [p.code]: next }));
                              }}
                              className="px-2 py-0.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white text-xs font-bold rounded transition-colors border border-zinc-700 cursor-pointer"
                              title="Restar 5"
                            >
                              -5
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const next = Math.max(0, currentQty - 1);
                                setPlannedQuantities(prev => ({ ...prev, [p.code]: next }));
                              }}
                              className="px-2 py-0.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white text-xs font-bold rounded transition-colors border border-zinc-700 cursor-pointer"
                              title="Restar 1"
                            >
                              -1
                            </button>
                            <input
                              type="number"
                              min="0"
                              value={currentQty || ''}
                              onChange={(e) => {
                                const parsedVal = parseInt(e.target.value, 10);
                                setPlannedQuantities(prev => ({ ...prev, [p.code]: isNaN(parsedVal) ? 0 : parsedVal }));
                              }}
                              placeholder="0"
                              className="w-12 text-center bg-[#111317] border border-zinc-800 text-zinc-200 text-xs py-1 rounded font-mono font-semibold focus:outline-none focus:border-zinc-700"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const next = currentQty + 1;
                                setPlannedQuantities(prev => ({ ...prev, [p.code]: next }));
                              }}
                              className="px-2 py-0.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white text-xs font-bold rounded transition-colors border border-zinc-700 cursor-pointer"
                              title="Sumar 1"
                            >
                              +1
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const next = currentQty + 5;
                                setPlannedQuantities(prev => ({ ...prev, [p.code]: next }));
                              }}
                              className="px-2 py-0.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white text-xs font-bold rounded transition-colors border border-zinc-700 cursor-pointer"
                              title="Sumar 5"
                            >
                              +5
                            </button>
                          </div>
                        </div>

                      </div>
                    );
                  })}
                {products.filter(p => {
                    const term = plannerSearch.toLowerCase();
                    return p.name.toLowerCase().includes(term) || p.code.toLowerCase().includes(term);
                  }).length === 0 && (
                    <p className="text-xs text-zinc-500 font-mono text-center py-8">Ningún modelo coincide con el criterio.</p>
                  )}
              </div>
            </div>

            {/* CONSOLIDATION BAR (RIGHT - 7 SPANS) */}
            <div className="lg:col-span-7 bg-[#16191f] border border-zinc-800 rounded-lg p-5 flex flex-col gap-4">
              
              {/* If no planning is made */}
              {consolidatedRequirements.length === 0 ? (
                <div className="py-20 px-4 flex flex-col items-center justify-center text-center gap-4">
                  <div className="p-4 bg-[#111317] border border-zinc-800 rounded-full text-zinc-500">
                    <Calculator className="h-6 w-6 text-zinc-400" />
                  </div>
                  <div className="max-w-md">
                    <h4 className="text-xs uppercase font-bold font-mono tracking-wider text-zinc-200">No hay planificación cargada</h4>
                    <p className="text-xs text-zinc-500 mt-2 leading-relaxed">
                      Especifique qué modelos desea fabricar e ingrese una cantidad usando el catálogo de la izquierda. El sistema calculará la suma exacta de componentes agrupados por código para comenzar la producción.
                    </p>
                  </div>
                  <div className="flex gap-2 flex-wrap justify-center mt-3">
                    {products.slice(0, 2).map(p => (
                      <button
                        key={p.code}
                        onClick={() => {
                          setPlannedQuantities({ [p.code]: 50 });
                          triggerNotification('success', `Simulando lote de 50 unidades de receta para modelo: ${p.code}`);
                        }}
                        className="text-[11px] px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 hover:text-white font-medium rounded border border-zinc-750 text-zinc-300 transition-colors cursor-pointer"
                      >
                        Planificar 50 un. de {p.code}
                      </button>
                    ))}
                    <button
                      onClick={() => {
                        const batch: Record<string, number> = {};
                        products.forEach(p => { batch[p.code] = 10; });
                        setPlannedQuantities(batch);
                        triggerNotification('success', 'Simulado lote de 10 unidades globales para todos los productos.');
                      }}
                      className="text-[11px] px-3 py-1.5 bg-zinc-950 hover:bg-[#111317] border border-zinc-800 font-medium rounded text-zinc-400 transition-colors cursor-pointer"
                    >
                      Planificar 10 un. de Todo
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-zinc-850 pb-4">
                    <div>
                      <h3 className="text-xs font-bold uppercase tracking-wider font-mono text-white flex items-center gap-1.5">
                        <Package className="h-4 w-4 text-emerald-400" />
                        Componentes Totales Requeridos
                      </h3>
                      <p className="text-[11px] text-zinc-500 mt-0.5">
                        Explosión consolidada de piezas (Mesa de Planificación Logística).
                      </p>
                    </div>

                    <div className="flex gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setShowPlannerPrintModal(true)}
                        className="flex items-center gap-1.5 px-2.5 py-1.5 bg-emerald-700 hover:bg-emerald-600 rounded text-[11px] text-white transition-all cursor-pointer font-semibold shadow-md active:scale-95"
                        title="Imprimir requerimientos"
                      >
                        <Printer className="h-3 w-3" />
                        <span>Imprimir Plan</span>
                      </button>
                      
                      <button
                        type="button"
                        onClick={handleDownloadPlannerTxtReport}
                        className="flex items-center gap-1 px-2 py-1 bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 rounded text-[11px] text-zinc-300 hover:text-white transition-all cursor-pointer font-medium"
                      >
                        <Download className="h-3 w-3" />
                        <span>Descargar TXT</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleCopyPlannerReport}
                        className="flex items-center gap-1 px-2 py-1 bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 rounded text-[11px] text-zinc-300 hover:text-white transition-all cursor-pointer font-medium"
                      >
                        <FileText className="h-3 w-3" />
                        <span>Copiar Materiales</span>
                      </button>
                    </div>
                  </div>

                  {/* Consolidate metrics */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#111317] p-3 border border-zinc-850 rounded">
                    <div>
                      <span className="block text-[9px] uppercase tracking-wider font-mono text-zinc-500">Fabricar Total</span>
                      <span className="block text-sm font-bold font-mono text-zinc-200 mt-0.5">
                        {(Object.values(plannedQuantities) as number[]).reduce((acc, c) => acc + c, 0)} <span className="text-[9px] font-normal text-zinc-500">unidades</span>
                      </span>
                    </div>
                    <div>
                      <span className="block text-[9px] uppercase tracking-wider font-mono text-zinc-500">Modelos Activos</span>
                      <span className="block text-sm font-bold font-mono text-zinc-200 mt-0.5">
                        {(Object.values(plannedQuantities) as number[]).filter(q => q > 0).length} <span className="text-[9px] font-normal text-zinc-500">tipos</span>
                      </span>
                    </div>
                    <div>
                      <span className="block text-[9px] uppercase tracking-wider font-mono text-zinc-500">Componentes Clave</span>
                      <span className="block text-sm font-bold font-mono text-zinc-200 mt-0.5">
                        {consolidatedRequirements.length} <span className="text-[9px] font-normal text-zinc-500">códigos</span>
                      </span>
                    </div>
                    <div>
                      <span className="block text-[9px] uppercase tracking-wider font-mono text-zinc-500">Faltas Críticas</span>
                      <span className={`block text-sm font-bold font-mono mt-0.5 ${
                        consolidatedRequirements.filter(i => i.totalRequired > i.stockAvailable).length > 0 
                          ? 'text-rose-400' 
                          : 'text-emerald-400'
                      }`}>
                        {consolidatedRequirements.filter(i => i.totalRequired > i.stockAvailable).length} <span className="text-[9px] font-normal text-zinc-500">partes</span>
                      </span>
                    </div>
                  </div>

                  {/* Filter and table */}
                  <div className="flex flex-col gap-3">
                    <div className="flex items-center justify-between">
                      <label className="flex items-center gap-2 text-[11px] text-zinc-300 font-sans cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={showOnlyPlannerShortages}
                          onChange={(e) => setShowOnlyPlannerShortages(e.target.checked)}
                          className="rounded border-zinc-800 bg-[#111317] text-zinc-800 accent-emerald-500 h-3.5 w-3.5 cursor-pointer"
                        />
                        <span>Mostrar únicamente componentes con faltantes de stock</span>
                      </label>
                      <button
                        onClick={() => {
                          setPlannedQuantities({});
                          triggerNotification('success', 'Planificación reiniciada por completo.');
                        }}
                        className="text-[10px] text-rose-450 hover:text-rose-350 font-mono tracking-wide font-semibold uppercase cursor-pointer"
                      >
                        Resetear Todo
                      </button>
                    </div>

                    <div className="max-h-[500px] overflow-y-auto border border-zinc-800 rounded-lg">
                      <table className="w-full text-xs text-left border-collapse">
                        <thead>
                          <tr className="bg-[#111317] border-b border-zinc-805 border-zinc-800 text-[10px] uppercase font-mono font-bold text-zinc-400">
                            <th className="py-2.5 px-3 w-32">Código de Componente</th>
                            <th className="py-2.5 px-3">Descripción / Origen</th>
                            <th className="py-2.5 px-3 text-right">Requerido Total</th>
                            <th className="py-2.5 px-3 text-right">Stock Actual</th>
                            <th className="py-2.5 px-3 text-right w-24">Estado / Faltante</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-850 text-zinc-300 font-sans bg-[#16191f]">
                          {consolidatedRequirements
                            .filter(item => {
                              if (!showOnlyPlannerShortages) return true;
                              return item.totalRequired > item.stockAvailable;
                            })
                            .map((item, idx) => {
                              const shortage = Math.max(0, item.totalRequired - item.stockAvailable);
                              const isShortage = shortage > 0;
                              return (
                                <tr 
                                  key={`${item.partCode}-${idx}`}
                                  className={`hover:bg-zinc-800/30 transition-colors ${isShortage ? 'bg-rose-950/10' : ''}`}
                                >
                                  {/* Code */}
                                  <td className="py-2.5 px-3 font-mono font-bold text-zinc-200 text-xs">
                                    <span className="block text-zinc-100">{item.partCode}</span>
                                    <span className="text-[9px] text-zinc-500 font-mono font-bold uppercase px-1 py-0.2 border border-zinc-800 bg-[#111317] rounded mt-1 inline-block">
                                      {item.origen}
                                    </span>
                                  </td>
                                  
                                  {/* Description & Origin */}
                                  <td className="py-2.5 px-3 leading-snug">
                                    <div className="font-medium text-zinc-300 truncate max-w-xs sm:max-w-md" title={item.description}>
                                      {item.description}
                                    </div>
                                    <div className="text-[10px] font-mono text-zinc-500 mt-1">
                                      Proveedor: <span className="text-zinc-400 font-semibold">{item.proveedor}</span>
                                    </div>
                                  </td>

                                  {/* Required total */}
                                  <td className="py-2.5 px-3 text-right font-mono font-bold text-zinc-100 text-xs text-right">
                                    {item.totalRequired}
                                    <span className="text-[10px] text-zinc-500 font-normal ml-1">
                                      {item.unit === 'Unidad' ? 'un' : item.unit}
                                    </span>
                                  </td>

                                  {/* Stock currently */}
                                  <td className="py-2.5 px-3 text-right font-mono text-zinc-400 text-right">
                                    {item.stockAvailable}
                                  </td>

                                  {/* Difference / Deficit column */}
                                  <td className="py-2.5 px-3 text-right">
                                    {isShortage ? (
                                      <div className="text-right">
                                        <span className="inline-block py-1 px-2 bg-rose-950/50 text-rose-300 border border-rose-900/60 text-[10px] font-bold font-mono rounded">
                                          Faltan {shortage}
                                        </span>
                                      </div>
                                    ) : (
                                      <div className="text-right">
                                        <span className="inline-block py-1 px-2 bg-emerald-955/35 text-emerald-400 border border-emerald-900/40 text-[10px] font-bold font-mono rounded">
                                          Cubierto
                                        </span>
                                      </div>
                                    )}
                                  </td>

                                </tr>
                              );
                            })}
                          {consolidatedRequirements.filter(item => {
                            if (!showOnlyPlannerShortages) return true;
                            return item.totalRequired > item.stockAvailable;
                          }).length === 0 && (
                            <tr>
                              <td colSpan={5} className="py-12 text-center text-xs text-zinc-500 font-mono">
                                No se encontraron piezas que contengan faltantes para el lote planificado.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                </>
              )}

            </div>

          </div>
        )}

        {/* VIEW 2: DAILY STOCK LOADER TAB */}
        {activeTab === 'loader' && (
          <div className="max-w-3xl mx-auto w-full bg-[#16191f] border border-zinc-800 rounded-lg p-6 flex flex-col gap-5">
            <div>
              <h2 className="text-sm font-semibold uppercase tracking-wider text-white font-mono flex items-center gap-2">
                <Upload className="h-4 w-4" />
                Actualización de Inventario Diario
              </h2>
              <p className="text-xs text-zinc-450 text-zinc-400 mt-1">
                Importe desde Excel la planilla diaria de componentes y sus stocks libres. El importador actualizará la matriz automáticamente.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              
              {/* File upload zone */}
              <div 
                id="drag-drop-zone"
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-zinc-800 hover:border-zinc-650 hover:border-zinc-600 rounded p-6 flex flex-col items-center justify-center gap-3 text-center cursor-pointer transition-colors bg-[#111317]/50 hover:bg-[#111317]/85"
              >
                <div className="p-3 bg-zinc-850 rounded text-zinc-400 border border-zinc-750">
                  <Upload className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-zinc-200">Importar Archivo CSV</p>
                  <p className="text-[10px] text-zinc-505 text-zinc-500 mt-1">Haga clic o arrastre el archivo CSV extraído</p>
                </div>
                <input 
                  type="file"
                  id="csv-file-input"
                  ref={fileInputRef}
                  onChange={handleFileUpload}
                  accept=".csv, .txt"
                  className="hidden"
                />
              </div>

              {/* Restore default baseline data */}
              <div className="border border-zinc-800 rounded p-6 flex flex-col items-center justify-center gap-3 text-center bg-[#111317]/30">
                <div className="p-3 bg-zinc-850 rounded text-zinc-400 border border-zinc-750">
                  <RefreshCw className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-zinc-200">Restablecer Planilla de Fábrica</p>
                  <p className="text-[10px] text-zinc-505 text-zinc-500 mt-1">Volver a los valores originales de base</p>
                </div>
                <button
                  type="button"
                  id="btn-restore-baseline"
                  onClick={() => {
                    setProducts(initialData.products);
                    setSelectedProductCode(initialData.products[0]?.code || '');
                    triggerNotification('success', 'Planilla resetada a los valores de fábrica con éxito.');
                  }}
                  className="px-4 py-1.5 bg-zinc-800 hover:bg-zinc-750 rounded border border-zinc-700 text-xs font-semibold text-zinc-200 cursor-pointer transition-colors"
                >
                  Restaurar Original (Basal)
                </button>
              </div>

            </div>

            {/* Paste direct excel text manually */}
            <form onSubmit={handlePasteCSVSubmit} className="flex flex-col gap-3">
              <label className="block text-xs uppercase font-bold tracking-wider text-zinc-450 text-zinc-400 font-mono">
                Copiar y Pegar Texto Directo del Excel (Con Cabecera)
              </label>
              <textarea
                value={csvInputText}
                onChange={(e) => setCsvInputText(e.target.value)}
                placeholder="Pegue aquí las filas copiadas desde el Excel..."
                className="w-full bg-[#111317] border border-zinc-800 rounded p-3 h-48 font-mono text-xs text-zinc-300 focus:outline-none focus:border-zinc-700 font-sans"
              />
              <button
                type="submit"
                id="btn-process-pasted"
                className="py-2 bg-zinc-800 hover:bg-zinc-750 border border-zinc-700 rounded text-xs font-bold text-white cursor-pointer transition-colors"
              >
                Procesar e Ingestar en Base
              </button>
            </form>
          </div>
        )}

        {/* VIEW 3: USAGE GUIDE */}
        {activeTab === 'help' && (
          <div className="max-w-4xl mx-auto w-full bg-[#16191f] border border-zinc-800 rounded-lg p-6 flex flex-col gap-5">
            <div>
              <h2 className="text-sm font-semibold uppercase tracking-wider text-white font-mono flex items-center gap-2">
                <BookOpen className="h-4 w-4" />
                Guía de Uso del Gestor de BOM
              </h2>
              <p className="text-xs text-zinc-450 text-zinc-400 mt-1">
                Flujo operativo y directivas internas para el análisis de stock libre.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-zinc-300">
              <div className="bg-zinc-900 border border-zinc-850 p-4 rounded">
                <h4 className="font-bold text-zinc-200 mb-2 font-mono uppercase text-[10px] tracking-wider flex items-center gap-1">
                  <CheckCircle className="h-3.5 w-3.5 text-emerald-400" />
                  Factibilidad N1 (Armado Directo)
                </h4>
                <p className="leading-relaxed text-zinc-400">
                  Responde si disponemos de embalajes, tornillos finales, ópticas ensambladas y elementos que se adjuntan directamente en la última etapa. Es ideal para programar embalajes inmediatos para despacho logístico rápido hoy.
                </p>
              </div>

              <div className="bg-zinc-900 border border-zinc-850 p-4 rounded">
                <h4 className="font-bold text-zinc-200 mb-2 font-mono uppercase text-[10px] tracking-wider flex items-center gap-1">
                  <SlidersHorizontal className="h-3.5 w-3.5 text-zinc-300" />
                  Factibilidad Árbol Completo
                </h4>
                <p className="leading-relaxed text-zinc-400">
                  Cruza todos los sub-ensamblajes, piezas inyectadas, barnizadas, materias primas de polímero y resinas con su tasa consumo-stock. Es el índice real de planificación a mediano plazo para evitar cortes de línea por falta de insumos menores.
                </p>
              </div>
            </div>

            <div className="bg-zinc-900 border border-zinc-850 p-4 rounded text-xs flex flex-col gap-2">
              <h4 className="font-semibold text-zinc-200">
                Formato de columnas soportados para el copiado del Excel:
              </h4>
              <p className="text-zinc-500">
                Asegúrese de exportar un archivo CSV con codificación normal, separado por comas, que posea las siguientes columnas principales:
              </p>
              <pre className="bg-[#111317] p-3 rounded font-mono text-[9px] text-zinc-400 overflow-x-auto border border-zinc-850">
                CODIGO de PRODUCTO, nivel, CODIGO de PIEZA, DESCRIPCION de la PIEZA, CONS x UNID, Stock, ORIGEN, PROVEEDOR
              </pre>
            </div>
          </div>
        )}

      </main>

      {/* COMPACT & DISCREET SOBER FOOTER */}
      <footer id="main-footer" className="bg-[#0f1114] border-t border-zinc-850/80 py-3 px-6 text-[10px] font-mono text-zinc-550 text-zinc-500">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-2">
          <span>© 2026 Argenta S.A. — Área de Planificación Logística e Inventarios</span>
          <span>Actualizado al: 21-5 (2026) — Hora UTC: 2026-05-22</span>
        </div>
      </footer>

    </div>

    {/* MODAL DE VISTA PREVIA DE IMPRESIÓN (PANTALLA) */}
    {showPrintModal && selectedProduct && (
      <div id="print-modal-overlay" className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50 overflow-y-auto print:hidden">
        <div className="bg-zinc-900 border border-zinc-800 text-zinc-200 w-full max-w-4xl rounded-lg shadow-2xl flex flex-col md:max-h-[90vh] my-8 animate-in fade-in zoom-in-95 duration-200">
          {/* Modal header */}
          <div className="p-4 border-b border-zinc-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Printer className="h-4 w-4 text-slate-400" />
              <h3 className="text-sm font-semibold uppercase tracking-wider font-mono text-zinc-100">
                Vista Previa de Impresión: {selectedProduct.code}
              </h3>
            </div>
            <button 
              onClick={() => setShowPrintModal(false)}
              className="p-1 hover:bg-zinc-800 rounded text-zinc-400 hover:text-white transition-colors"
              title="Cerrar vista"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Modal operations bar */}
          <div className="bg-[#111317] p-3 border-b border-zinc-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
            <span className="text-zinc-400">
              Seleccione un formato para exportar o imprimir los <span className="font-bold text-zinc-200">{selectedProduct.bom.length}</span> componentes.
            </span>
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={handlePrintCommand}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 rounded font-semibold text-white transition-colors cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Imprimir Receta</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadTxtReport}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 rounded font-semibold text-zinc-300 transition-colors cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Descargar TXT</span>
              </button>
              <button
                type="button"
                onClick={handleCopyTxtReport}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 rounded font-semibold text-zinc-300 transition-colors cursor-pointer"
              >
                <FileText className="h-3.5 w-3.5" />
                <span>Copiar Texto</span>
              </button>
              <button
                type="button"
                onClick={() => setShowPrintModal(false)}
                className="px-3 py-1.5 bg-zinc-950 hover:bg-zinc-900 border border-zinc-800 rounded font-semibold text-zinc-400 transition-colors cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>

          {/* Page Display */}
          <div className="p-6 overflow-y-auto bg-[#111317] flex-1 flex justify-center">
            <div className="bg-white text-zinc-900 p-8 w-full max-w-[800px] shadow-lg rounded-sm leading-relaxed text-xs overflow-x-auto min-w-[500px] md:min-w-0">
              {/* Header inside modal */}
              <div className="border-b-2 border-zinc-900 pb-4 mb-4">
                <div className="flex justify-between items-start">
                  <div>
                    <div className="text-[10px] uppercase font-mono font-bold tracking-wider text-zinc-500 bg-zinc-150 border border-zinc-300 px-1.5 py-0.5 rounded inline-block">
                      {selectedProduct.brand} • {selectedProduct.category}
                    </div>
                    <h2 className="text-[15px] font-bold text-zinc-950 mt-1.5 leading-tight">{selectedProduct.name}</h2>
                    <p className="text-[11px] font-mono text-zinc-600 mt-1">Receta / BOM: <strong className="text-zinc-900">{selectedProduct.code}</strong></p>
                  </div>
                  <div className="text-right font-mono text-[9px] text-zinc-500">
                    <p className="font-bold text-zinc-700 uppercase">Reporte de Componentes</p>
                    <p>Fecha: {new Date().toLocaleDateString('es-AR')}</p>
                    <p>Ensamblado Rápido N1: {selectedProduct.maxUnitsN1 === Infinity ? 0 : selectedProduct.maxUnitsN1} un.</p>
                    <p className="text-emerald-700 font-bold">Lote Máximo BOM: {selectedProduct.maxUnitsFull} un.</p>
                  </div>
                </div>
              </div>

              {/* Components list */}
              <div className="mb-6">
                <h3 className="text-[10px] font-bold uppercase tracking-wider mb-2 font-mono text-zinc-700">Listado de Componentes de Receta ({selectedProduct.bom.length})</h3>
                <table className="w-full text-left text-[11px] border-collapse border border-zinc-200">
                  <thead>
                    <tr className="bg-zinc-50 border-b border-zinc-300 text-[10px] uppercase font-mono font-bold text-zinc-600">
                      <th className="py-2 px-2 border border-zinc-250 text-center w-12">Nivel</th>
                      <th className="py-2 px-2 border border-zinc-250 w-24">Código</th>
                      <th className="py-2 px-2 border border-zinc-250">Descripción</th>
                      <th className="py-2 px-2 border border-zinc-250 text-right w-20">Consumo</th>
                      <th className="py-2 px-2 border border-zinc-250 text-right w-20">Stock</th>
                      <th className="py-2 px-2 border border-zinc-250 text-right w-16">Origen</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-250 text-zinc-800 font-sans">
                    {selectedProduct.bom.map((item, idx) => {
                      const isEmpty = item.stock === 0;
                      return (
                        <tr key={`${item.partCode}-${idx}`} className={isEmpty ? 'bg-rose-50' : 'hover:bg-zinc-50/50'}>
                          <td className="py-1.5 px-2 border border-zinc-200 font-mono text-center text-zinc-500">N{item.level}</td>
                          <td className="py-1.5 px-2 border border-zinc-200 font-mono font-bold">{item.partCode}</td>
                          <td className="py-1.5 px-2 border border-zinc-200 leading-snug break-all">{item.description}</td>
                          <td className="py-1.5 px-2 border border-zinc-200 text-right font-mono text-zinc-600">{item.consumption} {item.unit === 'Unidad' ? 'un' : item.unit}</td>
                          <td className={`py-1.5 px-2 border border-zinc-200 text-right font-mono font-bold ${isEmpty ? 'text-rose-600 font-extrabold' : 'text-zinc-900'}`}>{item.stock}</td>
                          <td className="py-1.5 px-2 border border-zinc-200 text-right font-mono text-[9px] text-zinc-500">{item.origen}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="border-t border-zinc-200 pt-4 mt-8 flex justify-between items-center text-[9px] font-mono text-zinc-450 text-zinc-500">
                <span>ARGENTA S.A. — Área de Planificación Logística</span>
                <span>Usuario: sebavaghi@gmail.com</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    )}

    {/* MODAL DE VISTA PREVIA DE IMPRESIÓN DEL PLANIFICADOR (PANTALLA) */}
    {showPlannerPrintModal && consolidatedRequirements.length > 0 && (
      <div id="planner-print-modal-overlay" className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50 overflow-y-auto print:hidden">
        <div className="bg-zinc-900 border border-zinc-800 text-zinc-200 w-full max-w-4xl rounded-lg shadow-2xl flex flex-col md:max-h-[90vh] my-8 animate-in fade-in zoom-in-95 duration-200">
          {/* Modal header */}
          <div className="p-4 border-b border-zinc-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Printer className="h-4 w-4 text-emerald-450" />
              <h3 className="text-sm font-semibold uppercase tracking-wider font-mono text-zinc-100">
                Vista Previa de Impresión: Consolidado de Necesidades
              </h3>
            </div>
            <button 
              onClick={() => setShowPlannerPrintModal(false)}
              className="p-1 hover:bg-zinc-800 rounded text-zinc-400 hover:text-white transition-colors"
              title="Cerrar vista"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Modal operations bar */}
          <div className="bg-[#111317] p-3 border-b border-zinc-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
            <span className="text-zinc-400">
              Seleccione un formato para exportar o imprimir los <span className="font-bold text-zinc-200">{consolidatedRequirements.length}</span> componentes del Plan.
            </span>
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={handlePrintCommand}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 rounded font-semibold text-white transition-colors cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Imprimir Plan</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadPlannerTxtReport}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 rounded font-semibold text-zinc-300 transition-colors cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Descargar TXT</span>
              </button>
              <button
                type="button"
                onClick={handleCopyPlannerReport}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 rounded font-semibold text-zinc-300 transition-colors cursor-pointer"
              >
                <FileText className="h-3.5 w-3.5" />
                <span>Copiar Materiales</span>
              </button>
              <button
                type="button"
                onClick={() => setShowPlannerPrintModal(false)}
                className="px-3 py-1.5 bg-zinc-950 hover:bg-zinc-900 border border-zinc-800 rounded font-semibold text-zinc-400 transition-colors cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>

          {/* Page Display */}
          <div className="p-6 overflow-y-auto bg-[#111317] flex-1 flex justify-center">
            <div className="bg-white text-zinc-900 p-8 w-full max-w-[800px] shadow-lg rounded-sm leading-relaxed text-xs overflow-x-auto min-w-[500px] md:min-w-0">
              {/* Header inside modal */}
              <div className="border-b-2 border-zinc-900 pb-4 mb-4">
                <div className="flex justify-between items-start">
                  <div>
                    <div className="text-[10px] uppercase font-mono font-bold tracking-wider text-zinc-500 bg-zinc-150 border border-zinc-300 px-1.5 py-0.5 rounded inline-block">
                      ARGENTA S.A. • PLANIFICADOR LOGÍSTICO
                    </div>
                    <h2 className="text-[15px] font-bold text-zinc-950 mt-1.5 leading-tight">Consolidado de Necesidades de Producción</h2>
                    <p className="text-[11px] font-mono text-zinc-600 mt-1">Fecha: <strong className="text-zinc-900">{new Date().toLocaleDateString('es-AR')}</strong></p>
                  </div>
                  <div className="text-right font-mono text-[9px] text-zinc-500">
                    <p className="font-bold text-zinc-700 uppercase">Plan de Abastecimiento de Compras</p>
                    <p>Modelos Planificados: {(Object.values(plannedQuantities) as number[]).filter(q => q > 0).length} un.</p>
                    <p>Componentes Requeridos: {consolidatedRequirements.length} item(s)</p>
                    <p className="text-rose-700 font-bold">Faltantes Críticos: {consolidatedRequirements.filter(i => i.totalRequired > i.stockAvailable).length} item(s)</p>
                  </div>
                </div>
              </div>

              {/* List of models in output */}
              <div className="mb-4 p-2 bg-zinc-50 border border-zinc-200 rounded text-[10px] leading-relaxed">
                <strong className="text-zinc-850 block font-mono">Modelos cargados en el plan de producción:</strong>
                <ul className="list-disc list-inside mt-1 grid grid-cols-2 gap-x-4">
                  {products.map(p => {
                    const qty = plannedQuantities[p.code] || 0;
                    if (qty <= 0) return null;
                    return (
                      <li key={p.code} className="text-zinc-700 font-mono truncate">
                        {p.code}: {p.name} &rarr; <strong>{qty} un.</strong>
                      </li>
                    );
                  })}
                </ul>
              </div>

              {/* Components list */}
              <div className="mb-6">
                <h3 className="text-[10px] font-bold uppercase tracking-wider mb-2 font-mono text-zinc-700">Detalle Consolidado de Necesidades</h3>
                <table className="w-full text-left text-[11px] border-collapse border border-zinc-200">
                  <thead>
                    <tr className="bg-zinc-50 border-b border-zinc-300 text-[10px] uppercase font-mono font-bold text-zinc-600">
                      <th className="py-2 px-2 border border-zinc-200 w-24">Código</th>
                      <th className="py-2 px-2 border border-zinc-200">Descripción / Proveedor</th>
                      <th className="py-2 px-2 border border-zinc-200 text-right w-24">Requerido</th>
                      <th className="py-2 px-2 border border-zinc-200 text-right w-24">Stock Actual</th>
                      <th className="py-2 px-2 border border-zinc-200 text-right w-24">Faltante</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200 text-zinc-800 font-sans">
                    {consolidatedRequirements.map((item, idx) => {
                      const shortage = Math.max(0, item.totalRequired - item.stockAvailable);
                      const isShort = shortage > 0;
                      return (
                        <tr key={`${item.partCode}-${idx}`} className={isShort ? 'bg-rose-50' : 'hover:bg-zinc-50/50'}>
                          <td className="py-1.5 px-2 border border-zinc-200 font-mono font-bold text-zinc-900">{item.partCode}</td>
                          <td className="py-1.5 px-2 border border-zinc-200 leading-snug break-all text-zinc-800">
                            <strong>{item.description}</strong>
                            <div className="text-[9px] font-mono text-zinc-500 font-semibold mt-1">Proveedor: {item.proveedor} ({item.origen})</div>
                          </td>
                          <td className="py-1.5 px-2 border border-zinc-200 text-right font-mono text-zinc-700 font-bold">{item.totalRequired} {item.unit === 'Unidad' ? 'un' : item.unit}</td>
                          <td className="py-1.5 px-2 border border-zinc-200 text-right font-mono text-zinc-600">{item.stockAvailable}</td>
                          <td className={`py-1.5 px-2 border border-zinc-200 text-right font-mono font-bold ${isShort ? 'text-rose-650' : 'text-emerald-700'}`}>
                            {isShort ? `Faltan ${shortage}` : 'Cubierto'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="border-t border-zinc-200 pt-4 mt-8 flex justify-between items-center text-[9px] font-mono text-zinc-550 text-zinc-500">
                <span>ARGENTA S.A. — Planilla de Explosión de BOM</span>
                <span>Firma Autorizada: _____________________________</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    )}

    {/* SECCIÓN OCULTA DISPARADA SOLO EN IMPRECION FISICA (window.print()) */}
    {activeTab !== 'planner' && selectedProduct && (
      <div className="hidden print:block bg-white text-zinc-950 font-sans p-8 text-xs leading-relaxed w-full">
        <div className="border-b-4 border-zinc-950 pb-4 mb-6">
          <div className="flex justify-between items-start">
            <div>
              <span className="text-[10px] uppercase font-mono font-bold tracking-wider text-zinc-500 border border-zinc-400 px-1.5 py-0.5 rounded">
                {selectedProduct.brand} • {selectedProduct.category}
              </span>
              <h1 className="text-xl font-bold mt-2 leading-tight uppercase tracking-tight text-zinc-900">{selectedProduct.name}</h1>
              <p className="text-xs font-mono text-zinc-700 mt-1">CÓDIGO DE RECETA: <strong className="text-zinc-950 font-bold">{selectedProduct.code}</strong></p>
            </div>
            <div className="text-right font-mono text-[9px] text-zinc-800 leading-tight">
              <p className="font-bold text-[10px] tracking-wider text-zinc-950 uppercase">Reporte General de Componentes (BOM)</p>
              <p className="mt-1">Generado: {new Date().toLocaleString('es-AR')}</p>
              <p>Usuario: sebavaghi@gmail.com</p>
              <p className="mt-1.5">Ensamblado Rápido N1: <strong>{selectedProduct.maxUnitsN1 === Infinity ? 0 : selectedProduct.maxUnitsN1} un.</strong></p>
              <p className="font-bold text-emerald-800">Lote Máximo BOM: <strong className="text-emerald-900 font-extrabold">{selectedProduct.maxUnitsFull} un.</strong></p>
            </div>
          </div>
        </div>

        <div className="mb-6">
          <h3 className="text-xs font-bold uppercase tracking-wider mb-2 font-mono text-zinc-850">Componentes de Receta Requeridos</h3>
          <table className="w-full text-left text-[11px] border-collapse border-2 border-zinc-950">
            <thead>
              <tr className="bg-zinc-100 border-b-2 border-zinc-950 text-[10px] uppercase font-mono font-bold text-zinc-900">
                <th className="py-2 px-2 border border-zinc-400 text-center w-12">Nivel</th>
                <th className="py-2 px-2 border border-zinc-400">Código</th>
                <th className="py-2 px-2.5 border border-zinc-400">Descripción de Componente</th>
                <th className="py-2 px-2 border border-zinc-400 text-right w-24">Consumo unitario</th>
                <th className="py-2 px-2 border border-zinc-400 text-right w-24">Stock Físico</th>
                <th className="py-2 px-2 border border-zinc-400 text-right w-20">Origen</th>
                <th className="py-2 px-2 border border-zinc-400 w-32">Proveedor</th>
              </tr>
            </thead>
            <tbody>
              {selectedProduct.bom.map((item, idx) => {
                const isStockEmpty = item.stock === 0;
                return (
                  <tr key={`${item.partCode}-${idx}`} className={`border-b border-zinc-300 ${isStockEmpty ? 'bg-zinc-100' : ''}`}>
                    <td className="py-1.5 px-2 border border-zinc-400 font-mono text-center text-zinc-700">N{item.level}</td>
                    <td className="py-1.5 px-2 border border-zinc-400 font-mono font-bold text-zinc-900">{item.partCode}</td>
                    <td className="py-1.5 px-2.5 border border-zinc-400 text-zinc-850 leading-snug">{item.description}</td>
                    <td className="py-1.5 px-2 border border-zinc-400 text-right font-mono text-zinc-900">{item.consumption} {item.unit === 'Unidad' ? 'un' : item.unit}</td>
                    <td className={`py-1.5 px-2 border border-zinc-400 text-right font-mono font-extrabold ${isStockEmpty ? 'text-rose-700 font-bold' : 'text-zinc-900'}`}>{item.stock}</td>
                    <td className="py-1.5 px-2 border border-zinc-400 text-right font-mono text-[9px] text-zinc-750">{item.origen}</td>
                    <td className="py-1.5 px-2 border border-zinc-400 font-mono text-[9px] text-zinc-750">{item.proveedor || 'FÁBRICA'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="mt-8 p-3 bg-zinc-50 border border-zinc-300 text-[9px] text-zinc-650 rounded leading-snug">
          <p className="font-bold">Nota de Validez y Planificación:</p>
          <p className="mt-0.5">La disponibilidad informada de cada componente representa de manera instantánea el inventario de stock libre de fábrica. La capacidad de lote máximo se calcula aplicando de manera estricta la ley de rendimientos mínimos y cuellos de botella (Ley de Liebig) para todo el árbol jerárquico cargado.</p>
        </div>

        <div className="border-t-2 border-zinc-950 pt-4 mt-8 flex justify-between items-center text-[9px] font-mono text-zinc-500">
          <span>ARGENTA S.A. LOGÍSTICA — PLANILLA INTERNA DE AUDITORÍA</span>
          <span>Documento Oficial de Fábrica — Página 1 de 1</span>
        </div>
      </div>
    )}

    {/* PRINT SECTION FOR THE PLANNER (window.print()) */}
    {activeTab === 'planner' && consolidatedRequirements.length > 0 && (
      <div className="hidden print:block bg-white text-zinc-950 font-sans p-8 text-xs leading-relaxed w-full">
        <div className="border-b-4 border-zinc-950 pb-4 mb-6">
          <div className="flex justify-between items-start">
            <div>
              <h1 className="text-xl font-bold uppercase tracking-tight text-zinc-900">
                ARGENTA S.A. — Consolidado de Necesidades de Producción
              </h1>
              <p className="text-xs font-mono text-zinc-700 mt-1">PLAN DE EXPANSIÓN Y MATERIALES DE FÁBRICA</p>
            </div>
            <div className="text-right font-mono text-[9px] text-zinc-800 leading-tight">
              <p className="font-bold text-[10px] tracking-wider text-zinc-950 uppercase">Análisis de Explosión de BOM</p>
              <p className="mt-1">Generado: {new Date().toLocaleString('es-AR')}</p>
              <p>Usuario: sebavaghi@gmail.com</p>
              <p className="font-bold text-emerald-800 mt-1">Materiales Distintos: {consolidatedRequirements.length}</p>
            </div>
          </div>
        </div>

        {/* List of planned units */}
        <div className="mb-6 p-3 bg-zinc-50 border border-zinc-200 rounded">
          <h4 className="text-[10px] uppercase font-mono font-bold text-zinc-700 mb-1.5">Modelos y Cantidades en el Plan de Producción:</h4>
          <ul className="grid grid-cols-2 gap-2 text-[10px]">
            {products.map(p => {
              const qty = plannedQuantities[p.code] || 0;
              if (qty <= 0) return null;
              return (
                <li key={p.code} className="border-b border-zinc-200 pb-1 font-mono">
                  - <strong>{p.code}</strong>: {p.name} &rarr; <span className="font-bold text-zinc-900 font-sans">{qty} unidades</span>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="mb-6">
          <h3 className="text-xs font-bold uppercase tracking-wider mb-2 font-mono text-zinc-850">Detalle Consolidado de Componentes / Materia Prima</h3>
          <table className="w-full text-left text-[11px] border-collapse border-2 border-zinc-950">
            <thead>
              <tr className="bg-zinc-100 border-b-2 border-zinc-950 text-[10px] uppercase font-mono font-bold text-zinc-900">
                <th className="py-2 px-2 border border-zinc-400">Código</th>
                <th className="py-2 px-2.5 border border-zinc-400">Descripción de Componente</th>
                <th className="py-2 px-2 border border-zinc-400 text-right w-24">Requerido Total</th>
                <th className="py-2 px-2 border border-zinc-400 text-right w-24">Stock Físico</th>
                <th className="py-2 px-2 border border-zinc-400 text-right w-20">Diferencia</th>
                <th className="py-2 px-2 border border-zinc-400 w-32">Estado / Recomendación</th>
              </tr>
            </thead>
            <tbody>
              {consolidatedRequirements.map((item, idx) => {
                const deficit = Math.max(0, item.totalRequired - item.stockAvailable);
                const hasShortage = deficit > 0;
                return (
                  <tr key={`${item.partCode}-${idx}`} className={`border-b border-zinc-300 ${hasShortage ? 'bg-zinc-100' : ''}`}>
                    <td className="py-1.5 px-2 border border-zinc-400 font-mono font-bold text-zinc-900">{item.partCode}</td>
                    <td className="py-1.5 px-2.5 border border-zinc-400 text-zinc-850 leading-snug">{item.description}</td>
                    <td className="py-1.5 px-2 border border-zinc-400 text-right font-mono text-zinc-900 font-bold">{item.totalRequired} {item.unit === 'Unidad' ? 'un' : item.unit}</td>
                    <td className="py-1.5 px-2 border border-zinc-400 text-right font-mono text-zinc-800">{item.stockAvailable}</td>
                    <td className={`py-1.5 px-2 border border-zinc-400 text-right font-mono font-extrabold ${hasShortage ? 'text-rose-700' : 'text-emerald-700'}`}>
                      {hasShortage ? `-${deficit}` : '0'}
                    </td>
                    <td className="py-1.5 px-2 border border-zinc-400 font-mono text-[9px] font-bold">
                      {hasShortage ? `COMPRAR ${deficit} un.` : 'STOCK SUFICIENTE'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="border-t-2 border-zinc-950 pt-4 mt-8 flex justify-between items-center text-[9px] font-mono text-zinc-500">
          <span>ARGENTA S.A. LOGÍSTICA — PLAN DE ABASTECIMIENTO DE COMPRAS</span>
          <span>Firma Autorizada: ________________________ — Página 1 de 1</span>
        </div>
      </div>
    )}
  </>
  );
}
