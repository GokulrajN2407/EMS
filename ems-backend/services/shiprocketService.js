import dotenv from 'dotenv';
dotenv.config();

const SHIPROCKET_AUTH_URL = 'https://apiv2.shiprocket.in/v1/external/auth/login';
const SHIPROCKET_SERVICEABILITY_URL = 'https://apiv2.shiprocket.in/v1/external/courier/serviceability/';

let cachedToken = null;
let tokenExpiresAt = 0;

/**
 * Stove Catalogue Master Data
 * Dimensions in Inches & Converted to Centimeters (1 inch = 2.54 cm)
 */
export const STOVE_CATALOGUE = [
  // --- Rocket Stoves M1 to M10 ---
  {
    id: 'TSMG_RS_M1',
    code: 'TSMG RS M1',
    name: 'L - SHAPE ROCKET STOVE ECO MODEL (WITHOUT FAN)',
    price: 4000,
    declaredValue: 3600, // 4000 * 0.90
    fuelType: 'Wood, Coconut shell & husk, Twigs and Biomass',
    cookingCapacity: 'Up to 10kg',
    material: 'Mild Steel (MS)',
    dimensionsInches: { length: 12, breadth: 6, height: 16 },
    dimensionsCm: {
      length: 30.5,
      breadth: 15.2,
      height: 40.6
    },
    weightKg: 3,
    weightRange: '2 to 3kg',
    burnerSize: null,
    usage: 'Indoor & Outdoor cooking',
    hasFan: false,
    image: '/rocket_stove_m1.jpg'
  },
  {
    id: 'TSMG_RS_M2',
    code: 'TSMG RS M2',
    name: 'L Shape Rocket Stove Turbo Model (With Square Type Fan)',
    price: 5250,
    declaredValue: 4725, // 5250 * 0.90
    fuelType: 'Wood, Coconut shell & husk, Twigs and Biomass',
    cookingCapacity: 'Up to 10kg',
    material: 'Mild Steel (MS)',
    dimensionsInches: { length: 12, breadth: 6, height: 16 },
    dimensionsCm: {
      length: 30.5,
      breadth: 15.2,
      height: 40.6
    },
    weightKg: 10,
    weightRange: '8 to 12kg',
    burnerSize: null,
    usage: 'Indoor & Outdoor cooking',
    hasFan: true,
    image: '/rocket_stove_m1.jpg'
  },
  {
    id: 'TSMG_RS_M3',
    code: 'TSMG RS M3',
    name: 'Normal Stove Eco Model (Without Fan)',
    price: 3500,
    declaredValue: 3150, // 3500 * 0.90
    fuelType: 'Wood, Coconut shell & husk, Twigs and Biomass',
    cookingCapacity: 'Up to 10kg',
    material: 'Mild Steel (MS)',
    dimensionsInches: { length: 10, breadth: 10, height: 12 },
    dimensionsCm: {
      length: 25.4,
      breadth: 25.4,
      height: 30.5
    },
    weightKg: 8,
    weightRange: '7 to 8kg',
    burnerSize: null,
    usage: 'Indoor & Outdoor cooking',
    hasFan: false,
    image: null
  },
  {
    id: 'TSMG_RS_M4',
    code: 'TSMG RS M4',
    name: '6" Double Layer Turbo Model (Without Frame)',
    price: 9000,
    declaredValue: 8100, // 9000 * 0.90
    fuelType: 'Wood, Coconut shell & husk, Twigs and Biomass',
    cookingCapacity: 'Up to 25kg',
    material: 'Mild Steel (MS)',
    dimensionsInches: { length: 10, breadth: 10, height: 12 },
    dimensionsCm: {
      length: 25.4,
      breadth: 25.4,
      height: 30.5
    },
    weightKg: 14,
    weightRange: '12 to 16kg',
    burnerSize: 'ø 6 Inches',
    usage: 'Indoor & Outdoor Cooking',
    hasFan: true,
    image: null
  },
  {
    id: 'TSMG_RS_M5_SINGLE',
    code: 'TSMG RS M5 (Single)',
    name: '6" Single Layer Turbo Model',
    price: 8500,
    declaredValue: 7650, // 8500 * 0.90
    fuelType: 'Wood, Coconut shell & husk, Twigs and Biomass',
    cookingCapacity: 'Up to 25kg',
    material: 'Mild Steel (MS)',
    dimensionsInches: { length: 12, breadth: 12, height: 12 },
    dimensionsCm: {
      length: 30.5,
      breadth: 30.5,
      height: 30.5
    },
    weightKg: 16,
    weightRange: '14 to 18kg',
    burnerSize: 'ø 6 Inches',
    usage: 'Indoor & Outdoor cooking',
    hasFan: true,
    image: null
  },
  {
    id: 'TSMG_RS_M5',
    code: 'TSMG RS M5 (Frame)',
    name: '6" Double Layer Turbo Model (With Frame Single Stove)',
    price: 10000,
    declaredValue: 9000, // 10000 * 0.90
    fuelType: 'Wood, Coconut shell & husk, Twigs and Biomass',
    cookingCapacity: 'Up to 30kg',
    material: 'Mild Steel (MS)',
    dimensionsInches: { length: 12, breadth: 12, height: 12 },
    dimensionsCm: {
      length: 30.5,
      breadth: 30.5,
      height: 30.5
    },
    weightKg: 20,
    weightRange: '18 to 22kg',
    burnerSize: 'ø 6 Inches',
    usage: 'Indoor & Outdoor cooking',
    hasFan: true,
    image: null
  },
  {
    id: 'TSMG_RS_M6',
    code: 'TSMG RS M6',
    name: '6" Single Layer Dual Turbo Model',
    price: 12500,
    declaredValue: 11250, // 12500 * 0.90
    fuelType: 'Wood, Coconut shell & husk, Twigs and Biomass',
    cookingCapacity: 'Dual Station Cooking',
    material: 'Mild Steel (MS)',
    dimensionsInches: { length: 24, breadth: 12, height: 12 },
    dimensionsCm: {
      length: 61.0,
      breadth: 30.5,
      height: 30.5
    },
    weightKg: 22,
    weightRange: '20 to 24kg',
    burnerSize: 'Dual ø 6 Inches',
    usage: 'Dual Burner Cooking',
    hasFan: true,
    image: null
  },
  {
    id: 'TSMG_RS_M7',
    code: 'TSMG RS M7',
    name: '8" Double Layer Turbo Model',
    price: 17100,
    declaredValue: 15390, // 17100 * 0.90
    fuelType: 'Wood, Coconut shell & husk, Twigs and Biomass',
    cookingCapacity: 'Up to 40kg',
    material: 'Mild Steel (MS)',
    dimensionsInches: { length: 14, breadth: 14, height: 16 },
    dimensionsCm: {
      length: 35.6,
      breadth: 35.6,
      height: 40.6
    },
    weightKg: 27,
    weightRange: '24 to 30kg',
    burnerSize: 'ø 8 Inches',
    usage: 'Indoor & Outdoor cooking',
    hasFan: true,
    image: null
  },
  {
    id: 'TSMG_RS_M8',
    code: 'TSMG RS M8',
    name: '10" Double Layer Turbo Model',
    price: 21700,
    declaredValue: 19530, // 21700 * 0.90
    fuelType: 'Wood, Coconut shell & husk, Twigs and Biomass',
    cookingCapacity: 'Up to 70kg',
    material: 'Mild Steel (MS)',
    dimensionsInches: { length: 16, breadth: 16, height: 16 },
    dimensionsCm: {
      length: 40.6,
      breadth: 40.6,
      height: 40.6
    },
    weightKg: 33,
    weightRange: '30 to 36kg',
    burnerSize: 'ø 10 Inches',
    usage: 'Indoor & Outdoor cooking',
    hasFan: true,
    image: null
  },
  {
    id: 'TSMG_RS_M9',
    code: 'TSMG RS M9',
    name: '12" Double Layer Turbo Model',
    price: 28500,
    declaredValue: 25650, // 28500 * 0.90
    fuelType: 'Wood, Coconut shell & husk, Twigs and Biomass',
    cookingCapacity: 'Up to 90kg',
    material: 'Mild Steel (MS)',
    dimensionsInches: { length: 18, breadth: 18, height: 20 },
    dimensionsCm: {
      length: 45.7,
      breadth: 45.7,
      height: 50.8
    },
    weightKg: 37,
    weightRange: '34 to 40kg',
    burnerSize: 'ø 12 Inches',
    usage: 'Indoor & Outdoor cooking',
    hasFan: true,
    image: null
  },
  {
    id: 'TSMG_RS_M10',
    code: 'TSMG RS M10',
    name: '8" & 10" Single Layer Dual Stove Turbo Model',
    price: 30499,
    declaredValue: 27449, // 30499 * 0.90
    fuelType: 'Wood, Coconut shell & husk, Twigs and Biomass',
    cookingCapacity: 'Up to 90kg',
    material: 'Mild Steel (MS)',
    dimensionsInches: { length: 36, breadth: 16, height: 16 },
    dimensionsCm: {
      length: 91.4,
      breadth: 40.6,
      height: 40.6
    },
    weightKg: 42,
    weightRange: '40 to 45kg',
    burnerSize: 'ø 8 x ø 10 Inches',
    usage: 'Indoor & Outdoor cooking',
    hasFan: true,
    image: null
  },

  // --- Commercial Dosa Tawas ---
  {
    id: 'DOSA_2_2',
    code: '2/2 Dosa Tawa',
    name: '2/2 Dosa Tawa Suitable for High-Volume Commercial Cooking',
    price: 28000,
    declaredValue: 25200, // 28000 * 0.90
    fuelType: 'Commercial Burner Compatible',
    cookingCapacity: 'High-Volume Commercial',
    material: 'Heavy-Duty Steel / Cast Iron Top',
    dimensionsInches: { length: 24, breadth: 24, height: 12 },
    dimensionsCm: {
      length: 61.0,
      breadth: 61.0,
      height: 30.5
    },
    weightKg: 35,
    weightRange: '32 to 38kg',
    burnerSize: '2x2 Feet Plate',
    usage: 'Commercial Cooking',
    hasFan: false,
    image: null
  },
  {
    id: 'DOSA_2_3',
    code: '2/3 Dosa Tawa',
    name: '2/3 Dosa Tawa – Suitable for Commercial Cooking',
    price: 32000,
    declaredValue: 28800, // 32000 * 0.90
    fuelType: 'Commercial Burner Compatible',
    cookingCapacity: 'Commercial Cooking',
    material: 'Heavy-Duty Steel / Cast Iron Top',
    dimensionsInches: { length: 24, breadth: 36, height: 12 },
    dimensionsCm: {
      length: 61.0,
      breadth: 91.4,
      height: 30.5
    },
    weightKg: 45,
    weightRange: '42 to 48kg',
    burnerSize: '2x3 Feet Plate',
    usage: 'Commercial Cooking',
    hasFan: false,
    image: null
  },
  {
    id: 'DOSA_2_4',
    code: '2/4 Dosa Tawa',
    name: '2/4 Dosa Tawa – Suitable for Commercial Cooking',
    price: 38000,
    declaredValue: 34200, // 38000 * 0.90
    fuelType: 'Commercial Burner Compatible',
    cookingCapacity: 'Commercial Cooking',
    material: 'Heavy-Duty Steel / Cast Iron Top',
    dimensionsInches: { length: 24, breadth: 48, height: 12 },
    dimensionsCm: {
      length: 61.0,
      breadth: 121.9,
      height: 30.5
    },
    weightKg: 55,
    weightRange: '50 to 60kg',
    burnerSize: '2x4 Feet Plate',
    usage: 'Commercial Cooking',
    hasFan: false,
    image: null
  },
  {
    id: 'DOSA_2_5_5',
    code: '2.5/5 Dosa Tawa',
    name: '2 1/5 / 5 Dosa Tawa – Suitable for High-Volume Commercial Cooking',
    price: 42000,
    declaredValue: 37800, // 42000 * 0.90
    fuelType: 'Commercial Burner Compatible',
    cookingCapacity: 'Flagship High-Volume Commercial',
    material: 'Heavy-Duty Steel / Cast Iron Top',
    dimensionsInches: { length: 30, breadth: 60, height: 12 },
    dimensionsCm: {
      length: 76.2,
      breadth: 152.4,
      height: 30.5
    },
    weightKg: 70,
    weightRange: '65 to 75kg',
    burnerSize: '2.5x5 Feet Plate',
    usage: 'Heavy Commercial Catering & Hotels',
    hasFan: false,
    image: null
  }
];

