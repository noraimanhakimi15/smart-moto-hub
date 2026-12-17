// Small line icons for the staff side. Each entry is the inside of a 24x24 SVG.
const PATHS = {
  dashboard: 'M4 4h7v9H4zM13 4h7v5h-7zM13 11h7v9h-7zM4 15h7v5H4z',
  inbox: 'M4 5h16v14H4zM4 13h5l1.5 2.5h3L15 13h5',
  users: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c.4-4 3-6 6.500-6s6.100 2 6.500 6M16 4.500a3.500 3.500 0 0 1 0 6.500M18 14.500c2 .8 3.200 2.600 3.500 5.500',
  log: 'M6 3h9l4 4v14H6zM9 11h7M9 15h7M9 7h3',
  parts: 'M12 8.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7zM12 2.500v3M12 18.500v3M2.500 12h3M18.500 12h3M5.300 5.300l2.100 2.100M16.600 16.600l2.100 2.100M5.300 18.700l2.100-2.100M16.600 7.400l2.100-2.100',
  movement: 'M7 20V5M3.500 8.500 7 5l3.500 3.500M17 4v15M13.500 15.500 17 19l3.500-3.500',
  supplier: 'M2.500 6h11v11h-11zM13.500 10h4.500l3.500 3.500V17h-8M6.500 19.500a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17.500 19.500a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  pos: 'M4 10h16v10H4zM7 10V4h10v6M8 14h2M14 14h2M8 17h8',
  orders: 'M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8',
  returns: 'M8 5 4 9l4 4M4 9h10a5.500 5.500 0 0 1 0 11H8',
  bookings: 'M4 6h16v14H4zM4 10.500h16M8.500 3.500V8M15.500 3.500V8M9 15l2 2 4-4',
  receipt: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
  report: 'M4 4v16h16M8 16v-4M12.500 16V7.500M17 16v-6',
  chat: 'M4 5h16v11H10l-4 4v-4H4zM8 9.500h8M8 12.500h5',
  green: 'M5 19C4 10 9 4.500 20 4c.5 10-4.500 15.500-12 14.500M5 21c1-5 4-9 9-11.500',
  batch: 'M3.500 13h7v7h-7zM13.500 13h7v7h-7zM8.500 4h7v7h-7z',
  inspect: 'M10.500 17a6.500 6.500 0 1 0 0-13 6.500 6.500 0 0 0 0 13zM15.500 15.500 21 21M8 10.500l2 2 3-3.500',
  logout: 'M10 4H4v16h6M9 12h11M16 8l4 4-4 4',
  menu: 'M4 7h16M4 12h16M4 17h16',
  close: 'M6 6l12 12M18 6 6 18',
};

export default function Icon({ name, size = 20 }) {
  return <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={PATHS[name]} /></svg>;
}
