import React, { useState, useEffect, useMemo, useRef } from 'react';
import API from '../services/api';
import LogoSpinner from '../components/LogoSpinner';
import { useAuth } from '../context/AuthContext';
import {
  Package,
  Layers,
  Download,
  Printer,
  FileSpreadsheet,
  Save,
  Plus,
  RefreshCw,
  Search,
  Filter,
  CheckCircle2,
  AlertTriangle,
  Truck,
  Building2,
  Calendar,
  Hash,
  Eye,
  X
} from 'lucide-react';

const STOVE_MODELS = [
  { code: 'M1', name: 'Model 1 (Eco Draft - No Fan)' },
  { code: 'M2', name: 'Model 2 (Single Turbo Fan)' },
  { code: 'M3', name: 'Model 3 (Dual Burner - Eco)' },
  { code: 'M4', name: 'Model 4 (Commercial Heavy Duty)' },
  { code: 'M5', name: 'Model 5 (Dual Turbo Jet)' },
  { code: 'M6', name: 'Model 6 (Outdoor High Output)' },
  { code: 'M7', name: 'Model 7 (Catering Master)' },
  { code: 'M8', name: 'Model 8 (Hotel Line Special)' },
  { code: 'M9', name: 'Model 9 (Mega Commercial Burner)' },
  { code: 'M10', name: 'Model 10 (Dual Line Dosa Stove)' },
  { code: 'M11', name: 'Model 11 (Triple Turbo Master)' }
];