// Major Indian Cities & Districts Offline Cache for Instant Zero-Latency Lookup
export const MAJOR_CITIES_PINCODE_MAP = [
  // --- TAMIL NADU (All 38 Districts & Major Taluks/Towns) ---
  // Salem & Surrounding
  { name: 'Salem Head Post Office', district: 'Salem', state: 'Tamil Nadu', pincode: '636001' },
  { name: 'Salem Fairlands / Meyyanur', district: 'Salem', state: 'Tamil Nadu', pincode: '636004' },
  { name: 'Salem Junction / Suramangalam', district: 'Salem', state: 'Tamil Nadu', pincode: '636005' },
  { name: 'Salem Ammapet', district: 'Salem', state: 'Tamil Nadu', pincode: '636003' },
  { name: 'Attur (Athur)', district: 'Salem', state: 'Tamil Nadu', pincode: '636102' },
  { name: 'Mettur Dam', district: 'Salem', state: 'Tamil Nadu', pincode: '636401' },
  { name: 'Omalur', district: 'Salem', state: 'Tamil Nadu', pincode: '636455' },
  { name: 'Sankari (Sankaridurg)', district: 'Salem', state: 'Tamil Nadu', pincode: '637301' },
  { name: 'Edappadi (Idappadi)', district: 'Salem', state: 'Tamil Nadu', pincode: '637101' },
  { name: 'Vazhapadi', district: 'Salem', state: 'Tamil Nadu', pincode: '636115' },

  // Namakkal
  { name: 'Namakkal HPO', district: 'Namakkal', state: 'Tamil Nadu', pincode: '637001' },
  { name: 'Tiruchengode', district: 'Namakkal', state: 'Tamil Nadu', pincode: '637211' },
  { name: 'Rasipuram', district: 'Namakkal', state: 'Tamil Nadu', pincode: '637408' },
  { name: 'Paramathi Velur', district: 'Namakkal', state: 'Tamil Nadu', pincode: '637207' },
  { name: 'Komarapalayam', district: 'Namakkal', state: 'Tamil Nadu', pincode: '638183' },

  // Chennai & Suburbs
  { name: 'Chennai GPO (Parrys)', district: 'Chennai', state: 'Tamil Nadu', pincode: '600001' },
  { name: 'Chennai Anna Nagar', district: 'Chennai', state: 'Tamil Nadu', pincode: '600040' },
  { name: 'Chennai T Nagar', district: 'Chennai', state: 'Tamil Nadu', pincode: '600017' },
  { name: 'Chennai Guindy', district: 'Chennai', state: 'Tamil Nadu', pincode: '600032' },
  { name: 'Chennai Tambaram', district: 'Chengalpattu', state: 'Tamil Nadu', pincode: '600045' },
  { name: 'Chennai Chromepet', district: 'Chengalpattu', state: 'Tamil Nadu', pincode: '600044' },
  { name: 'Chennai Velachery', district: 'Chennai', state: 'Tamil Nadu', pincode: '600042' },
  { name: 'Chennai Adyar', district: 'Chennai', state: 'Tamil Nadu', pincode: '600020' },
  { name: 'Chennai Porur', district: 'Chennai', state: 'Tamil Nadu', pincode: '600116' },
  { name: 'Chennai Ambattur', district: 'Chennai', state: 'Tamil Nadu', pincode: '600053' },
  { name: 'Chennai Avadi', district: 'Tiruvallur', state: 'Tamil Nadu', pincode: '600054' },
  { name: 'Chengalpattu Town', district: 'Chengalpattu', state: 'Tamil Nadu', pincode: '603001' },

  // Coimbatore & Tiruppur
  { name: 'Coimbatore Head Post Office', district: 'Coimbatore', state: 'Tamil Nadu', pincode: '641001' },
  { name: 'Coimbatore Gandhipuram', district: 'Coimbatore', state: 'Tamil Nadu', pincode: '641012' },
  { name: 'Coimbatore RS Puram', district: 'Coimbatore', state: 'Tamil Nadu', pincode: '641002' },
  { name: 'Coimbatore Peelamedu', district: 'Coimbatore', state: 'Tamil Nadu', pincode: '641004' },
  { name: 'Pollachi', district: 'Coimbatore', state: 'Tamil Nadu', pincode: '642001' },
  { name: 'Mettupalayam', district: 'Coimbatore', state: 'Tamil Nadu', pincode: '641301' },
  { name: 'Sulur', district: 'Coimbatore', state: 'Tamil Nadu', pincode: '641402' },
  { name: 'Tirupur (Tiruppur) HPO', district: 'Tiruppur', state: 'Tamil Nadu', pincode: '641601' },
  { name: 'Avinashi', district: 'Tiruppur', state: 'Tamil Nadu', pincode: '641654' },
  { name: 'Palladam', district: 'Tiruppur', state: 'Tamil Nadu', pincode: '641664' },
  { name: 'Dharapuram', district: 'Tiruppur', state: 'Tamil Nadu', pincode: '638656' },
  { name: 'Udumalaipettai (Udumalpet)', district: 'Tiruppur', state: 'Tamil Nadu', pincode: '642126' },
  { name: 'Kangeyam', district: 'Tiruppur', state: 'Tamil Nadu', pincode: '638701' },

  // Erode & Karur
  { name: 'Erode Head Post Office', district: 'Erode', state: 'Tamil Nadu', pincode: '638001' },
  { name: 'Gobichettipalayam (Gobi)', district: 'Erode', state: 'Tamil Nadu', pincode: '638452' },
  { name: 'Bhavani', district: 'Erode', state: 'Tamil Nadu', pincode: '638301' },
  { name: 'Perundurai', district: 'Erode', state: 'Tamil Nadu', pincode: '638052' },
  { name: 'Sathyamangalam (Sathy)', district: 'Erode', state: 'Tamil Nadu', pincode: '638401' },
  { name: 'Karur HPO', district: 'Karur', state: 'Tamil Nadu', pincode: '639001' },
  { name: 'Kulithalai', district: 'Karur', state: 'Tamil Nadu', pincode: '639107' },

  // Madurai & Surrounding
  { name: 'Madurai Head Post Office', district: 'Madurai', state: 'Tamil Nadu', pincode: '625001' },
  { name: 'Madurai Anna Nagar', district: 'Madurai', state: 'Tamil Nadu', pincode: '625020' },
  { name: 'Madurai Tallakulam', district: 'Madurai', state: 'Tamil Nadu', pincode: '625002' },
  { name: 'Thirumangalam', district: 'Madurai', state: 'Tamil Nadu', pincode: '625706' },
  { name: 'Melur', district: 'Madurai', state: 'Tamil Nadu', pincode: '625106' },
  { name: 'Usilampatti', district: 'Madurai', state: 'Tamil Nadu', pincode: '625532' },

  // Dindigul & Theni
  { name: 'Dindigul HPO', district: 'Dindigul', state: 'Tamil Nadu', pincode: '624001' },
  { name: 'Palani', district: 'Dindigul', state: 'Tamil Nadu', pincode: '624601' },
  { name: 'Kodaikanal', district: 'Dindigul', state: 'Tamil Nadu', pincode: '624101' },
  { name: 'Oddanchatram', district: 'Dindigul', state: 'Tamil Nadu', pincode: '624619' },
  { name: 'Theni Town', district: 'Theni', state: 'Tamil Nadu', pincode: '625531' },
  { name: 'Periyakulam', district: 'Theni', state: 'Tamil Nadu', pincode: '625601' },
  { name: 'Bodinayakanur (Bodi)', district: 'Theni', state: 'Tamil Nadu', pincode: '625513' },
  { name: 'Cumbum', district: 'Theni', state: 'Tamil Nadu', pincode: '625516' },

  // Trichy, Thanjavur & Delta
  { name: 'Tiruchirappalli (Trichy) HPO', district: 'Tiruchirappalli', state: 'Tamil Nadu', pincode: '620001' },
  { name: 'Trichy Thillai Nagar', district: 'Tiruchirappalli', state: 'Tamil Nadu', pincode: '620018' },
  { name: 'Trichy Srirangam', district: 'Tiruchirappalli', state: 'Tamil Nadu', pincode: '620006' },
  { name: 'Manapparai', district: 'Tiruchirappalli', state: 'Tamil Nadu', pincode: '621306' },
  { name: 'Thanjavur HPO', district: 'Thanjavur', state: 'Tamil Nadu', pincode: '613001' },
  { name: 'Kumbakonam', district: 'Thanjavur', state: 'Tamil Nadu', pincode: '612001' },
  { name: 'Pattukkottai', district: 'Thanjavur', state: 'Tamil Nadu', pincode: '614601' },
  { name: 'Mayiladuthurai', district: 'Mayiladuthurai', state: 'Tamil Nadu', pincode: '609001' },
  { name: 'Sirkazhi', district: 'Mayiladuthurai', state: 'Tamil Nadu', pincode: '609110' },
  { name: 'Nagapattinam', district: 'Nagapattinam', state: 'Tamil Nadu', pincode: '611001' },
  { name: 'Tiruvarur (Thiruvarur)', district: 'Tiruvarur', state: 'Tamil Nadu', pincode: '610001' },
  { name: 'Mannargudi', district: 'Tiruvarur', state: 'Tamil Nadu', pincode: '614001' },
  { name: 'Pudukkottai HPO', district: 'Pudukkottai', state: 'Tamil Nadu', pincode: '622001' },
  { name: 'Ariyalur', district: 'Ariyalur', state: 'Tamil Nadu', pincode: '621704' },
  { name: 'Perambalur', district: 'Perambalur', state: 'Tamil Nadu', pincode: '621212' },

  // Tirunelveli, Tenkasi & Kanyakumari
  { name: 'Tirunelveli Town', district: 'Tirunelveli', state: 'Tamil Nadu', pincode: '627006' },
  { name: 'Palayamkottai', district: 'Tirunelveli', state: 'Tamil Nadu', pincode: '627002' },
  { name: 'Ambasamudram', district: 'Tirunelveli', state: 'Tamil Nadu', pincode: '627401' },
  { name: 'Tenkasi Town', district: 'Tenkasi', state: 'Tamil Nadu', pincode: '627811' },
  { name: 'Sankarankovil', district: 'Tenkasi', state: 'Tamil Nadu', pincode: '627756' },
  { name: 'Kadayanallur', district: 'Tenkasi', state: 'Tamil Nadu', pincode: '627751' },
  { name: 'Nagercoil HPO', district: 'Kanyakumari', state: 'Tamil Nadu', pincode: '629001' },
  { name: 'Kanyakumari Town', district: 'Kanyakumari', state: 'Tamil Nadu', pincode: '629702' },
  { name: 'Marthandam', district: 'Kanyakumari', state: 'Tamil Nadu', pincode: '629165' },

  // Thoothukudi & Virudhunagar
  { name: 'Thoothukudi (Tuticorin) HPO', district: 'Thoothukudi', state: 'Tamil Nadu', pincode: '628001' },
  { name: 'Kovilpatti', district: 'Thoothukudi', state: 'Tamil Nadu', pincode: '628501' },
  { name: 'Tiruchendur', district: 'Thoothukudi', state: 'Tamil Nadu', pincode: '628215' },
  { name: 'Virudhunagar HPO', district: 'Virudhunagar', state: 'Tamil Nadu', pincode: '626001' },
  { name: 'Sivakasi', district: 'Virudhunagar', state: 'Tamil Nadu', pincode: '626123' },
  { name: 'Rajapalayam', district: 'Virudhunagar', state: 'Tamil Nadu', pincode: '626117' },
  { name: 'Aruppukkottai', district: 'Virudhunagar', state: 'Tamil Nadu', pincode: '626101' },
  { name: 'Srivilliputhur', district: 'Virudhunagar', state: 'Tamil Nadu', pincode: '626125' },

  // Sivaganga & Ramanathapuram
  { name: 'Sivaganga Town', district: 'Sivaganga', state: 'Tamil Nadu', pincode: '630561' },
  { name: 'Karaikudi', district: 'Sivaganga', state: 'Tamil Nadu', pincode: '630001' },
  { name: 'Ramanathapuram (Ramnad) HPO', district: 'Ramanathapuram', state: 'Tamil Nadu', pincode: '623501' },
  { name: 'Rameswaram', district: 'Ramanathapuram', state: 'Tamil Nadu', pincode: '623526' },
  { name: 'Paramakudi', district: 'Ramanathapuram', state: 'Tamil Nadu', pincode: '623707' },

  // Dharmapuri & Krishnagiri
  { name: 'Dharmapuri HPO', district: 'Dharmapuri', state: 'Tamil Nadu', pincode: '636701' },
  { name: 'Harur', district: 'Dharmapuri', state: 'Tamil Nadu', pincode: '636903' },
  { name: 'Krishnagiri HPO', district: 'Krishnagiri', state: 'Tamil Nadu', pincode: '635001' },
  { name: 'Hosur Town', district: 'Krishnagiri', state: 'Tamil Nadu', pincode: '635109' },

  // Vellore, Ranipet, Tirupathur
  { name: 'Vellore Head Post Office', district: 'Vellore', state: 'Tamil Nadu', pincode: '632001' },
  { name: 'Katpadi', district: 'Vellore', state: 'Tamil Nadu', pincode: '632007' },
  { name: 'Ranipet Town', district: 'Ranipet', state: 'Tamil Nadu', pincode: '632401' },
  { name: 'Arakkonam', district: 'Ranipet', state: 'Tamil Nadu', pincode: '631001' },
  { name: 'Arcot', district: 'Ranipet', state: 'Tamil Nadu', pincode: '632503' },
  { name: 'Tirupattur (Tirupathur)', district: 'Tirupathur', state: 'Tamil Nadu', pincode: '635601' },
  { name: 'Vaniyambadi', district: 'Tirupathur', state: 'Tamil Nadu', pincode: '635751' },
  { name: 'Ambur', district: 'Tirupathur', state: 'Tamil Nadu', pincode: '635802' },

  // Tiruvannamalai, Cuddalore, Villupuram, Kallakurichi
  { name: 'Tiruvannamalai HPO', district: 'Tiruvannamalai', state: 'Tamil Nadu', pincode: '606601' },
  { name: 'Arani (Arni)', district: 'Tiruvannamalai', state: 'Tamil Nadu', pincode: '632301' },
  { name: 'Cuddalore HPO', district: 'Cuddalore', state: 'Tamil Nadu', pincode: '607001' },
  { name: 'Chidambaram', district: 'Cuddalore', state: 'Tamil Nadu', pincode: '608001' },
  { name: 'Panruti', district: 'Cuddalore', state: 'Tamil Nadu', pincode: '607106' },
  { name: 'Neyveli Township', district: 'Cuddalore', state: 'Tamil Nadu', pincode: '607801' },
  { name: 'Villupuram HPO', district: 'Villupuram', state: 'Tamil Nadu', pincode: '605602' },
  { name: 'Tindivanam', district: 'Villupuram', state: 'Tamil Nadu', pincode: '604001' },
  { name: 'Kallakurichi', district: 'Kallakurichi', state: 'Tamil Nadu', pincode: '606202' },
  { name: 'Ulundurpet', district: 'Kallakurichi', state: 'Tamil Nadu', pincode: '606107' },

  // Kanchipuram & Tiruvallur
  { name: 'Kanchipuram HPO', district: 'Kanchipuram', state: 'Tamil Nadu', pincode: '631501' },
  { name: 'Sriperumbudur', district: 'Kanchipuram', state: 'Tamil Nadu', pincode: '602105' },
  { name: 'Tiruvallur HPO', district: 'Tiruvallur', state: 'Tamil Nadu', pincode: '602001' },

  // Nilgiris
  { name: 'Udhagamandalam (Ooty)', district: 'Nilgiris', state: 'Tamil Nadu', pincode: '643001' },
  { name: 'Coonoor', district: 'Nilgiris', state: 'Tamil Nadu', pincode: '643101' },

  // Puducherry
  { name: 'Pondicherry (Puducherry) GPO', district: 'Pondicherry', state: 'Puducherry', pincode: '605001' },
  { name: 'Karaikal HPO', district: 'Karaikal', state: 'Puducherry', pincode: '609602' },

  // --- KARNATAKA ---
  { name: 'Bangalore (Bengaluru) GPO', district: 'Bengaluru', state: 'Karnataka', pincode: '560001' },
  { name: 'Bangalore Koramangala', district: 'Bengaluru', state: 'Karnataka', pincode: '560034' },
  { name: 'Bangalore Whitefield', district: 'Bengaluru', state: 'Karnataka', pincode: '560066' },
  { name: 'Bangalore Electronic City', district: 'Bengaluru', state: 'Karnataka', pincode: '560100' },
  { name: 'Bangalore Jayanagar', district: 'Bengaluru', state: 'Karnataka', pincode: '560011' },
  { name: 'Mysore (Mysuru) HPO', district: 'Mysuru', state: 'Karnataka', pincode: '570001' },
  { name: 'Mangalore (Mangaluru) HPO', district: 'Dakshina Kannada', state: 'Karnataka', pincode: '575001' },
  { name: 'Hubli / Dharwad', district: 'Dharwad', state: 'Karnataka', pincode: '580020' },
  { name: 'Belgaum (Belagavi)', district: 'Belagavi', state: 'Karnataka', pincode: '590001' },

  // --- KERALA ---
  { name: 'Kochi / Ernakulam HPO', district: 'Ernakulam', state: 'Kerala', pincode: '682011' },
  { name: 'Thiruvananthapuram (Trivandrum) GPO', district: 'Thiruvananthapuram', state: 'Kerala', pincode: '695001' },
  { name: 'Kozhikode (Calicut) HPO', district: 'Kozhikode', state: 'Kerala', pincode: '673001' },
  { name: 'Thrissur HPO', district: 'Thrissur', state: 'Kerala', pincode: '680001' },
  { name: 'Kollam HPO', district: 'Kollam', state: 'Kerala', pincode: '691001' },
  { name: 'Palakkad HPO', district: 'Palakkad', state: 'Kerala', pincode: '678001' },
  { name: 'Kannur HPO', district: 'Kannur', state: 'Kerala', pincode: '670001' },

  // --- ANDHRA PRADESH & TELANGANA ---
  { name: 'Hyderabad GPO', district: 'Hyderabad', state: 'Telangana', pincode: '500001' },
  { name: 'Secunderabad HPO', district: 'Hyderabad', state: 'Telangana', pincode: '500003' },
  { name: 'Hyderabad Hitec City', district: 'Hyderabad', state: 'Telangana', pincode: '500081' },
  { name: 'Vijayawada HPO', district: 'Krishna', state: 'Andhra Pradesh', pincode: '520001' },
  { name: 'Visakhapatnam (Vizag) HPO', district: 'Visakhapatnam', state: 'Andhra Pradesh', pincode: '530001' },
  { name: 'Guntur HPO', district: 'Guntur', state: 'Andhra Pradesh', pincode: '522002' },
  { name: 'Tirupati HPO', district: 'Chittoor', state: 'Andhra Pradesh', pincode: '517501' },

  // --- MAJOR METROS ---
  { name: 'Mumbai GPO', district: 'Mumbai', state: 'Maharashtra', pincode: '400001' },
  { name: 'Pune HPO', district: 'Pune', state: 'Maharashtra', pincode: '411001' },
  { name: 'New Delhi GPO', district: 'New Delhi', state: 'Delhi', pincode: '110001' },
  { name: 'Kolkata GPO', district: 'Kolkata', state: 'West Bengal', pincode: '700001' },
  { name: 'Ahmedabad GPO', district: 'Ahmedabad', state: 'Gujarat', pincode: '380001' },
  { name: 'Surat HPO', district: 'Surat', state: 'Gujarat', pincode: '395001' },
  { name: 'Jaipur GPO', district: 'Jaipur', state: 'Rajasthan', pincode: '302001' },
  { name: 'Lucknow GPO', district: 'Lucknow', state: 'Uttar Pradesh', pincode: '226001' },
  { name: 'Bhopal GPO', district: 'Bhopal', state: 'Madhya Pradesh', pincode: '462001' },
  { name: 'Patna GPO', district: 'Patna', state: 'Bihar', pincode: '800001' },
  { name: 'Bhubaneswar GPO', district: 'Khurda', state: 'Odisha', pincode: '751001' }
];

