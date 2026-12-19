import React, { useState, useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import {
  Calculator,
  Truck,
  MapPin,
  Package,
  Clock,
  Star,
  Copy,
  Check,
  AlertCircle,
  RotateCcw,
  Search,
  Sparkles,
  ShieldCheck,
  ChevronDown,
  ChevronUp,
  Calendar,
  Receipt,
  Edit3,
  ArrowRight,
  Info,
  CheckCircle2,
  Rocket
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

const CourierLogoBadge = ({ courierName = '' }) => {
  const n = courierName.toLowerCase();

  if (n.includes('amazon')) {
    return (
      <div className="w-24 h-10 rounded-lg bg-white border border-slate-200 px-2.5 flex items-center justify-center shrink-0">
        <svg viewBox="0 0 603 182" className="h-5 w-auto" fill="#221f1f">
          <path d="m 374.00642,142.18404 c -34.99948,25.79739 -85.72909,39.56123 -129.40634,39.56123 -61.24255,0 -116.37656,-22.65135 -158.08757,-60.32496 -3.2771,-2.96252 -0.34083,-6.9999 3.59171,-4.69283 45.01431,26.19064 100.67269,41.94697 158.16623,41.94697 38.774689,0 81.4295,-8.02237 120.6499,-24.67006 5.92501,-2.51683 10.87999,3.88009 5.08607,8.17965" fill="#ff9900" />
          <path d="m 388.55678,125.53635 c -4.45688,-5.71527 -29.57261,-2.70033 -40.84585,-1.36327 -3.43442,0.41947 -3.95874,-2.56925 -0.86517,-4.71905 20.00346,-14.07844 52.82696,-10.01483 56.65462,-5.2958 3.82764,4.74526 -0.99624,37.64741 -19.79373,53.35128 -2.88385,2.41195 -5.63662,1.12734 -4.35198,-2.07113 4.2209,-10.53917 13.68519,-34.16054 9.20211,-39.90203" fill="#ff9900" />
          <path d="M 348.49744,20.06598 V 6.38079 c 0,-2.07113 1.57301,-3.46062 3.46062,-3.46062 h 61.26875 c 1.96628,0 3.53929,1.41571 3.53929,3.46062 v 11.71893 c -0.0262,1.96626 -1.67788,4.53551 -4.61418,8.59912 l -31.74859,45.32893 c 11.79759,-0.28837 24.25059,1.46814 34.94706,7.49802 2.41195,1.36327 3.06737,3.35575 3.25089,5.32203 V 99.4506 c 0,1.99248 -2.20222,4.32576 -4.5093,3.1198 -18.84992,-9.88376 -43.887,-10.95865 -64.72939,0.10487 -2.12356,1.15354 -4.35199,-1.15354 -4.35199,-3.14602 V 85.66054 c 0,-2.22843 0.0262,-6.02989 2.25463,-9.41186 l 36.78224,-52.74829 h -32.01076 c -1.96626,0 -3.53927,-1.38948 -3.53927,-3.43441" />
          <path d="m 124.99883,105.45424 h -18.64017 c -1.78273,-0.13107 -3.19845,-1.46813 -3.32954,-3.17224 V 6.61676 c 0,-1.91383 1.59923,-3.43442 3.59171,-3.43442 h 17.38176 c 1.80898,0.0786 3.25089,1.46814 3.38199,3.19845 v 12.50545 h 0.34082 c 4.53551,-12.08598 13.05597,-17.7226 24.53896,-17.7226 11.66649,0 18.95477,5.63662 24.19814,17.7226 4.5093,-12.08598 14.76008,-17.7226 25.74495,-17.7226 7.81262,0 16.35931,3.22467 21.57646,10.46052 5.89879,8.04857 4.69281,19.74128 4.69281,29.99208 l -0.0262,60.37739 c 0,1.91383 -1.59923,3.46061 -3.59171,3.46061 h -18.61397 c -1.86138,-0.13107 -3.35574,-1.62543 -3.35574,-3.46061 V 51.29025 c 0,-4.03739 0.36702,-14.10466 -0.52434,-17.93233 -1.38949,-6.42311 -5.55797,-8.23209 -10.95865,-8.23209 -4.5093,0 -9.22833,3.01494 -11.14216,7.83885 -1.91383,4.8239 -1.73031,12.89867 -1.73031,18.32557 v 50.70338 c 0,1.91383 -1.59923,3.46061 -3.59171,3.46061 h -18.61395 c -1.88761,-0.13107 -3.35576,-1.62543 -3.35576,-3.46061 L 152.946,51.29025 c 0,-10.67025 1.75651,-26.37415 -11.48298,-26.37415 -13.39682,0 -12.87248,15.31063 -12.87248,26.37415 v 50.70338 c 0,1.91383 -1.59923,3.46061 -3.59171,3.46061" />
          <path d="m 469.51439,1.16364 c 27.65877,0 42.62858,23.75246 42.62858,53.95427 0,29.17934 -16.54284,52.32881 -42.62858,52.32881 -27.16066,0 -41.94697,-23.75246 -41.94697,-53.35127 0,-29.78234 14.96983,-52.93181 41.94697,-52.93181 m 0.15729,19.53156 c -13.73761,0 -14.60278,18.71881 -14.60278,30.38532 0,11.69271 -0.18352,36.65114 14.44549,36.65114 14.44548,0 15.12712,-20.13452 15.12712,-32.40403 0,-8.07477 -0.34082,-17.72257 -2.779,-25.3779 -2.09735,-6.65906 -6.26581,-9.25453 -12.19083,-9.25453" />
          <path d="M 548.00762,105.45424 H 529.4461 c -1.86141,-0.13107 -3.35577,-1.62543 -3.35577,-3.46061 l -0.0262,-95.69149 c 0.1573,-1.75653 1.7041,-3.1198 3.59171,-3.1198 h 17.27691 c 1.62543,0.0786 2.96249,1.17976 3.32954,2.67412 v 14.62899 h 0.3408 c 5.21717,-13.0822 12.53165,-19.32181 25.40412,-19.32181 8.36317,0 16.51662,3.01494 21.75999,11.27324 4.87633,7.65532 4.87633,20.5278 4.87633,29.78233 v 60.22011 c -0.20973,1.67786 -1.75653,3.01492 -3.59169,3.01492 h -18.69262 c -1.70411,-0.13107 -3.11982,-1.38948 -3.30332,-3.01492 V 50.47753 c 0,-10.46052 1.20597,-25.77117 -11.66651,-25.77117 -4.5355,0 -8.70399,3.04117 -10.77512,7.65532 -2.62167,5.84637 -2.96249,11.66651 -2.96249,18.11585 v 51.5161 c -0.0262,1.91383 -1.65166,3.46061 -3.64414,3.46061" />
          <path id="amz-a-letter" d="M 55.288261,59.75829 V 55.7209 c -13.475471,0 -27.711211,2.88385 -27.711211,18.77125 0,8.04857 4.16847,13.50169 11.32567,13.50169 5.24337,0 9.93618,-3.22467 12.8987,-8.46805 3.670341,-6.44935 3.486841,-12.50544 3.486841,-19.7675 m 18.79747,45.43378 c -1.23219,1.10111 -3.01495,1.17976 -4.40444,0.4457 -6.18716,-5.1385 -7.28828,-7.52423 -10.69647,-12.42678 -10.224571,10.4343 -17.460401,13.55409 -30.726141,13.55409 -15.67768,0 -27.89471,-9.67401 -27.89471,-29.04824 0,-15.12713 8.20587,-25.43035 19.87236,-30.46398 10.1197,-4.45688 24.25058,-5.24337 35.051931,-6.47556 v -2.41195 c 0,-4.43066 0.34082,-9.67403 -2.25465,-13.50167 -2.280881,-3.43442 -6.632861,-4.85013 -10.460531,-4.85013 -7.10475,0 -13.44924,3.64414 -14.99603,11.19459 -0.31461,1.67789 -1.5468,3.32955 -3.22467,3.4082 L 6.26276,32.67628 C 4.74218,32.33548 3.0643,31.10327 3.48377,28.76999 7.65225,6.85271 27.44596,0.24605 45.16856,0.24605 c 9.071011,0 20.921021,2.41195 28.078221,9.28076 9.07104,8.46804 8.20587,19.7675 8.20587,32.06321 v 29.04826 c 0,8.73022 3.61794,12.55786 7.02613,17.27691 1.20597,1.67786 1.46814,3.69656 -0.05244,4.95497 -3.80144,3.17225 -10.56538,9.07104 -14.28819,12.37436 l -0.05242,-0.0525" />
          <use href="#amz-a-letter" transform="translate(244.36719)" />
        </svg>
      </div>
    );
  }

  if (n.includes('dtdc')) {
    return (
      <div className="w-24 h-10 rounded-lg bg-white border border-slate-200 px-2 flex items-center justify-center shrink-0">
        <img
          src="https://commons.wikimedia.org/wiki/Special:FilePath/DTDC_logo.png?width=200"
          alt="DTDC"
          className="h-6 w-auto object-contain"
          onError={(e) => {
            e.currentTarget.style.display = 'none';
            e.currentTarget.nextSibling.style.display = 'inline-block';
          }}
        />
        <span className="hidden font-black text-sm text-[#D9232D] tracking-tight">DTDC</span>
      </div>
    );
  }

  if (n.includes('delhivery')) {
    return (
      <div className="w-24 h-10 rounded-lg bg-white border border-slate-200 px-2 flex items-center justify-center shrink-0">
        <img
          src="https://commons.wikimedia.org/wiki/Special:FilePath/Delhivery_Logo_(2019).png?width=220"
          alt="Delhivery"
          className="h-4 w-auto object-contain"
          onError={(e) => {
            e.currentTarget.style.display = 'none';
            e.currentTarget.nextSibling.style.display = 'inline-block';
          }}
        />
        <span className="hidden font-black text-xs tracking-wider text-slate-900">DELHIVERY</span>
      </div>
    );
  }

  if (n.includes('blue dart') || n.includes('bluedart')) {
    return (
      <div className="w-24 h-10 rounded-lg bg-white border border-slate-200 px-2 flex items-center justify-center shrink-0">
        <img
          src="https://commons.wikimedia.org/wiki/Special:FilePath/Blue_Dart_logo_transparent.png?width=220"
          alt="Blue Dart"
          className="h-5 w-auto object-contain"
          onError={(e) => {
            e.currentTarget.style.display = 'none';
            e.currentTarget.nextSibling.style.display = 'inline-block';
          }}
        />
        <span className="hidden font-black text-[11px] text-[#003399]">BLUE DART</span>
      </div>
    );
  }

  if (n.includes('ekart')) {
    return (
      <div className="w-24 h-10 rounded-lg bg-white border border-slate-200 px-2 flex items-center justify-center shrink-0">
        <span className="font-black text-sm italic text-[#2874F0]">
          ekart<span className="text-[#F59E0B]">.</span>
        </span>
      </div>
    );
  }

  return (
    <div className="w-12 h-10 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 flex items-center justify-center shrink-0">
      <Truck className="w-4 h-4" />
    </div>
  );
};

const ShippingCalculatorPage = () => {
  const location = useLocation();
  const searchParams = new URLSearchParams(location.search);
  const paramStoveId = searchParams.get('model');

  const [selectedStoveId, setSelectedStoveId] = useState(paramStoveId || 'TSMG_RS_M1');
  const [sriTechStoves, setSriTechStoves] = useState([]);

  useEffect(() => {
    let active = true;
    const loadSriTech = async () => {
      try {
        const res = await API.get(`/products/sritech-live?t=${Date.now()}`);
        if (active && Array.isArray(res.data?.products) && res.data.products.length > 0) {
          setSriTechStoves(res.data.products);
          return;
        }
      } catch {
        // Fallback to direct public SriTech API
      }
      try {
        const directRes = await fetch(`https://api.sritechengg.in/api/products?t=${Date.now()}`, { cache: 'no-store' });
        if (directRes.ok) {
          const raw = await directRes.json();
          const list = Array.isArray(raw) ? raw : Array.isArray(raw?.products) ? raw.products : [];
          if (active && list.length > 0) {
            setSriTechStoves(
              list.map((p) => ({
                externalId: p._id,
                sku: p.sku || '',
                name: p.name,
                sellingPrice: Number(String(p.price ?? 0).replace(/[^\d.]/g, '')) || 0,
                weight: p.stoveWeight || '',
                dimensions: p.dimensions || ''
              }))
            );
          }
        }
      } catch {
        // Non-fatal
      }
    };
    loadSriTech();
    return () => { active = false; };
  }, []);
  const [showCustomSpecs, setShowCustomSpecs] = useState(false);

  // Package specs
  const [weightKg, setWeightKg] = useState(3);
  const [lengthCm, setLengthCm] = useState(30.5);
  const [breadthCm, setBreadthCm] = useState(15.2);
  const [heightCm, setHeightCm] = useState(40.6);
  const [isCod, setIsCod] = useState(false);
  const [shipmentValue, setShipmentValue] = useState(3600); // Default: 4000 - 10% = 3600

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
  const [copiedId, setCopiedId] = useState(null);
  const [showAllCouriers, setShowAllCouriers] = useState(false);
  const [inlineWeight, setInlineWeight] = useState('3');
  const [inlineValue, setInlineValue] = useState('3600');

  const searchDebounceRef = useRef(null);

  useEffect(() => {
    setInlineWeight(String(calculationResult?.chargeableWeight ?? weightKg));
  }, [calculationResult?.chargeableWeight, weightKg]);

  useEffect(() => {
    setInlineValue(String(shipmentValue));
  }, [shipmentValue]);

  useEffect(() => {
    applyStovePreset(paramStoveId || 'TSMG_RS_M1');
  }, [paramStoveId]);

  const applyStovePreset = (stoveId, shouldAutoCalc = false) => {
    setSelectedStoveId(stoveId);
    if (stoveId === 'CUSTOM') {
      setShowCustomSpecs(true);
      return;
    }
    if (stoveId.startsWith('SRITECH_')) {
      const extId = stoveId.replace('SRITECH_', '');
      const liveItem = sriTechStoves.find((p) => (p.externalId || p.sku || p.name) === extId);
      if (liveItem) {
        const w = parseFloat(String(liveItem.weight || '').replace(/[^\d.]/g, '')) || 15;
        const dims = String(liveItem.dimensions || '').split(/[x×*]/i).map((n) => parseFloat(n.trim())).filter((n) => !Number.isNaN(n) && n > 0);
        const l = dims[0] ? Math.round(dims[0] * 2.54) : 45;
        const b = dims[1] ? Math.round(dims[1] * 2.54) : 45;
        const h = dims[2] ? Math.round(dims[2] * 2.54) : 55;
        const val = liveItem.sellingPrice ? Math.round(liveItem.sellingPrice * 0.90) : shipmentValue;
        setWeightKg(w);
        setLengthCm(l);
        setBreadthCm(b);
        setHeightCm(h);
        if (liveItem.sellingPrice) setShipmentValue(val);
        if (shouldAutoCalc && deliveryPincode && /^\d{6}$/.test(deliveryPincode)) {
          triggerCalculation(deliveryPincode, { weightKg: w, lengthCm: l, breadthCm: b, heightCm: h, shipmentValue: val });
        }
        return;
      }
    }
    const preset = STOVE_PRESETS.find(s => s.id === stoveId);
    if (preset) {
      const newDeclaredValue = preset.price ? Math.round(preset.price * 0.90) : shipmentValue;
      setWeightKg(preset.weightKg);
      setLengthCm(preset.lengthCm);
      setBreadthCm(preset.breadthCm);
      setHeightCm(preset.heightCm);
      if (preset.price) {
        setShipmentValue(newDeclaredValue);
      }

      if (shouldAutoCalc && deliveryPincode && /^\d{6}$/.test(deliveryPincode)) {
        triggerCalculation(deliveryPincode, {
          weight: preset.weightKg,
          length: preset.lengthCm,
          breadth: preset.breadthCm,
          height: preset.heightCm,
          declaredValue: newDeclaredValue,
          stoveModelId: stoveId
        });
      }
    }
  };

  // Location / Pincode typing & autocomplete
  const handleLocationChange = (e) => {
    const val = e.target.value;
    setDeliveryQuery(val);
    setCalcError('');

    // If direct 6 digits entered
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
  const triggerCalculation = async (pincodeOverride = null, overrides = {}) => {
    const targetPincode = pincodeOverride || deliveryPincode || deliveryQuery.trim();
    if (!targetPincode || !/^\d{6}$/.test(targetPincode)) {
      setCalcError('Please enter a valid 6-digit delivery pincode or select customer location.');
      return;
    }

    setIsCalculating(true);
    setCalcError('');
    setCalculationResult(null);

    try {
      const activeModelId = overrides.stoveModelId !== undefined ? overrides.stoveModelId : selectedStoveId;
      const payload = {
        pickupPincode: overrides.pickupPincode ?? (pickupPincode || '636005'),
        deliveryPincode: targetPincode,
        weight: overrides.weight ?? weightKg,
        length: overrides.length ?? lengthCm,
        breadth: overrides.breadth ?? breadthCm,
        height: overrides.height ?? heightCm,
        isCod: overrides.isCod !== undefined ? overrides.isCod : isCod,
        declaredValue: overrides.declaredValue ?? (parseFloat(shipmentValue) || 2000),
        stoveModelId: activeModelId !== 'CUSTOM' ? activeModelId : null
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
💵 *Product Price:* ₹${activeStove?.price ? activeStove.price.toLocaleString('en-IN') : 'N/A'}/-
🛡️ *Shipment Value (Less 10%):* ₹${Number(shipmentValue).toLocaleString('en-IN')}/-
📅 *Estimated Delivery Date:* ${courier.etd}
⏱️ *Transit Time:* ${courier.estimatedDeliveryDays || '2-4'} Days
💳 *Payment Mode:* ${isCod ? 'Cash on Delivery (COD)' : 'Prepaid Online'}

📞 *Support Helpline:* +91 94876 27000
🌐 *Official Website:* https://sritechengg.in/`;

    navigator.clipboard.writeText(quoteText);
    setCopiedId(courier.id);
    setTimeout(() => setCopiedId(null), 2500);
  };

  const handleReset = () => {
    setDeliveryQuery('');
    setDeliveryPincode('');
    setLocationLabel('');
    setCalculationResult(null);
    setCalcError('');
    applyStovePreset('TSMG_RS_M1');
  };

  const volumetricWeight = Math.round(((lengthCm * breadthCm * heightCm) / 5000) * 100) / 100;
  const chargeableWeight = Math.max(weightKg, volumetricWeight);
  const currentStove = STOVE_PRESETS.find(s => s.id === selectedStoveId);

  const QUICK_CITIES = [
    { name: 'Chennai', pincode: '600001', district: 'Chennai', state: 'Tamil Nadu' },
    { name: 'Coimbatore', pincode: '641001', district: 'Coimbatore', state: 'Tamil Nadu' },
    { name: 'Madurai', pincode: '625001', district: 'Madurai', state: 'Tamil Nadu' },
    { name: 'Trichy', pincode: '620001', district: 'Tiruchirappalli', state: 'Tamil Nadu' },
    { name: 'Erode', pincode: '638001', district: 'Erode', state: 'Tamil Nadu' },
    { name: 'Tiruppur', pincode: '641601', district: 'Tiruppur', state: 'Tamil Nadu' },
    { name: 'Vellore', pincode: '632001', district: 'Vellore', state: 'Tamil Nadu' },
    { name: 'Thanjavur', pincode: '613001', district: 'Thanjavur', state: 'Tamil Nadu' },
    { name: 'Tirunelveli', pincode: '627001', district: 'Tirunelveli', state: 'Tamil Nadu' },
    { name: 'Kozhikode (Kerala)', pincode: '673001', district: 'Kozhikode', state: 'Kerala' },
    { name: 'Kochi (Kerala)', pincode: '682001', district: 'Ernakulam', state: 'Kerala' },
    { name: 'Trivandrum (Kerala)', pincode: '695001', district: 'Thiruvananthapuram', state: 'Kerala' },
    { name: 'Bangalore', pincode: '560001', district: 'Bengaluru', state: 'Karnataka' },
    { name: 'Hyderabad', pincode: '500001', district: 'Hyderabad', state: 'Telangana' }
  ];

  return (
    <div className="space-y-4 animate-fade-in pb-16 lg:pb-0 lg:h-[calc(100vh-3rem)] lg:flex lg:flex-col lg:overflow-hidden">

      {/* Top Header Banner */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 shadow-xs shrink-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#5B3DF5] to-[#7C3AED] text-white flex items-center justify-center shadow-md shadow-indigo-500/25 shrink-0">
              <Rocket className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight">
                  Shiprocket Courier Calculator
                </h1>
              </div>
              <p className="text-xs text-slate-700 font-medium mt-0.5">
                Pick a product and enter customer city or pincode to get instant rate & delivery date.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            <span className="text-xs font-semibold text-slate-800 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-300 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-slate-700" />
              From: <strong className="text-slate-900">{pickupPincode} (Salem)</strong>
            </span>
          </div>
        </div>
      </div>

      {/* Main Split Layout: LEFT = Static 3-Step Form | RIGHT = Independently Scrollable Live Quotes */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:flex-1 lg:min-h-0 items-start">

        {/* =========================================================================
            LEFT COLUMN (5 Cols): Static 3-Step Input Form
           ========================================================================= */}
        <div className="lg:col-span-5 lg:h-full lg:overflow-y-auto lg:pr-1">
          <div className="bg-white border-2 border-slate-300 rounded-3xl p-5 shadow-xs space-y-5">

            {/* Step 1: Choose Product */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-black uppercase tracking-wider text-slate-800 flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-[#0B0A4B] text-white text-[11px] flex items-center justify-center font-bold">1</span>
                  Select Product
                </label>
                <button
                  type="button"
                  onClick={() => setShowCustomSpecs(!showCustomSpecs)}
                  className="text-[11px] text-indigo-600 hover:text-indigo-800 font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Edit3 className="w-3 h-3" />
                  {showCustomSpecs ? 'Hide Specs' : 'Edit Specs'}
                </button>
              </div>

              <div className="relative">
                <select
                  value={selectedStoveId}
                  onChange={(e) => applyStovePreset(e.target.value, true)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-bold text-slate-900 bg-slate-50/70 hover:bg-white focus:bg-white focus:outline-none focus:border-indigo-600 text-xs sm:text-sm cursor-pointer transition appearance-none pr-9"
                >
                  {sriTechStoves.length > 0 && (
                    <optgroup label="SriTech Live Catalog">
                      {sriTechStoves.map((p) => {
                        const key = p.externalId || p.sku || p.name;
                        return (
                          <option key={key} value={`SRITECH_${key}`}>
                            {p.name} — ₹{Number(p.sellingPrice || 0).toLocaleString('en-IN')}{p.weight ? ` (${p.weight})` : ''}
                          </option>
                        );
                      })}
                    </optgroup>
                  )}
                  <optgroup label="Rocket Stoves (M1 - M10)">
                    {STOVE_PRESETS.filter(s => s.id.startsWith('TSMG_')).map((stove) => (
                      <option key={stove.id} value={stove.id}>
                        {stove.code} — ₹{stove.price.toLocaleString('en-IN')} ({stove.weightKg} kg)
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Commercial Dosa Tawas">
                    {STOVE_PRESETS.filter(s => s.id.startsWith('DOSA_')).map((stove) => (
                      <option key={stove.id} value={stove.id}>
                        {stove.code} — ₹{stove.price.toLocaleString('en-IN')} ({stove.weightKg} kg)
                      </option>
                    ))}
                  </optgroup>
                  <option value="CUSTOM">⚙️ Custom Size & Weight</option>
                </select>
                <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-3 pointer-events-none" />
              </div>

              {/* Single Clean Summary Strip */}
              {currentStove && selectedStoveId !== 'CUSTOM' && (
                <div className="mt-2.5 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="text-slate-800 font-semibold truncate max-w-[230px]" title={currentStove.name}>
                    {currentStove.name}
                  </span>
                  <div className="flex items-center gap-1.5 font-bold shrink-0">
                    <span className="bg-white px-2 py-0.5 rounded-md border border-slate-300 text-slate-900">{weightKg} kg</span>
                    <span className="bg-white text-slate-900 px-2 py-0.5 rounded-md border border-slate-300">
                      Value: ₹{Number(shipmentValue).toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>
              )}

              {/* Collapsible Advanced / Edit Specs (Weight, CM, Pickup Pincode, Shipment Value) */}
              {(showCustomSpecs || selectedStoveId === 'CUSTOM') && (
                <div className="mt-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3 animate-fade-in">
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-700">
                    <span>Package & Warehouse Details</span>
                    <span className="text-slate-400 font-normal">Chargeable: <strong className="text-slate-800">{chargeableWeight} kg</strong></span>
                  </div>

                  <div className="grid grid-cols-4 gap-2">
                    <div>
                      <span className="text-[10px] font-bold text-slate-500 block mb-1">Weight (kg)</span>
                      <input
                        type="number"
                        step="0.5"
                        min="0.5"
                        value={weightKg}
                        onChange={(e) => setWeightKg(parseFloat(e.target.value) || 0.5)}
                        className="w-full px-2 py-1.5 rounded-lg border border-slate-300 font-bold text-slate-900 text-xs focus:outline-none focus:border-indigo-500 bg-white"
                      />
                    </div>
                    <div>
                      <span className="text-[10px] font-bold text-slate-500 block mb-1">L (cm)</span>
                      <input
                        type="number"
                        step="0.1"
                        min="1"
                        value={lengthCm}
                        onChange={(e) => setLengthCm(parseFloat(e.target.value) || 1)}
                        className="w-full px-2 py-1.5 rounded-lg border border-slate-300 font-bold text-slate-900 text-xs focus:outline-none focus:border-indigo-500 bg-white"
                      />
                    </div>
                    <div>
                      <span className="text-[10px] font-bold text-slate-500 block mb-1">B (cm)</span>
                      <input
                        type="number"
                        step="0.1"
                        min="1"
                        value={breadthCm}
                        onChange={(e) => setBreadthCm(parseFloat(e.target.value) || 1)}
                        className="w-full px-2 py-1.5 rounded-lg border border-slate-300 font-bold text-slate-900 text-xs focus:outline-none focus:border-indigo-500 bg-white"
                      />
                    </div>
                    <div>
                      <span className="text-[10px] font-bold text-slate-500 block mb-1">H (cm)</span>
                      <input
                        type="number"
                        step="0.1"
                        min="1"
                        value={heightCm}
                        onChange={(e) => setHeightCm(parseFloat(e.target.value) || 1)}
                        className="w-full px-2 py-1.5 rounded-lg border border-slate-300 font-bold text-slate-900 text-xs focus:outline-none focus:border-indigo-500 bg-white"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-200/70">
                    <div>
                      <span className="text-[10px] font-bold text-slate-500 block mb-1">Pickup Pincode</span>
                      <input
                        type="text"
                        maxLength={6}
                        value={pickupPincode}
                        onChange={(e) => setPickupPincode(e.target.value.replace(/\D/g, ''))}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono font-bold text-slate-900 text-xs focus:outline-none focus:border-indigo-500 bg-white"
                      />
                    </div>
                    <div>
                      <span className="text-[10px] font-bold text-slate-500 block mb-1">Shipment Value (₹ -10%)</span>
                      <input
                        type="number"
                        min="100"
                        step="50"
                        value={shipmentValue}
                        onChange={(e) => setShipmentValue(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-bold text-slate-900 text-xs focus:outline-none focus:border-indigo-500 bg-white"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Step 2: Customer City or Pincode */}
            <div className="pt-4 border-t border-slate-100 relative">
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-black uppercase tracking-wider text-slate-800 flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-[#0B0A4B] text-white text-[11px] flex items-center justify-center font-bold">2</span>
                  Customer City or Pincode
                </label>
                {isSearchingLocation && (
                  <span className="text-[10px] text-indigo-600 font-bold animate-pulse">Searching...</span>
                )}
              </div>

              <div className="relative">
                <input
                  type="text"
                  value={deliveryQuery}
                  onChange={handleLocationChange}
                  onFocus={() => {
                    if (suggestions.length > 0) setShowDropdown(true);
                  }}
                  className="w-full pl-9 pr-4 py-2.5 rounded-xl border border-slate-300 font-semibold text-slate-900 text-xs sm:text-sm focus:outline-none focus:border-indigo-600 bg-white"
                  placeholder="Type city (e.g. Madurai) or 6-digit pincode"
                />
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
              </div>

              {/* Autocomplete Dropdown */}
              {showDropdown && suggestions.length > 0 && (
                <div className="absolute left-0 right-0 top-[76px] bg-white rounded-2xl shadow-2xl border border-slate-200 z-50 max-h-56 overflow-y-auto divide-y divide-slate-100">
                  {suggestions.map((item, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleSelectSuggestion(item)}
                      className="w-full text-left px-3.5 py-2.5 hover:bg-indigo-50/70 transition flex items-center justify-between text-xs cursor-pointer"
                    >
                      <div>
                        <div className="font-bold text-slate-900">{item.name}</div>
                        <div className="text-[11px] text-slate-500">{item.district}, {item.state}</div>
                      </div>
                      <span className="font-mono font-bold text-[#0B0A4B] bg-indigo-50 px-2 py-0.5 rounded-lg border border-indigo-200 text-xs">
                        {item.pincode}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {/* Quick 1-Tap Popular Cities & Districts */}
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-bold text-slate-700 mr-0.5">Quick:</span>
                {QUICK_CITIES.map((city) => (
                  <button
                    key={city.pincode}
                    type="button"
                    onClick={() => handleSelectSuggestion(city)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${deliveryPincode === city.pincode
                      ? 'bg-[#0B0A4B] text-white border-[#0B0A4B]'
                      : 'bg-slate-50 hover:bg-slate-200 text-slate-900 border-slate-300'
                      }`}
                  >
                    {city.name}
                  </button>
                ))}
              </div>

              {locationLabel && (
                <div className="mt-2.5 text-xs text-slate-900 font-semibold bg-slate-100 px-3 py-1.5 rounded-xl border border-slate-300 flex items-center gap-1.5 truncate">
                  <CheckCircle2 className="w-3.5 h-3.5 text-slate-700 shrink-0" />
                  <span className="truncate">{locationLabel}</span>
                </div>
              )}
            </div>

            {/* Step 3: Payment Mode */}
            <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-2">
              <label className="text-xs font-black uppercase tracking-wider text-slate-800 flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-[#0B0A4B] text-white text-[11px] flex items-center justify-center font-bold">3</span>
                Payment
              </label>
              <div className="flex rounded-xl bg-slate-100 p-1 border border-slate-200 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => {
                    setIsCod(false);
                    if (deliveryPincode) triggerCalculation(deliveryPincode, { isCod: false });
                  }}
                  className={`px-3.5 py-1.5 rounded-lg transition cursor-pointer text-xs ${!isCod ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                    }`}
                >
                  Prepaid
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsCod(true);
                    if (deliveryPincode) triggerCalculation(deliveryPincode, { isCod: true });
                  }}
                  className={`px-3.5 py-1.5 rounded-lg transition cursor-pointer text-xs ${isCod ? 'bg-white text-red-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                    }`}
                >
                  COD
                </button>
              </div>
            </div>

            {/* Error Notification */}
            {calcError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span className="font-medium">{calcError}</span>
              </div>
            )}

            {/* Action Buttons */}
            <div className="pt-2 flex items-center gap-2">
              <button
                type="button"
                onClick={handleReset}
                className="px-3.5 py-2.5 text-xs font-bold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-xl transition flex items-center gap-1 cursor-pointer"
                title="Reset form"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </button>

              <button
                type="button"
                onClick={() => triggerCalculation()}
                disabled={isCalculating}
                className="flex-1 py-2.5 px-4 bg-[#0B0A4B] hover:bg-[#161475] text-white rounded-xl font-bold text-xs sm:text-sm shadow-md transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {isCalculating ? (
                  <>
                    <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                    <span>Checking Couriers...</span>
                  </>
                ) : (
                  <>
                    <Truck className="w-4 h-4 text-[#00F040]" />
                    <span>Check Rate & Delivery Date</span>
                  </>
                )}
              </button>
            </div>

          </div>
        </div>

        {/* =========================================================================
            RIGHT COLUMN (7 Cols): Independently Scrollable Results
           ========================================================================= */}
        <div className="lg:col-span-7 lg:h-full lg:overflow-y-auto lg:pr-1.5 space-y-4 lg:pb-16">

          {/* STATE 1: Empty / Waiting State (Super Clean & Calm) */}
          {!calculationResult && !isCalculating && (
            <div className="bg-white border-2 border-slate-300 rounded-3xl p-8 sm:p-12 shadow-xs text-center flex flex-col items-center justify-center min-h-[420px] space-y-3">
              <div className="w-16 h-16 rounded-2xl bg-indigo-50 text-[#0B0A4B] flex items-center justify-center">
                <Truck className="w-8 h-8 stroke-[1.75]" />
              </div>

              <div className="max-w-sm space-y-1.5">
                <h3 className="text-base sm:text-lg font-black text-slate-900 tracking-tight">
                  Enter Customer City or Pincode
                </h3>
                <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
                  Left side-la product select pannittu, customer city (or Quick button) click pannunga. Live courier charge & delivery date udane inga varum.
                </p>
              </div>
            </div>
          )}

          {/* STATE 2: Clean Matching Skeleton Loader */}
          {isCalculating && (
            <div className="bg-slate-100/80 border-2 border-slate-300 rounded-3xl p-4 space-y-4 animate-fade-in">
              
              {/* Top Live Checking Strip */}
              <div className="bg-white border border-slate-200 px-4 py-3 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shadow-2xs">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-[#0B0A4B] flex items-center justify-center shrink-0">
                    <span className="w-4 h-4 border-2 border-[#00F040] border-t-transparent rounded-full animate-spin"></span>
                  </div>
                  <div>
                    <div className="text-xs sm:text-sm font-bold text-slate-900">
                      Checking Live Courier Rates...
                    </div>
                    <div className="text-[11px] text-slate-600 font-medium">
                      {pickupPincode || '636005'} → {locationLabel || deliveryPincode || 'Destination'} • {chargeableWeight} kg
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-600">
                  <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 animate-pulse">DTDC</span>
                  <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 animate-pulse">Delhivery</span>
                  <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 animate-pulse">Amazon</span>
                </div>
              </div>

              {/* Hero #1 Card Skeleton */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between px-1">
                  <div className="h-3 w-36 bg-slate-200 rounded animate-pulse"></div>
                  <div className="h-4 w-24 bg-slate-200 rounded-full animate-pulse"></div>
                </div>

                <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 animate-pulse">
                  <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
                    <div className="flex items-center gap-3">
                      <div className="w-24 h-10 bg-slate-200 rounded-lg shrink-0"></div>
                      <div className="space-y-2">
                        <div className="h-4 w-36 bg-slate-200 rounded"></div>
                        <div className="h-3 w-28 bg-slate-100 rounded"></div>
                      </div>
                    </div>
                    <div className="space-y-1.5 flex flex-col items-end">
                      <div className="h-7 w-20 bg-slate-200 rounded"></div>
                      <div className="h-2.5 w-14 bg-slate-100 rounded"></div>
                    </div>
                  </div>
                  <div className="h-10 w-full bg-slate-100 rounded-xl"></div>
                </div>
              </div>

              {/* Other Options 2-Col Skeleton */}
              <div className="space-y-2 pt-1">
                <div className="h-3 w-40 bg-slate-200 rounded mx-1 animate-pulse"></div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 animate-pulse">
                  {[1, 2].map((item) => (
                    <div key={item} className="bg-white border border-slate-200 rounded-2xl p-3.5 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-2">
                          <div className="w-24 h-10 bg-slate-200 rounded-lg"></div>
                          <div className="h-4 w-28 bg-slate-200 rounded"></div>
                          <div className="h-3 w-24 bg-slate-100 rounded"></div>
                        </div>
                        <div className="space-y-1 flex flex-col items-end">
                          <div className="h-5 w-16 bg-slate-200 rounded"></div>
                          <div className="h-2.5 w-10 bg-slate-100 rounded"></div>
                        </div>
                      </div>
                      <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                        <div className="h-3.5 w-24 bg-slate-100 rounded"></div>
                        <div className="h-5 w-12 bg-slate-100 rounded"></div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

            </div>
          )}

          {/* STATE 3: Calculation Results Loaded */}
          {calculationResult && calculationResult.topRecommended && (() => {
            const cleanTop = (calculationResult.topRecommended || [])
              .filter(c => !(c.name || '').toLowerCase().includes('xpress'));
            const cleanAll = (calculationResult.allCouriers || [])
              .filter(c => !(c.name || '').toLowerCase().includes('xpress'));

            const primaryCourier = cleanTop[0] || cleanAll[0];
            const otherCouriers = showAllCouriers
              ? cleanAll.filter(c => c.id !== primaryCourier?.id)
              : cleanTop.slice(1);
            const isPrimaryDtdc = primaryCourier?.tag?.includes('DTDC') || primaryCourier?.name?.toLowerCase().includes('dtdc');

            return (
              <div className="bg-slate-100/80 border-2 border-slate-300 rounded-3xl p-4 space-y-4 animate-fade-in">

                {/* Route Summary Strip */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white border border-slate-200 px-4 py-2.5 rounded-2xl shadow-2xs">
                  <div className="min-w-0">
                    <div className="text-[10px] uppercase tracking-wider text-slate-700 font-extrabold">
                      Route
                    </div>
                    <div className="text-xs sm:text-sm font-bold text-slate-900 flex items-center gap-1.5 truncate">
                      <span>{calculationResult.pickupPincode}</span>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                      <span className="truncate">{locationLabel || calculationResult.deliveryPincode}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 text-[11px] font-bold text-slate-800">
                    <label
                      className="bg-slate-50 hover:bg-white focus-within:bg-white focus-within:border-indigo-500 px-2.5 py-1 rounded-lg border border-slate-300 flex items-center gap-1 cursor-text transition-colors"
                      title="Click to edit weight (kg) and press Enter"
                    >
                      <input
                        type="number"
                        step="0.5"
                        min="0.5"
                        value={inlineWeight}
                        onChange={(e) => setInlineWeight(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.currentTarget.blur();
                          }
                        }}
                        onBlur={() => {
                          const parsed = parseFloat(inlineWeight);
                          if (!isNaN(parsed) && parsed >= 0.5) {
                            if (parsed !== Number(calculationResult.chargeableWeight) || parsed !== Number(weightKg)) {
                              setWeightKg(parsed);
                              triggerCalculation(deliveryPincode, { weight: parsed });
                            }
                          } else {
                            setInlineWeight(String(calculationResult.chargeableWeight ?? weightKg));
                          }
                        }}
                        className="w-11 bg-transparent font-bold text-slate-900 focus:outline-none text-right [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                      />
                      <span className="text-slate-600">kg</span>
                      <Edit3 className="w-2.5 h-2.5 text-slate-400 ml-0.5 shrink-0" />
                    </label>
                    <label
                      className="bg-slate-50 hover:bg-white focus-within:bg-white focus-within:border-indigo-500 px-2.5 py-1 rounded-lg border border-slate-300 flex items-center gap-1 cursor-text transition-colors"
                      title="Click to edit shipment value (₹) and press Enter"
                    >
                      <span className="text-slate-600">Value: ₹</span>
                      <input
                        type="number"
                        step="50"
                        min="100"
                        value={inlineValue}
                        onChange={(e) => setInlineValue(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.currentTarget.blur();
                          }
                        }}
                        onBlur={() => {
                          const parsed = parseFloat(inlineValue);
                          if (!isNaN(parsed) && parsed >= 100) {
                            if (parsed !== Number(shipmentValue)) {
                              setShipmentValue(parsed);
                              triggerCalculation(deliveryPincode, { declaredValue: parsed });
                            }
                          } else {
                            setInlineValue(String(shipmentValue));
                          }
                        }}
                        className="w-16 bg-transparent font-bold text-slate-900 focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                      />
                      <Edit3 className="w-2.5 h-2.5 text-slate-400 ml-0.5 shrink-0" />
                    </label>
                  </div>
                </div>

                {/* SECTION 1: Primary Recommended Option (Full Width Hero Card) */}
                {primaryCourier && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between px-1">
                      <span className="text-[11px] font-black uppercase tracking-wider text-slate-800">
                        Recommended Choice
                      </span>
                      {primaryCourier.tag && (
                        <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${isPrimaryDtdc ? 'bg-[#D9232D] text-white' : 'bg-slate-900 text-white'
                          }`}>
                          {primaryCourier.tag}
                        </span>
                      )}
                    </div>

                    <div className="bg-white border-2 border-slate-900 rounded-2xl p-4 shadow-sm">
                      <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
                        <div className="flex items-center gap-3 min-w-0">
                          <CourierLogoBadge courierName={primaryCourier.name} />
                          <div className="min-w-0">
                            <div className="font-black text-slate-900 text-base truncate">
                              {primaryCourier.name}
                            </div>
                            <div className="text-xs text-slate-700 font-medium mt-0.5">
                              Rating: <strong className="text-slate-900">{primaryCourier.rating || 4.0}/5</strong> • COD: <strong className="text-slate-900">{primaryCourier.cod ? 'Available' : 'Prepaid Only'}</strong>
                            </div>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <div className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight leading-none">
                            ₹{primaryCourier.rate}
                          </div>
                          <span className="text-[10px] text-slate-600 font-bold">
                            Freight Charge
                          </span>
                        </div>
                      </div>

                      <div className="pt-3">
                        <div className="flex items-center justify-between gap-2.5 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2">
                          <div className="flex items-center gap-2">
                            <Calendar className="w-4 h-4 text-slate-700 shrink-0" />
                            <span className="text-xs text-slate-700 font-semibold">Delivery by:</span>
                            <span className="text-sm sm:text-base font-black text-slate-900">{primaryCourier.etd}</span>
                          </div>
                          <span className="text-xs font-bold text-slate-800 bg-white px-2.5 py-0.5 rounded-lg border border-slate-300">
                            {primaryCourier.estimatedDeliveryDays || '2-4'} days
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* SECTION 2: Other Courier Options (Distinct 2-Column Grid) */}
                {otherCouriers.length > 0 && (
                  <div className="space-y-2 pt-1">
                    <div className="flex items-center justify-between px-1">
                      <span className="text-[11px] font-black uppercase tracking-wider text-slate-800">
                        Other Courier Options ({otherCouriers.length})
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {otherCouriers.map((courier, idx) => (
                        <div
                          key={courier.id || idx}
                          className="bg-white border border-slate-200 rounded-2xl p-3.5 flex flex-col justify-between gap-3 hover:border-slate-300 transition"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="space-y-2 min-w-0">
                              <CourierLogoBadge courierName={courier.name} />
                              <div>
                                <div className="font-bold text-slate-900 text-sm leading-snug truncate" title={courier.name}>
                                  {courier.name}
                                </div>
                                <div className="text-[11px] text-slate-700 font-medium mt-0.5">
                                  Rating: <strong className="text-slate-900">{courier.rating || 4.0}/5</strong> • {courier.tag || 'Standard'}
                                </div>
                              </div>
                            </div>

                            <div className="text-right shrink-0">
                              <div className="text-lg font-black text-slate-900 leading-none">
                                ₹{courier.rate}
                              </div>
                              <span className="text-[10px] text-slate-600 font-bold">Freight</span>
                            </div>
                          </div>

                          <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                            <div className="text-xs text-slate-900 font-bold flex items-center gap-1.5 min-w-0">
                              <Calendar className="w-3.5 h-3.5 text-slate-700 shrink-0" />
                              <span className="truncate">{courier.etd}</span>
                            </div>
                            <span className="text-[11px] font-bold text-slate-800 bg-slate-50 px-2 py-0.5 rounded-md border border-slate-300 shrink-0">
                              {courier.estimatedDeliveryDays || '2-4'} days
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Show All / Show Top 3 Toggle */}
                {calculationResult.allCouriers?.length > 3 && (
                  <div className="pt-1 text-center">
                    <button
                      type="button"
                      onClick={() => setShowAllCouriers(!showAllCouriers)}
                      className="text-xs font-bold text-slate-800 hover:text-slate-900 py-1.5 px-4 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 transition inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {showAllCouriers ? 'Show Top 3 Only' : `View All Couriers (${calculationResult.allCouriers.length})`}
                      <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showAllCouriers ? 'rotate-180' : ''}`} />
                    </button>
                  </div>
                )}

              </div>
            );
          })()}

          {/* Footer Info Strip */}
          <div className="bg-slate-50 border border-slate-300 rounded-2xl p-3.5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-700">
            <div className="flex items-center gap-2 font-medium">
              <ShieldCheck className="w-4 h-4 text-slate-700 shrink-0" />
              <span>Real-time rates via official Shiprocket API v2</span>
            </div>
            <div className="font-bold text-slate-800">
              The SM Groups
            </div>
          </div>

        </div>

      </div>

    </div>
  );
};

export default ShippingCalculatorPage;
