import React, { useState, useEffect, useRef, useMemo } from 'react';
import { MapPin, ChevronDown } from 'lucide-react';
import API from '../services/api';

// Comprehensive South & All-India Cities / Towns list merged with live Lead DB locations
const INDIA_CITIES = [
  // Tamil Nadu
  'Chennai', 'Coimbatore', 'Madurai', 'Tiruchirappalli', 'Trichy', 'Salem', 'Tirunelveli',
  'Tiruppur', 'Erode', 'Vellore', 'Thoothukudi', 'Tuticorin', 'Thanjavur', 'Dindigul',
  'Ranipet', 'Sivakasi', 'Karur', 'Udhagamandalam', 'Ooty', 'Hosur', 'Nagercoil',
  'Kanchipuram', 'Kumarapalayam', 'Karaikkudi', 'Neyveli', 'Cuddalore', 'Kumbakonam',
  'Tiruvannamalai', 'Pollachi', 'Rajapalayam', 'Gudiyatham', 'Pudukkottai', 'Vaniyambadi',
  'Ambur', 'Nagapattinam', 'Namakkal', 'Viluppuram', 'Villupuram', 'Theni', 'Virudhunagar',
  'Krishnagiri', 'Dharmapuri', 'Ariyalur', 'Perambalur', 'Kallakurichi', 'Chengalpattu',
  'Tenkasi', 'Tiruvallur', 'Thiruvarur', 'Mayiladuthurai', 'Ramanathapuram', 'Sivaganga',
  'Nilgiris', 'Kanyakumari', 'Mettupalayam', 'Gobichettipalayam', 'Bhavani', 'Sathyamangalam',
  'Palani', 'Oddanchatram', 'Aruppukkottai', 'Paramakudi', 'Kovilpatti', 'Tiruchendur',
  'Sankarankovil', 'Attur', 'Mettur', 'Rasipuram', 'Tiruchengode', 'Sankari', 'Avinashi',
  'Udumalaipettai', 'Dharapuram', 'Kangeyam', 'Palladam', 'Arakkonam', 'Tirupattur',
  'Gingee', 'Tindivanam', 'Chidambaram', 'Panruti', 'Vriddhachalam', 'Pattukkottai',
  'Mannargudi', 'Aranthangi', 'Karaikal', 'Puducherry', 'Pondicherry',
  // Kerala
  'Thiruvananthapuram', 'Trivandrum', 'Kochi', 'Ernakulam', 'Kozhikode', 'Calicut',
  'Thrissur', 'Kollam', 'Palakkad', 'Alappuzha', 'Alleppey', 'Kannur', 'Kottayam',
  'Malappuram', 'Manjeri', 'Thalassery', 'Kasaragod', 'Pathanamthitta', 'Idukki',
  'Wayanad', 'Kalpetta', 'Munnar', 'Perinthalmanna', 'Tirur', 'Ponnani', 'Changanassery',
  'Kayamkulam', 'Nedumangad', 'Neyyattinkara', 'Attingal', 'Varkala', 'Guruvayur',
  'Chalakudy', 'Kodungallur', 'Irinjalakuda', 'Ottapalam', 'Shoranur', 'Payyanur',
  // Karnataka
  'Bengaluru', 'Bangalore', 'Mysuru', 'Mysore', 'Mangaluru', 'Mangalore', 'Hubballi',
  'Hubli', 'Dharwad', 'Belagavi', 'Belgaum', 'Kalaburagi', 'Gulbarga', 'Ballari',
  'Bellary', 'Vijayapura', 'Bijapur', 'Shivamogga', 'Shimoga', 'Tumakuru', 'Tumkur',
  'Davanagere', 'Raichur', 'Bidar', 'Hassan', 'Udupi', 'Chikkamagaluru', 'Mandya',
  'Kolar', 'Chitradurga', 'Hospet', 'Gadag', 'Bagalkot', 'Karwar', 'Madikeri', 'Coorg',
  // Andhra Pradesh & Telangana
  'Hyderabad', 'Secunderabad', 'Visakhapatnam', 'Vizag', 'Vijayawada', 'Guntur',
  'Nellore', 'Kurnool', 'Rajahmundry', 'Tirupati', 'Kakinada', 'Kadapa', 'Anantapur',
  'Eluru', 'Ongole', 'Nandyal', 'Machilipatnam', 'Adoni', 'Tenali', 'Proddatur',
  'Chittoor', 'Hindupur', 'Bhimavaram', 'Madanapalle', 'Srikakulam', 'Vizianagaram',
  'Warangal', 'Nizamabad', 'Khammam', 'Karimnagar', 'Ramagundam', 'Mahbubnagar',
  'Nalgonda', 'Adilabad', 'Suryapet', 'Siddipet', 'Miryalaguda',
  // Major Rest of India
  'Mumbai', 'Pune', 'Nagpur', 'Nashik', 'Thane', 'Aurangabad', 'Solapur', 'Kolhapur',
  'New Delhi', 'Delhi', 'Noida', 'Gurgaon', 'Gurugram', 'Faridabad', 'Ghaziabad',
  'Kolkata', 'Howrah', 'Siliguri', 'Durgapur', 'Asansol',
  'Ahmedabad', 'Surat', 'Vadodara', 'Rajkot', 'Bhavnagar', 'Jamnagar',
  'Jaipur', 'Jodhpur', 'Udaipur', 'Kota', 'Ajmer', 'Bikaner',
  'Lucknow', 'Kanpur', 'Varanasi', 'Agra', 'Prayagraj', 'Meerut', 'Bareilly',
  'Indore', 'Bhopal', 'Jabalpur', 'Gwalior', 'Ujjain',
  'Patna', 'Gaya', 'Ranchi', 'Jamshedpur', 'Bhubaneswar', 'Cuttack', 'Raipur',
  'Chandigarh', 'Ludhiana', 'Amritsar', 'Jalandhar', 'Dehradun', 'Guwahati', 'Goa', 'Panaji'
];