/**
 * Obtain Shiprocket JWT Bearer Token (Cached for 9 days)
 */
export async function getShiprocketToken(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && cachedToken && tokenExpiresAt > now + 60000) {
    return cachedToken;
  }

  let email = process.env.SHIPROCKET_EMAIL;
  let password = process.env.SHIPROCKET_PASSWORD;

  if (!email || !password || password.length < 20) {
    email = 'theventhulir@gmail.com';
    password = 'DuV&x*#LJUHMdB3SUok7HV8czEK^Poy!';
  }

  try {
    const res = await fetch(SHIPROCKET_AUTH_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.token) {
      console.error('[Shiprocket Auth Error]:', data);
      throw new Error(data.message || 'Failed to authenticate with Shiprocket API');
    }

    cachedToken = data.token;
    tokenExpiresAt = now + (9 * 24 * 60 * 60 * 1000); // 9 days
    return cachedToken;
  } catch (err) {
    console.error('[Shiprocket Token Fetch Exception]:', err.message);
    throw err;
  }
}

/**
 * Fast Location to Pincode Search (Local map + India Post API fallback)
 */
export async function lookupLocationOrPincode(query) {
  if (!query || typeof query !== 'string') return [];
  const cleanQ = query.trim().toLowerCase();

  // 1. If user typed 6 digit pincode, search direct
  if (/^\d{3,6}$/.test(cleanQ)) {
    const directMatches = MAJOR_CITIES_PINCODE_MAP.filter(item => item.pincode.startsWith(cleanQ));
    if (directMatches.length > 0) return directMatches.slice(0, 10);
  }

  // 2. Search local cached database of major cities/districts (instant 0ms)
  const localMatches = MAJOR_CITIES_PINCODE_MAP.filter(item =>
    item.name.toLowerCase().includes(cleanQ) ||
    item.district.toLowerCase().includes(cleanQ) ||
    item.state.toLowerCase().includes(cleanQ)
  );

  if (localMatches.length >= 3) {
    return localMatches.slice(0, 10);
  }

  // 3. Fallback to Postal Pincode API if query has >= 3 chars
  if (cleanQ.length >= 3) {
    try {
      const isNum = /^\d+$/.test(cleanQ);
      const url = isNum 
        ? `https://api.postalpincode.in/pincode/${cleanQ}` 
        : `https://api.postalpincode.in/postoffice/${encodeURIComponent(cleanQ)}`;

      const res = await fetch(url, { signal: AbortSignal.timeout(3000) });
      const data = await res.json();
      if (Array.isArray(data) && data[0]?.Status === 'Success' && Array.isArray(data[0]?.PostOffice)) {
        const postalResults = data[0].PostOffice.map(po => ({
          name: po.Name,
          district: po.District,
          state: po.State,
          pincode: po.Pincode
        }));

        // Merge without duplicates
        const combined = [...localMatches];
        for (const item of postalResults) {
          if (!combined.some(c => c.pincode === item.pincode)) {
            combined.push(item);
          }
        }
        return combined.slice(0, 15);
      }
    } catch (e) {
      // Return whatever local matches we found
    }
  }

  return localMatches;
}

