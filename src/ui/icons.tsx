/** Menu pictures, drawn for this app on a 24 by 24 grid. Decorative: the text beside them carries the name. */
const P: Record<string, string> = {
  '/': 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', '/review': 'M5 12a7 7 0 1 1 2 5M5 12H2m3 0l2.500-2.500M12 8v4l3 2', '/program': 'M5 5h14v15H5zM5 9.500h14M9 3v4M15 3v4M9 14l2 2 4-4',
  '/play': 'M8 4h1.800v2h1.400V4h1.600v2h1.400V4H16v5l-1.500 1.500.8 6.500H8.700l.8-6.500L8 9zM6.500 20h11', '/analysis': 'M4 20h16M7 16v-5M12 16V5M17 16V9', '/games': 'M6 4h9l3 3v13H6zM9 10h6M9 13.500h6M9 17h3.500',
  '/coach': 'M4 5h16v11h-8l-4 4v-4H4zM9 10.500h.01M12 10.500h.01M15 10.500h.01', '/tactics': 'M13 3L5 13.500h6L10 21l8.500-11H12z', '/calculation': 'M5 12h4l3-6h7M9 12l3 6h7M9 12h10', '/visualization': 'M2.500 12S6 6 12 6s9.500 6 9.500 6-3.500 6-9.500 6-9.500-6-9.500-6zM12 9.500a2.500 2.500 0 1 0 .01 0',
  '/openings': 'M12 6.500C10 5 7 4.500 3.500 4.500v13c3.500 0 6.500.5 8.500 2 2-1.500 5-2 8.500-2v-13c-3.500 0-6.500.5-8.500 2zm0 0v13', '/strategy': 'M4 4h16v16H4zM4 12h16M12 4v16', '/endgames': 'M12 3v4M10 5h4M7 18c-2.500-3-3.500-5-3-7s4-2.500 8 1c4-3.500 7.500-3 8-1s-.5 4-3 7zM7 21h10',
  '/progress': 'M4 17l5-5 4 3 7-8M15.500 7H20v4.500', '/notes': 'M5 19l1-4L16.500 4.500l3 3L9 18zM14 7l3 3', '/assessment': 'M12 3a9 9 0 1 0 .01 0M12 8a4 4 0 1 0 .01 0M12 11.900v.01', '/settings': 'M4 7h9M17 7h3M15 5v4M4 12h3M11 12h9M9 10v4M4 17h10M18 17h2M16 15v4',
  '/achievements': 'M12 4a5 5 0 1 0 .01 0Z M9 13l-1.5 7 4.5-2.2L16.5 20 15 13 M12 9v.01', '/install': 'M12 3v11M8 10.500l4 4 4-4M5 16v4h14v-4', more: 'M5 7h14M5 12h14M5 17h14', close: 'M6 6l12 12M18 6L6 18',
}
export const Icon = ({ of }: { of: string }) => <svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d={P[of]} /></svg>
