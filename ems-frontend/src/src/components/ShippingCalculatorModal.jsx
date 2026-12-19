import React, { useState, useEffect, useRef } from 'react';
import {
  Calculator,
  X,
  Truck,
  MapPin,
  Package,
  Weight,
  Maximize2,
  Clock,
  Star,
  Copy,
  Check,
  Share2,
  AlertCircle,
  RotateCcw,
  Search,
  Sparkles,
  ArrowRight,
  ShieldCheck,
  ChevronDown
} from 'lucide-react';
import API from '../services/api';

const STOVE_PRESETS = [
  // --- Rocket Stoves M1 to M10 ---
  {
    id: 'TSMG_RS_M1',
    code: 'TSMG RS M1',
    name: 'L - SHAPE ROCKET STOVE ECO MODEL (WITHOUT FAN)',
    price: 4000,
    inches: '12" × 6" × 16"',
    lengthCm: 30.5,
    breadthCm: 15.2,
    heightCm: 40.6,
    weightKg: 3,
    badge: 'Eco Model'
  },
  {
    id: 'TSMG_RS_M2',
    code: 'TSMG RS M2',
    name: 'L Shape Rocket Stove Turbo Model (With Square Type Fan)',
    price: 5250,
    inches: '12" × 6" × 16"',
    lengthCm: 30.5,
    breadthCm: 15.2,
    heightCm: 40.6,
    weightKg: 10,
    badge: 'Turbo Fan'
  },
  {
    id: 'TSMG_RS_M3',
    code: 'TSMG RS M3',
    name: 'Normal Stove Eco Model (Without Fan)',
    price: 3500,
    inches: '10" × 10" × 12"',
    lengthCm: 25.4,
    breadthCm: 25.4,
    heightCm: 30.5,
    weightKg: 8,
    badge: 'Normal Eco'
  },
  {
    id: 'TSMG_RS_M4',
    code: 'TSMG RS M4',
    name: '6" Double Layer Turbo Model (Without Frame)',
    price: 9000,
    inches: '10" × 10" × 12"',
    lengthCm: 25.4,
    breadthCm: 25.4,
    heightCm: 30.5,
    weightKg: 14,
    badge: '6" Turbo'
  },
  {
    id: 'TSMG_RS_M5_SINGLE',
    code: 'TSMG RS M5 (Single)',
    name: '6" Single Layer Turbo Model',
    price: 8500,
    inches: '12" × 12" × 12"',
    lengthCm: 30.5,
    breadthCm: 30.5,
    heightCm: 30.5,
    weightKg: 16,
    badge: 'Single Layer'
  },
  {
    id: 'TSMG_RS_M5',
    code: 'TSMG RS M5 (Frame)',
    name: '6" Double Layer Turbo Model (With Frame)',
    price: 10000,
    inches: '12" × 12" × 12"',
    lengthCm: 30.5,
    breadthCm: 30.5,
    heightCm: 30.5,
    weightKg: 20,
    badge: '6" With Frame'
  },
  {
    id: 'TSMG_RS_M6',
    code: 'TSMG RS M6',
    name: '6" Single Layer Dual Turbo Model',
    price: 12500,
    inches: '24" × 12" × 12"',
    lengthCm: 61.0,
    breadthCm: 30.5,
    heightCm: 30.5,
    weightKg: 22,
    badge: 'Dual Turbo'
  },
  {
    id: 'TSMG_RS_M7',
    code: 'TSMG RS M7',
    name: '8" Double Layer Turbo Model',
    price: 17100,
    inches: '14" × 14" × 16"',
    lengthCm: 35.6,
    breadthCm: 35.6,
    heightCm: 40.6,
    weightKg: 27,
    badge: '8" Heavy'
  },
  {
    id: 'TSMG_RS_M8',
    code: 'TSMG RS M8',
    name: '10" Double Layer Turbo Model',
    price: 21700,
    inches: '16" × 16" × 16"',
    lengthCm: 40.6,
    breadthCm: 40.6,
    heightCm: 40.6,
    weightKg: 33,
    badge: '10" Commercial'
  },
  {
    id: 'TSMG_RS_M9',
    code: 'TSMG RS M9',
    name: '12" Double Layer Turbo Model',
    price: 28500,
    inches: '18" × 18" × 20"',
    lengthCm: 45.7,
    breadthCm: 45.7,
    heightCm: 50.8,
    weightKg: 37,
    badge: '12" Jumbo'
  },
  {
    id: 'TSMG_RS_M10',
    code: 'TSMG RS M10',
    name: '8" & 10" Single Layer Dual Stove Turbo Model',
    price: 30499,
    inches: '36" × 16" × 16"',
    lengthCm: 91.4,
    breadthCm: 40.6,
    heightCm: 40.6,
    weightKg: 42,
    badge: 'Dual Station'
  },

  // --- Commercial Dosa Tawas ---
  {
    id: 'DOSA_2_2',
    code: '2/2 Dosa Tawa',
    name: '2/2 Dosa Tawa Suitable for High-Volume Commercial Cooking',
    price: 28000,
    inches: '24" × 24" × 12"',
    lengthCm: 61.0,
    breadthCm: 61.0,
    heightCm: 30.5,
    weightKg: 35,
    badge: 'Commercial Tawa'
  },
  {
    id: 'DOSA_2_3',
    code: '2/3 Dosa Tawa',
    name: '2/3 Dosa Tawa – Suitable for Commercial Cooking',
    price: 32000,
    inches: '24" × 36" × 12"',
    lengthCm: 61.0,
    breadthCm: 91.4,
    heightCm: 30.5,
    weightKg: 45,
    badge: 'Commercial Tawa'
  },
  {
    id: 'DOSA_2_4',
    code: '2/4 Dosa Tawa',
    name: '2/4 Dosa Tawa – Suitable for Commercial Cooking',
    price: 38000,
    inches: '24" × 48" × 12"',
    lengthCm: 61.0,
    breadthCm: 121.9,
    heightCm: 30.5,
    weightKg: 55,
    badge: 'Commercial Tawa'
  },
  {
    id: 'DOSA_2_5_5',
    code: '2.5/5 Dosa Tawa',
    name: '2 1/5 / 5 Dosa Tawa – Suitable for High-Volume Commercial Cooking',
    price: 42000,
    inches: '30" × 60" × 12"',
    lengthCm: 76.2,
    breadthCm: 152.4,
    heightCm: 30.5,
    weightKg: 70,
    badge: 'Heavy Commercial'
  }
];