let cachedDbLocations = null;
let pendingFetch = null;

const loadDbLocations = async () => {
  if (Array.isArray(cachedDbLocations)) return cachedDbLocations;
  if (!pendingFetch) {
    pendingFetch = API.get('/leads/locations')
      .then((res) => {
        cachedDbLocations = Array.isArray(res.data?.locations) ? res.data.locations : [];
        return cachedDbLocations;
      })
      .catch(() => [])
      .finally(() => {
        pendingFetch = null;
      });
  }
  return pendingFetch;
};

const CityLocationInput = ({
  value = '',
  onChange,
  placeholder = 'Search or type city / town...',
  className = 'input-saas w-full text-xs sm:text-sm py-2 pr-8',
  required = false
}) => {
  const [dbLocations, setDbLocations] = useState(() => cachedDbLocations || []);
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef(null);

  useEffect(() => {
    let active = true;
    loadDbLocations().then((locs) => {
      if (active && locs.length > 0) setDbLocations(locs);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const handleOutside = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const allCities = useMemo(() => {
    const lev = (a, b) => {
      if (a === b) return 0;
      if (Math.abs(a.length - b.length) > 2) return 99;
      const dp = Array.from({ length: a.length + 1 }, (_, i) => [i]);
      for (let j = 1; j <= b.length; j++) dp[0][j] = j;
      for (let i = 1; i <= a.length; i++) {
        for (let j = 1; j <= b.length; j++) {
          dp[i][j] = a[i - 1] === b[j - 1]
            ? dp[i - 1][j - 1]
            : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
        }
      }
      return dp[a.length][b.length];
    };

    const seen = new Set();
    const merged = [];
    const verifiedLower = INDIA_CITIES.map((c) => c.toLowerCase());

    // 1. Verified clean cities first
    for (const city of INDIA_CITIES) {
      const key = city.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        merged.push(city);
      }
    }

    // 2. DB locations only if they are clean words and NOT a typo of a verified city (e.g. EROAD -> Erode)
    for (const raw of dbLocations) {
      const clean = String(raw || '').trim();
      if (!clean || clean.length < 3 || !/^[a-zA-Z\s.-]+$/.test(clean)) continue;
      const key = clean.toLowerCase();
      if (seen.has(key)) continue;
      const isTypo = verifiedLower.some((v) => v.length >= 4 && lev(key, v) <= 2);
      if (isTypo) continue;
      seen.add(key);
      merged.push(clean);
    }
    return merged;
  }, [dbLocations]);

  const filteredCities = useMemo(() => {
    const q = String(value || '').trim().toLowerCase();
    if (!q) return allCities.slice(0, 60);
    const prefix = [];
    const contains = [];
    for (const city of allCities) {
      const lower = city.toLowerCase();
      if (lower.startsWith(q)) prefix.push(city);
      else if (lower.includes(q)) contains.push(city);
    }
    return [...prefix, ...contains].slice(0, 60);
  }, [allCities, value]);

  const trimmedVal = String(value || '').trim();
  const hasExactMatch = filteredCities.some((c) => c.toLowerCase() === trimmedVal.toLowerCase());

  return (
    <div ref={wrapperRef} className="relative">
      <div className="relative">
        <input
          type="text"
          value={value}
          required={required}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            onChange(e.target.value);
            if (!open) setOpen(true);
          }}
          placeholder={placeholder}
          className={className}
          autoComplete="off"
        />
        <button
          type="button"
          tabIndex={-1}
          onClick={() => setOpen((prev) => !prev)}
          className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-0.5 cursor-pointer"
          title="Toggle city list"
        >
          <ChevronDown className={`w-4 h-4 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      </div>

      {open && (
        <div className="absolute left-0 right-0 mt-1 max-h-56 overflow-y-auto rounded-xl bg-white border border-slate-300 shadow-xl z-50 divide-y divide-slate-100">
          {trimmedVal && !hasExactMatch && (
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                onChange(trimmedVal);
                setOpen(false);
              }}
              className="w-full text-left px-3 py-2 text-xs font-semibold text-indigo-700 bg-indigo-50/70 hover:bg-indigo-100 flex items-center gap-1.5 cursor-pointer"
            >
              <MapPin className="w-3.5 h-3.5 shrink-0" />
              <span>Use &ldquo;{trimmedVal}&rdquo;</span>
            </button>
          )}
          {filteredCities.length > 0 ? (
            filteredCities.map((city) => (
              <button
                key={city}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  onChange(city);
                  setOpen(false);
                }}
                className={`w-full text-left px-3 py-2 text-xs font-medium flex items-center justify-between hover:bg-slate-100 cursor-pointer ${
                  city.toLowerCase() === trimmedVal.toLowerCase()
                    ? 'bg-slate-100 font-bold text-slate-950'
                    : 'text-slate-800'
                }`}
              >
                <span>{city}</span>
              </button>
            ))
          ) : (
            <div className="px-3 py-2.5 text-xs text-slate-500">
              No matching city — keep typing to use &ldquo;{trimmedVal}&rdquo;
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default CityLocationInput;
