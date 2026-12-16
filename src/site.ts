/** Address of a bundled file. The published web version lives in a subfolder, the local one at the root. */
export const asset = (path: string) => import.meta.env.BASE_URL + path
/** True inside the installed programs for Windows, Linux and Android, which carry all files with them. */
export const APP = import.meta.env.MODE === 'app'
/** True where there is no local server and therefore no language coach. */
export const WEB = import.meta.env.MODE === 'web' || APP
/** The Android file is only offered once a signed one has been released; the publishing workflow looks it up. */
export const APK = import.meta.env.VITE_APK === '1'
export const REPO = 'https://github.com/Abdallah-scout/chess-grandmaster-lab'
export const SITE = 'https://abdallah-scout.github.io/chess-grandmaster-lab/'