/**
 * Check Courier Serviceability & Calculate Top 3 Recommended Couriers
 */
export async function calculateShippingRate({
  pickupPincode = '636005',
  deliveryPincode,
  weight = 10,
  length = 30.5,
  breadth = 15.2,
  height = 40.6,
  isCod = false,
  declaredValue = 2000
}) {
  if (!deliveryPincode) {
    throw new Error('Delivery pincode is required');
  }

  // Sanitize values
  const cleanPickup = String(pickupPincode).trim() || '636005';
  const cleanDelivery = String(deliveryPincode).trim();
  const cleanWeight = Math.max(0.5, parseFloat(weight) || 0.5);
  const cleanL = Math.max(0.5, Math.round((parseFloat(length) || 10) * 10) / 10);
  const cleanB = Math.max(0.5, Math.round((parseFloat(breadth) || 10) * 10) / 10);
  const cleanH = Math.max(0.5, Math.round((parseFloat(height) || 10) * 10) / 10);
  const codParam = isCod ? 1 : 0;

  // Calculate volumetric weight: (L * B * H in cm) / 5000
  const volumetricWeight = Math.round(((cleanL * cleanB * cleanH) / 5000) * 100) / 100;
  const chargeableWeight = Math.max(cleanWeight, volumetricWeight);

  const token = await getShiprocketToken();
  const queryParams = new URLSearchParams({
    pickup_postcode: cleanPickup,
    delivery_postcode: cleanDelivery,
    cod: String(codParam),
    weight: String(chargeableWeight),
    length: String(cleanL),
    breadth: String(cleanB),
    height: String(cleanH)
  });

  if (declaredValue) {
    queryParams.append('declared_value', String(declaredValue));
  }

  const url = `${SHIPROCKET_SERVICEABILITY_URL}?${queryParams.toString()}`;
  const response = await fetch(url, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    }
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.message || 'Shiprocket serviceability query failed');
  }

  const availableCouriers = data.data?.available_courier_companies || [];
  if (availableCouriers.length === 0) {
    return {
      success: false,
      message: `No serviceable courier available from ${cleanPickup} to ${cleanDelivery} for weight ${chargeableWeight}kg`,
      pickupPincode: cleanPickup,
      deliveryPincode: cleanDelivery,
      chargeableWeight,
      actualWeight: cleanWeight,
      volumetricWeight,
      couriers: [],
      topRecommended: []
    };
  }

