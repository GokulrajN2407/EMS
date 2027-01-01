export const ASSET_BRANDS = [
  {
    key: 'sm-groups',
    name: 'THE SM GROUPS®',
    shortName: 'SM Groups',
    prefix: 'TSMG-AS-',
    logo: '/sm-groups-hd-logo.png',
    footerText: 'PROPERTY OF THE SM GROUPS®'
  },
  {
    key: 'sritech',
    name: 'SRI TECH ENGINEERING',
    shortName: 'Sri Tech',
    prefix: 'SRITECH-AS-',
    logo: '/logo-sritech.png',
    footerText: 'PROPERTY OF SRI TECH ENGINEERING'
  },
  {
    key: 'tsmg-services',
    name: 'TSMG SERVICES',
    shortName: 'TSMG Services',
    prefix: 'TSMGS-AS-',
    logo: '/logo-tsmg.jpeg',
    footerText: 'PROPERTY OF TSMG SERVICES'
  },
  {
    key: 'mbk',
    name: 'MBK',
    shortName: 'MBK',
    prefix: 'MBK-AS-',
    logo: '/logo-mbk.png',
    footerText: 'PROPERTY OF MBK'
  },
  {
    key: 'optime',
    name: 'OPTIME',
    shortName: 'Optime',
    prefix: 'OPTIME-AS-',
    logo: '/logo-optime.png',
    footerText: 'PROPERTY OF OPTIME'
  },
  {
    key: 'pavech',
    name: 'PAVECH',
    shortName: 'Pavech',
    prefix: 'PAVECH-AS-',
    logo: '/logo-pavech.png',
    footerText: 'PROPERTY OF PAVECH'
  },
  {
    key: 'venthulir',
    name: 'VENTHULIR',
    shortName: 'Venthulir',
    prefix: 'VENTHULIR-AS-',
    logo: '/logo-venthulir.png',
    footerText: 'PROPERTY OF VENTHULIR'
  },
  {
    key: 'winkbench',
    name: 'WINKBENCH',
    shortName: 'Winkbench',
    prefix: 'WINKBENCH-AS-',
    logo: '/logo-winkbench.png',
    footerText: 'PROPERTY OF WINKBENCH'
  }
];

export const DEFAULT_ASSET_BRAND = ASSET_BRANDS[0];

export function getAssetBrandByKey(key) {
  return ASSET_BRANDS.find((b) => b.key === key) || DEFAULT_ASSET_BRAND;
}

export function resolveAssetBranding(asset) {
  const brand = getAssetBrandByKey(asset?.companyKey);
  return {
    companyKey: asset?.companyKey || brand.key,
    companyName: asset?.companyName || brand.name,
    companyLogo: asset?.companyLogo || brand.logo,
    footerText: (asset?.footerText || brand.footerText || 'PROPERTY OF THE SM GROUPS®').toUpperCase(),
    prefix: brand.prefix
  };
}
