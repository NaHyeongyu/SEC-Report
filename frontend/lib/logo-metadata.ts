const CUSIP_TO_TICKER_MAP: Record<string, string> = {
  "002824100": "ABT",
  "00287Y109": "ABBV",
  "02079K305": "GOOGL",
  "02209S103": "MO",
  "023135106": "AMZN",
  "025816109": "AXP",
  "037833100": "AAPL",
  "053015103": "ADP",
  "060505104": "BAC",
  "084670702": "BRK.B",
  "09290D101": "BLK",
  "11135F101": "AVGO",
  "14040H105": "COF",
  "166764100": "CVX",
  "17275R102": "CSCO",
  "191216100": "KO",
  "20030N101": "CMCSA",
  "22160K105": "COST",
  "30303M102": "META",
  "437076102": "HD",
  "438516106": "HON",
  "46625H100": "JPM",
  "478160104": "JNJ",
  "49456B101": "KMI",
  "532457108": "LLY",
  "57636Q104": "MA",
  "580135101": "MCD",
  "594918104": "MSFT",
  "64110L106": "NFLX",
  "65339F101": "NEE",
  "67066G104": "NVDA",
  "713448108": "PEP",
  "717081103": "PFE",
  "742718109": "PG",
  "747525103": "QCOM",
  "78462F103": "SPY",
  "90353T100": "UBER",
  "91324P102": "UNH",
  "92343V104": "VZ",
  "92826C839": "V",
  "931142103": "WMT"
};

const MANAGER_CIK_TO_DOMAIN_MAP: Record<string, string> = {
  "0000004977": "aflac.com",
  "0000899051": "allstate.com",
  "0000005272": "aig.com",
  "0000820027": "ameriprise.com",
  "0000947484": "archgroup.com",
  "0000007789": "associatedbank.com",
  "0001577552": "alibabagroup.com",
  "0000040729": "ally.com",
  "0000006201": "aa.com",
  "0000070858": "bankofamerica.com",
  "0000011544": "wrberkley.com",
  "0001067983": "berkshirehathaway.com",
  "0001569650": "ozk.com",
  "0001390777": "bnymellon.com",
  "0001364742": "blackrock.com",
  "0002012383": "blackrock.com",
  "0001393818": "blackstone.com",
  "0001350694": "bridgewater.com",
  "0000927628": "capitalone.com",
  "0000020286": "cinfin.com",
  "0000831001": "citigroup.com",
  "0000759944": "citizensbank.com",
  "0000039263": "cffrost.com",
  "0001527166": "carlyle.com",
  "0000896159": "chubb.com",
  "0001333986": "equitable.com",
  "0000035527": "53.com",
  "0000036966": "firsthorizon.com",
  "0000038777": "franklintempleton.com",
  "0000714395": "germanamerican.com",
  "0000886982": "goldmansachs.com",
  "0000049196": "huntington.com",
  "0000914208": "invesco.com",
  "0001274173": "janushenderson.com",
  "0000019617": "jpmorganchase.com",
  "0000096223": "jefferies.com",
  "0000059558": "lincolnfinancial.com",
  "0000060086": "loews.com",
  "0000036270": "mtb.com",
  "0001099219": "metlife.com",
  "0000895421": "morganstanley.com",
  "0000073124": "northerntrust.com",
  "0000707179": "oldnational.com",
  "0000713676": "pnc.com",
  "0001126328": "principal.com",
  "0001137774": "prudential.com",
  "0001336528": "pershingsquareholdings.com",
  "0002082866": "pnfp.com",
  "0000720005": "raymondjames.com",
  "0001281761": "regions.com",
  "0000913144": "renre.com",
  "0000350894": "seic.com",
  "0000093751": "statestreet.com",
  "0000720672": "stifel.com",
  "0000086312": "travelers.com",
  "0000092230": "truist.com",
  "0000036104": "usbank.com",
  "0001403161": "visa.com",
  "0000072971": "wellsfargo.com",
  "0000109380": "zionsbank.com"
};

function normalizeSymbol(value: string) {
  return value.trim().toUpperCase();
}

function isCusipLike(value: string) {
  return /^[A-Z0-9]{9}$/.test(value);
}

function isTickerLike(value: string) {
  return /^[A-Z]{1,5}(?:\.[A-Z])?$/.test(value);
}

export function resolveStockTicker(symbolOrCusip: string | null | undefined): string | null {
  const raw = normalizeSymbol(symbolOrCusip ?? "");
  if (!raw) {
    return null;
  }
  if (isTickerLike(raw)) {
    return raw;
  }
  if (isCusipLike(raw)) {
    return CUSIP_TO_TICKER_MAP[raw] ?? null;
  }
  return null;
}

export function resolveManagerDomain(cik: string | null | undefined): string | null {
  if (!cik) {
    return null;
  }
  return MANAGER_CIK_TO_DOMAIN_MAP[cik] ?? null;
}