const ShippingCalculatorModal = ({ isOpen, onClose, initialStoveId = null }) => {
  const [selectedStoveId, setSelectedStoveId] = useState(initialStoveId || 'TSMG_RS_M1');
  const [isCustomDimensions, setIsCustomDimensions] = useState(false);
  
  // Package specs
  const [weightKg, setWeightKg] = useState(3);
  const [lengthCm, setLengthCm] = useState(30.5);
  const [breadthCm, setBreadthCm] = useState(15.2);
  const [heightCm, setHeightCm] = useState(40.6);
  const [isCod, setIsCod] = useState(false);
  const [shipmentValue, setShipmentValue] = useState(3600);

  // Pincode & Location
  const [pickupPincode, setPickupPincode] = useState('636005');
  const [deliveryQuery, setDeliveryQuery] = useState('');
  const [deliveryPincode, setDeliveryPincode] = useState('');
  const [locationLabel, setLocationLabel] = useState('');
  
  // Autocomplete suggestions
  const [suggestions, setSuggestions] = useState([]);
  const [isSearchingLocation, setIsSearchingLocation] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);

  // Calculation state
  const [isCalculating, setIsCalculating] = useState(false);
  const [calculationResult, setCalculationResult] = useState(null);
  const [calcError, setCalcError] = useState('');
  const [copied, setCopied] = useState(false);
  const [showAllCouriers, setShowAllCouriers] = useState(false);

  const searchDebounceRef = useRef(null);

  // Initialize selected stove
  useEffect(() => {
    if (initialStoveId) {
      applyStovePreset(initialStoveId);
    } else {
      applyStovePreset('TSMG_RS_M1');
    }
  }, [initialStoveId]);

  const applyStovePreset = (stoveId) => {
    setSelectedStoveId(stoveId);
    if (stoveId === 'CUSTOM') {
      setIsCustomDimensions(true);
      return;
    }
    setIsCustomDimensions(false);
    const preset = STOVE_PRESETS.find(s => s.id === stoveId);
    if (preset) {
      setWeightKg(preset.weightKg);
      setLengthCm(preset.lengthCm);
      setBreadthCm(preset.breadthCm);
      setHeightCm(preset.heightCm);
      if (preset.price) {
        setShipmentValue(Math.round(preset.price * 0.90));
      }
    }
  };

  // Convert Inches to CM helpers if editing custom
  const handleInchInput = (field, inches) => {
    const val = parseFloat(inches) || 0;
    const cm = Math.round(val * 2.54 * 10) / 10;
    if (field === 'length') setLengthCm(cm);
    if (field === 'breadth') setBreadthCm(cm);
    if (field === 'height') setHeightCm(cm);
  };

  // Location / Pincode typing & autocomplete
  const handleLocationChange = (e) => {
    const val = e.target.value;
    setDeliveryQuery(val);
    setCalcError('');

    // If 6 digit pincode entered directly
    if (/^\d{6}$/.test(val.trim())) {
      setDeliveryPincode(val.trim());
      setLocationLabel(`Pincode: ${val.trim()}`);
      setShowDropdown(false);
      triggerCalculation(val.trim());
      return;
    }

    if (val.trim().length >= 2) {
      if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
      searchDebounceRef.current = setTimeout(async () => {
        setIsSearchingLocation(true);
        try {
          const res = await API.get(`/shipping/lookup?q=${encodeURIComponent(val.trim())}`);
          if (res.data?.success && Array.isArray(res.data?.data)) {
            setSuggestions(res.data.data);
            setShowDropdown(true);
          }
        } catch (err) {
          // ignore
        } finally {
          setIsSearchingLocation(false);
        }
      }, 250);
    } else {
      setSuggestions([]);
      setShowDropdown(false);
    }
  };

  const handleSelectSuggestion = (item) => {
    setDeliveryPincode(item.pincode);
    setDeliveryQuery(`${item.name} (${item.pincode})`);
    setLocationLabel(`${item.name}, ${item.district}, ${item.state}`);
    setShowDropdown(false);
    triggerCalculation(item.pincode);
  };

  // Trigger Calculation
  const triggerCalculation = async (pincodeOverride = null) => {
    const targetPincode = pincodeOverride || deliveryPincode || deliveryQuery.trim();
    if (!targetPincode || !/^\d{6}$/.test(targetPincode)) {
      setCalcError('Please enter a valid 6-digit delivery pincode or select a location.');
      return;
    }

    setIsCalculating(true);
    setCalcError('');
    setCalculationResult(null);

    try {
      const payload = {
        pickupPincode: pickupPincode || '636005',
        deliveryPincode: targetPincode,
        weight: weightKg,
        length: lengthCm,
        breadth: breadthCm,
        height: heightCm,
        isCod: isCod,
        declaredValue: parseFloat(shipmentValue) || 2000,
        stoveModelId: selectedStoveId !== 'CUSTOM' ? selectedStoveId : null
      };

      const res = await API.post('/shipping/calculate', payload);
      if (res.data?.success) {
        setCalculationResult(res.data);
      } else {
        setCalcError(res.data?.message || 'Courier serviceability check failed for this route.');
      }
    } catch (err) {
      setCalcError(err.response?.data?.message || err.message || 'Error connecting to Shiprocket API.');
    } finally {
      setIsCalculating(false);
    }
  };

  // Copy Quote for Telecaller
  const handleCopyQuote = (courier) => {
    const activeStove = STOVE_PRESETS.find(s => s.id === selectedStoveId);
    const stoveTitle = activeStove ? activeStove.code : 'Custom Stove Package';
    const destination = locationLabel || `Pincode ${deliveryPincode}`;

    const quoteText = `🚚 *Delivery Quote - THE SM GROUPS*
📦 *Model:* ${stoveTitle} (${weightKg} kg)
📍 *Delivery Destination:* ${destination}
⚖️ *Chargeable Weight:* ${calculationResult?.chargeableWeight || weightKg} kg
⚡ *Delivery Partner:* ${courier.name}
💰 *Shipping Charge:* ₹${courier.rate}/-
⏱️ *Estimated Delivery:* ${courier.etd}
💳 *Payment Mode:* ${isCod ? 'Cash on Delivery (COD)' : 'Prepaid Online'}

📞 *Support Helpline:* +91 94876 27000
🌐 *Official Website:* https://sritechengg.in/`;

    navigator.clipboard.writeText(quoteText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  // Share via WhatsApp
  const handleWhatsAppQuote = (courier) => {
    const activeStove = STOVE_PRESETS.find(s => s.id === selectedStoveId);
    const stoveTitle = activeStove ? activeStove.code : 'Custom Stove Package';
    const destination = locationLabel || `Pincode ${deliveryPincode}`;

    const quoteText = `🚚 *Delivery Charge Quote - THE SM GROUPS*
📦 *Model:* ${stoveTitle} (${weightKg} kg)
📍 *Destination:* ${destination}
⚡ *Courier Partner:* ${courier.name}
💰 *Delivery Charge:* ₹${courier.rate}/-
⏱️ *Estimated Delivery:* ${courier.etd}
💳 *Payment:* ${isCod ? 'Cash on Delivery' : 'Prepaid'}

🌐 Website: https://sritechengg.in/`;

    const phone = window.prompt('Enter customer WhatsApp number (optional - leave blank to select chat):', '');
    const cleanPhone = phone ? phone.replace(/\D/g, '') : '';
    const url = cleanPhone 
      ? `https://api.whatsapp.com/send?phone=91${cleanPhone.slice(-10)}&text=${encodeURIComponent(quoteText)}`
      : `https://api.whatsapp.com/send?text=${encodeURIComponent(quoteText)}`;
    window.open(url, '_blank');
  };

  // Reset form
  const handleReset = () => {
    setDeliveryQuery('');
    setDeliveryPincode('');
    setLocationLabel('');
    setCalculationResult(null);
    setCalcError('');
    applyStovePreset('TSMG_RS_M1');
  };

  if (!isOpen) return null;

  const volumetricWeight = Math.round(((lengthCm * breadthCm * heightCm) / 5000) * 100) / 100;
  const chargeableWeight = Math.max(weightKg, volumetricWeight);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
      <div className="relative w-full max-w-3xl max-h-[92vh] flex flex-col bg-white rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-100 overflow-hidden">
        
        {/* Modal Header */}
        <div className="flex items-center justify-between px-5 py-4 bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 text-white border-b border-slate-700">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-red-600/90 text-white rounded-xl shadow-md flex items-center justify-center">
              <Calculator className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base sm:text-lg font-black tracking-tight text-white">
                  Shiprocket Instant Delivery Calculator
                </h3>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                  Live API
                </span>
              </div>
              <p className="text-xs text-slate-300 font-medium">
                Instant delivery charges & Top 3 courier quotes for customer telecalling
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl transition"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          
          {/* Section 1: Stove Catalogue Preset Selector */}
          <div className="bg-slate-50/80 rounded-2xl p-4 border border-slate-200/80">
            <div className="flex items-center justify-between mb-3">
              <label className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-2">
                <Package className="w-4 h-4 text-red-600" />
                Select Stove Model (Auto-Fills Dimensions & Weight)
              </label>
              {selectedStoveId !== 'CUSTOM' && (
                <span className="text-[11px] font-semibold text-slate-500 bg-white px-2.5 py-0.5 rounded-lg border border-slate-200">
                  Inch to CM auto-converted
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {STOVE_PRESETS.map((stove) => {
                const isSelected = selectedStoveId === stove.id;
                return (
                  <button
                    key={stove.id}
                    type="button"
                    onClick={() => applyStovePreset(stove.id)}
                    className={`text-left p-2.5 rounded-xl border transition-all text-xs flex flex-col justify-between ${
                      isSelected
                        ? 'bg-red-50 border-red-500 shadow-sm ring-1 ring-red-400'
                        : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span className={`font-black tracking-tight ${isSelected ? 'text-red-700' : 'text-slate-800'}`}>
                        {stove.code}
                      </span>
                      <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${
                        isSelected ? 'bg-red-600 text-white' : 'bg-slate-100 text-slate-600'
                      }`}>
                        {stove.weightKg} kg
                      </span>
                    </div>
                    <div className="mt-1 text-[11px] text-slate-500 truncate" title={stove.name}>
                      {stove.name}
                    </div>
                    <div className="mt-1.5 text-[10px] text-slate-400 font-mono">
                      📐 {stove.inches}
                    </div>
                  </button>
                );
              })}

              {/* Custom Dimensions Button */}
              <button
                type="button"
                onClick={() => applyStovePreset('CUSTOM')}
                className={`text-left p-2.5 rounded-xl border transition-all text-xs flex flex-col justify-between ${
                  selectedStoveId === 'CUSTOM'
                    ? 'bg-red-50 border-red-500 shadow-sm ring-1 ring-red-400'
                    : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between w-full">
                  <span className={`font-black tracking-tight ${selectedStoveId === 'CUSTOM' ? 'text-red-700' : 'text-slate-800'}`}>
                    Custom Package
                  </span>
                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                    Manual
                  </span>
                </div>
                <div className="mt-1 text-[11px] text-slate-500">
                  Custom size & weight
                </div>
                <div className="mt-1.5 text-[10px] text-slate-400 font-mono">
                  ✏️ Enter manually
                </div>
              </button>
            </div>

            {/* Dimension & Weight Quick Inputs */}
            <div className="mt-3.5 pt-3.5 border-t border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div>
                <label className="text-[11px] font-bold text-slate-600 block mb-1">
                  Actual Weight (KG)
                </label>
                <div className="relative">
                  <input
                    type="number"
                    step="0.5"
                    min="0.5"
                    value={weightKg}
                    onChange={(e) => setWeightKg(parseFloat(e.target.value) || 0.5)}
                    className="w-full pl-2.5 pr-8 py-1.5 rounded-lg border border-slate-300 font-bold text-slate-800 focus:outline-none focus:border-red-500"
                  />
                  <span className="absolute right-2.5 top-1.5 text-[11px] font-semibold text-slate-400">kg</span>
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-600 block mb-1">
                  Length (CM)
                </label>
                <div className="relative">
                  <input
                    type="number"
                    step="0.1"
                    min="1"
                    value={lengthCm}
                    onChange={(e) => setLengthCm(parseFloat(e.target.value) || 1)}
                    className="w-full pl-2.5 pr-8 py-1.5 rounded-lg border border-slate-300 font-bold text-slate-800 focus:outline-none focus:border-red-500"
                  />
                  <span className="absolute right-2.5 top-1.5 text-[11px] font-semibold text-slate-400">cm</span>
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-600 block mb-1">
                  Breadth (CM)
                </label>
                <div className="relative">
                  <input
                    type="number"
                    step="0.1"
                    min="1"
                    value={breadthCm}
                    onChange={(e) => setBreadthCm(parseFloat(e.target.value) || 1)}
                    className="w-full pl-2.5 pr-8 py-1.5 rounded-lg border border-slate-300 font-bold text-slate-800 focus:outline-none focus:border-red-500"
                  />
                  <span className="absolute right-2.5 top-1.5 text-[11px] font-semibold text-slate-400">cm</span>
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-600 block mb-1">
                  Height (CM)
                </label>
                <div className="relative">
                  <input
                    type="number"
                    step="0.1"
                    min="1"
                    value={heightCm}
                    onChange={(e) => setHeightCm(parseFloat(e.target.value) || 1)}
                    className="w-full pl-2.5 pr-8 py-1.5 rounded-lg border border-slate-300 font-bold text-slate-800 focus:outline-none focus:border-red-500"
                  />
                  <span className="absolute right-2.5 top-1.5 text-[11px] font-semibold text-slate-400">cm</span>
                </div>
              </div>
            </div>

            {/* Volumetric Weight vs Chargeable Weight Info */}
            <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-500 bg-white/70 px-3 py-1.5 rounded-lg border border-slate-200">
              <span>Volumetric Weight: <strong className="text-slate-700">{volumetricWeight} kg</strong> (L×B×H/5000)</span>
              <span>Chargeable Weight: <strong className="text-red-600">{chargeableWeight} kg</strong></span>
            </div>
          </div>

          {/* Section 2: Pincode & Customer Location */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            
            {/* Origin / Pickup Pincode */}
            <div>
              <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5 mb-1.5">
                <MapPin className="w-4 h-4 text-emerald-600" />
                Pickup Pincode (Our Warehouse)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={6}
                  value={pickupPincode}
                  onChange={(e) => setPickupPincode(e.target.value.replace(/\D/g, ''))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono font-bold text-slate-800 focus:outline-none focus:border-red-500 text-sm"
                  placeholder="e.g. 636005"
                />
                <button
                  type="button"
                  onClick={() => setPickupPincode('636005')}
                  className="px-2.5 py-2 text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition whitespace-nowrap"
                  title="Reset to Salem Warehouse"
                >
                  Warehouse (636005)
                </button>
              </div>
              <p className="mt-1 text-[11px] text-slate-500">
                Warehouse: <strong>636005</strong> (Kandampatti, Suramangalam, Salem)
              </p>
            </div>

            {/* Delivery Location / Pincode with Autocomplete */}
            <div className="relative">
              <label className="text-xs font-bold text-slate-700 flex items-center justify-between mb-1.5">
                <span className="flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-red-600" />
                  Customer Delivery Location or Pincode
                </span>
                {isSearchingLocation && (
                  <span className="text-[10px] text-slate-400 animate-pulse">Searching...</span>
                )}
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={deliveryQuery}
                  onChange={handleLocationChange}
                  onFocus={() => {
                    if (suggestions.length > 0) setShowDropdown(true);
                  }}
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 font-medium text-slate-800 focus:outline-none focus:border-red-500 text-sm shadow-sm"
                  placeholder="Type city (e.g. Madurai) or 6-digit Pincode"
                />
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
              </div>

              {/* Autocomplete Dropdown */}
              {showDropdown && suggestions.length > 0 && (
                <div className="absolute left-0 right-0 top-full mt-1 bg-white rounded-xl shadow-xl border border-slate-200 z-50 max-h-56 overflow-y-auto divide-y divide-slate-100">
                  {suggestions.map((item, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleSelectSuggestion(item)}
                      className="w-full text-left px-3.5 py-2 hover:bg-red-50/70 transition flex items-center justify-between text-xs"
                    >
                      <div>
                        <div className="font-bold text-slate-800">{item.name}</div>
                        <div className="text-[11px] text-slate-500">{item.district}, {item.state}</div>
                      </div>
                      <span className="font-mono font-bold text-red-600 bg-red-50 px-2 py-0.5 rounded border border-red-200">
                        {item.pincode}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {locationLabel && (
                <p className="mt-1 text-[11px] text-emerald-700 font-medium truncate">
                  📍 Destination: <strong>{locationLabel}</strong>
                </p>
              )}
            </div>
          </div>

          {/* Section 3: Payment Type & Calculate Action Button */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="flex items-center gap-3">
              <span className="text-xs font-bold text-slate-700">Payment Type:</span>
              <div className="flex rounded-xl bg-slate-100 p-1 border border-slate-200 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => {
                    setIsCod(false);
                    if (deliveryPincode) triggerCalculation();
                  }}
                  className={`px-3 py-1 rounded-lg transition ${
                    !isCod ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Prepaid Online
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsCod(true);
                    if (deliveryPincode) triggerCalculation();
                  }}
                  className={`px-3 py-1 rounded-lg transition ${
                    isCod ? 'bg-white text-red-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Cash on Delivery (COD)
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleReset}
                className="px-3 py-2 text-xs font-bold text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </button>

              <button
                type="button"
                onClick={() => triggerCalculation()}
                disabled={isCalculating}
                className="px-5 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-xl font-bold text-xs sm:text-sm shadow-lg shadow-red-600/30 transition flex items-center gap-2 disabled:opacity-50"
              >
                {isCalculating ? (
                  <>
                    <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                    Calculating Rates...
                  </>
                ) : (
                  <>
                    <Truck className="w-4 h-4" />
                    Calculate Instant Charge
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Error Banner */}
          {calcError && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{calcError}</span>
            </div>
          )}

          {/* Section 4: TOP 3 RECOMMENDED COURIER PARTNERS */}
          {calculationResult && calculationResult.topRecommended && (
            <div className="space-y-3 pt-2 border-t border-slate-200 animate-fade-in">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-black text-slate-900 flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-amber-500 fill-amber-400" />
                    Top 3 Recommended Courier Partners
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Route: <strong>{calculationResult.pickupPincode}</strong> → <strong>{calculationResult.deliveryPincode}</strong> ({calculationResult.chargeableWeight} kg chargeable)
                  </p>
                </div>

                {calculationResult.allCouriers?.length > 3 && (
                  <button
                    type="button"
                    onClick={() => setShowAllCouriers(!showAllCouriers)}
                    className="text-xs font-bold text-red-600 hover:text-red-700 flex items-center gap-1"
                  >
                    {showAllCouriers ? 'Show Top 3' : `View All (${calculationResult.allCouriers.length})`}
                    <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showAllCouriers ? 'rotate-180' : ''}`} />
                  </button>
                )}
              </div>

              {/* Cards Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {(showAllCouriers ? calculationResult.allCouriers : calculationResult.topRecommended).map((courier, idx) => {
                  const isTopRanked = idx === 0;
                  return (
                    <div
                      key={courier.id || idx}
                      className={`relative rounded-2xl p-4 border transition-all flex flex-col justify-between ${
                        isTopRanked
                          ? 'bg-gradient-to-b from-white to-emerald-50/40 border-emerald-300 shadow-md ring-1 ring-emerald-200'
                          : 'bg-white border-slate-200 shadow-sm hover:border-slate-300'
                      }`}
                    >
                      {courier.tag && (
                        <div className="absolute -top-2.5 right-3">
                          <span className={`text-[10px] font-black px-2 py-0.5 rounded-full shadow-sm text-white ${
                            courier.tag === 'Best Price' ? 'bg-emerald-600' :
                            courier.tag === 'Top Rated' ? 'bg-blue-600' : 'bg-purple-600'
                          }`}>
                            {courier.tag}
                          </span>
                        </div>
                      )}

                      <div>
                        {/* Courier Name & Brand */}
                        <div className="flex items-center gap-2 mb-1.5">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: courier.brand?.color || '#DC2626' }}
                          ></span>
                          <span className="font-black text-slate-900 text-xs sm:text-sm truncate">
                            {courier.name}
                          </span>
                        </div>

                        {/* Price */}
                        <div className="mt-2 mb-3">
                          <div className="text-2xl font-black text-slate-900 tracking-tight">
                            ₹{courier.rate}
                          </div>
                          <span className="text-[10px] font-semibold text-slate-500">
                            Estimated courier freight charge
                          </span>
                        </div>

                        {/* Meta details */}
                        <div className="space-y-1.5 text-xs text-slate-600 pt-2 border-t border-slate-100">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="flex items-center gap-1 text-slate-500">
                              <Clock className="w-3.5 h-3.5 text-slate-400" />
                              Estimated Delivery:
                            </span>
                            <span className="font-bold text-slate-800">{courier.etd}</span>
                          </div>

                          <div className="flex items-center justify-between text-[11px]">
                            <span className="flex items-center gap-1 text-slate-500">
                              <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-400" />
                              Partner Rating:
                            </span>
                            <span className="font-bold text-slate-800">{courier.rating || 4.0} / 5</span>
                          </div>

                          <div className="flex items-center justify-between text-[11px]">
                            <span className="text-slate-500">COD Supported:</span>
                            <span className={`font-bold ${courier.cod ? 'text-emerald-600' : 'text-slate-400'}`}>
                              {courier.cod ? '✓ Yes' : '✗ No'}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Quick Telecaller Action Button */}
                      <div className="mt-4 pt-3 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={() => handleCopyQuote(courier)}
                          className="w-full py-2 px-3 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                          title="Copy quote details"
                        >
                          {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                          {copied ? 'Quote Copied!' : 'Copy Delivery Quote'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

        </div>

        {/* Modal Footer */}
        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>Powered by official Shiprocket API v2 • Real-time rates</span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-xl font-bold transition"
          >
            Close
          </button>
        </div>

      </div>
    </div>
  );
};

export default ShippingCalculatorModal;