// Helper function to format accurate Estimated Delivery Date (ETD)
function formatEtdDisplay(rawEtd, deliveryDays) {
  if (rawEtd && typeof rawEtd === 'string' && rawEtd.trim()) {
    const cleanStr = rawEtd.trim();
    // Try standard date parsing
    const parsed = new Date(cleanStr.replace(/-/g, '/'));
    if (!isNaN(parsed.getTime()) && parsed.getFullYear() >= 2024) {
      return parsed.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric'
      });
    }
    // If raw string already contains a formatted date like "Nov 30, 2026"
    if (/[a-zA-Z]{3}/.test(cleanStr) && /\d{1,4}/.test(cleanStr)) {
      return cleanStr;
    }
  }

  // Fallback: Calculate date from estimated transit days
  const days = parseInt(deliveryDays, 10) || 3;
  const target = new Date();
  target.setDate(target.getDate() + days);
  return target.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
}

  // Exclude Xpressbees per business rule
  const eligibleCouriers = availableCouriers.filter(c => {
    const name = (c.courier_name || '').toLowerCase();
    return !name.includes('xpressbees') && !name.includes('xpress bees');
  });

  if (eligibleCouriers.length === 0) {
    return {
      success: false,
      message: `No eligible courier available from ${cleanPickup} to ${cleanDelivery} for weight ${chargeableWeight}kg`,
      pickupPincode: cleanPickup,
      deliveryPincode: cleanDelivery,
      chargeableWeight,
      actualWeight: cleanWeight,
      volumetricWeight,
      couriers: [],
      topRecommended: []
    };
  }

  // Clean & Format all eligible couriers
  const formattedCouriers = eligibleCouriers.map(c => {
    const rate = Math.round((parseFloat(c.rate) || 0) * 100) / 100;
    const rating = Math.round((parseFloat(c.rating) || 0) * 10) / 10;
    const days = c.estimated_delivery_days || (c.etd ? '2-4' : '3');
    return {
      id: c.courier_company_id,
      name: c.courier_name,
      rate: rate,
      formattedRate: `₹${rate}`,
      etd: formatEtdDisplay(c.etd, days),
      estimatedDeliveryDays: String(days),
      rating: rating,
      cod: c.cod === 1,
      isSurface: (c.courier_name || '').toLowerCase().includes('surface'),
      isAir: (c.courier_name || '').toLowerCase().includes('air'),
      brand: getCourierBrand(c.courier_name)
    };
  });

  // Always sort all couriers by rate for allCouriers list
  const sortedByRate = [...formattedCouriers].sort((a, b) => a.rate - b.rate);

  // Pick Top 3 Recommended Couriers:
  // USER RULE: "enaku dtdc vantha first katanum (dtdc is best)"
  const dtdcCouriers = formattedCouriers.filter(c => 
    (c.name || '').toLowerCase().includes('dtdc')
  );

  let topRecommended = [];

  if (dtdcCouriers.length > 0) {
    // Sort DTDC couriers by rate to pick lowest DTDC rate (e.g. DTDC Surface)
    dtdcCouriers.sort((a, b) => a.rate - b.rate);
    const primaryDtdc = { 
      ...dtdcCouriers[0], 
      tag: 'DTDC (Top Choice)', 
      tagColor: 'red',
      isDtdc: true 
    };

    // Other non-DTDC couriers sorted by price
    const nonDtdc = formattedCouriers.filter(c => c.id !== primaryDtdc.id);
    const sortedNonDtdc = [...nonDtdc].sort((a, b) => a.rate - b.rate);
    
    const secondOption = sortedNonDtdc[0] ? { ...sortedNonDtdc[0], tag: 'Best Price', tagColor: 'green' } : null;
    const thirdOption = sortedNonDtdc[1] ? { ...sortedNonDtdc[1], tag: 'Alternative Courier', tagColor: 'blue' } : (dtdcCouriers[1] ? { ...dtdcCouriers[1], tag: 'DTDC Express', tagColor: 'purple' } : null);

    topRecommended = [
      primaryDtdc,
      ...(secondOption ? [secondOption] : []),
      ...(thirdOption ? [thirdOption] : [])
    ];
  } else {
    // Standard sorting when DTDC is not serviceable on this route
    const cheapest = sortedByRate[0];

    const sortedByRating = [...formattedCouriers].sort((a, b) => b.rating - a.rating);
    const bestRated = sortedByRating.find(c => c.id !== cheapest.id) || sortedByRating[0];

    const remaining = sortedByRate.filter(c => c.id !== cheapest.id && c.id !== bestRated.id);
    const thirdChoice = remaining[0] || sortedByRate[1] || cheapest;

    topRecommended = [
      { ...cheapest, tag: 'Best Price', tagColor: 'green' },
      ...(bestRated.id !== cheapest.id ? [{ ...bestRated, tag: 'Top Rated', tagColor: 'blue' }] : []),
      ...(thirdChoice && thirdChoice.id !== cheapest.id && thirdChoice.id !== bestRated.id 
        ? [{ ...thirdChoice, tag: 'Alternative Courier', tagColor: 'purple' }] 
        : [])
    ];
  }

  return {
    success: true,
    pickupPincode: cleanPickup,
    deliveryPincode: cleanDelivery,
    actualWeight: cleanWeight,
    volumetricWeight,
    chargeableWeight,
    dimensions: { length: cleanL, breadth: cleanB, height: cleanH },
    isCod,
    topRecommended,
    allCouriers: sortedByRate
  };
}

function getCourierBrand(courierName = '') {
  const name = courierName.toLowerCase();
  if (name.includes('delhivery')) return { name: 'Delhivery', color: '#DC2626' };
  if (name.includes('amazon')) return { name: 'Amazon Shipping', color: '#FF9900' };
  if (name.includes('blue dart') || name.includes('bluedart')) return { name: 'Blue Dart', color: '#002F6C' };
  if (name.includes('dtdc')) return { name: 'DTDC', color: '#D9232D' };
  if (name.includes('xpressbees') || name.includes('xpress bees')) return { name: 'XpressBees', color: '#FB641B' };
  if (name.includes('ekart')) return { name: 'Ekart', color: '#2874F0' };
  if (name.includes('shadowfax')) return { name: 'Shadowfax', color: '#00BFA5' };
  return { name: courierName, color: '#4B5563' };
}