const FlipkartInventory = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('stoves'); // 'stoves' | 'manifests' | 'all-products'
  const [products, setProducts] = useState([]);
  const [manifests, setManifests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [docSequence, setDocSequence] = useState({ sequence: 1, docNumber: 'TSMG-MS-STOKES-001' });

  // Manifest Dispatch Form Modal
  const [dispatchModalOpen, setDispatchModalOpen] = useState(false);
  const [dispatchData, setDispatchData] = useState({
    vehicleNo: '',
    driverName: '',
    driverPhone: '',
    destination: 'Flipkart Salem Hub / Amazon Fulfillment',
    notes: ''
  });
  const [savingManifest, setSavingManifest] = useState(false);
  const [actionSuccess, setActionSuccess] = useState(null);

  // Print mode
  const [printMode, setPrintMode] = useState('overall'); // 'overall' | 'single-page'
  const [printModalOpen, setPrintModalOpen] = useState(false);
  const printRef = useRef(null);

  // Fetch Data
  const fetchData = async () => {
    try {
      setLoading(true);
      const [prodRes, seqRes, manRes] = await Promise.all([
        API.get('/products?limit=350'),
        API.get('/products/manifest-sequence'),
        API.get('/products/manifests')
      ]);

      if (prodRes.data?.data) {
        setProducts(prodRes.data.data);
      }
      if (seqRes.data) {
        setDocSequence(seqRes.data);
      }
      if (manRes.data?.data) {
        setManifests(manRes.data.data);
      }
    } catch (err) {
      console.error('Error fetching inventory data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // Filter 11 Commercial Rocket Stoves
  const stoveProducts = useMemo(() => {
    const list = products.filter(p => {
      const name = (p.name || '').toLowerCase();
      const code = (p.modelCode || '').toLowerCase();
      return name.includes('stove') || name.includes('rocket') || name.includes('turbo') || code.startsWith('m');
    });

    // If less than 11 in db, ensure all 11 reference models exist
    if (list.length < 11) {
      const mappedCodes = new Set(list.map(p => (p.modelCode || '').toUpperCase()));
      STOVE_MODELS.forEach(m => {
        if (!mappedCodes.has(m.code)) {
          list.push({
            _id: `temp_${m.code}`,
            name: m.name,
            modelCode: m.code,
            warehouseStock: 25,
            multichannelDemand: {
              fkTsmg: 5, azTsmg: 4, fkSm: 3, azSm: 3, fkSri: 2, azSri: 2, marketing: 3
            }
          });
        }
      });
    }
    return list;
  }, [products]);

  // Handle inline stock or multichannel demand change
  const handleDemandChange = (productId, channel, value) => {
    const val = parseInt(value, 10) || 0;
    setProducts(prev => prev.map(p => {
      if (p._id === productId) {
        const mc = { ...(p.multichannelDemand || {}) };
        if (channel === 'warehouseStock') {
          return { ...p, warehouseStock: val };
        }
        mc[channel] = val;
        return { ...p, multichannelDemand: mc };
      }
      return p;
    }));
  };

  // Save changes to backend
  const handleSaveStock = async (product) => {
    if (String(product._id).startsWith('temp_')) {
      // create product
      try {
        await API.post('/products', {
          name: product.name,
          modelCode: product.modelCode,
          warehouseStock: product.warehouseStock,
          multichannelDemand: product.multichannelDemand
        });
        setActionSuccess(`Saved ${product.name}`);
        fetchData();
        setTimeout(() => setActionSuccess(null), 2500);
      } catch (err) {
        alert(err.response?.data?.message || 'Error saving product');
      }
      return;
    }

    try {
      await API.put(`/products/${product._id}/flipkart-demand`, {
        warehouseStock: product.warehouseStock,
        multichannelDemand: product.multichannelDemand
      });
      setActionSuccess(`Updated ${product.name}`);
      setTimeout(() => setActionSuccess(null), 2500);
    } catch (err) {
      alert(err.response?.data?.message || 'Error updating product');
    }
  };

  // Dispatch Manifest Summary Calculations
  const manifestSummary = useMemo(() => {
    let totalWarehouse = 0;
    let totalDemand = 0;
    let totalDispatched = 0;

    stoveProducts.forEach(st => {
      totalWarehouse += st.warehouseStock || 0;
      const mc = st.multichannelDemand || {};
      const dem = (mc.fkTsmg || 0) + (mc.azTsmg || 0) + (mc.fkSm || 0) + (mc.azSm || 0) + (mc.fkSri || 0) + (mc.azSri || 0) + (mc.marketing || 0);
      totalDemand += dem;
      totalDispatched += Math.min(st.warehouseStock || 0, dem);
    });

    return { totalWarehouse, totalDemand, totalDispatched };
  }, [stoveProducts]);

  // Export to CSV
  const handleExportCSV = () => {
    const headers = ['Model Code', 'Model Description', 'Warehouse Stock', 'FK-TSMG', 'AZ-TSMG', 'FK-SM', 'AZ-SM', 'FK-SRI', 'AZ-SRI', 'Marketing', 'Total Demand', 'Dispatch Qty', 'Balance Stock'];
    const rows = stoveProducts.map(st => {
      const mc = st.multichannelDemand || {};
      const dem = (mc.fkTsmg || 0) + (mc.azTsmg || 0) + (mc.fkSm || 0) + (mc.azSm || 0) + (mc.fkSri || 0) + (mc.azSri || 0) + (mc.marketing || 0);
      const disp = Math.min(st.warehouseStock || 0, dem);
      const bal = Math.max(0, (st.warehouseStock || 0) - disp);
      return [
        st.modelCode || 'M',
        `"${st.name}"`,
        st.warehouseStock || 0,
        mc.fkTsmg || 0,
        mc.azTsmg || 0,
        mc.fkSm || 0,
        mc.azSm || 0,
        mc.fkSri || 0,
        mc.azSri || 0,
        mc.marketing || 0,
        dem,
        disp,
        bal
      ].join(',');
    });

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `${docSequence.docNumber}_Manifest_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Submit and Save Manifest to DB
  const handleSaveManifest = async (e) => {
    e.preventDefault();
    try {
      setSavingManifest(true);
      const items = stoveProducts.map(st => {
        const mc = st.multichannelDemand || {};
        const dem = (mc.fkTsmg || 0) + (mc.azTsmg || 0) + (mc.fkSm || 0) + (mc.azSm || 0) + (mc.fkSri || 0) + (mc.azSri || 0) + (mc.marketing || 0);
        const disp = Math.min(st.warehouseStock || 0, dem);
        const bal = Math.max(0, (st.warehouseStock || 0) - disp);
        return {
          name: st.name,
          code: st.modelCode,
          warehouseStock: st.warehouseStock || 0,
          dispatchedQty: disp,
          balanceStock: bal,
          fkTsmg: mc.fkTsmg || 0,
          azTsmg: mc.azTsmg || 0,
          fkSm: mc.fkSm || 0,
          azSm: mc.azSm || 0,
          fkSri: mc.fkSri || 0,
          azSri: mc.azSri || 0,
          marketing: mc.marketing || 0,
          totalDemand: dem
        };
      });

      await API.post('/products/manifests', {
        docNumber: docSequence.docNumber,
        items,
        totalUnits: manifestSummary.totalDispatched,
        ...dispatchData
      });

      setActionSuccess(`Manifest ${docSequence.docNumber} saved to database!`);
      setDispatchModalOpen(false);
      fetchData();
      setTimeout(() => setActionSuccess(null), 3000);
    } catch (err) {
      alert(err.response?.data?.message || 'Error saving manifest');
    } finally {
      setSavingManifest(false);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider bg-orange-50 text-orange-600 border border-orange-200">
              Commercial Rocket Stoves
            </span>
            <span className="text-xs text-slate-400 font-medium">Multichannel Logistics & Dispatch</span>
          </div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight mt-1 flex items-center gap-3">
            <span>Stove Inventory & Dispatch Manifest</span>
            <span className="text-xs font-mono px-3 py-1 bg-slate-100 text-slate-700 rounded-lg border border-slate-200 font-bold">
              {docSequence.docNumber}
            </span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Monitor real-time warehouse stock, balance multichannel demand across Flipkart, Amazon & Marketing, and generate official dispatch sheets.
          </p>
        </div>

        {/* Action Toolbar */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleExportCSV}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-xl text-xs font-bold border border-emerald-200 transition-colors"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Excel / CSV</span>
          </button>

          <button
            onClick={() => {
              setPrintMode('overall');
              setPrintModalOpen(true);
            }}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-all shadow-sm"
          >
            <Printer className="w-4 h-4" />
            <span>Unified PDF Manifest</span>
          </button>

          <button
            onClick={() => setDispatchModalOpen(true)}
            className="flex items-center gap-1.5 px-4 py-2 bg-[#DC2C2B] hover:bg-[#b82322] text-white rounded-xl text-xs font-bold transition-all shadow-sm"
          >
            <Truck className="w-4 h-4" />
            <span>Record Dispatch</span>
          </button>
        </div>
      </div>

      {actionSuccess && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs font-bold flex items-center gap-2 animate-fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          <span>{actionSuccess}</span>
        </div>
      )}

      {/* KPI Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-1">
          <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Total Warehouse Stock</span>
          <div className="text-2xl font-black text-slate-900">{manifestSummary.totalWarehouse} units</div>
          <span className="text-[11px] text-slate-500 font-medium">Physical stock on Salem shop floor</span>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-1">
          <span className="text-xs font-bold text-blue-600 uppercase tracking-wider">Multichannel Demand</span>
          <div className="text-2xl font-black text-blue-700">{manifestSummary.totalDemand} units</div>
          <span className="text-[11px] text-blue-600/80 font-medium">Flipkart + Amazon + Direct Orders</span>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-1">
          <span className="text-xs font-bold text-emerald-600 uppercase tracking-wider">Ready for Dispatch</span>
          <div className="text-2xl font-black text-emerald-700">{manifestSummary.totalDispatched} units</div>
          <span className="text-[11px] text-emerald-600/80 font-medium">Immediate loading capability</span>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-1">
          <span className="text-xs font-bold text-amber-600 uppercase tracking-wider">Stove Models</span>
          <div className="text-2xl font-black text-amber-700">11 Commercial Models</div>
          <span className="text-[11px] text-amber-600/80 font-medium">Eco Draft to Triple Turbo Master</span>
        </div>
      </div>

      {/* Main Multichannel Demand Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="font-bold text-slate-900 text-sm">Commercial Stoves Allocation Matrix</span>
            <span className="text-xs text-slate-400 font-medium">(Edit values directly to update)</span>
          </div>
          <div className="text-xs font-bold text-slate-500">
            Current Document: <strong className="text-slate-900 font-mono">{docSequence.docNumber}</strong>
          </div>
        </div>

        {loading ? (
          <div className="p-16 flex flex-col items-center justify-center space-y-3">
            <LogoSpinner label="Loading commercial stoves matrix..." />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100/80 border-b border-slate-200 text-[10px] font-black text-slate-600 uppercase tracking-wider">
                  <th className="py-3 px-3">Code</th>
                  <th className="py-3 px-3">Model Name</th>
                  <th className="py-3 px-2 text-center bg-blue-50/60 text-blue-900">WH Stock</th>
                  <th className="py-3 px-2 text-center">FK-TSMG</th>
                  <th className="py-3 px-2 text-center">AZ-TSMG</th>
                  <th className="py-3 px-2 text-center">FK-SM</th>
                  <th className="py-3 px-2 text-center">AZ-SM</th>
                  <th className="py-3 px-2 text-center">FK-SRI</th>
                  <th className="py-3 px-2 text-center">AZ-SRI</th>
                  <th className="py-3 px-2 text-center">MKT</th>
                  <th className="py-3 px-2 text-center bg-amber-50/70 text-amber-900">Demand</th>
                  <th className="py-3 px-2 text-center bg-emerald-50/70 text-emerald-900">Dispatch</th>
                  <th className="py-3 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {stoveProducts.map((st) => {
                  const mc = st.multichannelDemand || {};
                  const totalDem = (mc.fkTsmg || 0) + (mc.azTsmg || 0) + (mc.fkSm || 0) + (mc.azSm || 0) + (mc.fkSri || 0) + (mc.azSri || 0) + (mc.marketing || 0);
                  const dispatchQty = Math.min(st.warehouseStock || 0, totalDem);

                  return (
                    <tr key={st._id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-2.5 px-3 font-mono font-bold text-slate-900">
                        {st.modelCode || 'M'}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-slate-800">
                        {st.name}
                      </td>
                      <td className="py-2 px-2 text-center bg-blue-50/30">
                        <input
                          type="number"
                          value={st.warehouseStock || 0}
                          onChange={(e) => handleDemandChange(st._id, 'warehouseStock', e.target.value)}
                          className="w-14 px-1.5 py-1 text-center font-bold text-blue-900 bg-white border border-blue-200 rounded-lg text-xs"
                        />
                      </td>
                      <td className="py-2 px-2 text-center">
                        <input
                          type="number"
                          value={mc.fkTsmg || 0}
                          onChange={(e) => handleDemandChange(st._id, 'fkTsmg', e.target.value)}
                          className="w-12 px-1 py-1 text-center font-medium bg-slate-50 border border-slate-200 rounded-lg text-xs"
                        />
                      </td>
                      <td className="py-2 px-2 text-center">
                        <input
                          type="number"
                          value={mc.azTsmg || 0}
                          onChange={(e) => handleDemandChange(st._id, 'azTsmg', e.target.value)}
                          className="w-12 px-1 py-1 text-center font-medium bg-slate-50 border border-slate-200 rounded-lg text-xs"
                        />
                      </td>
                      <td className="py-2 px-2 text-center">
                        <input
                          type="number"
                          value={mc.fkSm || 0}
                          onChange={(e) => handleDemandChange(st._id, 'fkSm', e.target.value)}
                          className="w-12 px-1 py-1 text-center font-medium bg-slate-50 border border-slate-200 rounded-lg text-xs"
                        />
                      </td>
                      <td className="py-2 px-2 text-center">
                        <input
                          type="number"
                          value={mc.azSm || 0}
                          onChange={(e) => handleDemandChange(st._id, 'azSm', e.target.value)}
                          className="w-12 px-1 py-1 text-center font-medium bg-slate-50 border border-slate-200 rounded-lg text-xs"
                        />
                      </td>
                      <td className="py-2 px-2 text-center">
                        <input
                          type="number"
                          value={mc.fkSri || 0}
                          onChange={(e) => handleDemandChange(st._id, 'fkSri', e.target.value)}
                          className="w-12 px-1 py-1 text-center font-medium bg-slate-50 border border-slate-200 rounded-lg text-xs"
                        />
                      </td>
                      <td className="py-2 px-2 text-center">
                        <input
                          type="number"
                          value={mc.azSri || 0}
                          onChange={(e) => handleDemandChange(st._id, 'azSri', e.target.value)}
                          className="w-12 px-1 py-1 text-center font-medium bg-slate-50 border border-slate-200 rounded-lg text-xs"
                        />
                      </td>
                      <td className="py-2 px-2 text-center">
                        <input
                          type="number"
                          value={mc.marketing || 0}
                          onChange={(e) => handleDemandChange(st._id, 'marketing', e.target.value)}
                          className="w-12 px-1 py-1 text-center font-medium bg-slate-50 border border-slate-200 rounded-lg text-xs"
                        />
                      </td>
                      <td className="py-2 px-2 text-center font-black text-amber-700 bg-amber-50/30">
                        {totalDem}
                      </td>
                      <td className="py-2 px-2 text-center font-black text-emerald-700 bg-emerald-50/30">
                        {dispatchQty}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <button
                          onClick={() => handleSaveStock(st)}
                          className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold text-[11px] transition-colors"
                        >
                          Save
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* DISPATCH MANIFEST RECORDING MODAL */}
      {dispatchModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 animate-scale-up space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <div>
                <span className="text-xs font-bold text-[#DC2C2B] uppercase tracking-wider">Warehouse Operations</span>
                <h3 className="text-lg font-black text-slate-900">Record Dispatch Manifest</h3>
              </div>
              <button onClick={() => setDispatchModalOpen(false)} className="p-1.5 text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveManifest} className="space-y-4">
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 flex justify-between items-center text-xs">
                <span>Doc Number:</span>
                <span className="font-mono font-bold text-slate-900">{docSequence.docNumber}</span>
              </div>
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 flex justify-between items-center text-xs">
                <span>Total Units for Dispatch:</span>
                <span className="font-mono font-black text-[#DC2C2B] text-sm">{manifestSummary.totalDispatched} Units</span>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Vehicle / Truck Number</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. TN 30 AB 1234"
                  value={dispatchData.vehicleNo}
                  onChange={(e) => setDispatchData({ ...dispatchData, vehicleNo: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Driver Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Selvam"
                    value={dispatchData.driverName}
                    onChange={(e) => setDispatchData({ ...dispatchData, driverName: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Driver Phone</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. 9876543210"
                    value={dispatchData.driverPhone}
                    onChange={(e) => setDispatchData({ ...dispatchData, driverPhone: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Destination Hub</label>
                <input
                  type="text"
                  required
                  value={dispatchData.destination}
                  onChange={(e) => setDispatchData({ ...dispatchData, destination: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Dispatch Remarks</label>
                <input
                  type="text"
                  placeholder="e.g. All stoves packaged with firebox insulation & turbo adapters"
                  value={dispatchData.notes}
                  onChange={(e) => setDispatchData({ ...dispatchData, notes: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setDispatchModalOpen(false)}
                  className="px-4 py-2 border border-slate-200 rounded-xl text-xs font-bold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingManifest}
                  className="px-5 py-2 bg-[#DC2C2B] hover:bg-[#b82322] text-white rounded-xl text-xs font-bold flex items-center gap-2"
                >
                  {savingManifest && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save & Increment Doc #</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* UNIFIED PRINT MODAL (OVERALL & 1-PAGE-PER-PRODUCT) */}
      {printModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-4xl w-full max-h-[92vh] overflow-y-auto shadow-2xl border border-slate-200 animate-scale-up">
            <div className="sticky top-0 bg-white/95 backdrop-blur-xs border-b border-slate-200 p-4 flex items-center justify-between z-10 print:hidden">
              <div className="flex items-center gap-3">
                <span className="text-xs font-bold text-slate-500 uppercase">Print Layout:</span>
                <div className="flex bg-slate-100 p-1 rounded-xl">
                  <button
                    onClick={() => setPrintMode('overall')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold ${printMode === 'overall' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                      }`}
                  >
                    Overall Summary Sheet
                  </button>
                  <button
                    onClick={() => setPrintMode('single-page')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold ${printMode === 'single-page' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                      }`}
                  >
                    1-Product-per-Page Sheets
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => window.print()}
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center gap-2"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Manifest</span>
                </button>
                <button
                  onClick={() => setPrintModalOpen(false)}
                  className="p-2 text-slate-400 hover:text-slate-700 bg-slate-100 rounded-xl"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Printable Content */}
            <div ref={printRef} className="p-8 text-slate-900 space-y-6">
              {printMode === 'overall' ? (
                <div>
                  <div className="flex justify-between items-start border-b border-slate-300 pb-4 mb-6">
                    <div>
                      <h2 className="text-xl font-black uppercase tracking-tight">THE SM GROUPS — LOGISTICS DISPATCH MANIFEST</h2>
                      <p className="text-xs text-slate-600 mt-1">
                        Commercial Rocket Stoves Multichannel Fulfillment & Stock Distribution
                      </p>
                    </div>
                    <div className="text-right font-mono text-xs">
                      <div className="font-bold text-sm text-[#DC2C2B]">{docSequence.docNumber}</div>
                      <div className="text-slate-500">{new Date().toLocaleDateString('en-GB')}</div>
                    </div>
                  </div>

                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b-2 border-slate-900 text-[10px] font-black uppercase">
                        <th className="py-2">Code</th>
                        <th className="py-2">Stove Model Description</th>
                        <th className="py-2 text-center">WH Stock</th>
                        <th className="py-2 text-center">FK</th>
                        <th className="py-2 text-center">AZ</th>
                        <th className="py-2 text-center">MKT</th>
                        <th className="py-2 text-center">Demand</th>
                        <th className="py-2 text-right">Dispatch Qty</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {stoveProducts.map((st, i) => {
                        const mc = st.multichannelDemand || {};
                        const fk = (mc.fkTsmg || 0) + (mc.fkSm || 0) + (mc.fkSri || 0);
                        const az = (mc.azTsmg || 0) + (mc.azSm || 0) + (mc.azSri || 0);
                        const mkt = mc.marketing || 0;
                        const dem = fk + az + mkt;
                        const disp = Math.min(st.warehouseStock || 0, dem);

                        return (
                          <tr key={i}>
                            <td className="py-2 font-mono font-bold">{st.modelCode}</td>
                            <td className="py-2 font-medium">{st.name}</td>
                            <td className="py-2 text-center font-mono">{st.warehouseStock}</td>
                            <td className="py-2 text-center font-mono">{fk}</td>
                            <td className="py-2 text-center font-mono">{az}</td>
                            <td className="py-2 text-center font-mono">{mkt}</td>
                            <td className="py-2 text-center font-bold font-mono">{dem}</td>
                            <td className="py-2 text-right font-black font-mono">{disp}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="border-t-2 border-slate-900 font-bold text-xs">
                        <td colSpan="2" className="py-2.5 uppercase">Cumulative Manifest Totals</td>
                        <td className="py-2.5 text-center font-mono">{manifestSummary.totalWarehouse}</td>
                        <td colSpan="3"></td>
                        <td className="py-2.5 text-center font-mono">{manifestSummary.totalDemand}</td>
                        <td className="py-2.5 text-right font-black font-mono text-sm text-[#DC2C2B]">{manifestSummary.totalDispatched} Units</td>
                      </tr>
                    </tfoot>
                  </table>

                  <div className="grid grid-cols-2 gap-6 pt-12 border-t border-slate-300 mt-8 text-xs">
                    <div>
                      <div className="font-bold text-slate-800">Dispatch Verified By:</div>
                      <div className="w-48 h-10 border-b border-dashed border-slate-400 mt-4"></div>
                      <div className="text-[10px] text-slate-500 mt-1">Warehouse Supervisor Signature</div>
                    </div>
                    <div className="text-right">
                      <div className="font-bold text-slate-800">Logistics Carrier Acceptance:</div>
                      <div className="w-48 h-10 border-b border-dashed border-slate-400 mt-4 ml-auto"></div>
                      <div className="text-[10px] text-slate-500 mt-1">Driver / Freight Representative</div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-12">
                  {stoveProducts.map((st, i) => {
                    const mc = st.multichannelDemand || {};
                    const dem = (mc.fkTsmg || 0) + (mc.azTsmg || 0) + (mc.fkSm || 0) + (mc.azSm || 0) + (mc.fkSri || 0) + (mc.azSri || 0) + (mc.marketing || 0);
                    const disp = Math.min(st.warehouseStock || 0, dem);

                    return (
                      <div key={i} className="p-8 border-2 border-slate-800 rounded-2xl break-after-page space-y-6">
                        <div className="flex justify-between items-center border-b border-slate-300 pb-4">
                          <div>
                            <span className="text-xs font-bold text-[#DC2C2B] uppercase">SINGLE PRODUCT DISPATCH TICKET</span>
                            <h2 className="text-2xl font-black text-slate-900 mt-1">{st.name}</h2>
                          </div>
                          <div className="text-right font-mono">
                            <div className="text-base font-bold text-slate-900">{st.modelCode}</div>
                            <div className="text-xs text-slate-500">{docSequence.docNumber}</div>
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-4 text-center">
                          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
                            <span className="text-[11px] font-bold text-slate-500 uppercase block">Warehouse Stock</span>
                            <span className="text-2xl font-black text-slate-900 font-mono">{st.warehouseStock || 0}</span>
                          </div>
                          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
                            <span className="text-[11px] font-bold text-slate-500 uppercase block">Demand Allocation</span>
                            <span className="text-2xl font-black text-amber-700 font-mono">{dem}</span>
                          </div>
                          <div className="bg-emerald-50 p-4 rounded-xl border border-emerald-200">
                            <span className="text-[11px] font-bold text-emerald-700 uppercase block">Dispatched Qty</span>
                            <span className="text-2xl font-black text-emerald-800 font-mono">{disp}</span>
                          </div>
                        </div>

                        <div className="border border-slate-200 rounded-xl p-4 text-xs space-y-2">
                          <div className="font-bold text-slate-800 uppercase text-[10px]">Multichannel Breakdown:</div>
                          <div className="grid grid-cols-4 gap-2 font-mono">
                            <div>FK-TSMG: <strong>{mc.fkTsmg || 0}</strong></div>
                            <div>AZ-TSMG: <strong>{mc.azTsmg || 0}</strong></div>
                            <div>FK-SM: <strong>{mc.fkSm || 0}</strong></div>
                            <div>AZ-SM: <strong>{mc.azSm || 0}</strong></div>
                            <div>FK-SRI: <strong>{mc.fkSri || 0}</strong></div>
                            <div>AZ-SRI: <strong>{mc.azSri || 0}</strong></div>
                            <div>Marketing: <strong>{mc.marketing || 0}</strong></div>
                          </div>
                        </div>

                        <div className="flex justify-between pt-6 border-t border-slate-300 text-xs text-slate-600">
                          <div>Carrier Acceptance: __________________</div>
                          <div>Warehouse Officer: __________________</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default FlipkartInventory;
