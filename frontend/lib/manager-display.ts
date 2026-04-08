const REPRESENTATIVE_NAME_BY_CIK: Record<string, string> = {
  "0001067983": "Warren Buffett",
  "0001350694": "Ray Dalio",
  "0001336528": "Bill Ackman",
  "0001345471": "Nelson Peltz",
  "0001549575": "Mohnish Pabrai",
  "0002012383": "Larry Fink",
  "0001393818": "Stephen Schwarzman",
  "0001274173": "Janus Henderson",
  "0000914208": "Invesco",
  "0000093751": "State Street (SSgA)",
  "0000895421": "Morgan Stanley IM",
  "0000886982": "Goldman Sachs AM",
  "0000831001": "Citigroup",
  "0000820027": "Ameriprise",
  "0001137774": "PGIM (Prudential)",
  "0001126328": "Principal AM",
  "0001099219": "MetLife IM",
  "0000927628": "Capital One",
  "0000759944": "Citizens Financial",
  "0000720005": "Raymond James",
  "0000720672": "Stifel",
  "0000713676": "PNC AM"
};

export function getManagerDisplayName(name: string, cik: string): string {
  return REPRESENTATIVE_NAME_BY_CIK[cik] ?? name;
}
